import { expect } from "chai";
import { network } from "hardhat";
import {
  activateAgreement,
  BILLING_PERIOD,
  createPendingAgreement,
  deployFixture,
  GRACE_PERIOD,
  parseEvent,
  RENT,
  setNextTimestamp,
} from "../helpers/fixtures.js";

const { ethers, networkHelpers } = await network.create();

describe("DecentraRent payments", function () {
  let fixture: Awaited<ReturnType<typeof deployFixture>>;
  beforeEach(async function () {
    fixture = await deployFixture(ethers);
  });

  it("requires exact deposit plus first rent and credits period zero to owner", async function () {
    const { contract, owner, tenant, unrelated } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant);
    await expect(contract.connect(tenant).activateAgreement(flow.agreementId, { value: RENT * 2n - 1n }))
      .to.be.revertedWithCustomError(contract, "IncorrectPayment");
    await expect(contract.connect(tenant).activateAgreement(flow.agreementId, { value: RENT * 2n + 1n }))
      .to.be.revertedWithCustomError(contract, "IncorrectPayment");
    await expect(contract.connect(unrelated).activateAgreement(flow.agreementId, { value: RENT * 2n }))
      .to.be.revertedWithCustomError(contract, "NotAgreementTenant");

    const receipt = await (await activateAgreement(contract, tenant, flow.agreementId)).wait();
    expect(parseEvent(contract, receipt, "RentPaid").args.periodIndex).to.equal(0n);
    expect(parseEvent(contract, receipt, "RentPaid").args.amount).to.equal(RENT);
    expect((await contract.getRentalAgreement(flow.agreementId)).paidPeriods).to.equal(1n);
    expect(await contract.pendingWithdrawals(owner.address)).to.equal(RENT);
    expect(await ethers.provider.getBalance(contract.target)).to.equal(RENT * 2n);
  });

  it("rejects rent payments for pending agreements, wrong tenants, and wrong amounts", async function () {
    const { contract, owner, tenant, unrelated } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant, 2);
    await expect(contract.connect(tenant).payMonthlyRent(flow.agreementId, { value: RENT }))
      .to.be.revertedWithCustomError(contract, "AgreementNotActive");
    await activateAgreement(contract, tenant, flow.agreementId);
    await expect(contract.connect(unrelated).payMonthlyRent(flow.agreementId, { value: RENT }))
      .to.be.revertedWithCustomError(contract, "NotAgreementTenant");
    await expect(contract.connect(tenant).payMonthlyRent(flow.agreementId, { value: RENT - 1n }))
      .to.be.revertedWithCustomError(contract, "IncorrectPayment");
    await expect(contract.connect(tenant).payMonthlyRent(flow.agreementId, { value: RENT + 1n }))
      .to.be.revertedWithCustomError(contract, "IncorrectPayment");
  });

  it("accepts the next payment at its due date and records it once", async function () {
    const { contract, owner, tenant } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant, 2);
    await activateAgreement(contract, tenant, flow.agreementId);
    const agreement = await contract.getRentalAgreement(flow.agreementId);
    const dueDate = agreement.startDate + BILLING_PERIOD;
    await setNextTimestamp(networkHelpers, dueDate);
    const receipt = await (await contract.connect(tenant).payMonthlyRent(flow.agreementId, { value: RENT })).wait();
    const event = parseEvent(contract, receipt, "RentPaid");
    expect(event.args.periodIndex).to.equal(1n);
    expect(event.args.timestamp).to.equal(dueDate);
    expect(event.args.late).to.equal(false);
    expect(await contract.pendingWithdrawals(owner.address)).to.equal(RENT * 2n);
    expect(await contract.getPaymentHistory(flow.agreementId)).to.have.length(2);
    await expect(contract.connect(tenant).payMonthlyRent(flow.agreementId, { value: RENT }))
      .to.be.revertedWithCustomError(contract, "NoRentPeriodDue");
  });

  it("allows one period ahead but prevents paying two periods ahead", async function () {
    const { contract, owner, tenant } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant, 3);
    await activateAgreement(contract, tenant, flow.agreementId);
    const agreement = await contract.getRentalAgreement(flow.agreementId);
    await contract.connect(tenant).payMonthlyRent(flow.agreementId, { value: RENT });
    await setNextTimestamp(networkHelpers, agreement.startDate + BILLING_PERIOD - 1n);
    await expect(contract.connect(tenant).payMonthlyRent(flow.agreementId, { value: RENT }))
      .to.be.revertedWithCustomError(contract, "RentPaymentTooEarly");
    await setNextTimestamp(networkHelpers, agreement.startDate + BILLING_PERIOD);
    await contract.connect(tenant).payMonthlyRent(flow.agreementId, { value: RENT });
    expect((await contract.getRentalAgreement(flow.agreementId)).paidPeriods).to.equal(3n);
  });

  it("accepts rent at the grace boundary without marking it late and flags later payments", async function () {
    const { contract, owner, tenant } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant, 3);
    await activateAgreement(contract, tenant, flow.agreementId);
    const agreement = await contract.getRentalAgreement(flow.agreementId);

    // Period 1 is paid at the exact end of its grace window.
    const periodOneGraceEnd = agreement.startDate + BILLING_PERIOD + GRACE_PERIOD;
    await setNextTimestamp(networkHelpers, periodOneGraceEnd);
    const onBoundary = await (await contract.connect(tenant).payMonthlyRent(flow.agreementId, { value: RENT })).wait();
    expect(parseEvent(contract, onBoundary, "RentPaid").args.late).to.equal(false);

    // Period 2 becomes late only strictly after dueDate + gracePeriod.
    const periodTwoLate = agreement.startDate + 2n * BILLING_PERIOD + GRACE_PERIOD + 1n;
    await setNextTimestamp(networkHelpers, periodTwoLate);
    const afterGrace = await (await contract.connect(tenant).payMonthlyRent(flow.agreementId, { value: RENT })).wait();
    expect(parseEvent(contract, afterGrace, "RentPaid").args.periodIndex).to.equal(2n);
    expect(parseEvent(contract, afterGrace, "RentPaid").args.late).to.equal(true);
    expect((await contract.getPaymentHistory(flow.agreementId)).map((p: any) => p.periodIndex))
      .to.deep.equal([0n, 1n, 2n]);
  });

  it("accepts a payment during the grace window without marking it late", async function () {
    const { contract, owner, tenant } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant, 2);
    await activateAgreement(contract, tenant, flow.agreementId);
    const agreement = await contract.getRentalAgreement(flow.agreementId);
    const duringGrace = agreement.startDate + BILLING_PERIOD + 24n * 60n * 60n;
    await setNextTimestamp(networkHelpers, duringGrace);
    const receipt = await (
      await contract.connect(tenant).payMonthlyRent(flow.agreementId, { value: RENT })
    ).wait();
    const event = parseEvent(contract, receipt, "RentPaid");
    expect(event.args.late).to.equal(false);
    expect(event.args.timestamp).to.equal(duringGrace);
  });

  it("allows only the owner to terminate after the strict grace boundary and credits the deposit", async function () {
    const { contract, owner, tenant, unrelated } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant, 2);
    await activateAgreement(contract, tenant, flow.agreementId);
    const agreement = await contract.getRentalAgreement(flow.agreementId);
    const defaultAt = agreement.startDate + BILLING_PERIOD + GRACE_PERIOD;

    await setNextTimestamp(networkHelpers, defaultAt);
    await expect(contract.connect(unrelated).terminateForDefault(flow.agreementId))
      .to.be.revertedWithCustomError(contract, "NotPropertyOwner");
    await expect(contract.connect(owner).terminateForDefault(flow.agreementId))
      .to.be.revertedWithCustomError(contract, "NoDefaultToTerminate");

    await setNextTimestamp(networkHelpers, defaultAt + 1n);
    await expect(contract.connect(owner).terminateForDefault(flow.agreementId))
      .to.emit(contract, "RentalAgreementCancelled")
      .withArgs(flow.agreementId, flow.propertyId, 2n);
    const cancelled = await contract.getRentalAgreement(flow.agreementId);
    expect(cancelled.status).to.equal(3n);
    expect(cancelled.deposit).to.equal(0n);
    expect(await contract.pendingWithdrawals(owner.address)).to.equal(RENT * 2n);
    expect((await contract.getProperty(flow.propertyId)).isAvailable).to.equal(true);
    await expect(contract.connect(tenant).payMonthlyRent(flow.agreementId, { value: RENT }))
      .to.be.revertedWithCustomError(contract, "AgreementNotActive");
  });

  it("keeps failed withdrawals credited and allows retry by the beneficiary", async function () {
    const { contract, owner, tenant } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant);
    await activateAgreement(contract, tenant, flow.agreementId);
    await expect(contract.connect(tenant).withdraw())
      .to.be.revertedWithCustomError(contract, "NoWithdrawableBalance");
    await contract.connect(owner).withdraw();
    expect(await contract.pendingWithdrawals(owner.address)).to.equal(0n);
  });

  it("rejects direct ETH transfers and rent payments after completion", async function () {
    const { contract, owner, tenant } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant, 1);
    await expect(tenant.sendTransaction({ to: contract.target, value: 1n })).to.revert(ethers);
    await activateAgreement(contract, tenant, flow.agreementId);
    const agreement = await contract.getRentalAgreement(flow.agreementId);
    await networkHelpers.time.increaseTo(Number(agreement.endDate));
    await contract.connect(owner).completeAgreement(flow.agreementId);
    await expect(contract.connect(tenant).payMonthlyRent(flow.agreementId, { value: RENT }))
      .to.be.revertedWithCustomError(contract, "AgreementNotActive");
  });
});
