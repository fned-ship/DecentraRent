import { expect } from "chai";
import { network } from "hardhat";
import {
  activateAgreement,
  BILLING_PERIOD,
  createRequest,
  deployFixture,
  registerProperty,
  RENT,
} from "../helpers/fixtures.js";

const { ethers, networkHelpers } = await network.create();

describe("DecentraRent lifecycle invariants", function () {
  it("preserves single-agreement, terminal-state, availability, and solvency invariants across repeated lifecycles", async function () {
    const { contract, owner } = await deployFixture(ethers);
    const signers = await ethers.getSigners();
    const tenants = signers.slice(2, 5);
    const competitors = signers.slice(5, 8);
    const participants = [owner, ...tenants];
    const completedAgreementIds: bigint[] = [];

    for (let index = 0; index < tenants.length; index++) {
      const { propertyId } = await registerProperty(contract, owner, { title: `Invariant ${index}` });
      const selected = await createRequest(contract, tenants[index], propertyId, 1);
      const competing = await createRequest(contract, competitors[index], propertyId, 1);
      const acceptedReceipt = await (
        await contract.connect(owner).acceptRentalRequest(selected.requestId)
      ).wait();
      const acceptedEvent = acceptedReceipt.logs
        .map((log: any) => {
          try {
            return contract.interface.parseLog(log);
          } catch {
            return null;
          }
        })
        .find((event: any) => event?.name === "RentalRequestAccepted");
      const agreementId = acceptedEvent.args.agreementId as bigint;
      completedAgreementIds.push(agreementId);

      const property = await contract.getProperty(propertyId);
      expect(property.isAvailable).to.equal(false);
      expect(property.activeAgreementId).to.equal(agreementId);
      expect(await contract.getRentalAgreementByRequest(selected.requestId).then((a: any) => a.status)).to.equal(0n);
      expect(await contract.isRequestStale(competing.requestId)).to.equal(true);
      expect((await contract.getRentalRequest(competing.requestId)).status).to.equal(2n);
      const requests = await contract.getRentalRequestsByOwner(owner.address);
      const propertyRequests = requests.filter((request: any) => request.propertyId === propertyId);
      expect(propertyRequests.filter((request: any) => request.status === 1n)).to.have.length(1);

      await activateAgreement(contract, tenants[index], agreementId);
      const active = await contract.getRentalAgreement(agreementId);
      expect(active.status).to.equal(1n);
      expect(active.paidPeriods).to.equal(1n);
      await networkHelpers.time.increase(Number(BILLING_PERIOD));
      await contract.connect(tenants[index]).completeAgreement(agreementId);

      const completed = await contract.getRentalAgreement(agreementId);
      expect(completed.status).to.equal(2n);
      expect(completed.cancelReason).to.equal(0n);
      expect(completed.deposit).to.equal(0n);
      const released = await contract.getProperty(propertyId);
      expect(released.isAvailable).to.equal(true);
      expect(released.activeAgreementId).to.equal(0n);

      const credits = await Promise.all(
        participants.map((participant) => contract.pendingWithdrawals(participant.address)),
      );
      const liabilities = credits.reduce((sum, credit) => sum + credit, 0n);
      expect(await ethers.provider.getBalance(contract.target)).to.equal(liabilities);
    }

    for (const agreementId of completedAgreementIds) {
      await expect(activateAgreement(contract, tenants[Number(agreementId) - 1], agreementId))
        .to.be.revertedWithCustomError(contract, "AgreementNotPending");
    }
    expect(await contract.getPropertyCount()).to.equal(3n);
    expect(await contract.pendingWithdrawals(owner.address)).to.equal(RENT * 3n);
  });
});
