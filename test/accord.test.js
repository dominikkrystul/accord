const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");

const Accord = artifacts.require("Accord");

const CREATED = "0";
const ACCEPTED = "1";
const CANCELLED = "7";
const ZERO_HASH = `0x${"00".repeat(32)}`;
const ZERO_ADDRESS = `0x${"00".repeat(20)}`;
const MAX_UINT256 = ((1n << 256n) - 1n).toString();
const termsHash = `0x${createHash("sha256").update("Accord fixture terms").digest("hex")}`;
const otherHash = `0x${createHash("sha256").update("Different fixture terms").digest("hex")}`;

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
  assert.strictEqual(Number((await web3.eth.getBlock("latest")).timestamp), timestamp);
}

contract("Accord", ([client, provider, arbiter, outsider]) => {
  let accord;
  let methods;

  beforeEach(async () => {
    accord = await Accord.new();
    methods = accord.contract.methods;
  });

  async function fixture(overrides = {}) {
    const latest = await web3.eth.getBlock("latest");
    const agreement = {
      client,
      title: "Design review",
      provider,
      arbiter,
      amount: "9007199254740993",
      termsHash,
      deliveryDeadline: Number(latest.timestamp) + 60,
      ...overrides,
    };
    const args = [
      agreement.title,
      agreement.provider,
      agreement.arbiter,
      agreement.amount,
      agreement.termsHash,
      agreement.deliveryDeadline,
    ];
    return { agreement, args };
  }

  async function create(overrides) {
    const { agreement, args } = await fixture(overrides);
    const transaction = await accord.createAgreement(...args, { from: agreement.client });
    const event = transaction.logs.find(({ event }) => event === "AgreementCreated");
    assert.ok(event, "creation must emit AgreementCreated");
    return { agreement, id: event.args.id.toString(), transaction };
  }

  function call(data, from, value = "0x0") {
    return rpc("eth_call", [{ to: accord.address, from, data, value }, "latest"]);
  }

  async function expectRevert(data, from, errorSignature, value) {
    const expected = errorSignature ? web3.utils.keccak256(errorSignature).slice(0, 10) : "0x";
    await assert.rejects(call(data, from, value), (error) => {
      assert.match(error.message, /^VM Exception while processing transaction: revert\b/);
      assert.strictEqual(error.data, expected, `expected ${errorSignature || "an empty revert"}`);
      return true;
    });
  }

  async function expectCreationRevert(overrides, errorSignature, value) {
    const { agreement, args } = await fixture(overrides);
    await expectRevert(methods.createAgreement(...args).encodeABI(), agreement.client, errorSignature, value);
    assert.strictEqual((await accord.agreementCount()).toString(), "0");
  }

  function assertAgreement(actual, id, expected, status) {
    assert.strictEqual(actual.id.toString(), id);
    assert.strictEqual(actual.title, expected.title);
    for (const role of ["client", "provider", "arbiter"]) {
      assert.strictEqual(actual[role].toLowerCase(), expected[role].toLowerCase(), role);
    }
    assert.strictEqual(actual.amount.toString(), expected.amount);
    assert.strictEqual(actual.termsHash, expected.termsHash);
    assert.strictEqual(actual.deliverableHash, ZERO_HASH);
    assert.strictEqual(actual.deliveryDeadline.toString(), expected.deliveryDeadline.toString());
    assert.strictEqual(actual.reviewDeadline.toString(), "0");
    assert.strictEqual(actual.disputeDeadline.toString(), "0");
    assert.strictEqual(actual.status.toString(), status);
  }

  describe("creation", () => {
    it("stores all initial fields and assigns the sender as client", async () => {
      const { id, agreement } = await create({ client: outsider });
      assert.strictEqual(id, "1");
      assertAgreement(await accord.getAgreement(id), id, agreement, CREATED);
    });

    it("emits AgreementCreated with the ID and all three participants", async () => {
      const { id, transaction } = await create();
      const [log] = transaction.logs;
      assert.strictEqual(transaction.logs.length, 1);
      assert.strictEqual(log.event, "AgreementCreated");
      assert.strictEqual(log.args.id.toString(), id);
      assert.strictEqual(log.args.client, client);
      assert.strictEqual(log.args.provider, provider);
      assert.strictEqual(log.args.arbiter, arbiter);
    });

    for (const [field, value, error] of [
      ["title", "", "EmptyTitle()"],
      ["amount", "0", "ZeroAmount()"],
      ["termsHash", ZERO_HASH, "ZeroTermsHash()"],
    ]) {
      it(`rejects an invalid ${field}`, async () => {
        await expectCreationRevert({ [field]: value }, error);
      });
    }

    it("rejects a zero provider or arbiter", async () => {
      for (const role of ["provider", "arbiter"]) {
        await expectCreationRevert({ [role]: ZERO_ADDRESS }, "ZeroParticipant()");
      }
    });

    it("rejects each possible pair of duplicate participants", async () => {
      for (const duplicate of [{ provider: client }, { arbiter: client }, { arbiter: provider }]) {
        await expectCreationRevert(duplicate, "DuplicateParticipant()");
      }
    });

    it("rejects a delivery deadline equal to the current block timestamp or earlier", async () => {
      const timestamp = Number((await web3.eth.getBlock("latest")).timestamp) + 10;
      await mineAt(timestamp);
      for (const deliveryDeadline of [timestamp, timestamp - 1]) {
        await expectCreationRevert({ deliveryDeadline }, "DeliveryDeadlineReached()");
      }
    });

    it("rejects ETH sent with valid creation data", async () => {
      await expectCreationRevert({}, null, "0x1");
      assert.strictEqual(await web3.eth.getBalance(accord.address), "0");
    });
  });

  describe("acceptance", () => {
    it("accepts the assigned provider's matching terms hash and preserves all other fields", async () => {
      const { id, agreement } = await create();
      const { logs } = await accord.acceptAgreement(id, termsHash, { from: provider });
      assert.strictEqual(logs.length, 1);
      assert.strictEqual(logs[0].event, "AgreementAccepted");
      assert.strictEqual(logs[0].args.id.toString(), id);
      assert.strictEqual(logs[0].args.provider, provider);
      assertAgreement(await accord.getAgreement(id), id, agreement, ACCEPTED);
    });

    it("rejects acceptance by the client, arbiter or an unrelated account", async () => {
      const { id } = await create();
      for (const caller of [client, arbiter, outsider]) {
        await expectRevert(methods.acceptAgreement(id, termsHash).encodeABI(), caller, "OnlyProvider()");
      }
    });

    it("rejects an incorrect terms hash", async () => {
      const { id } = await create();
      await expectRevert(methods.acceptAgreement(id, otherHash).encodeABI(), provider, "TermsHashMismatch()");
    });

    it("permits acceptance just before the deadline and rejects it exactly at expiry", async () => {
      const { id, agreement } = await create();
      const data = methods.acceptAgreement(id, termsHash).encodeABI();
      await mineAt(agreement.deliveryDeadline - 1);
      assert.strictEqual(await call(data, provider), "0x");
      await mineAt(agreement.deliveryDeadline);
      await expectRevert(data, provider, "DeliveryDeadlineReached()");
    });

    it("rejects acceptance after the delivery deadline", async () => {
      const { id, agreement } = await create();
      await mineAt(agreement.deliveryDeadline + 1);
      await expectRevert(methods.acceptAgreement(id, termsHash).encodeABI(), provider, "DeliveryDeadlineReached()");
    });

    it("rejects duplicate acceptance", async () => {
      const { id } = await create();
      await accord.acceptAgreement(id, termsHash, { from: provider });
      await expectRevert(methods.acceptAgreement(id, termsHash).encodeABI(), provider, "InvalidStatus()");
    });
  });

  describe("cancellation", () => {
    it("lets the client cancel a Created agreement and emits AgreementCancelled", async () => {
      const { id, agreement } = await create();
      const { logs } = await accord.cancelAgreement(id, { from: client });
      assert.strictEqual(logs.length, 1);
      assert.strictEqual(logs[0].event, "AgreementCancelled");
      assert.strictEqual(logs[0].args.id.toString(), id);
      assert.strictEqual(logs[0].args.client, client);
      assertAgreement(await accord.getAgreement(id), id, agreement, CANCELLED);
      assert.strictEqual(await web3.eth.getBalance(accord.address), "0");
    });

    it("lets the client cancel an already Accepted agreement", async () => {
      const { id } = await create();
      await accord.acceptAgreement(id, termsHash, { from: provider });
      await accord.cancelAgreement(id, { from: client });
      assert.strictEqual((await accord.getAgreement(id)).status.toString(), CANCELLED);
    });

    it("lets the client cancel unfunded agreements after their deadlines in both eligible states", async () => {
      const first = await create();
      const second = await create();
      await accord.acceptAgreement(second.id, termsHash, { from: provider });
      await mineAt(Math.max(first.agreement.deliveryDeadline, second.agreement.deliveryDeadline) + 1);

      for (const { id, agreement } of [first, second]) {
        const { receipt } = await accord.cancelAgreement(id, { from: client });
        const block = await web3.eth.getBlock(receipt.blockNumber);
        assert.ok(Number(block.timestamp) > agreement.deliveryDeadline);
        assert.strictEqual((await accord.getAgreement(id)).status.toString(), CANCELLED);
      }
    });

    it("rejects cancellation by the provider, arbiter or an unrelated account", async () => {
      const { id } = await create();
      for (const caller of [provider, arbiter, outsider]) {
        await expectRevert(methods.cancelAgreement(id).encodeABI(), caller, "OnlyClient()");
      }
    });

    it("keeps Cancelled terminal by rejecting both acceptance and repeated cancellation", async () => {
      const { id } = await create();
      await accord.cancelAgreement(id, { from: client });
      await expectRevert(methods.acceptAgreement(id, termsHash).encodeABI(), provider, "InvalidStatus()");
      await expectRevert(methods.cancelAgreement(id).encodeABI(), client, "InvalidStatus()");
      assert.strictEqual((await accord.getAgreement(id)).status.toString(), CANCELLED);
    });
  });

  describe("lookups and invariants", () => {
    it("rejects ID zero and an unused positive ID on every agreement lookup", async () => {
      await create();
      for (const id of ["0", "2"]) {
        await expectRevert(methods.getAgreement(id).encodeABI(), outsider, "AgreementNotFound()");
        await expectRevert(methods.acceptAgreement(id, termsHash).encodeABI(), provider, "AgreementNotFound()");
        await expectRevert(methods.cancelAgreement(id).encodeABI(), client, "AgreementNotFound()");
      }
    });

    it("supports public reads without changing state even when called in a transaction", async () => {
      assert.strictEqual((await accord.agreementCount({ from: outsider })).toString(), "0");
      const { id, agreement } = await create();
      assertAgreement(await accord.getAgreement(id, { from: outsider }), id, agreement, CREATED);
      assert.strictEqual((await accord.agreementCount({ from: outsider })).toString(), "1");
      await accord.getAgreement.sendTransaction(id, { from: outsider });
      await accord.agreementCount.sendTransaction({ from: outsider });
      assertAgreement(await accord.getAgreement(id, { from: outsider }), id, agreement, CREATED);
      assert.strictEqual((await accord.agreementCount({ from: outsider })).toString(), "1");
    });

    it("preserves unique sequential IDs, terms, role isolation and independent states across interleaved agreements", async () => {
      const scenarios = [
        { client, provider, arbiter, amount: "1", status: ACCEPTED },
        { client: provider, provider: arbiter, arbiter: client, amount: MAX_UINT256, status: CANCELLED },
        { client: arbiter, provider: client, arbiter: outsider, amount: "2", status: CREATED },
      ];
      const records = [];
      for (const [index, { status, ...terms }] of scenarios.entries()) {
        const record = await create({ ...terms, title: `Agreement ${index + 1}` });
        assert.strictEqual(record.id, String(index + 1));
        records.push({ ...record, status });
      }

      const [first, second] = records;
      await expectRevert(methods.cancelAgreement(second.id).encodeABI(), client, "OnlyClient()");
      await expectRevert(methods.acceptAgreement(second.id, termsHash).encodeABI(), provider, "OnlyProvider()");
      await accord.cancelAgreement(second.id, { from: second.agreement.client });
      await accord.acceptAgreement(first.id, termsHash, { from: first.agreement.provider });

      for (const { id, agreement, status } of records) {
        assertAgreement(await accord.getAgreement(id), id, agreement, status);
      }
      assert.strictEqual((await accord.agreementCount()).toString(), String(records.length));
    });

    it("rejects direct ETH transfers and ETH attached to acceptance or cancellation", async () => {
      const { id } = await create();
      await expectRevert("0x", outsider, null, "0x1");
      await expectRevert(methods.acceptAgreement(id, termsHash).encodeABI(), provider, null, "0x1");
      await expectRevert(methods.cancelAgreement(id).encodeABI(), client, null, "0x1");
      assert.strictEqual(await web3.eth.getBalance(accord.address), "0");
    });
  });
});
