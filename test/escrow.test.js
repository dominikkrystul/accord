const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const solc = require("solc");

const Accord = artifacts.require("Accord");

const ACCEPTED = "1";
const FUNDED = "2";
const SUBMITTED = "3";
const REVIEW_PERIOD = 48 * 60 * 60;
const ZERO_HASH = `0x${"00".repeat(32)}`;
const AMOUNT = (1n << 53n) + 1n;
const TERMS_HASH = digest("Fictitious escrow terms");
const DELIVERABLE_HASH = digest("Fictitious deliverable");

function digest(text) {
  return `0x${createHash("sha256").update(text).digest("hex")}`;
}

function rpc(method, params) {
  return new Promise((resolve, reject) => {
    web3.currentProvider.send({ jsonrpc: "2.0", id: 1, method, params }, (error, response) => {
      if (error) return reject(error);
      if (response.error) return reject(response.error);
      resolve(response.result);
    });
  });
}

async function mineAt(timestamp) {
  await rpc("evm_setTime", [timestamp * 1000]);
  await rpc("evm_mine", [timestamp]);
  assert.equal(Number((await web3.eth.getBlock("latest")).timestamp), timestamp);
}

async function forceEther(recipient, from, value) {
  const input = {
    language: "Solidity",
    sources: {
      "ForceEther.sol": {
        content: `// SPDX-License-Identifier: MIT
          pragma solidity 0.8.30;
          contract ForceEther {
            constructor(address payable recipient) payable { selfdestruct(recipient); }
          }`,
      },
    },
    settings: {
      evmVersion: "shanghai",
      outputSelection: { "*": { "*": ["evm.bytecode.object"] } },
    },
  };
  const output = JSON.parse(solc.compile(JSON.stringify(input)));
  assert.deepEqual((output.errors ?? []).filter(({ severity }) => severity === "error"), []);
  const initCode = output.contracts["ForceEther.sol"].ForceEther.evm.bytecode.object;
  const recipientArg = web3.eth.abi.encodeParameter("address", recipient).slice(2);
  const receipt = await web3.eth.sendTransaction({
    from, value: value.toString(), gas: 150000, data: `0x${initCode}${recipientArg}`,
  });
  assert.equal(receipt.status, true);
}

