// Phase 3 smoke check: request -> pending -> activation -> rent -> completion,
// plus activation expiry and payment-default cancellation. This is not Phase 4.
import assert from "node:assert/strict";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

const SECONDS_PER_DAY = 24n * 60n * 60n;
const BILLING = 30n * SECONDS_PER_DAY;
const GRACE = 3n * SECONDS_PER_DAY;
const rent = ethers.parseEther("0.5");
const propertyHash = ethers.keccak256(ethers.toUtf8Bytes('{"nonce":"phase3-smoke"}'));

const factory = await ethers.getContractFactory("DecentraRent");
const iface = factory.interface;
const requiredFunctions = [
  "registerProperty",
  "createRentalRequest",
  "acceptRentalRequest",
  "rejectRentalRequest",
  "cancelRentalRequest",
  "getRentalRequestsByTenant",
  "getRentalRequestsByOwner",
  "isRequestStale",
  "activateAgreement",
  "payMonthlyRent",
  "completeAgreement",
  "cancelExpiredAgreement",
  "terminateForDefault",
  "getPaymentHistory",
  "withdraw",
];
const constructorTypes = iface.deploy.inputs.map((input) => input.type);
assert.deepEqual(constructorTypes, ["uint64", "uint64"], "constructor ABI must take billing and grace periods");
for (const name of requiredFunctions) {
  assert.ok(iface.hasFunction(name), `ABI must expose ${name}`);
}
for (const name of [
  "PropertyRegistered",
  "RentalRequestCreated",
  "RentalAgreementCreated",
  "RentalAgreementActivated",
  "RentPaid",
  "RentalAgreementCompleted",
  "RentalAgreementCancelled",
]) {
  assert.ok(iface.hasEvent(name), `ABI must expose ${name}`);
}

const [admin, owner, tenant, rival] = await ethers.getSigners();
const contract = await ethers.deployContract("DecentraRent", [BILLING, GRACE]);
assert.equal(await contract.BILLING_PERIOD(), BILLING);
assert.equal(await contract.GRACE_PERIOD(), GRACE);
console.log("Constructor and required ABI checked; deployed with 30-day billing and 3-day grace.");

async function registerProperty(title: string): Promise<bigint> {
  const tx = await contract.connect(owner).registerProperty({
    title,
    location: "Test City",
    monthlyRent: rent,
    metadataHash: propertyHash,
    metadataURI: "",
  });
  const receipt = await tx.wait();
  const event = receipt!.logs
    .map((log: any) => {
      try {
        return contract.interface.parseLog(log);
      } catch {
        return null;
      }
    })
    .find((parsed: any) => parsed?.name === "PropertyRegistered");
  assert.ok(event, "PropertyRegistered event is emitted");
  return event.args.propertyId as bigint;
}

async function requestAndAccept(propertyId: bigint, from: any, durationMonths: number) {
  const requestReceipt = await (
    await contract.connect(from).createRentalRequest(propertyId, durationMonths)
  ).wait();
  const requestEvent = requestReceipt!.logs
    .map((log: any) => {
      try {
        return contract.interface.parseLog(log);
      } catch {
        return null;
      }
    })
    .find((parsed: any) => parsed?.name === "RentalRequestCreated");
  assert.ok(requestEvent, "RentalRequestCreated event is emitted");
  const requestId = requestEvent.args.requestId as bigint;
  const acceptReceipt = await (await contract.connect(owner).acceptRentalRequest(requestId)).wait();
  const agreementEvent = acceptReceipt!.logs
    .map((log: any) => {
      try {
        return contract.interface.parseLog(log);
      } catch {
        return null;
      }
    })
    .find((parsed: any) => parsed?.name === "RentalAgreementCreated");
  assert.ok(agreementEvent, "RentalAgreementCreated event is emitted on acceptance");
  return { requestId, agreementId: agreementEvent.args.agreementId as bigint };
}

// Main path: competing requests, pending agreement, exact activation payment,
// scheduled monthly rent, owner credit, deposit refund, and completion.
const propertyId = await registerProperty("Smoke test flat");
await assert.rejects(
  contract.connect(owner).createRentalRequest.staticCall(propertyId, 1),
  "an owner cannot request their own property",
);

