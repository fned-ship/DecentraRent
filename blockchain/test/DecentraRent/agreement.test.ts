import { expect } from "chai";
import { network } from "hardhat";
import {
  activateAgreement,
  BILLING_PERIOD,
  createPendingAgreement,
  deployFixture,
  parseEvent,
  RENT,
  setNextTimestamp,
} from "../helpers/fixtures.js";

const { ethers, networkHelpers } = await network.create();

describe("DecentraRent agreement lifecycle", function () {
  let fixture: Awaited<ReturnType<typeof deployFixture>>;
  beforeEach(async function () {
    fixture = await deployFixture(ethers);
  });

  it("activates just before the deadline and derives the term from activation time", async function () {
    const { contract, owner, tenant } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant, 3);
    const start = flow.agreement.activationDeadline - 1n;
    await setNextTimestamp(networkHelpers, start);
    const receipt = await (await activateAgreement(contract, tenant, flow.agreementId)).wait();
    const activated = parseEvent(contract, receipt, "RentalAgreementActivated");
    const agreement = await contract.getRentalAgreement(flow.agreementId);
    expect(agreement.status).to.equal(1n);
    expect(agreement.startDate).to.equal(start);
    expect(agreement.endDate).to.equal(start + 3n * BILLING_PERIOD);
    expect(activated.args.startDate).to.equal(start);
    expect(activated.args.endDate).to.equal(start + 3n * BILLING_PERIOD);
    expect((await contract.getProperty(flow.propertyId)).isAvailable).to.equal(false);
  });

  it("allows activation exactly at the inclusive activation deadline", async function () {
    const { contract, owner, tenant } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant);
    await setNextTimestamp(networkHelpers, flow.agreement.activationDeadline);
    await activateAgreement(contract, tenant, flow.agreementId);
    expect((await contract.getRentalAgreement(flow.agreementId)).startDate)
      .to.equal(flow.agreement.activationDeadline);
  });

  it("rejects activation after the deadline and permits anyone to cancel the expired reservation", async function () {
    const { contract, owner, tenant, unrelated } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant);
    const afterDeadline = flow.agreement.activationDeadline + 1n;
    await setNextTimestamp(networkHelpers, afterDeadline);
    await expect(activateAgreement(contract, tenant, flow.agreementId))
      .to.be.revertedWithCustomError(contract, "ActivationDeadlinePassed");
    await expect(contract.connect(unrelated).cancelExpiredAgreement(flow.agreementId))
      .to.emit(contract, "RentalAgreementCancelled")
      .withArgs(flow.agreementId, flow.propertyId, 1n);
    const agreement = await contract.getRentalAgreement(flow.agreementId);
    expect(agreement.status).to.equal(3n);
    expect(agreement.cancelReason).to.equal(1n);
    expect((await contract.getProperty(flow.propertyId)).isAvailable).to.equal(true);
    await expect(activateAgreement(contract, tenant, flow.agreementId))
      .to.be.revertedWithCustomError(contract, "AgreementNotPending");
  });

  it("rejects expiry cancellation at the deadline itself", async function () {
    const { contract, owner, tenant, unrelated } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant);
    await setNextTimestamp(networkHelpers, flow.agreement.activationDeadline);
    await expect(contract.connect(unrelated).cancelExpiredAgreement(flow.agreementId))
      .to.be.revertedWithCustomError(contract, "ActivationDeadlineNotReached");
  });

  it("allows the owner to cancel a pending agreement and rejects other callers", async function () {
    const { contract, owner, tenant, unrelated } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant);
    await expect(contract.connect(unrelated).cancelPendingAgreement(flow.agreementId))
      .to.be.revertedWithCustomError(contract, "NotPropertyOwner");
    await expect(contract.connect(owner).cancelPendingAgreement(flow.agreementId))
      .to.emit(contract, "RentalAgreementCancelled")
      .withArgs(flow.agreementId, flow.propertyId, 3n);
    expect((await contract.getRentalAgreement(flow.agreementId)).status).to.equal(3n);
    expect((await contract.getProperty(flow.propertyId)).isAvailable).to.equal(true);
    expect(await contract.pendingWithdrawals(tenant.address)).to.equal(0n);
  });

  it("allows either participant to complete exactly at term end after all periods are paid", async function () {
    const { contract, owner, tenant, unrelated } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant, 2);
    await activateAgreement(contract, tenant, flow.agreementId);
    await contract.connect(tenant).payMonthlyRent(flow.agreementId, { value: RENT });
    const agreement = await contract.getRentalAgreement(flow.agreementId);

    await setNextTimestamp(networkHelpers, agreement.endDate - 1n);
    await expect(contract.connect(tenant).completeAgreement(flow.agreementId))
      .to.be.revertedWithCustomError(contract, "AgreementTermNotComplete");
    await expect(contract.connect(unrelated).completeAgreement(flow.agreementId))
      .to.be.revertedWithCustomError(contract, "NotAgreementParticipant");

    await setNextTimestamp(networkHelpers, agreement.endDate);
    await expect(contract.connect(owner).completeAgreement(flow.agreementId))
      .to.emit(contract, "RentalAgreementCompleted")
      .withArgs(flow.agreementId, flow.propertyId);
    const completed = await contract.getRentalAgreement(flow.agreementId);
    expect(completed.status).to.equal(2n);
    expect(completed.deposit).to.equal(0n);
    expect(await contract.pendingWithdrawals(tenant.address)).to.equal(RENT);
    const property = await contract.getProperty(flow.propertyId);
    expect(property.isAvailable).to.equal(true);
    expect(property.activeAgreementId).to.equal(0n);
  });

  it("allows completion after the end date as well as at the boundary", async function () {
    const { contract, owner, tenant } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant, 1);
    await activateAgreement(contract, tenant, flow.agreementId);
    const agreement = await contract.getRentalAgreement(flow.agreementId);
    await setNextTimestamp(networkHelpers, agreement.endDate + 1n);
    await contract.connect(tenant).completeAgreement(flow.agreementId);
    expect((await contract.getRentalAgreement(flow.agreementId)).status).to.equal(2n);
  });

  it("rejects completion until every rent period is paid", async function () {
    const { contract, owner, tenant } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant, 2);
    await activateAgreement(contract, tenant, flow.agreementId);
    const agreement = await contract.getRentalAgreement(flow.agreementId);
    await setNextTimestamp(networkHelpers, agreement.endDate);
    await expect(contract.connect(tenant).completeAgreement(flow.agreementId))
      .to.be.revertedWithCustomError(contract, "UnpaidRentPeriods");
  });

  it("does not allow a property to have a second pending or active agreement", async function () {
    const { contract, owner, tenant, otherTenant } = fixture;
    const first = await createPendingAgreement(ethers, contract, owner, tenant);
    await expect(contract.connect(otherTenant).createRentalRequest(first.propertyId, 1))
      .to.be.revertedWithCustomError(contract, "PropertyUnavailable");
    await activateAgreement(contract, tenant, first.agreementId);
    expect((await contract.getProperty(first.propertyId)).activeAgreementId).to.equal(first.agreementId);
  });
});
