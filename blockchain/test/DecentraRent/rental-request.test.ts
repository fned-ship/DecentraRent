import { expect } from "chai";
import { network } from "hardhat";
import {
  createRequest,
  deployFixture,
  registerProperty,
  RENT,
} from "../helpers/fixtures.js";

const { ethers } = await network.create();

describe("DecentraRent rental requests", function () {
  let fixture: Awaited<ReturnType<typeof deployFixture>>;
  beforeEach(async function () {
    fixture = await deployFixture(ethers);
  });

  it("records tenant, property, duration, status, creation time, and version", async function () {
    const { contract, owner, tenant } = fixture;
    await registerProperty(contract, owner);
    await contract.connect(owner).updateProperty(1n, {
      title: "Test apartment",
      location: "Test City",
      monthlyRent: RENT + 7n,
      metadataHash: `0x${"55".repeat(32)}`,
      metadataURI: "ipfs://version-one",
    });
    const { requestId, receipt } = await createRequest(contract, tenant, 1n, 3);
    const request = await contract.getRentalRequest(requestId);
    expect(request.id).to.equal(requestId);
    expect(request.propertyId).to.equal(1n);
    expect(request.tenant).to.equal(tenant.address);
    expect(request.durationMonths).to.equal(3n);
    expect(request.status).to.equal(0n);
    expect(request.propertyVersion).to.equal(1n);
    const block = await ethers.provider.getBlock(receipt.blockNumber);
    expect(block).to.not.equal(null);
    expect(request.createdAt).to.equal(BigInt(block!.timestamp));
    expect((await contract.getRentalRequestsByTenant(tenant.address)).map((r: any) => r.id)).to.deep.equal([requestId]);
    expect((await contract.getRentalRequestsByOwner(owner.address)).map((r: any) => r.id)).to.deep.equal([requestId]);
    await contract.connect(owner).acceptRentalRequest(requestId);
    const agreement = await contract.getRentalAgreementByRequest(requestId);
    expect(agreement.monthlyRent).to.equal(RENT + 7n);
    expect(agreement.deposit).to.equal(RENT + 7n);
  });

  it("rejects requests for nonexistent, unavailable, and caller-owned properties", async function () {
    const { contract, owner, tenant } = fixture;
    await expect(contract.connect(tenant).createRentalRequest(1n, 1))
      .to.be.revertedWithCustomError(contract, "PropertyNotFound");
    await registerProperty(contract, owner);
    await contract.connect(owner).changePropertyAvailability(1n, false);
    await expect(contract.connect(tenant).createRentalRequest(1n, 1))
      .to.be.revertedWithCustomError(contract, "PropertyUnavailable");
    await contract.connect(owner).changePropertyAvailability(1n, true);
    await expect(contract.connect(owner).createRentalRequest(1n, 1))
      .to.be.revertedWithCustomError(contract, "CannotRequestOwnProperty");
  });

  it("rejects duplicate open requests and duration outside 1–12 months", async function () {
    const { contract, owner, tenant } = fixture;
    await registerProperty(contract, owner);
    await expect(contract.connect(tenant).createRentalRequest(1n, 0))
      .to.be.revertedWithCustomError(contract, "InvalidDuration");
    await expect(contract.connect(tenant).createRentalRequest(1n, 13))
      .to.be.revertedWithCustomError(contract, "InvalidDuration");
    await contract.connect(tenant).createRentalRequest(1n, 1);
    await expect(contract.connect(tenant).createRentalRequest(1n, 12))
      .to.be.revertedWithCustomError(contract, "DuplicateOpenRequest");
  });

  it("lets only the owner accept, creates a Pending agreement, reserves the property, and invalidates competitors", async function () {
    const { contract, owner, tenant, otherTenant, unrelated } = fixture;
    await registerProperty(contract, owner);
    const { requestId: acceptedId } = await createRequest(contract, tenant, 1n, 4);
    const { requestId: competingId } = await createRequest(contract, otherTenant, 1n, 2);

    await expect(contract.connect(unrelated).acceptRentalRequest(acceptedId))
      .to.be.revertedWithCustomError(contract, "NotPropertyOwner");

    await expect(contract.connect(owner).acceptRentalRequest(acceptedId))
      .to.emit(contract, "RentalRequestAccepted")
      .withArgs(acceptedId, 1n, 1n);
    const agreement = await contract.getRentalAgreementByRequest(acceptedId);
    expect(agreement.id).to.equal(1n);
    expect(agreement.requestId).to.equal(acceptedId);
    expect(agreement.propertyId).to.equal(1n);
    expect(agreement.owner).to.equal(owner.address);
    expect(agreement.tenant).to.equal(tenant.address);
    expect(agreement.monthlyRent).to.equal(RENT);
    expect(agreement.deposit).to.equal(RENT);
    expect(agreement.durationMonths).to.equal(4n);
    expect(agreement.status).to.equal(0n);
    expect(agreement.startDate).to.equal(0n);
    expect(agreement.endDate).to.equal(0n);

    const accepted = await contract.getRentalRequest(acceptedId);
    expect(accepted.status).to.equal(1n);
    expect(await contract.isRequestStale(competingId)).to.equal(true);
    expect((await contract.getRentalRequest(competingId)).status).to.equal(2n);
    await expect(contract.connect(owner).acceptRentalRequest(competingId))
      .to.be.revertedWithCustomError(contract, "RentalRequestNotOpen");
    expect((await contract.getProperty(1n)).isAvailable).to.equal(false);
    expect((await contract.getProperty(1n)).activeAgreementId).to.equal(agreement.id);
  });

  it("lets only the owner reject an open request and emits the rejection event", async function () {
    const { contract, owner, tenant, unrelated } = fixture;
    await registerProperty(contract, owner);
    const { requestId } = await createRequest(contract, tenant, 1n);
    await expect(contract.connect(unrelated).rejectRentalRequest(requestId))
      .to.be.revertedWithCustomError(contract, "NotPropertyOwner");
    await expect(contract.connect(owner).rejectRentalRequest(requestId))
      .to.emit(contract, "RentalRequestRejected")
      .withArgs(requestId, 1n);
    expect((await contract.getRentalRequest(requestId)).status).to.equal(2n);
    expect((await contract.getProperty(1n)).isAvailable).to.equal(true);
    await expect(contract.connect(owner).rejectRentalRequest(requestId))
      .to.be.revertedWithCustomError(contract, "RentalRequestNotOpen");
  });

  it("lets only the tenant withdraw an open request and rejects repeat withdrawal", async function () {
    const { contract, owner, tenant, unrelated } = fixture;
    await registerProperty(contract, owner);
    const { requestId } = await createRequest(contract, tenant, 1n);
    await expect(contract.connect(unrelated).cancelRentalRequest(requestId))
      .to.be.revertedWithCustomError(contract, "NotRequestTenant");
    await expect(contract.connect(tenant).cancelRentalRequest(requestId))
      .to.emit(contract, "RentalRequestCancelled")
      .withArgs(requestId, 1n);
    expect((await contract.getRentalRequest(requestId)).status).to.equal(3n);
    await expect(contract.connect(tenant).cancelRentalRequest(requestId))
      .to.be.revertedWithCustomError(contract, "RentalRequestNotOpen");
    await contract.connect(tenant).createRentalRequest(1n, 1);
  });

  it("stales competing requests by property version without an unbounded write loop", async function () {
    const { contract, owner, tenant, otherTenant } = fixture;
    await registerProperty(contract, owner);
    const first = await createRequest(contract, tenant, 1n);
    const second = await createRequest(contract, otherTenant, 1n);
    await contract.connect(owner).acceptRentalRequest(first.requestId);
    expect((await contract.getProperty(1n)).version).to.equal(1n);
    expect(await contract.isRequestStale(second.requestId)).to.equal(true);
    expect((await contract.getRentalRequestsByTenant(otherTenant.address))[0].status).to.equal(2n);

    // The accepted request cannot be processed twice; competitor remains logically rejected.
    await expect(contract.connect(owner).acceptRentalRequest(first.requestId))
      .to.be.revertedWithCustomError(contract, "RentalRequestNotOpen");
  });
});