const tenantRequestTx = await contract.connect(tenant).createRentalRequest(propertyId, 2);
await tenantRequestTx.wait();
await assert.rejects(
  contract.connect(tenant).createRentalRequest.staticCall(propertyId, 2),
  "duplicate open requests are rejected",
);
const rivalRequestTx = await contract.connect(rival).createRentalRequest(propertyId, 1);
await rivalRequestTx.wait();
const requestsBeforeAccept = await contract.getRentalRequestsByOwner(owner.address);
assert.equal(requestsBeforeAccept.length, 2);
await assert.rejects(
  contract.connect(rival).acceptRentalRequest.staticCall(1n),
  "only the property owner may accept",
);

const requestId = 1n;
const acceptReceipt = await (await contract.connect(owner).acceptRentalRequest(requestId)).wait();
const agreementCreated = acceptReceipt!.logs
  .map((log: any) => {
    try {
      return contract.interface.parseLog(log);
    } catch {
      return null;
    }
  })
  .find((parsed: any) => parsed?.name === "RentalAgreementCreated");
assert.ok(agreementCreated);
const agreementId = agreementCreated.args.agreementId as bigint;
const pendingAgreement = await contract.getRentalAgreement(agreementId);
assert.equal(pendingAgreement.status, 0n, "agreement starts Pending");
assert.equal(pendingAgreement.tenant, tenant.address);
assert.equal(pendingAgreement.deposit, rent);
assert.equal(pendingAgreement.startDate, 0n, "dates are set at activation, not acceptance");
assert.equal(await contract.isRequestStale(2n), true, "competing request becomes stale");
const rivalRequest = await contract.getRentalRequest(2n);
assert.equal(rivalRequest.status, 2n, "competing open request reads as Rejected");
await assert.rejects(
  contract.connect(owner).acceptRentalRequest.staticCall(2n),
  "a competing stale request cannot be accepted",
);
const reservedProperty = await contract.getProperty(propertyId);
assert.equal(reservedProperty.isAvailable, false);
assert.equal(reservedProperty.activeAgreementId, agreementId);

await assert.rejects(
  contract.connect(tenant).activateAgreement(agreementId, { value: rent }),
  "activation requires exactly deposit plus first rent",
);
await assert.rejects(
  contract.connect(rival).activateAgreement(agreementId, { value: rent * 2n }),
  "only the accepted tenant can activate",
);
await (await contract.connect(tenant).activateAgreement(agreementId, { value: rent * 2n })).wait();

const activeAgreement = await contract.getRentalAgreement(agreementId);
assert.equal(activeAgreement.status, 1n, "agreement is Active after activation");
assert.equal(activeAgreement.paidPeriods, 1n, "activation pays period zero");
assert.equal(activeAgreement.endDate - activeAgreement.startDate, 2n * BILLING);
assert.equal(await contract.pendingWithdrawals(owner.address), rent);
assert.equal((await contract.getPaymentHistory(agreementId)).length, 1);

await networkHelpers.time.increase(Number(BILLING));
await (await contract.connect(tenant).payMonthlyRent(agreementId, { value: rent })).wait();
const paymentHistory = await contract.getPaymentHistory(agreementId);
assert.equal(paymentHistory.length, 2);
assert.equal(paymentHistory[0].periodIndex, 0n);
assert.equal(paymentHistory[1].periodIndex, 1n);
assert.equal(paymentHistory[1].late, false);
await assert.rejects(
  contract.connect(tenant).payMonthlyRent(agreementId, { value: rent }),
  "all required periods have now been paid",
);

await networkHelpers.time.increase(Number(BILLING));
await (await contract.connect(tenant).completeAgreement(agreementId)).wait();
const completedAgreement = await contract.getRentalAgreement(agreementId);
assert.equal(completedAgreement.status, 2n, "agreement is Completed");
assert.equal(completedAgreement.deposit, 0n);
assert.equal(await contract.pendingWithdrawals(owner.address), rent * 2n);
assert.equal(await contract.pendingWithdrawals(tenant.address), rent, "deposit is refundable to tenant");
assert.equal((await contract.getProperty(propertyId)).isAvailable, true);
await (await contract.connect(admin).pause()).wait();
await (await contract.connect(owner).withdraw()).wait();
await (await contract.connect(admin).unpause()).wait();
await (await contract.connect(tenant).withdraw()).wait();
assert.equal(await contract.pendingWithdrawals(owner.address), 0n);
assert.equal(await contract.pendingWithdrawals(tenant.address), 0n);
console.log("Accepted and activated request, paid scheduled rent, completed agreement, and withdrew credits.");

