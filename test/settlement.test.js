const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const solc = require("solc");

const Accord = artifacts.require("Accord");
const AMOUNT = (1n << 53n) + 1n;
const TERMS = `0x${createHash("sha256").update("Settlement test terms").digest("hex")}`;
const DELIVERY = `0x${createHash("sha256").update("Settlement test deliverable").digest("hex")}`;

let fixtures;
function compileFixtures() {
  const content = readFileSync(path.join(__dirname, "fixtures/withdrawal-receivers.sol.fixture"), "utf8");
  const output = JSON.parse(solc.compile(JSON.stringify({
    language: "Solidity",
    sources: { "WithdrawalFixtures.sol": { content } },
    settings: { evmVersion: "shanghai", outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } } },
  })));
  assert.deepEqual((output.errors ?? []).filter(({ severity }) => severity === "error"), []);
  return output.contracts["WithdrawalFixtures.sol"];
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

contract("Accord settlement", ([client, provider, arbiter, outsider]) => {
  let accord;
  let methods;

  beforeEach(async () => {
    accord = await Accord.new();
    methods = accord.contract.methods;
  });

  async function deployFixture(name, args, value = 0n) {
    fixtures ??= compileFixtures();
    const { abi, evm } = fixtures[name];
    const deployment = new web3.eth.Contract(abi).deploy({ data: `0x${evm.bytecode.object}`, arguments: args });
    const receipt = await web3.eth.sendTransaction({
      from: outsider, data: deployment.encodeABI(), value: value.toString(), gas: 750000,
    });
    assert.equal(receipt.status, true);
    return new web3.eth.Contract(abi, receipt.contractAddress);
  }

  async function create(overrides = {}) {
    const latest = await web3.eth.getBlock("latest");
    const agreement = { client, provider, arbiter, amount: AMOUNT, ...overrides };
    const { logs } = await accord.createAgreement(
      "Fictitious design assignment", agreement.provider, agreement.arbiter,
      agreement.amount.toString(), TERMS, Number(latest.timestamp) + 120,
      { from: agreement.client },
    );
    return { ...agreement, id: logs[0].args.id.toString() };
  }

  function accept(agreement) {
    return accord.acceptAgreement(agreement.id, TERMS, { from: agreement.provider });
  }

  function fund(agreement) {
    return accord.fundAgreement(agreement.id, { from: agreement.client, value: agreement.amount.toString() });
  }

  function submit(agreement) {
    return accord.submitDeliverable(agreement.id, DELIVERY, { from: agreement.provider });
  }

  async function ready(overrides, receiver) {
    const agreement = await create(overrides);
    if (receiver) await receiver.methods.accept(agreement.id, TERMS).send({ from: outsider, gas: 150000 });
    else await accept(agreement);
    await fund(agreement);
    if (receiver) await receiver.methods.submit(agreement.id, DELIVERY).send({ from: outsider, gas: 150000 });
    else await submit(agreement);
    return agreement;
  }

  function approve(agreement) {
    return accord.approveDeliverable(agreement.id, { from: agreement.client });
  }

  function withdraw(agreement) {
    return accord.withdraw(agreement.id, { from: agreement.provider });
  }

  function transaction(method, from, options = {}) {
    return { to: accord.address, from, data: method.encodeABI(), ...options };
  }

  async function expectRevert(tx, signature, mine = false) {
    let block = "latest";
    if (mine) {
      const hash = await rpc("eth_sendTransaction", [{ ...tx, gas: "0x7a120" }]);
      const receipt = await rpc("eth_getTransactionReceipt", [hash]);
      assert.equal(receipt.status, "0x0", "transaction should have reverted on-chain");
      block = receipt.blockNumber;
    }
    const expected = signature ? web3.utils.keccak256(signature).slice(0, 10) : "0x";
    await assert.rejects(rpc("eth_call", [tx, block]), (error) => {
      assert.match(error.message, /^VM Exception while processing transaction: revert\b/);
      assert.equal(error.data, expected, `expected ${signature || "an empty nonpayable revert"}`);
      return true;
    });
  }

  async function assertStatus(agreement, status) {
    const stored = await accord.getAgreement(agreement.id);
    assert.equal(stored.status.toString(), status);
    return stored;
  }

  async function assertLedger(records, surplus = 0n) {
    let liabilities = 0n;
    for (const [agreement, expectedState] of records) {
      const expected = {
        unfunded: [0n, 0n, 0n, 0n],
        locked: [agreement.amount, agreement.amount, 0n, 0n],
        claimable: [agreement.amount, 0n, agreement.amount, 0n],
        withdrawn: [agreement.amount, 0n, 0n, agreement.amount],
      }[expectedState];
      const otherRecipients = [...new Set([agreement.client, agreement.arbiter, outsider])]
        .filter(address => address !== agreement.provider);
      const [escrow, payment, ...otherBalances] = await Promise.all([
        accord.getEscrow(agreement.id),
        accord.getRecipientBalance(agreement.id, agreement.provider),
        ...otherRecipients.map(address => accord.getRecipientBalance(agreement.id, address)),
      ]);
      const [deposited, locked, claimable, withdrawn] = [
        escrow.deposited, escrow.locked, payment.claimable, payment.withdrawn,
      ].map(amount => BigInt(amount.toString()));
      assert.deepEqual([deposited, locked, claimable, withdrawn], expected);
      for (const balance of otherBalances) {
        assert.equal(balance.claimable.toString(), "0");
        assert.equal(balance.withdrawn.toString(), "0");
      }
      assert.equal(deposited, locked + claimable + withdrawn);
      liabilities += locked + claimable;
    }
    assert.equal(BigInt((await accord.totalOutstandingLiabilities()).toString()), liabilities);
    const balance = BigInt(await web3.eth.getBalance(accord.address));
    assert.ok(balance >= liabilities);
    assert.equal(balance - liabilities, surplus);
  }

  describe("approval", () => {
    it("completes the agreement and credits the entire lock with no transfer or change to terms", async () => {
      const agreement = await ready();
      const before = await accord.getAgreement(agreement.id);
      const recipientBefore = await web3.eth.getBalance(provider);
      await assertLedger([[agreement, "locked"]]);
      const { logs } = await approve(agreement);
      const after = await assertStatus(agreement, "5");
      for (const field of [
        "id", "title", "client", "provider", "arbiter", "amount", "termsHash",
        "deliverableHash", "deliveryDeadline", "reviewDeadline", "disputeDeadline",
      ]) {
        assert.equal(after[field].toString(), before[field].toString(), field);
      }
      assert.equal(logs.length, 1);
      assert.equal(logs[0].event, "AgreementSettled");
      assert.equal(logs[0].args.id.toString(), agreement.id);
      assert.equal(logs[0].args.status.toString(), "5");
      assert.equal(logs[0].args.clientAmount.toString(), "0");
      assert.equal(logs[0].args.providerAmount.toString(), agreement.amount.toString());
      assert.equal(await web3.eth.getBalance(provider), recipientBefore);
      await assertLedger([[agreement, "claimable"]]);
    });

    it("rejects approval by the provider, arbiter or an unrelated account", async () => {
      const agreement = await ready();
      for (const from of [provider, arbiter, outsider]) {
        await expectRevert(transaction(methods.approveDeliverable(agreement.id), from), "OnlyClient()", true);
      }
      assert.equal((await assertStatus(agreement, "3")).deliverableHash, DELIVERY);
      await assertLedger([[agreement, "locked"]]);
    });

    it("rejects approval before submission and after cancellation", async () => {
      const first = await create();
      const second = await create();
      await accept(first);
      await fund(first);
      await accord.cancelAgreement(second.id, { from: client });
      for (const agreement of [first, second]) {
        await expectRevert(transaction(methods.approveDeliverable(agreement.id), client), "InvalidStatus()");
      }
      await assertStatus(first, "2");
      await assertStatus(second, "7");
      await assertLedger([[first, "locked"], [second, "unfunded"]]);
    });

    it("rejects approval at and after the review deadline", async () => {
      const agreement = await ready();
      const before = await accord.getAgreement(agreement.id);
      const deadline = Number(before.reviewDeadline);
      const tx = transaction(methods.approveDeliverable(agreement.id), client);
      await mineAt(deadline - 1);
      assert.equal(await rpc("eth_call", [tx, "latest"]), "0x");
      for (const timestamp of [deadline, deadline + 1]) {
        await mineAt(timestamp);
        await expectRevert(tx, "ReviewDeadlineReached()");
      }
      const after = await assertStatus(agreement, "3");
      assert.equal(after.deliverableHash, before.deliverableHash);
      assert.equal(after.reviewDeadline.toString(), before.reviewDeadline.toString());
      await assertLedger([[agreement, "locked"]]);
    });

    it("rejects a second approval and keeps Completed terminal", async () => {
      const agreement = await ready();
      await approve(agreement);
      for (const method of [
        methods.approveDeliverable(agreement.id),
        methods.cancelAgreement(agreement.id),
      ]) {
        await expectRevert(transaction(method, client), "InvalidStatus()", true);
      }
      await expectRevert(transaction(methods.submitDeliverable(agreement.id, DELIVERY), provider), "InvalidStatus()");
      await assertStatus(agreement, "5");
      await assertLedger([[agreement, "claimable"]]);
    });

    it("rejects ETH sent along with valid approval data without touching the escrow", async () => {
      const agreement = await ready();
      await expectRevert(transaction(methods.approveDeliverable(agreement.id), client, { value: "0x1" }), null, true);
      await assertStatus(agreement, "3");
      await assertLedger([[agreement, "locked"]]);
    });
  });

  describe("withdrawals", () => {
    it("pays the provider exactly once, accounts for gas and preserves Completed", async () => {
      const agreement = await ready();
      await approve(agreement);
      const before = BigInt(await web3.eth.getBalance(provider));
      const { logs, receipt, tx } = await withdraw(agreement);
      const after = BigInt(await web3.eth.getBalance(provider));
      const gasPrice = receipt.effectiveGasPrice ?? (await web3.eth.getTransaction(tx)).gasPrice;
      assert.equal(after - before + BigInt(receipt.gasUsed) * BigInt(gasPrice), agreement.amount);
      assert.equal(logs.length, 1);
      assert.equal(logs[0].event, "FundsWithdrawn");
      assert.equal(logs[0].args.id.toString(), agreement.id);
      assert.equal(logs[0].args.recipient, provider);
      assert.equal(logs[0].args.amount.toString(), agreement.amount.toString());
      await assertStatus(agreement, "5");
      await assertLedger([[agreement, "withdrawn"]]);
      await expectRevert(transaction(methods.withdraw(agreement.id), provider), "NothingToWithdraw()", true);
      await assertLedger([[agreement, "withdrawn"]]);
    });

    it("rejects withdrawal before approval and from accounts without a claim after approval", async () => {
      const agreement = await ready();
      const method = methods.withdraw(agreement.id);
      await expectRevert(transaction(method, provider), "NothingToWithdraw()", true);
      await assertLedger([[agreement, "locked"]]);
      await approve(agreement);
      for (const from of [client, arbiter, outsider]) {
        await expectRevert(transaction(method, from), "NothingToWithdraw()", true);
      }
      await assertStatus(agreement, "5");
      await assertLedger([[agreement, "claimable"]]);
    });

    it("rejects ID zero and unused positive IDs in both new entry points", async () => {
      await create();
      for (const id of ["0", "2"]) {
        await expectRevert(transaction(methods.approveDeliverable(id), client), "AgreementNotFound()");
        await expectRevert(transaction(methods.withdraw(id), provider), "AgreementNotFound()");
      }
    });

    it("rejects ETH attached to an otherwise valid withdrawal without consuming the claim", async () => {
      const agreement = await ready();
      await approve(agreement);
      await expectRevert(transaction(methods.withdraw(agreement.id), provider, { value: "0x1" }), null, true);
      await assertStatus(agreement, "5");
      await assertLedger([[agreement, "claimable"]]);
    });
  });

  describe("recipient callbacks and unsolicited ETH", () => {
    it("rolls back a rejected payment and lets an independent recipient withdraw", async () => {
      const receiver = await deployFixture("WithdrawalReceiver", [accord.address, true]);
      const rejecting = await ready({ provider: receiver.options.address }, receiver);
      const independent = await ready({ amount: 31n });
      await approve(rejecting);
      await approve(independent);
      const expected = [[rejecting, "claimable"], [independent, "claimable"]];
      await assertLedger(expected);
      await expectRevert(transaction(receiver.methods.take(rejecting.id, "0"), outsider, {
        to: receiver.options.address,
      }), "WithdrawalFailed()", true);
      assert.equal(await web3.eth.getBalance(receiver.options.address), "0");
      await assertStatus(rejecting, "5");
      await assertLedger(expected);
      await withdraw(independent);
      await assertLedger([[rejecting, "claimable"], [independent, "withdrawn"]]);
    });

    for (const sameAgreement of [true, false]) {
      it(`blocks a receiver callback withdrawal for the ${sameAgreement ? "same" : "other"} agreement`, async () => {
        const receiver = await deployFixture("WithdrawalReceiver", [accord.address, false]);
        const first = await ready({ provider: receiver.options.address }, receiver);
        const second = await ready({ provider: receiver.options.address, amount: 37n }, receiver);
        await approve(first);
        await approve(second);
        await receiver.methods.take(first.id, sameAgreement ? first.id : second.id).send({ from: outsider, gas: 350000 });
        assert.equal(await receiver.methods.callbackError().call(), web3.utils.keccak256("ReentrancyGuardReentrantCall()").slice(0, 10));
        assert.equal(await web3.eth.getBalance(receiver.options.address), first.amount.toString());
        await assertLedger([[first, "withdrawn"], [second, "claimable"]]);
        await receiver.methods.take(second.id, "0").send({ from: outsider, gas: 350000 });
        assert.equal(await web3.eth.getBalance(receiver.options.address), (first.amount + second.amount).toString());
        await assertLedger([[first, "withdrawn"], [second, "withdrawn"]]);
      });
    }

    it("leaves forced ETH before settlement and before withdrawal outside all claims", async () => {
      const agreement = await ready();
      await deployFixture("ForceSettlementSurplus", [accord.address], 13n);
      await assertLedger([[agreement, "locked"]], 13n);
      await approve(agreement);
      await assertLedger([[agreement, "claimable"]], 13n);
      await deployFixture("ForceSettlementSurplus", [accord.address], 19n);
      await assertLedger([[agreement, "claimable"]], 32n);
      await withdraw(agreement);
      await expectRevert(transaction(methods.withdraw(agreement.id), provider), "NothingToWithdraw()", true);
      await assertLedger([[agreement, "withdrawn"]], 32n);
    });
  });

  describe("generated lifecycle invariants", () => {
    const wallets = [client, provider, arbiter];
    for (const amount of [1n, 2n, (1n << 53n) - 1n, AMOUNT]) {
      for (const rotation of [0, 1]) {
        it(`conserves wei for ${amount} wei and participant rotation ${rotation}`, async () => {
          const records = [];
          let surplus = 0n;
          await assertLedger(records);
          for (const index of [rotation, rotation + 1]) {
            const agreement = await create({
              client: wallets[index % 3],
              provider: wallets[(index + 1) % 3],
              arbiter: wallets[(index + 2) % 3],
              amount: index === rotation ? amount : amount + 3n,
            });
            records.push([agreement, "unfunded"]);
            await assertStatus(agreement, "0");
            await assertLedger(records);
          }
          const [[first], [second]] = records;
          for (const [index, agreement] of [first, second].entries()) {
            await accept(agreement);
            await assertStatus(agreement, "1");
            await assertLedger(records);
            await fund(agreement);
            records[index][1] = "locked";
            await assertStatus(agreement, "2");
            await assertLedger(records);
            await submit(agreement);
            await assertStatus(agreement, "3");
            await assertLedger(records);
          }
          surplus = BigInt(rotation + 11);
          await deployFixture("ForceSettlementSurplus", [accord.address], surplus);
          await assertLedger(records, surplus);

          for (const index of [1, 0]) {
            const [agreement] = records[index];
            await approve(agreement);
            records[index][1] = "claimable";
            await assertStatus(agreement, "5");
            await assertLedger(records, surplus);
          }
          await expectRevert(transaction(methods.approveDeliverable(first.id), first.client), "InvalidStatus()", true);
          await assertLedger(records, surplus);
          for (const [index, agreement] of [first, second].entries()) {
            await withdraw(agreement);
            records[index][1] = "withdrawn";
            await assertStatus(agreement, "5");
            await assertLedger(records, surplus);
          }
          await expectRevert(transaction(methods.withdraw(second.id), second.provider), "NothingToWithdraw()", true);
          await assertLedger(records, surplus);
        });
      }
    }
  });
});