contract("Accord escrow", ([client, provider, arbiter, outsider]) => {
  let accord;
  let methods;

  beforeEach(async () => {
    accord = await Accord.new();
    methods = accord.contract.methods;
  });

  async function create(overrides = {}) {
    const latest = await web3.eth.getBlock("latest");
    const agreement = {
      client, provider, arbiter, amount: AMOUNT,
      deadline: Number(latest.timestamp) + 120,
      ...overrides,
    };
    const { logs } = await accord.createAgreement(
      "Demo design work", agreement.provider, agreement.arbiter,
      agreement.amount.toString(), TERMS_HASH, agreement.deadline, { from: agreement.client },
    );
    return { ...agreement, id: logs[0].args.id.toString() };
  }

  async function accept(agreement) {
    await accord.acceptAgreement(agreement.id, TERMS_HASH, { from: agreement.provider });
  }

  async function fund(agreement) {
    return accord.fundAgreement(agreement.id, {
      from: agreement.client, value: agreement.amount.toString(),
    });
  }

  function fundingCall(agreement) {
    return {
      from: agreement.client, to: accord.address, data: methods.fundAgreement(agreement.id).encodeABI(),
      value: `0x${agreement.amount.toString(16)}`,
    };
  }

  function deliveryCall(agreement, hash = DELIVERABLE_HASH) {
    return {
      from: agreement.provider, to: accord.address,
      data: methods.submitDeliverable(agreement.id, hash).encodeABI(),
    };
  }

  async function expectRevert(transaction, signature, { send = false } = {}) {
    let block = "latest";
    if (send) {
      const txHash = await rpc("eth_sendTransaction", [{ ...transaction, gas: "0x3d090" }]);
      const receipt = await rpc("eth_getTransactionReceipt", [txHash]);
      assert.equal(receipt.status, "0x0", "the transaction must actually revert");
      block = receipt.blockNumber;
    }
    const expected = signature ? web3.utils.keccak256(signature).slice(0, 10) : "0x";
    await assert.rejects(rpc("eth_call", [transaction, block]), (error) => {
      assert.match(error.message, /^VM Exception while processing transaction: revert\b/);
      assert.equal(error.data, expected, `expected ${signature || "an empty revert"}`);
      return true;
    });
  }

  async function assertAccounting(records, surplus = 0n) {
    let expectedLiabilities = 0n;
    let recordedLiabilities = 0n;
    for (const { agreement, deposited: expectedDeposit } of records) {
      const escrow = await accord.getEscrow(agreement.id, { from: outsider });
      const deposited = BigInt(escrow.deposited.toString());
      const locked = BigInt(escrow.locked.toString());
      let claimable = 0n;
      let withdrawn = 0n;
      for (const recipient of [agreement.client, agreement.provider, agreement.arbiter, outsider]) {
        const balance = await accord.getRecipientBalance(agreement.id, recipient, { from: outsider });
        claimable += BigInt(balance.claimable.toString());
        withdrawn += BigInt(balance.withdrawn.toString());
      }
      assert.equal(deposited, expectedDeposit);
      assert.equal(locked, expectedDeposit);
      assert.equal(claimable, 0n);
      assert.equal(withdrawn, 0n);
      assert.equal(deposited, locked + claimable + withdrawn);
      expectedLiabilities += expectedDeposit;
      recordedLiabilities += locked + claimable;
    }

    const liabilities = BigInt((await accord.totalOutstandingLiabilities()).toString());
    const balance = BigInt(await web3.eth.getBalance(accord.address));
    assert.equal(liabilities, expectedLiabilities);
    assert.equal(liabilities, recordedLiabilities);
    assert.ok(balance >= liabilities);
    assert.equal(balance - liabilities, surplus);
  }

  describe("funding", () => {
    it("locks the exact agreed wei amount, becomes Funded and emits AgreementFunded", async () => {
      const agreement = await create();
      await accept(agreement);
      await assertAccounting([{ agreement, deposited: 0n }]);
      const { logs } = await fund(agreement);
      assert.equal((await accord.getAgreement(agreement.id)).status.toString(), FUNDED);
      assert.equal(logs.length, 1);
      assert.equal(logs[0].event, "AgreementFunded");
      assert.equal(logs[0].args.id.toString(), agreement.id);
      assert.equal(logs[0].args.client, agreement.client);
      assert.equal(logs[0].args.amount.toString(), agreement.amount.toString());
      await assertAccounting([{ agreement, deposited: agreement.amount }]);
    });

    it("restricts funding to the original client", async () => {
      const agreement = await create();
      await accept(agreement);
      for (const from of [provider, arbiter, outsider]) {
        await expectRevert({ ...fundingCall(agreement), from }, "OnlyClient()");
      }
      await assertAccounting([{ agreement, deposited: 0n }]);
    });

    it("rejects funding before acceptance and after cancellation", async () => {
      const agreement = await create();
      await expectRevert(fundingCall(agreement), "InvalidStatus()");
      await accord.cancelAgreement(agreement.id, { from: client });
      await expectRevert(fundingCall(agreement), "InvalidStatus()");
      await assertAccounting([{ agreement, deposited: 0n }]);
    });

    it("leaves the agreement and accounting unchanged after zero, under- and overpayment transactions", async () => {
      const agreement = await create();
      await accept(agreement);
      for (const amount of [0n, agreement.amount - 1n, agreement.amount + 1n]) {
        await expectRevert(fundingCall({ ...agreement, amount }), "InvalidFundingAmount()", { send: true });
        assert.equal((await accord.getAgreement(agreement.id)).status.toString(), ACCEPTED);
        await assertAccounting([{ agreement, deposited: 0n }]);
      }
    });

    it("rejects duplicate funding and cancellation once escrow is locked", async () => {
      const agreement = await create();
      await accept(agreement);
      await fund(agreement);
      await expectRevert(fundingCall(agreement), "InvalidStatus()", { send: true });
      await expectRevert({
        to: accord.address, from: client, data: methods.cancelAgreement(agreement.id).encodeABI(),
      }, "InvalidStatus()", { send: true });
      assert.equal((await accord.getAgreement(agreement.id)).status.toString(), FUNDED);
      await assertAccounting([{ agreement, deposited: agreement.amount }]);
    });

    it("allows funding one second before expiry and rejects it at and after the deadline", async () => {
      const agreement = await create();
      await accept(agreement);
      const transaction = fundingCall(agreement);
      await mineAt(agreement.deadline - 1);
      assert.equal(await rpc("eth_call", [transaction, "latest"]), "0x");
      for (const timestamp of [agreement.deadline, agreement.deadline + 1]) {
        await mineAt(timestamp);
        await expectRevert(transaction, "DeliveryDeadlineReached()");
      }
      await assertAccounting([{ agreement, deposited: 0n }]);
    });
  });

  describe("deliverable registration", () => {
    it("records the digest and exact 48-hour review period, emits the event and preserves terms and escrow", async () => {
      const agreement = await create();
      await accept(agreement);
      await fund(agreement);
      const before = await accord.getAgreement(agreement.id);
      const { logs, receipt } = await accord.submitDeliverable(agreement.id, DELIVERABLE_HASH, { from: provider });
      const block = await web3.eth.getBlock(receipt.blockNumber);
      const after = await accord.getAgreement(agreement.id);
      assert.equal(after.status.toString(), SUBMITTED);
      assert.equal(after.deliverableHash, DELIVERABLE_HASH);
      assert.equal(after.reviewDeadline.toString(), String(Number(block.timestamp) + REVIEW_PERIOD));
      for (const field of ["id", "title", "client", "provider", "arbiter", "amount", "termsHash", "deliveryDeadline", "disputeDeadline"]) {
        assert.equal(after[field].toString(), before[field].toString(), field);
      }
      assert.equal(logs.length, 1);
      assert.equal(logs[0].event, "DeliverableSubmitted");
      assert.equal(logs[0].args.id.toString(), agreement.id);
      assert.equal(logs[0].args.deliverableHash, DELIVERABLE_HASH);
      assert.equal(logs[0].args.reviewDeadline.toString(), after.reviewDeadline.toString());
      await assertAccounting([{ agreement, deposited: agreement.amount }]);
    });

    it("restricts submission to the assigned provider", async () => {
      const agreement = await create();
      await accept(agreement);
      await fund(agreement);
      for (const from of [client, arbiter, outsider]) {
        await expectRevert({ ...deliveryCall(agreement), from }, "OnlyProvider()");
      }
      await assertAccounting([{ agreement, deposited: agreement.amount }]);
    });

    it("rejects submission in Created, Accepted and Cancelled states", async () => {
      const agreement = await create();
      await expectRevert(deliveryCall(agreement), "InvalidStatus()");
      await accept(agreement);
      await expectRevert(deliveryCall(agreement), "InvalidStatus()");
      await accord.cancelAgreement(agreement.id, { from: client });
      await expectRevert(deliveryCall(agreement), "InvalidStatus()");
      await assertAccounting([{ agreement, deposited: 0n }]);
    });

    it("rejects zero digests and attached ETH without altering locked funds or deliverable fields", async () => {
      const agreement = await create();
      await accept(agreement);
      await fund(agreement);
      await expectRevert(deliveryCall(agreement, ZERO_HASH), "ZeroDeliverableHash()", { send: true });
      await expectRevert({ ...deliveryCall(agreement), value: "0x1" }, null, { send: true });
      const stored = await accord.getAgreement(agreement.id);
      assert.equal(stored.status.toString(), FUNDED);
      assert.equal(stored.deliverableHash, ZERO_HASH);
      assert.equal(stored.reviewDeadline.toString(), "0");
      await assertAccounting([{ agreement, deposited: agreement.amount }]);
    });

    it("rejects resubmission and replacement without rewriting hash or review deadline", async () => {
      const agreement = await create();
      await accept(agreement);
      await fund(agreement);
      await accord.submitDeliverable(agreement.id, DELIVERABLE_HASH, { from: provider });
      const before = await accord.getAgreement(agreement.id);
      for (const hash of [DELIVERABLE_HASH, digest("Replacement evidence")]) {
        await expectRevert(deliveryCall(agreement, hash), "InvalidStatus()", { send: true });
      }
      const after = await accord.getAgreement(agreement.id);
      assert.equal(after.status.toString(), SUBMITTED);
      assert.equal(after.deliverableHash, DELIVERABLE_HASH);
      assert.equal(after.reviewDeadline.toString(), before.reviewDeadline.toString());
      await assertAccounting([{ agreement, deposited: agreement.amount }]);
    });

    it("allows submission one second before expiry and rejects it at and after the deadline", async () => {
      const agreement = await create();
      await accept(agreement);
      await fund(agreement);
      const transaction = deliveryCall(agreement);
      await mineAt(agreement.deadline - 1);
      assert.equal(await rpc("eth_call", [transaction, "latest"]), "0x");
      for (const timestamp of [agreement.deadline, agreement.deadline + 1]) {
        await mineAt(timestamp);
        await expectRevert(transaction, "DeliveryDeadlineReached()");
      }
      assert.equal((await accord.getAgreement(agreement.id)).status.toString(), FUNDED);
      await assertAccounting([{ agreement, deposited: agreement.amount }]);
    });
  });

  describe("financial integrity", () => {
    it("rejects ID zero and unused positive IDs on every new agreement-specific interface", async () => {
      const existing = await create();
      for (const id of ["0", "2"]) {
        const missing = { ...existing, id };
        await expectRevert(fundingCall(missing), "AgreementNotFound()");
        await expectRevert(deliveryCall(missing), "AgreementNotFound()");
        for (const data of [methods.getEscrow(id).encodeABI(), methods.getRecipientBalance(id, client).encodeABI()]) {
          await expectRevert({ to: accord.address, from: outsider, data }, "AgreementNotFound()");
        }
      }
      await assertAccounting([{ agreement: existing, deposited: 0n }]);
    });

    it("rejects unsolicited ordinary ETH transfers when liabilities already exist", async () => {
      const agreement = await create();
      await accept(agreement);
      await fund(agreement);
      await expectRevert({ to: accord.address, from: outsider, data: "0x", value: "0x1" }, null, { send: true });
      await assertAccounting([{ agreement, deposited: agreement.amount }]);
    });

    it("keeps forced ETH outside the ledger during subsequent funding and submission", async () => {
      const first = await create();
      const second = await create({ amount: 23n });
      await accept(first);
      await accept(second);
      await fund(first);
      const records = [{ agreement: first, deposited: first.amount }, { agreement: second, deposited: 0n }];
      await assertAccounting(records);
      await forceEther(accord.address, outsider, 19n);
      await assertAccounting(records, 19n);
      await fund(second);
      records[1].deposited = second.amount;
      await accord.submitDeliverable(first.id, DELIVERABLE_HASH, { from: provider });
      await assertAccounting(records, 19n);
    });

    const boundaryAmounts = [1n, 2n, (1n << 53n) - 1n, AMOUNT];
    const wallets = [client, provider, arbiter];
    for (const amount of boundaryAmounts) {
      for (const start of [0, 1]) {
        it(`preserves both ledgers for ${amount} wei and wallet rotation ${start}`, async () => {
          const buyer = wallets[start];
          const seller = wallets[(start + 1) % wallets.length];
          const reviewer = wallets[(start + 2) % wallets.length];
          const first = await create({ client: buyer, provider: seller, arbiter: reviewer, amount });
          const second = await create({ client: seller, provider: reviewer, arbiter: buyer, amount: amount + 3n });
          await accept(first);
          await accept(second);
          const records = [{ agreement: first, deposited: 0n }, { agreement: second, deposited: 0n }];
          await assertAccounting(records);

          await fund(second);
          records[1].deposited = second.amount;
          await assertAccounting(records);
          await expectRevert(fundingCall({ ...first, amount: first.amount - 1n }), "InvalidFundingAmount()", { send: true });
          await assertAccounting(records);

          await fund(first);
          records[0].deposited = first.amount;
          await assertAccounting(records);
          await accord.submitDeliverable(second.id, DELIVERABLE_HASH, { from: second.provider });
          await assertAccounting(records);
          assert.equal((await accord.getAgreement(first.id)).status.toString(), FUNDED);
          assert.equal((await accord.getAgreement(second.id)).status.toString(), SUBMITTED);
        });
      }
    }
  });
});