// An invalidated request must not leave a tenant blocked from requesting later.
const reopenedRequest = await contract.connect(rival).createRentalRequest(propertyId, 1);
await reopenedRequest.wait();
await (await contract.connect(rival).cancelRentalRequest(3n)).wait();

// Explicit owner rejection leaves the property available for future requests.
const rejectedPropertyId = await registerProperty("Rejected request smoke flat");
const rejectedRequestId = 4n;
await (await contract.connect(tenant).createRentalRequest(rejectedPropertyId, 1)).wait();
await (await contract.connect(owner).rejectRentalRequest(rejectedRequestId)).wait();
assert.equal((await contract.getRentalRequest(rejectedRequestId)).status, 2n);
assert.equal((await contract.getProperty(rejectedPropertyId)).isAvailable, true);

// A late payment remains valid when no owner default transaction has happened.
const latePropertyId = await registerProperty("Late payment smoke flat");
const lateFlow = await requestAndAccept(latePropertyId, tenant, 2);
await (await contract.connect(tenant).activateAgreement(lateFlow.agreementId, { value: rent * 2n })).wait();
await networkHelpers.time.increase(Number(BILLING + GRACE + 1n));
await (await contract.connect(tenant).payMonthlyRent(lateFlow.agreementId, { value: rent })).wait();
const lateHistory = await contract.getPaymentHistory(lateFlow.agreementId);
assert.equal(lateHistory.length, 2);
assert.equal(lateHistory[1].late, true, "payment after due date plus grace is recorded as late");
await networkHelpers.time.increase(Number(BILLING));
await (await contract.connect(owner).completeAgreement(lateFlow.agreementId)).wait();
assert.equal(await contract.pendingWithdrawals(owner.address), rent * 2n);
assert.equal(await contract.pendingWithdrawals(tenant.address), rent);
await (await contract.connect(owner).withdraw()).wait();
await (await contract.connect(tenant).withdraw()).wait();
console.log("Owner rejection leaves availability intact; late rent is accepted and flagged.");

// Non-activation: permissionless cancellation only after the three-day deadline.
const expiryPropertyId = await registerProperty("Expiry smoke flat");
const expiryFlow = await requestAndAccept(expiryPropertyId, rival, 1);
await networkHelpers.time.increase(Number(3n * SECONDS_PER_DAY + 1n));
await (await contract.connect(tenant).cancelExpiredAgreement(expiryFlow.agreementId)).wait();
const expiredAgreement = await contract.getRentalAgreement(expiryFlow.agreementId);
assert.equal(expiredAgreement.status, 3n);
assert.equal(expiredAgreement.cancelReason, 1n);
assert.equal((await contract.getProperty(expiryPropertyId)).isAvailable, true);
assert.equal(await contract.pendingWithdrawals(rival.address), 0n, "no uncollected deposit exists to refund");
console.log("Expired pending agreement was permissionlessly cancelled and property reopened.");

// Default: after the next rent due date plus the three-day grace period, owner
// can cancel, receive the deposit as a pull-payment credit, and reopen property.
const defaultPropertyId = await registerProperty("Default smoke flat");
const defaultFlow = await requestAndAccept(defaultPropertyId, tenant, 2);
await (await contract.connect(tenant).activateAgreement(defaultFlow.agreementId, { value: rent * 2n })).wait();
await networkHelpers.time.increase(Number(BILLING + GRACE + 1n));
await (await contract.connect(owner).terminateForDefault(defaultFlow.agreementId)).wait();
const defaultAgreement = await contract.getRentalAgreement(defaultFlow.agreementId);
assert.equal(defaultAgreement.status, 3n);
assert.equal(defaultAgreement.cancelReason, 2n);
assert.equal(defaultAgreement.deposit, 0n);
assert.equal(await contract.pendingWithdrawals(owner.address), rent * 2n, "first rent and forfeited deposit credited");
assert.equal((await contract.getProperty(defaultPropertyId)).isAvailable, true);
await (await contract.connect(owner).withdraw()).wait();
console.log("Payment default after grace period forfeited the deposit to owner credit and reopened property.");

// Constructor validation and minimal admin boundary.
await assert.rejects(
  ethers.deployContract("DecentraRent", [BILLING, GRACE - 1n]),
  "only the approved local timing values are accepted",
);

console.log("All Task 3.3–3.5 smoke assertions passed.");
