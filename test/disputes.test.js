const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const solc = require("solc");

const Accord = artifacts.require("Accord");
const [CREATED, ACCEPTED, FUNDED, SUBMITTED, DISPUTED, COMPLETED, REFUNDED, CANCELLED, SPLIT] =
  Array.from({ length: 9 }, (_, index) => String(index));
const [AWARD_CLIENT, AWARD_PROVIDER] = [0, 1];
const DISPUTE_PERIOD = 72 * 60 * 60;
const TERMS = digest("Fictitious agreement terms for settlement verification");
const DELIVERABLE = digest("Fictitious deliverable for settlement verification");

function digest(text) {
  return `0x${createHash("sha256").update(text).digest("hex")}`;
}

function rpc(method, params = []) {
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

async function sendTransaction(transaction, timestamp) {
  const request = { gas: "0xb71b0", ...transaction };
  if (timestamp === undefined) {
    return rpc("eth_getTransactionReceipt", [await rpc("eth_sendTransaction", [request])]);
  }

  await rpc("miner_stop");
  try {
    await rpc("evm_setTime", [timestamp * 1000]);
    const hash = await rpc("eth_sendTransaction", [request]);
    await rpc("evm_mine", [timestamp]);
    const receipt = await rpc("eth_getTransactionReceipt", [hash]);
    assert.equal(Number((await web3.eth.getBlock(Number(receipt.blockNumber))).timestamp), timestamp);
    return receipt;
  } finally {
    await rpc("miner_start");
  }
}

let fixtures;
async function deployFixture(name, from, args, value = 0n) {
  if (!fixtures) {
    const content = readFileSync(path.join(__dirname, "fixtures/withdrawal-receivers.sol.fixture"), "utf8");
    const compilation = JSON.parse(solc.compile(JSON.stringify({
      language: "Solidity",
      sources: { "WithdrawalFixtures.sol": { content } },
      settings: { evmVersion: "shanghai", outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } } },
    })));
    assert.deepEqual((compilation.errors ?? []).filter(({ severity }) => severity === "error"), []);
    fixtures = compilation.contracts["WithdrawalFixtures.sol"];
  }
  const { abi, evm } = fixtures[name];
  const deployment = new web3.eth.Contract(abi).deploy({ data: `0x${evm.bytecode.object}`, arguments: args });
  const receipt = await sendTransaction({ from, data: deployment.encodeABI(), value: hex(value) });
  assert.equal(receipt.status, "0x1");
  return new web3.eth.Contract(abi, receipt.contractAddress);
}

function hex(amount) {
  return `0x${amount.toString(16)}`;
}

