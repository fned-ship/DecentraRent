import { expect } from "chai";
import { network } from "hardhat";
import {
  activateAgreement,
  createPendingAgreement,
  deployFixture,
  registerProperty,
  RENT,
} from "../helpers/fixtures.js";

const { ethers, networkHelpers } = await network.create();

describe("DecentraRent access control and pause behavior", function () {
  let fixture: Awaited<ReturnType<typeof deployFixture>>;
  beforeEach(async function () {
    fixture = await deployFixture(ethers);
  });

  it("restricts pause and unpause to the deployer/admin", async function () {
    const { contract, admin, unrelated } = fixture;
    await expect(contract.connect(unrelated).pause()).to.be.revertedWithCustomError(contract, "OwnableUnauthorizedAccount");
    await expect(contract.connect(admin).pause()).to.emit(contract, "Paused").withArgs(admin.address);
    expect(await contract.paused()).to.equal(true);
    await expect(contract.connect(unrelated).unpause()).to.be.revertedWithCustomError(contract, "OwnableUnauthorizedAccount");
    await expect(contract.connect(admin).unpause()).to.emit(contract, "Unpaused").withArgs(admin.address);
    expect(await contract.paused()).to.equal(false);
  });

  it("blocks new protected operations while paused and resumes them after unpause", async function () {
    const { contract, admin, owner, tenant } = fixture;
    await registerProperty(contract, owner);
    await contract.connect(admin).pause();
    const input = {
      title: "Another property",
      location: "Test City",
      monthlyRent: RENT,
      metadataHash: `0x${"44".repeat(32)}`,
      metadataURI: "",
    };
    await expect(contract.connect(owner).registerProperty(input)).to.be.revertedWithCustomError(contract, "EnforcedPause");
    await expect(contract.connect(owner).changePropertyAvailability(1n, false)).to.be.revertedWithCustomError(contract, "EnforcedPause");
    await expect(contract.connect(tenant).createRentalRequest(1n, 2)).to.be.revertedWithCustomError(contract, "EnforcedPause");
    expect(await contract.getPropertyCount()).to.equal(1n);
    expect((await contract.getProperty(1n)).isAvailable).to.equal(true);

    await contract.connect(admin).unpause();
    await contract.connect(tenant).createRentalRequest(1n, 2);
    expect(await contract.getRentalRequestsByOwner(owner.address)).to.have.length(1);
  });

  it("keeps withdrawals available during pause and prevents other accounts withdrawing a credit", async function () {
    const { contract, admin, owner, tenant, unrelated } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant);
    await activateAgreement(contract, tenant, flow.agreementId);
    const before = await ethers.provider.getBalance(owner.address);
    await contract.connect(admin).pause();
    await expect(contract.connect(unrelated).withdraw()).to.be.revertedWithCustomError(contract, "NoWithdrawableBalance");
    const withdrawal = await contract.connect(owner).withdraw();
    const receipt = await withdrawal.wait();
    const after = await ethers.provider.getBalance(owner.address);
    const gasCost = receipt.gasUsed * BigInt(receipt.gasPrice);
    expect(after + gasCost - before).to.equal(RENT);
    expect(await contract.pendingWithdrawals(owner.address)).to.equal(0n);
    expect(await contract.paused()).to.equal(true);
    await contract.connect(admin).unpause();
  });

  it("allows permissionless expiry cleanup during pause without corrupting property state", async function () {
    const { contract, admin, owner, tenant, unrelated } = fixture;
    await registerProperty(contract, owner);
    await contract.connect(tenant).createRentalRequest(1n, 1);
    await contract.connect(owner).acceptRentalRequest(1n);
    const agreement = await contract.getRentalAgreement(1n);
    await contract.connect(admin).pause();
    await networkHelpers.time.increaseTo(Number(agreement.activationDeadline + 1n));
    await contract.connect(unrelated).cancelExpiredAgreement(1n);
    expect(await contract.paused()).to.equal(true);
    expect((await contract.getRentalAgreement(1n)).status).to.equal(3n);
    const property = await contract.getProperty(1n);
    expect(property.isAvailable).to.equal(true);
    expect(property.activeAgreementId).to.equal(0n);
    await contract.connect(admin).unpause();
  });
});
