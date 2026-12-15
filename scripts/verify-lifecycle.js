const assert = require("node:assert/strict");
const { Buffer } = require("node:buffer");
const { createHash } = require("node:crypto");
const { readFileSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const { URL } = require("node:url");

const ROOT = path.join(__dirname, "..");
const BUILD = path.join(ROOT, "build/contracts/Accord.json");
const EVIDENCE = "build/contract-verification.json";
const ZERO_HASH = `0x${"0".repeat(64)}`;
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

const routes = [
  { name: "clientApproval", method: "approveDeliverable", actor: "client", status: "5", amount: 101n },
  {
    name: "missedDelivery", method: "claimDeliveryRefund", actor: "caller", status: "6", amount: 120n,
    timeout: "0", deadline: "deliveryDeadline", awardsClient: true,
  },
  {
    name: "expiredReview", method: "claimReviewTimeout", actor: "caller", status: "5", amount: 133n,
    timeout: "1", deadline: "reviewDeadline",
  },
  {
    name: "arbiterAwardsClient", method: "resolveDispute", actor: "arbiter", status: "6", amount: 147n,
    dispute: true, outcome: "0", awardsClient: true,
  },
  {
    name: "arbiterAwardsProvider", method: "resolveDispute", actor: "arbiter", status: "5", amount: 158n,
    dispute: true, outcome: "1",
  },
  {
    name: "expiredDispute", method: "settleExpiredDispute", actor: "caller", status: "8",
    amount: (1n << 53n) + 1n, dispute: true, timeout: "2", deadline: "disputeDeadline",
  },
];

function rpc(method, params = []) {
  return new Promise((resolve, reject) => {
    web3.currentProvider.send({ jsonrpc: "2.0", id: 1, method, params }, (error, response) => {
      if (error) return reject(error);
      if (response.error) return reject(response.error);
      resolve(response.result);
    });
  });
}

async function transact(to, method, from, { value = 0n, at } = {}) {
  const tx = { to, from, data: method.encodeABI(), gas: "0x7a120", value: `0x${value.toString(16)}` };
  if (at === undefined) return web3.eth.getTransactionReceipt(await rpc("eth_sendTransaction", [tx]));

  await rpc("miner_stop");
  try {
    await rpc("evm_setTime", [at * 1000]);
    const hash = await rpc("eth_sendTransaction", [tx]);
    await rpc("evm_mine", [at]);
    return await web3.eth.getTransactionReceipt(hash);
  } finally {
    await rpc("miner_start");
  }
}

function decodeEvent(contract, abi, receipt, name) {
  const event = abi.find(item => item.type === "event" && item.name === name);
  const signature = web3.eth.abi.encodeEventSignature(event);
  const logs = receipt.logs.filter(log => log.topics[0] === signature
    && log.address.toLowerCase() === contract.options.address.toLowerCase());
  assert.equal(logs.length, 1, name);
  const log = logs[0];
  return web3.eth.abi.decodeLog(event.inputs, log.data, log.topics.slice(1));
}

async function verifyRoute(contract, abi, route, wallets) {
  const { client, provider, arbiter, caller } = wallets;
  const title = `Fictitious Accord verification: ${route.name}`;
  const termsHash = `0x${sha256(`Terms for ${route.name}`)}`;
  const deliverableHash = `0x${sha256(`Deliverable for ${route.name}`)}`;
  const amount = route.amount.toString();
  const startingBlock = await web3.eth.getBlock("latest");
  const deliveryDeadline = Number(startingBlock.timestamp) + 600;
  const steps = [];
  let id;

  const expected = {
    status: "0", deliverableHash: ZERO_HASH, reviewDeadline: "0", disputeDeadline: "0",
    depositedWei: "0", lockedWei: "0", clientClaimWei: "0", providerClaimWei: "0",
    clientWithdrawnWei: "0", providerWithdrawnWei: "0",
  };

  async function step(name, args, actor, eventName, changes = {}, options = {}) {
    const receipt = await transact(contract.options.address, contract.methods[name](...args), actor, options);
    assert.equal(receipt.status, true, name);
    const block = await web3.eth.getBlock(receipt.blockNumber);
    const timestamp = Number(block.timestamp);
    if (options.at !== undefined) assert.equal(timestamp, options.at);
    const decoded = decodeEvent(contract, abi, receipt, eventName);
    id ??= decoded.id;
    assert.equal(decoded.id, id);
    Object.assign(expected, typeof changes === "function" ? changes(timestamp) : changes);

    const [a, escrow, clientFunds, providerFunds, liabilities, balance] = await Promise.all([
      contract.methods.getAgreement(id).call({}, receipt.blockNumber),
      contract.methods.getEscrow(id).call({}, receipt.blockNumber),
      contract.methods.getRecipientBalance(id, client).call({}, receipt.blockNumber),
      contract.methods.getRecipientBalance(id, provider).call({}, receipt.blockNumber),
      contract.methods.totalOutstandingLiabilities().call({}, receipt.blockNumber),
      web3.eth.getBalance(contract.options.address, receipt.blockNumber),
    ]);
    const observed = {
      status: a.status, deliverableHash: a.deliverableHash, reviewDeadline: a.reviewDeadline, disputeDeadline: a.disputeDeadline,
      depositedWei: escrow.deposited, lockedWei: escrow.locked, clientClaimWei: clientFunds.claimable,
      providerClaimWei: providerFunds.claimable, clientWithdrawnWei: clientFunds.withdrawn, providerWithdrawnWei: providerFunds.withdrawn,
    };
    assert.deepEqual(observed, expected, name);
    for (const [field, value] of Object.entries({
      id, title, client, provider, arbiter, amount, termsHash, deliveryDeadline: String(deliveryDeadline),
    })) assert.equal(a[field], value, field);
    for (const account of [arbiter, caller]) {
      const funds = await contract.methods.getRecipientBalance(id, account).call({}, receipt.blockNumber);
      assert.equal(funds.claimable, "0");
      assert.equal(funds.withdrawn, "0");
    }
    assert.equal(BigInt(liabilities), BigInt(escrow.locked) + BigInt(clientFunds.claimable) + BigInt(providerFunds.claimable));
    assert.equal(BigInt(escrow.deposited), BigInt(liabilities) + BigInt(clientFunds.withdrawn) + BigInt(providerFunds.withdrawn));
    assert.equal(balance, liabilities);
    const record = {
      method: name, event: eventName, gasUsed: Number(receipt.gasUsed), transactionHash: receipt.transactionHash,
      blockNumber: receipt.blockNumber, blockTimestamp: timestamp, ...observed,
      liabilitiesWei: liabilities, contractBalanceWei: balance,
    };
    steps.push(record);
    return { receipt, decoded, record };
  }

  await step("createAgreement", [title, provider, arbiter, amount, termsHash, deliveryDeadline], client, "AgreementCreated");
  await step("acceptAgreement", [id, termsHash], provider, "AgreementAccepted", { status: "1" });
  await step("fundAgreement", [id], client, "AgreementFunded", {
    status: "2", depositedWei: amount, lockedWei: amount,
  }, { value: route.amount });

  if (route.timeout !== "0") {
    await step("submitDeliverable", [id, deliverableHash], provider, "DeliverableSubmitted", timestamp => ({
      status: "3", deliverableHash, reviewDeadline: String(timestamp + 48 * 3600),
    }));
  }
  if (route.dispute) {
    const { decoded } = await step("raiseDispute", [id], client, "DisputeRaised", timestamp => ({
      status: "4", disputeDeadline: String(timestamp + 72 * 3600),
    }));
    assert.equal(decoded.disputeDeadline, expected.disputeDeadline);
  }

  const clientAllocation = route.awardsClient ? route.amount : route.timeout === "2" ? route.amount / 2n : 0n;
  const providerAllocation = route.amount - clientAllocation;
  const args = route.outcome === undefined ? [id] : [id, route.outcome];
  const at = route.deadline ? Number(route.deadline === "deliveryDeadline" ? deliveryDeadline : expected[route.deadline]) : undefined;
  const settlement = await step(route.method, args, wallets[route.actor], "AgreementSettled", {
    status: route.status, lockedWei: "0", clientClaimWei: String(clientAllocation), providerClaimWei: String(providerAllocation),
  }, { at });
  assert.equal(settlement.decoded.status, route.status);
  assert.equal(settlement.decoded.clientAmount, String(clientAllocation));
  assert.equal(settlement.decoded.providerAmount, String(providerAllocation));
  if (route.outcome !== undefined) {
    const resolved = decodeEvent(contract, abi, settlement.receipt, "DisputeResolved");
    assert.equal(resolved.id, id);
    assert.equal(resolved.outcome, route.outcome);
    settlement.record.disputeOutcome = resolved.outcome;
  }
  if (route.timeout !== undefined) {
    const timedOut = decodeEvent(contract, abi, settlement.receipt, "TimeoutSettled");
    assert.deepEqual([timedOut.id, timedOut.reason, timedOut.clientAmount, timedOut.providerAmount],
      [id, route.timeout, String(clientAllocation), String(providerAllocation)]);
    settlement.record.timeoutReason = timedOut.reason;
  }

  for (const [role, allocation] of [["client", clientAllocation], ["provider", providerAllocation]]) {
    if (allocation === 0n) continue;
    const recipient = wallets[role];
    const before = BigInt(await web3.eth.getBalance(recipient));
    const { receipt, decoded, record } = await step("withdraw", [id], recipient, "FundsWithdrawn", {
      [`${role}ClaimWei`]: "0", [`${role}WithdrawnWei`]: String(allocation),
    });
    const gasPrice = receipt.effectiveGasPrice ?? (await web3.eth.getTransaction(receipt.transactionHash)).gasPrice;
    const gasCost = BigInt(gasPrice) * BigInt(receipt.gasUsed);
    assert.equal(BigInt(await web3.eth.getBalance(recipient)) - before + gasCost, allocation);
    assert.equal(decoded.recipient, recipient);
    assert.equal(decoded.amount, String(allocation));
    record.recipientRole = role;
    record.gasAdjustedPayoutWei = String(allocation);
  }
  const final = steps.at(-1);
  assert.equal(final.liabilitiesWei, "0");
  assert.equal(final.contractBalanceWei, "0");
  return { route: route.name, agreementId: id, termsHash, deliveryDeadline, steps };
}

async function verify() {
  const rpcUrl = new URL(web3.currentProvider.host);
  assert.equal(rpcUrl.protocol, "http:");
  assert.equal(rpcUrl.hostname, "127.0.0.1", "use only the local test chain");
  const [clientVersion, chainId, networkId, wallets] = await Promise.all([
    web3.eth.getNodeInfo(), web3.eth.getChainId(), web3.eth.net.getId(), web3.eth.getAccounts(),
  ]);
  assert.match(clientVersion, /^Ganache\/v7\.9\.2\//);
  assert.equal(chainId, 1337);
  assert.equal(networkId, 1337);

  const artifact = JSON.parse(readFileSync(BUILD, "utf8"));
  const { address, transactionHash } = artifact.networks[networkId];
  const [receipt, creation, runtime] = await Promise.all([
    web3.eth.getTransactionReceipt(transactionHash), web3.eth.getTransaction(transactionHash), web3.eth.getCode(address),
  ]);
  assert.equal(receipt.status, true);
  assert.equal(receipt.contractAddress.toLowerCase(), address.toLowerCase());
  assert.deepEqual([creation.to, creation.value, creation.input], [null, "0", artifact.bytecode]);
  assert.notEqual(runtime, "0x");
  assert.equal(runtime, artifact.deployedBytecode);
  const evmTarget = JSON.parse(artifact.metadata).settings.evmVersion;
  assert.equal(evmTarget, "shanghai");

  const contract = new web3.eth.Contract(artifact.abi, address);
  assert.equal(await contract.methods.agreementCount().call(), "0", "deploy a fresh instance");
  assert.equal(await contract.methods.totalOutstandingLiabilities().call(), "0");
  assert.equal(await web3.eth.getBalance(address), "0");
  const verified = [];
  for (const [index, route] of routes.entries()) {
    const client = wallets[index % 3];
    const provider = wallets[(index + 1) % 3];
    const arbiter = wallets[(index + 2) % 3];
    verified.push(await verifyRoute(contract, artifact.abi, route, { client, provider, arbiter, caller: wallets[3] }));
  }

  assert.equal(await contract.methods.agreementCount().call(), "6");
  assert.equal(verified.flatMap(route => route.steps).filter(step => step.method === "withdraw").length, 7);
  const runtimeBytes = Buffer.from(runtime.slice(2), "hex");
  assert.ok(runtimeBytes.length <= 24576, "EIP-170 runtime limit");
  const evidence = {
    scope: "Six Accord settlement routes on local Ganache with fictitious data and test ETH",
    rpcUrl: rpcUrl.origin, clientVersion, chainId, networkId, address, transactionHash,
    compiler: artifact.compiler.version, evmTarget,
    receipt: { status: "success", blockNumber: receipt.blockNumber, blockHash: receipt.blockHash, gasUsed: Number(receipt.gasUsed) },
    bytecode: {
      creationInputMatchesCompiledBytecode: true, runtimeMatchesCompiledDeployedBytecode: true,
      runtimeBytes: runtimeBytes.length, runtimeSha256: sha256(runtimeBytes),
    },
    routes: verified,
  };
  const output = path.join(ROOT, EVIDENCE);
  writeFileSync(output, JSON.stringify(evidence, null, 2) + "\n");
  console.log(`Verified ${verified.length} routes and wrote ${EVIDENCE}`);
}

module.exports = callback => verify().then(() => callback(), callback);