contract("Accord disputes and timeouts", ([client, provider, arbiter, outsider]) => {
  let accord;
  let methods;
  let transactions;

  beforeEach(async () => {
    accord = await Accord.new();
    methods = accord.contract.methods;
    transactions = 0;
  });

  function transaction(method, from, options = {}) {
    return { to: accord.address, from, data: method.encodeABI(), ...options };
  }

  async function write(method, from, { value = 0n, at, to = accord.address } = {}) {
    const receipt = await sendTransaction(transaction(method, from, { value: hex(value), to }), at);
    assert.equal(receipt.status, "0x1");
    transactions++;
    return receipt;
  }

  function event(receipt, name) {
    const abi = Accord.abi.find(entry => entry.type === "event" && entry.name === name);
    const signature = web3.eth.abi.encodeEventSignature(abi);
    const logs = receipt.logs.filter(log => log.address.toLowerCase() === accord.address.toLowerCase()
      && log.topics[0] === signature);
    assert.equal(logs.length, 1, `expected one ${name} event`);
    return web3.eth.abi.decodeLog(abi.inputs, logs[0].data, logs[0].topics.slice(1));
  }

  async function expectRevert(tx, signature, { mined = false, at } = {}) {
    let block = "latest";
    if (mined || at !== undefined) {
      const receipt = await sendTransaction(tx, at);
      assert.equal(receipt.status, "0x0", "transaction must fail in the EVM");
      block = receipt.blockNumber;
      transactions++;
    }
    const expected = signature ? web3.utils.keccak256(signature).slice(0, 10) : "0x";
    await assert.rejects(rpc("eth_call", [tx, block]), (error) => {
      assert.match(error.message, /^VM Exception while processing transaction: revert\b/);
      assert.equal(error.data, expected);
      return true;
    });
  }

  async function create(overrides = {}) {
    const timestamp = Number((await web3.eth.getBlock("latest")).timestamp);
    const a = {
      client, provider, arbiter, amount: 101n, deliveryDeadline: timestamp + 600,
      status: CREATED, deposited: 0n, locked: 0n, clientClaim: 0n, providerClaim: 0n,
      clientPaid: 0n, providerPaid: 0n, reviewDeadline: 0, disputeDeadline: 0,
      deliverableHash: `0x${"0".repeat(64)}`,
      ...overrides,
    };
    a.title = "Fictitious services agreement";
    const receipt = await write(methods.createAgreement(
      a.title, a.provider, a.arbiter, a.amount.toString(), TERMS, a.deliveryDeadline,
    ), a.client);
    a.id = event(receipt, "AgreementCreated").id;
    return a;
  }

  async function accept(a) {
    await write(methods.acceptAgreement(a.id, TERMS), a.provider);
    a.status = ACCEPTED;
  }

  async function fund(a) {
    await write(methods.fundAgreement(a.id), a.client, { value: a.amount });
    Object.assign(a, { status: FUNDED, deposited: a.amount, locked: a.amount });
  }

  async function submit(a, at) {
    const receipt = await write(methods.submitDeliverable(a.id, DELIVERABLE), a.provider, { at });
    const block = await web3.eth.getBlock(Number(receipt.blockNumber));
    Object.assign(a, {
      status: SUBMITTED, deliverableHash: DELIVERABLE, reviewDeadline: Number(block.timestamp) + 48 * 3600,
    });
  }

  async function dispute(a, at) {
    const receipt = await write(methods.raiseDispute(a.id), a.client, { at });
    a.disputeDeadline = Number((await web3.eth.getBlock(Number(receipt.blockNumber))).timestamp) + DISPUTE_PERIOD;
    a.status = DISPUTED;
    const raised = event(receipt, "DisputeRaised");
    assert.equal(raised.id, a.id);
    assert.equal(raised.disputeDeadline, String(a.disputeDeadline));
    return receipt;
  }

  async function setup(status, overrides) {
    const a = await create(overrides);
    await accept(a);
    await fund(a);
    if (status === SUBMITTED || status === DISPUTED) await submit(a);
    if (status === DISPUTED) await dispute(a);
    return a;
  }

  async function assertLedger(agreements, surplus = 0n) {
    const amounts = await Promise.all(agreements.map(async a => {
      const observers = [...new Set([a.arbiter, outsider])]
        .filter(address => ![a.client, a.provider].includes(address));
      const [record, escrow, clientFunds, providerFunds, ...otherFunds] = await Promise.all([
        accord.getAgreement(a.id), accord.getEscrow(a.id),
        accord.getRecipientBalance(a.id, a.client), accord.getRecipientBalance(a.id, a.provider),
        ...observers.map(address => accord.getRecipientBalance(a.id, address)),
      ]);
      for (const [field, expected] of Object.entries({
        id: a.id, title: a.title, client: a.client, provider: a.provider, arbiter: a.arbiter,
        amount: a.amount, termsHash: TERMS, deliveryDeadline: a.deliveryDeadline,
        deliverableHash: a.deliverableHash, reviewDeadline: a.reviewDeadline,
        disputeDeadline: a.disputeDeadline, status: a.status,
      })) assert.equal(record[field].toString(), expected.toString(), field);
      const [deposited, locked, clientClaim, providerClaim, clientPaid, providerPaid] = [
        escrow.deposited, escrow.locked, clientFunds.claimable, providerFunds.claimable,
        clientFunds.withdrawn, providerFunds.withdrawn,
      ].map(value => BigInt(value.toString()));
      assert.deepEqual(
        [deposited, locked, clientClaim, providerClaim, clientPaid, providerPaid],
        [a.deposited, a.locked, a.clientClaim, a.providerClaim, a.clientPaid, a.providerPaid],
      );
      for (const funds of otherFunds) {
        assert.equal(funds.claimable.toString(), "0");
        assert.equal(funds.withdrawn.toString(), "0");
      }
      assert.equal(deposited, locked + clientClaim + providerClaim + clientPaid + providerPaid);
      return locked + clientClaim + providerClaim;
    }));
    const liabilities = BigInt((await accord.totalOutstandingLiabilities()).toString());
    const balance = BigInt(await web3.eth.getBalance(accord.address));
    assert.equal(liabilities, amounts.reduce((sum, amount) => sum + amount, 0n));
    assert.ok(balance >= liabilities);
    assert.equal(balance - liabilities, surplus);
  }

  function settled(a, receipt, status, clientClaim, providerClaim) {
    const entry = event(receipt, "AgreementSettled");
    assert.deepEqual([entry.id, entry.status, entry.clientAmount, entry.providerAmount],
      [a.id, status, String(clientClaim), String(providerClaim)]);
    Object.assign(a, { status, locked: 0n, clientClaim, providerClaim });
  }

  function timeout(a, receipt, reason, status, clientClaim, providerClaim) {
    settled(a, receipt, status, clientClaim, providerClaim);
    const entry = event(receipt, "TimeoutSettled");
    assert.deepEqual([entry.id, entry.reason, entry.clientAmount, entry.providerAmount],
      [a.id, String(reason), String(clientClaim), String(providerClaim)]);
  }

  async function resolve(a, outcome, at) {
    const receipt = await write(methods.resolveDispute(a.id, outcome), a.arbiter, { at });
    const clientWins = outcome === AWARD_CLIENT;
    settled(a, receipt, clientWins ? REFUNDED : COMPLETED, clientWins ? a.amount : 0n, clientWins ? 0n : a.amount);
    const resolved = event(receipt, "DisputeResolved");
    assert.deepEqual([resolved.id, resolved.outcome], [a.id, String(outcome)]);
  }

  async function withdraw(a, role) {
    const receipt = await write(methods.withdraw(a.id), a[role]);
    const expected = a[`${role}Claim`];
    const paid = event(receipt, "FundsWithdrawn");
    assert.deepEqual([paid.id, paid.recipient.toLowerCase(), paid.amount],
      [a.id, a[role].toLowerCase(), String(expected)]);
    a[`${role}Paid`] += expected;
    a[`${role}Claim`] = 0n;
  }

  describe("dispute creation and competing transitions", () => {
    it("opens a dispute at the last review second and preserves the submitted record and escrow", async () => {
      const a = await setup(SUBMITTED);
      await dispute(a, a.reviewDeadline - 1);
      await expectRevert(transaction(methods.raiseDispute(a.id), a.client), "InvalidStatus()", { mined: true });
      await expectRevert(transaction(methods.approveDeliverable(a.id), a.client), "InvalidStatus()");
      await expectRevert(transaction(methods.claimReviewTimeout(a.id), outsider), "InvalidStatus()", { at: a.reviewDeadline });
      await assertLedger([a]);
    });

    it("rejects a non-client and ETH attached to an otherwise valid dispute", async () => {
      const a = await setup(SUBMITTED);
      for (const caller of [provider, arbiter, outsider]) {
        await expectRevert(transaction(methods.raiseDispute(a.id), caller), "OnlyClient()");
      }
      await expectRevert(transaction(methods.raiseDispute(a.id), client, { value: "0x1" }), null, { mined: true });
      await assertLedger([a]);
    });

    it("rejects a dispute before submission and after a successful approval", async () => {
      const a = await setup(FUNDED);
      await expectRevert(transaction(methods.raiseDispute(a.id), client), "InvalidStatus()");
      await submit(a);
      const receipt = await write(methods.approveDeliverable(a.id), client);
      settled(a, receipt, COMPLETED, 0n, a.amount);
      await expectRevert(transaction(methods.raiseDispute(a.id), client), "InvalidStatus()", { mined: true });
      await assertLedger([a]);
    });

    it("retains a delivery submitted in the last eligible second and blocks the later refund", async () => {
      const a = await setup(FUNDED);
      await submit(a, a.deliveryDeadline - 1);
      await expectRevert(transaction(methods.claimDeliveryRefund(a.id), outsider), "InvalidStatus()", { at: a.deliveryDeadline });
      await assertLedger([a]);
    });
  });

  describe("arbiter resolution", () => {
    for (const [outcome, role] of [[AWARD_CLIENT, "client"], [AWARD_PROVIDER, "provider"]]) {
      it(`awards the entire lock to the ${role} at the last dispute second`, async () => {
        const a = await setup(DISPUTED);
        await resolve(a, outcome, a.disputeDeadline - 1);
        await assertLedger([a]);
        await expectRevert(transaction(methods.resolveDispute(a.id, outcome), arbiter), "InvalidStatus()", { mined: true });
        await expectRevert(transaction(methods.settleExpiredDispute(a.id), outsider), "InvalidStatus()", { at: a.disputeDeadline });
        await expectRevert(transaction(methods.withdraw(a.id), arbiter), "NothingToWithdraw()");
        await withdraw(a, role);
        await assertLedger([a]);
      });
    }

    it("rejects an inactive dispute, unauthorized actors and out-of-range ABI outcomes", async () => {
      const a = await setup(SUBMITTED);
      await expectRevert(transaction(methods.resolveDispute(a.id, AWARD_CLIENT), arbiter), "InvalidStatus()");
      await dispute(a);
      for (const caller of [client, provider, outsider]) {
        await expectRevert(transaction(methods.resolveDispute(a.id, AWARD_CLIENT), caller), "OnlyArbiter()");
      }
      for (const invalid of [2, 255]) {
        await expectRevert(transaction(methods.resolveDispute(a.id, invalid), arbiter), null, { mined: true });
      }
      await expectRevert(transaction(methods.resolveDispute(a.id, AWARD_CLIENT), arbiter, { value: "0x1" }), null);
      await assertLedger([a]);
    });
  });

  const timeouts = [
    {
      name: "claimDeliveryRefund", reason: 0, initial: FUNDED, terminal: REFUNDED, deadline: "deliveryDeadline",
      competing: a => [[methods.submitDeliverable(a.id, DELIVERABLE), a.provider, "DeliveryDeadlineReached()"]],
      allocation: amount => [amount, 0n],
    },
    {
      name: "claimReviewTimeout", reason: 1, initial: SUBMITTED, terminal: COMPLETED, deadline: "reviewDeadline",
      competing: a => [
        [methods.approveDeliverable(a.id), a.client, "ReviewDeadlineReached()"],
        [methods.raiseDispute(a.id), a.client, "ReviewDeadlineReached()"],
      ],
      allocation: amount => [0n, amount],
    },
    {
      name: "settleExpiredDispute", reason: 2, initial: DISPUTED, terminal: SPLIT, deadline: "disputeDeadline",
      competing: a => [[methods.resolveDispute(a.id, AWARD_CLIENT), a.arbiter, "DisputeDeadlineReached()"]],
      allocation: amount => [amount / 2n, (amount + 1n) / 2n],
    },
  ];

  describe("permissionless timeouts", () => {
    for (const route of timeouts) {
      for (const delay of [0, 1]) {
        it(`executes ${route.name} ${delay === 0 ? "exactly at" : "after"} the deadline without rewarding the caller`, async () => {
          const a = await setup(route.initial, { amount: delay ? 100n : 101n });
          const deadline = a[route.deadline];
          const action = methods[route.name](a.id);
          await mineAt(deadline - 1);
          await expectRevert(transaction(action, outsider), "DeadlineNotReached()");
          for (const [competing, actor] of route.competing(a)) {
            assert.equal(await rpc("eth_call", [transaction(competing, actor), "latest"]), "0x");
          }
          for (const [competing, actor, error] of route.competing(a)) {
            await expectRevert(transaction(competing, actor), error, { at: deadline + delay });
          }
          await assertLedger([a]);
          const receipt = await write(action, outsider, { at: deadline + delay });
          timeout(a, receipt, route.reason, route.terminal, ...route.allocation(a.amount));
          await assertLedger([a]);
          await expectRevert(transaction(action, outsider), "InvalidStatus()", { mined: true });
          for (const [competing, actor] of route.competing(a)) {
            await expectRevert(transaction(competing, actor), "InvalidStatus()");
          }
          await expectRevert(transaction(methods.withdraw(a.id), outsider), "NothingToWithdraw()");
          await expectRevert(transaction(methods.withdraw(a.id), arbiter), "NothingToWithdraw()");
          const order = delay ? ["provider", "client"] : ["client", "provider"];
          for (const role of order) {
            if (a[`${role}Claim`] > 0n) await withdraw(a, role);
            await assertLedger([a]);
          }
        });
      }
    }

    it("settles a one-wei dispute with no client claim", async () => {
      const a = await setup(DISPUTED, { amount: 1n });
      const receipt = await write(methods.settleExpiredDispute(a.id), outsider, { at: a.disputeDeadline });
      timeout(a, receipt, 2, SPLIT, 0n, 1n);
      await assertLedger([a]);
      await expectRevert(transaction(methods.withdraw(a.id), client), "NothingToWithdraw()");
      await withdraw(a, "provider");
      await assertLedger([a]);
    });

    it("rejects wrong or terminal states across timeout entry points", async () => {
      const disputed = await setup(DISPUTED);
      const submitted = await setup(SUBMITTED);
      const cancelled = await create();
      await write(methods.cancelAgreement(cancelled.id), cancelled.client);
      cancelled.status = CANCELLED;
      for (const [a, rejected] of [
        [disputed, timeouts.slice(0, 2)],
        [submitted, [timeouts[0], timeouts[2]]],
        [cancelled, timeouts],
      ]) {
        for (const route of rejected) {
          await expectRevert(transaction(methods[route.name](a.id), outsider), "InvalidStatus()");
        }
      }
      await assertLedger([disputed, submitted, cancelled]);
    });

    it("rejects missing IDs on all dispute and timeout entry points", async () => {
      const a = await setup(FUNDED);
      for (const id of ["0", "2"]) {
        await expectRevert(transaction(methods.raiseDispute(id), client), "AgreementNotFound()");
        await expectRevert(transaction(methods.resolveDispute(id, AWARD_PROVIDER), arbiter), "AgreementNotFound()");
        for (const route of timeouts) {
          await expectRevert(transaction(methods[route.name](id), outsider), "AgreementNotFound()");
        }
      }
      await assertLedger([a]);
    });
  });

  describe("withdrawal isolation", () => {
    async function contractProvider(receiver) {
      const a = await create({ provider: receiver.options.address });
      await write(receiver.methods.accept(a.id, TERMS), outsider, { to: a.provider });
      a.status = ACCEPTED;
      await fund(a);
      const receipt = await write(receiver.methods.submit(a.id, DELIVERABLE), outsider, { to: a.provider });
      const block = await web3.eth.getBlock(Number(receipt.blockNumber));
      Object.assign(a, {
        status: SUBMITTED, deliverableHash: DELIVERABLE, reviewDeadline: Number(block.timestamp) + 48 * 3600,
      });
      await dispute(a);
      return a;
    }

    it("exposes consistent callback accounting and rolls back a nested timeout on rejection", async () => {
      const receiver = await deployFixture("TimeoutReceiver", outsider, [accord.address]);
      const award = await contractProvider(receiver);
      await resolve(award, AWARD_PROVIDER);
      const refund = await setup(FUNDED, { amount: 73n });
      await deployFixture("ForceSettlementSurplus", outsider, [accord.address], 11n);
      await mineAt(refund.deliveryDeadline);
      const take = reject => receiver.methods.takeAndRefund(award.id, refund.id, reject);
      await expectRevert(transaction(take(true), outsider, { to: award.provider }), "WithdrawalFailed()", { mined: true });
      await assertLedger([award, refund], 11n);
      assert.equal(await web3.eth.getBalance(award.provider), "0");
      const receipt = await write(take(false), outsider, { to: award.provider });
      assert.equal(await receiver.methods.observedLiabilities().call(), "73");
      assert.equal(await receiver.methods.observedBalance().call(), "84");
      assert.equal(await web3.eth.getBalance(award.provider), "101");
      Object.assign(award, { providerPaid: 101n, providerClaim: 0n });
      timeout(refund, receipt, 0, REFUNDED, 73n, 0n);
      await assertLedger([award, refund], 11n);
      await withdraw(refund, "client");
      await assertLedger([award, refund], 11n);
    });

    it("preserves a rejecting provider's split claim while the client withdraws and surplus stays unallocated", async () => {
      const receiver = await deployFixture("WithdrawalReceiver", outsider, [accord.address, true]);
      const a = await contractProvider(receiver);
      await deployFixture("ForceSettlementSurplus", outsider, [accord.address], 13n);
      await assertLedger([a], 13n);
      timeout(a, await write(methods.settleExpiredDispute(a.id), outsider, { at: a.disputeDeadline }), 2, SPLIT, 50n, 51n);
      await deployFixture("ForceSettlementSurplus", outsider, [accord.address], 19n);
      await assertLedger([a], 32n);
      await expectRevert(transaction(receiver.methods.take(a.id, 0), outsider, { to: a.provider }), "WithdrawalFailed()", { mined: true });
      await assertLedger([a], 32n);
      await withdraw(a, "client");
      await assertLedger([a], 32n);
    });

    it("guards a split payout callback when the same recipient also has an arbiter award", async () => {
      const receiver = await deployFixture("WithdrawalReceiver", outsider, [accord.address, false]);
      const split = await contractProvider(receiver);
      const award = await contractProvider(receiver);
      await resolve(award, AWARD_PROVIDER, award.disputeDeadline - 1);
      const latest = Number((await web3.eth.getBlock("latest")).timestamp);
      const receipt = await write(methods.settleExpiredDispute(split.id), outsider, {
        at: Math.max(split.disputeDeadline, latest + 1),
      });
      timeout(split, receipt, 2, SPLIT, 50n, 51n);
      await write(receiver.methods.take(split.id, award.id), outsider, { to: split.provider });
      assert.equal(await receiver.methods.callbackError().call(), web3.utils.keccak256("ReentrancyGuardReentrantCall()").slice(0, 10));
      Object.assign(split, { providerPaid: 51n, providerClaim: 0n });
      await assertLedger([split, award]);
      await write(receiver.methods.take(award.id, 0), outsider, { to: award.provider });
      Object.assign(award, { providerPaid: award.amount, providerClaim: 0n });
      await withdraw(split, "client");
      await assertLedger([split, award]);
    });
  });

  it("checks every wrong source state with eligible actors and valid arguments", async () => {
    const records = [];
    for (const status of [CREATED, ACCEPTED, FUNDED, SUBMITTED, DISPUTED, COMPLETED, REFUNDED, CANCELLED, SPLIT]) {
      const a = await create();
      records.push(a);
      if (status === CANCELLED) {
        await write(methods.cancelAgreement(a.id), client);
        a.status = CANCELLED;
      } else if (status !== CREATED) {
        await accept(a);
        if (status !== ACCEPTED) await fund(a);
        if ([SUBMITTED, DISPUTED, COMPLETED, REFUNDED, SPLIT].includes(status)) await submit(a);
        if (status === COMPLETED) settled(a, await write(methods.approveDeliverable(a.id), client), COMPLETED, 0n, a.amount);
        if ([DISPUTED, REFUNDED, SPLIT].includes(status)) await dispute(a);
        if (status === REFUNDED) await resolve(a, AWARD_CLIENT);
        if (status === SPLIT) timeout(a, await write(methods.settleExpiredDispute(a.id), outsider,
          { at: a.disputeDeadline }), 2, SPLIT, 50n, 51n);
      }
      assert.equal(a.status, status);
      const { id } = a;
      for (const [allowed, method, actor, value = 0n] of [
        [[CREATED], methods.acceptAgreement(id, TERMS), provider],
        [[CREATED, ACCEPTED], methods.cancelAgreement(id), client],
        [[ACCEPTED], methods.fundAgreement(id), client, a.amount],
        [[FUNDED], methods.submitDeliverable(id, DELIVERABLE), provider],
        [[SUBMITTED], methods.approveDeliverable(id), client],
        [[SUBMITTED], methods.raiseDispute(id), client],
        [[DISPUTED], methods.resolveDispute(id, AWARD_PROVIDER), arbiter],
        [[FUNDED], methods.claimDeliveryRefund(id), outsider],
        [[SUBMITTED], methods.claimReviewTimeout(id), outsider],
        [[DISPUTED], methods.settleExpiredDispute(id), outsider],
      ]) {
        if (!allowed.includes(status)) {
          await expectRevert(transaction(method, actor, { value: hex(value) }), "InvalidStatus()");
        }
      }
      const zero = await accord.getRecipientBalance(id, "0x" + "0".repeat(40));
      assert.deepEqual([String(zero.claimable), String(zero.withdrawn)], ["0", "0"]);
      await assertLedger(records);
    }
  });

  for (const seed of [1729, 65537]) {
    it(`reconciles shuffled awards, timeouts and rejected actions with seed ${seed}`, async () => {
      let state = seed;
      function pick(limit) {
        state = (state * 16807) % 2147483647;
        return state % limit;
      }
      const records = [];
      const pending = [];
      const payouts = [];
      let checkpoints = 0;
      let surplus = 0n;
      async function check() {
        await assertLedger(records, surplus);
        checkpoints++;
      }
      await check();
      const wallets = [client, provider, arbiter];
      for (const route of ["approval", "refund", "review", "client", "provider", "split"]) {
        const i = pick(3);
        const amount = (1n << 60n) + BigInt(pick(1000000));
        const a = await create({ client: wallets[i], provider: wallets[(i + 1) % 3],
          arbiter: wallets[(i + 2) % 3], amount });
        records.push(a);
        await check();
        const actions = [
          () => accept(a),
          () => expectRevert(transaction(methods.fundAgreement(a.id), a.client,
            { value: hex(amount + 1n) }), "InvalidFundingAmount()", { mined: true }),
          () => fund(a),
        ];
        if (route !== "refund") actions.push(() => submit(a));
        if (["client", "provider", "split"].includes(route)) actions.push(() => dispute(a));
        if (route === "approval") actions.push(async () => {
          settled(a, await write(methods.approveDeliverable(a.id), a.client), COMPLETED, 0n, amount);
        });
        if (route === "client" || route === "provider") {
          actions.push(() => resolve(a, route === "client" ? AWARD_CLIENT : AWARD_PROVIDER));
        }
        pending.push(actions);
        if (["refund", "client", "split"].includes(route)) payouts.push([a, "client"]);
        if (!["refund", "client"].includes(route)) payouts.push([a, "provider"]);
      }
      while (pending.length) {
        const i = pick(pending.length);
        await pending[i].shift()();
        if (!pending[i].length) pending.splice(i, 1);
        await check();
      }
      surplus = BigInt(pick(100) + 1);
      await deployFixture("ForceSettlementSurplus", outsider, [accord.address], surplus);
      await check();
      const [, refund, review, , , split] = records;
      await mineAt(split.disputeDeadline + 1);
      const expired = [[refund, timeouts[0]], [review, timeouts[1]], [split, timeouts[2]]];
      while (expired.length) {
        const [[a, route]] = expired.splice(pick(expired.length), 1);
        timeout(a, await write(methods[route.name](a.id), outsider), route.reason,
          route.terminal, ...route.allocation(a.amount));
        await check();
        await expectRevert(transaction(methods.cancelAgreement(a.id), a.client), "InvalidStatus()", { mined: true });
        await check();
      }
      while (payouts.length) {
        const [[a, role]] = payouts.splice(pick(payouts.length), 1);
        await withdraw(a, role);
        await check();
        await expectRevert(transaction(methods.withdraw(a.id), a[role]), "NothingToWithdraw()", { mined: true });
        await check();
      }
      assert.equal(transactions, 55);
      assert.equal(checkpoints, 57);
      assert.equal(BigInt(await web3.eth.getBalance(accord.address)), surplus);
    });
  }

  describe("generated lifecycle invariants", () => {
    const wallets = [client, provider, arbiter];
    for (const [rotation, amount] of [1n, 100n, 101n, (1n << 53n) + 1n].entries()) {
      it(`reconciles six interleaved settlement routes with a ${amount}-wei split`, async () => {
        const agreements = [];
        let checkpoints = 0;
        const checkpoint = async () => { await assertLedger(agreements); checkpoints++; };
        await checkpoint();
        for (let index = 0; index < 6; index++) {
          const start = (index + rotation) % wallets.length;
          const a = await create({
            client: wallets[start], provider: wallets[(start + 1) % 3], arbiter: wallets[(start + 2) % 3],
            amount: index === 5 ? amount : amount + BigInt(index + 1),
          });
          agreements.push(a);
          await checkpoint();
        }
        const [approval, refund, review, clientAward, providerAward, split] = agreements;
        for (const a of agreements) { await accept(a); await checkpoint(); }
        for (const a of agreements) { await fund(a); await checkpoint(); }
        for (const a of agreements.filter(a => a !== refund)) { await submit(a); await checkpoint(); }
        for (const a of [clientAward, providerAward, split]) { await dispute(a); await checkpoint(); }

        settled(approval, await write(methods.approveDeliverable(approval.id), approval.client), COMPLETED, 0n, approval.amount);
        await checkpoint();
        await resolve(clientAward, AWARD_CLIENT);
        await checkpoint();
        await resolve(providerAward, AWARD_PROVIDER);
        await checkpoint();
        for (const [a, route] of [[refund, timeouts[0]], [review, timeouts[1]], [split, timeouts[2]]]) {
          const receipt = await write(methods[route.name](a.id), outsider, { at: a[route.deadline] });
          timeout(a, receipt, route.reason, route.terminal, ...route.allocation(a.amount));
          await checkpoint();
        }

        await expectRevert(transaction(methods.settleExpiredDispute(split.id), outsider), "InvalidStatus()", { mined: true });
        await checkpoint();
        const order = rotation % 2 === 0 ? ["client", "provider"] : ["provider", "client"];
        for (const a of [...agreements].reverse()) {
          for (const role of order) {
            if (a[`${role}Claim`] === 0n) continue;
            await withdraw(a, role);
            await checkpoint();
          }
        }
        await expectRevert(transaction(methods.withdraw(split.id), split.provider), "NothingToWithdraw()", { mined: true });
        await checkpoint();
        assert.equal(transactions, amount === 1n ? 40 : 41);
        assert.equal(checkpoints, transactions + 1);
      });
    }
  });
});
