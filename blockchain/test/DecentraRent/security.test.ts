import { expect } from "chai";
import { network } from "hardhat";
import {
  activateAgreement,
  BILLING_PERIOD,
  createPendingAgreement,
  deployFixture,
  GRACE_PERIOD,
  METADATA_HASH,
  RENT,
  setNextTimestamp,
} from "../helpers/fixtures.js";

const { ethers, networkHelpers } = await network.create();

describe("DecentraRent security and accounting invariants", function () {
  let fixture: Awaited<ReturnType<typeof deployFixture>>;
  beforeEach(async function () {
    fixture = await deployFixture(ethers);
  });

  it("does not permit renouncing ownership and permanently bricking pause recovery", async function () {
    const { contract, admin } = fixture;
    await contract.connect(admin).pause();
    await expect(contract.connect(admin).renounceOwnership())
      .to.be.revertedWithCustomError(contract, "OwnershipRenunciationDisabled");
    expect(await contract.owner()).to.equal(admin.address);
    expect(await contract.paused()).to.equal(true);
    await contract.connect(admin).unpause();
    expect(await contract.paused()).to.equal(false);
  });

  it("pins construction to the local chain and approved 30-day / 3-day timing values", async function () {
    const { contract } = fixture;
    const networkInfo = await ethers.provider.getNetwork();
    expect(networkInfo.chainId).to.equal(31337n);
    expect(await contract.BILLING_PERIOD()).to.equal(BILLING_PERIOD);
    expect(await contract.GRACE_PERIOD()).to.equal(GRACE_PERIOD);
    await expect(ethers.deployContract("DecentraRent", [BILLING_PERIOD, GRACE_PERIOD - 1n]))
      .to.be.revertedWithCustomError(contract, "InvalidPeriodConfiguration");
  });

  it("blocks recursive withdrawals from a malicious callback", async function () {
    const { contract, owner, tenant } = fixture;
    const receiver = await ethers.deployContract("AdversarialReceiver", [contract.target]);
    await receiver.registerProperty({
      title: "Contract-owned test property",
      location: "Test City",
      monthlyRent: RENT,
      metadataHash: METADATA_HASH,
      metadataURI: "",
    });
    await contract.connect(tenant).createRentalRequest(1n, 2);
    await receiver.acceptRentalRequest(1n);
    await activateAgreement(contract, tenant, 1n);
    expect(await contract.pendingWithdrawals(await receiver.getAddress())).to.equal(RENT);

    await receiver.configure(true, false);
    await receiver.withdrawCredit();
    expect(await receiver.receiveCount()).to.equal(1n);
    expect(await receiver.reentrySucceeded()).to.equal(false);
    expect(await contract.pendingWithdrawals(await receiver.getAddress())).to.equal(0n);
    expect(await ethers.provider.getBalance(await receiver.getAddress())).to.equal(RENT);
    // `owner` remains a distinct account; this assertion guards the fixture roles used above.
    expect(await contract.owner()).to.equal(fixture.admin.address);
    expect(owner.address).to.not.equal(await receiver.getAddress());
  });

  it("preserves credits when a recipient rejects ETH and permits a later retry", async function () {
    const { contract, tenant } = fixture;
    const receiver = await ethers.deployContract("AdversarialReceiver", [contract.target]);
    await receiver.registerProperty({
      title: "Rejecting receiver test property",
      location: "Test City",
      monthlyRent: RENT,
      metadataHash: METADATA_HASH,
      metadataURI: "",
    });
    await contract.connect(tenant).createRentalRequest(1n, 2);
    await receiver.acceptRentalRequest(1n);
    await activateAgreement(contract, tenant, 1n);
    const receiverAddress = await receiver.getAddress();

    await receiver.configure(false, true);
    await expect(receiver.withdrawCredit())
      .to.be.revertedWithCustomError(contract, "EtherTransferFailed");
    expect(await contract.pendingWithdrawals(receiverAddress)).to.equal(RENT);
    expect(await ethers.provider.getBalance(contract.target)).to.equal(RENT * 2n);

    await receiver.configure(false, false);
    await receiver.withdrawCredit();
    expect(await contract.pendingWithdrawals(receiverAddress)).to.equal(0n);
    expect(await ethers.provider.getBalance(receiverAddress)).to.equal(RENT);
  });

  it("maintains the ETH liability invariant through activation, rent, completion, and withdrawals", async function () {
    const { contract, owner, tenant } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant, 2);
    const agreementId = flow.agreementId;

    const assertSolvent = async () => {
      const ownerCredit = await contract.pendingWithdrawals(owner.address);
      const tenantCredit = await contract.pendingWithdrawals(tenant.address);
      const agreement = await contract.getRentalAgreement(agreementId);
      const activeDeposit = agreement.status === 1n ? agreement.deposit : 0n;
      const liabilities = ownerCredit + tenantCredit + activeDeposit;
      expect(await ethers.provider.getBalance(contract.target)).to.equal(liabilities);
    };

    await assertSolvent(); // Pending deposit is only a term, not collected ETH.
    await activateAgreement(contract, tenant, agreementId);
    await assertSolvent();
    expect(await contract.pendingWithdrawals(owner.address)).to.equal(RENT);

    await networkHelpers.time.increase(Number(BILLING_PERIOD));
    await contract.connect(tenant).payMonthlyRent(agreementId, { value: RENT });
    await assertSolvent();
    expect(await contract.pendingWithdrawals(owner.address)).to.equal(RENT * 2n);

    await networkHelpers.time.increase(Number(BILLING_PERIOD));
    await contract.connect(owner).completeAgreement(agreementId);
    await assertSolvent();
    expect(await contract.pendingWithdrawals(tenant.address)).to.equal(RENT);

    await contract.connect(owner).withdraw();
    await assertSolvent();
    await contract.connect(tenant).withdraw();
    await assertSolvent();
    expect(await ethers.provider.getBalance(contract.target)).to.equal(0n);
  });

  it("keeps terminal agreement states terminal and property availability consistent", async function () {
    const { contract, owner, tenant, unrelated } = fixture;
    const flow = await createPendingAgreement(ethers, contract, owner, tenant, 2);
    await activateAgreement(contract, tenant, flow.agreementId);
    let property = await contract.getProperty(flow.propertyId);
    expect(property.isAvailable).to.equal(false);
    expect(property.activeAgreementId).to.equal(flow.agreementId);

    const agreement = await contract.getRentalAgreement(flow.agreementId);
    const defaultAt = agreement.startDate + BILLING_PERIOD + GRACE_PERIOD + 1n;
    await setNextTimestamp(networkHelpers, defaultAt);
    await contract.connect(owner).terminateForDefault(flow.agreementId);
    property = await contract.getProperty(flow.propertyId);
    expect(property.isAvailable).to.equal(true);
    expect(property.activeAgreementId).to.equal(0n);
    expect((await contract.getRentalAgreement(flow.agreementId)).status).to.equal(3n);

    await expect(activateAgreement(contract, tenant, flow.agreementId))
      .to.be.revertedWithCustomError(contract, "AgreementNotPending");
    await expect(contract.connect(unrelated).completeAgreement(flow.agreementId))
      .to.be.revertedWithCustomError(contract, "NotAgreementParticipant");
    await expect(contract.connect(tenant).payMonthlyRent(flow.agreementId, { value: RENT }))
      .to.be.revertedWithCustomError(contract, "AgreementNotActive");
  });
});
