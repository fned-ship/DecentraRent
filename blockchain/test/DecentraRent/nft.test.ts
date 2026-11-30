import { expect } from "chai";
import { network } from "hardhat";
import { deployFixture, createPendingAgreement, activateAgreement, registerProperty, RENT, METADATA_HASH } from "../helpers/fixtures.js";

const { ethers } = await network.create();
const ERC721_INTERFACE_ID = "0x80ac58cd";
const ERC721_METADATA_INTERFACE_ID = "0x5b5e139f";

describe("DecentraRent property NFTs", function () {
  let fixture: Awaited<ReturnType<typeof deployFixture>>;

  beforeEach(async function () {
    fixture = await deployFixture(ethers);
  });

  it("safely mints one token whose ID equals the property ID and exposes ERC-721 metadata", async function () {
    const { contract, owner } = fixture;
    const input = { title: "Test apartment", location: "Test City", monthlyRent: RENT, metadataHash: METADATA_HASH, metadataURI: "ipfs://metadata" };
    await expect(contract.connect(owner).registerProperty(input))
      .to.emit(contract, "PropertyNFTMinted")
      .withArgs(1n, 1n, owner.address, "ipfs://metadata");

    expect(await contract.ownerOf(1n)).to.equal(owner.address);
    expect(await contract.propertyTokenId(1n)).to.equal(1n);
    expect(await contract.tokenURI(1n)).to.equal("ipfs://metadata");
    expect(await contract.supportsInterface(ERC721_INTERFACE_ID)).to.equal(true);
    expect(await contract.supportsInterface(ERC721_METADATA_INTERFACE_ID)).to.equal(true);
    await expect(contract.ownerOf(2n)).to.be.revertedWithCustomError(contract, "ERC721NonexistentToken");
    await expect(contract.propertyTokenId(2n)).to.be.revertedWithCustomError(contract, "PropertyNotFound");
  });

  it("rolls property registration back if a contract recipient rejects the safe mint", async function () {
    const { contract, owner } = fixture;
    const receiver = await ethers.deployContract("NonERC721Receiver", [await contract.getAddress()]);
    const input = { title: "Test apartment", location: "Test City", monthlyRent: RENT, metadataHash: METADATA_HASH, metadataURI: "ipfs://metadata" };
    await expect(receiver.register(input)).to.be.revertedWithCustomError(contract, "ERC721InvalidReceiver");
    expect(await contract.getPropertyCount()).to.equal(0n);
  });

  it("synchronizes owner state and owner indexes after direct and approved safe transfers", async function () {
    const { contract, owner, tenant, unrelated } = fixture;
    await registerProperty(contract, owner);
    await registerProperty(contract, owner, { title: "Second property" });

    await expect(contract.connect(unrelated).transferFrom(owner.address, tenant.address, 1n))
      .to.be.revertedWithCustomError(contract, "ERC721InsufficientApproval");

    await contract.connect(owner).approve(unrelated.address, 1n);
    await expect(contract.connect(unrelated)["safeTransferFrom(address,address,uint256)"](owner.address, tenant.address, 1n))
      .to.emit(contract, "PropertyOwnerChanged").withArgs(1n, owner.address, tenant.address);

    expect(await contract.ownerOf(1n)).to.equal(tenant.address);
    expect((await contract.getProperty(1n)).owner).to.equal(tenant.address);
    expect((await contract.getPropertiesByOwner(owner.address)).map((p: any) => p.id)).to.deep.equal([2n]);
    expect((await contract.getPropertiesByOwner(tenant.address)).map((p: any) => p.id)).to.deep.equal([1n]);

    const update = { title: "Transferred listing", location: "Test City", monthlyRent: RENT, metadataHash: METADATA_HASH, metadataURI: "https://local.test/nft/1.json" };
    await expect(contract.connect(owner).updateProperty(1n, update)).to.be.revertedWithCustomError(contract, "NotPropertyOwner");
    await contract.connect(tenant).updateProperty(1n, update);
    expect(await contract.tokenURI(1n)).to.equal(update.metadataURI);
  });

  it("blocks transfers while requests are open and permits them after processing", async function () {
    const { contract, owner, tenant, unrelated } = fixture;
    await registerProperty(contract, owner);
    await contract.connect(tenant).createRentalRequest(1n, 2);
    await expect(contract.connect(owner).transferFrom(owner.address, unrelated.address, 1n))
      .to.be.revertedWithCustomError(contract, "PropertyHasOpenRequests");

    await contract.connect(owner).rejectRentalRequest(1n);
    await contract.connect(owner).transferFrom(owner.address, unrelated.address, 1n);
    expect(await contract.ownerOf(1n)).to.equal(unrelated.address);
  });

  it("blocks transfers for pending and active agreements, including approved operators", async function () {
    const { contract, owner, tenant, unrelated } = fixture;
    const pending = await createPendingAgreement(ethers, contract, owner, tenant);
    await contract.connect(owner).approve(unrelated.address, pending.propertyId);
    await expect(contract.connect(unrelated).transferFrom(owner.address, unrelated.address, pending.propertyId))
      .to.be.revertedWithCustomError(contract, "PropertyLocked");

    await contract.connect(owner).cancelPendingAgreement(pending.agreementId);
    await contract.connect(owner).transferFrom(owner.address, unrelated.address, pending.propertyId);
    expect(await contract.ownerOf(pending.propertyId)).to.equal(unrelated.address);

    const active = await createPendingAgreement(ethers, contract, owner, tenant);
    await activateAgreement(contract, tenant, active.agreementId);
    await expect(contract.connect(owner).transferFrom(owner.address, unrelated.address, active.propertyId))
      .to.be.revertedWithCustomError(contract, "PropertyLocked");
  });

  it("blocks property NFT transfers while the contract is paused", async function () {
    const { contract, owner, tenant, admin } = fixture;
    await registerProperty(contract, owner);
    await contract.connect(admin).pause();
    await expect(contract.connect(owner).transferFrom(owner.address, tenant.address, 1n))
      .to.be.revertedWithCustomError(contract, "EnforcedPause");
    expect(await contract.ownerOf(1n)).to.equal(owner.address);
  });
});
