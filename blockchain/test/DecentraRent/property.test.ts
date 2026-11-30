import { expect } from "chai";
import { network } from "hardhat";
import {
  deployFixture,
  METADATA_HASH,
  registerProperty,
  RENT,
} from "../helpers/fixtures.js";

const { ethers } = await network.create();

describe("DecentraRent property management", function () {
  let fixture: Awaited<ReturnType<typeof deployFixture>>;
  beforeEach(async function () {
    fixture = await deployFixture(ethers);
  });

  it("registers properties with sequential IDs, the caller as owner, and complete metadata", async function () {
    const { contract, owner } = fixture;
    await expect(
      contract.connect(owner).registerProperty({
        title: "Test apartment",
        location: "Test City",
        monthlyRent: RENT,
        metadataHash: METADATA_HASH,
        metadataURI: "ipfs://metadata",
      }),
    )
      .to.emit(contract, "PropertyRegistered")
      .withArgs(1n, owner.address, RENT, METADATA_HASH);

    const property = await contract.getProperty(1n);
    expect(property.id).to.equal(1n);
    expect(property.owner).to.equal(owner.address);
    expect(property.monthlyRent).to.equal(RENT);
    expect(property.title).to.equal("Test apartment");
    expect(property.location).to.equal("Test City");
    expect(property.metadataHash).to.equal(METADATA_HASH);
    expect(property.metadataURI).to.equal("ipfs://metadata");
    expect(property.isAvailable).to.equal(true);
    expect(await contract.getPropertyCount()).to.equal(1n);
  });

  it("updates listing data and increments version when rent terms change", async function () {
    const { contract, owner } = fixture;
    await registerProperty(contract, owner);
    const newRent = RENT + 1n;

    await expect(
      contract.connect(owner).updateProperty(1n, {
        title: "Updated apartment",
        location: "Other City",
        monthlyRent: newRent,
        metadataHash: `0x${"22".repeat(32)}`,
        metadataURI: "ipfs://updated",
      }),
    )
      .to.emit(contract, "PropertyUpdated")
      .withArgs(1n, newRent, `0x${"22".repeat(32)}`, 1n);

    const property = await contract.getProperty(1n);
    expect(property.version).to.equal(1n);
    expect(property.monthlyRent).to.equal(newRent);
    expect(property.title).to.equal("Updated apartment");
  });

  it("does not increment version when rent is unchanged", async function () {
    const { contract, owner } = fixture;
    await registerProperty(contract, owner);
    await contract.connect(owner).updateProperty(1n, {
      title: "Metadata only",
      location: "Test City",
      monthlyRent: RENT,
      metadataHash: `0x${"33".repeat(32)}`,
      metadataURI: "",
    });
    expect((await contract.getProperty(1n)).version).to.equal(0n);
  });

  it("allows only the property owner to update or change availability", async function () {
    const { contract, owner, unrelated } = fixture;
    await registerProperty(contract, owner);
    const input = {
      title: "Changed",
      location: "Test City",
      monthlyRent: RENT,
      metadataHash: METADATA_HASH,
      metadataURI: "",
    };
    await expect(contract.connect(unrelated).updateProperty(1n, input))
      .to.be.revertedWithCustomError(contract, "NotPropertyOwner");
    await expect(contract.connect(unrelated).changePropertyAvailability(1n, false))
      .to.be.revertedWithCustomError(contract, "NotPropertyOwner");
  });

  it("emits availability changes and returns owner properties", async function () {
    const { contract, owner } = fixture;
    await registerProperty(contract, owner);
    await expect(contract.connect(owner).changePropertyAvailability(1n, false))
      .to.emit(contract, "PropertyAvailabilityChanged")
      .withArgs(1n, false);
    expect((await contract.getProperty(1n)).isAvailable).to.equal(false);
    expect((await contract.getPropertiesByOwner(owner.address)).map((p: any) => p.id)).to.deep.equal([1n]);
  });

  it("rejects invalid registration fields and zero rent", async function () {
    const { contract, owner } = fixture;
    const valid = {
      title: "Test apartment",
      location: "Test City",
      monthlyRent: RENT,
      metadataHash: METADATA_HASH,
      metadataURI: "",
    };
    await expect(contract.connect(owner).registerProperty({ ...valid, title: "" }))
      .to.be.revertedWithCustomError(contract, "EmptyField");
    await expect(contract.connect(owner).registerProperty({ ...valid, location: "" }))
      .to.be.revertedWithCustomError(contract, "EmptyField");
    await expect(contract.connect(owner).registerProperty({ ...valid, monthlyRent: 0n }))
      .to.be.revertedWithCustomError(contract, "InvalidRent");
    await expect(contract.connect(owner).registerProperty({ ...valid, metadataHash: `0x${"00".repeat(32)}` }))
      .to.be.revertedWithCustomError(contract, "InvalidMetadataHash");
    await expect(contract.connect(owner).registerProperty({ ...valid, title: "x".repeat(101) }))
      .to.be.revertedWithCustomError(contract, "FieldTooLong");
  });

  it("rejects nonexistent IDs and paginates property reads safely", async function () {
    const { contract, owner } = fixture;
    await expect(contract.getProperty(1n)).to.be.revertedWithCustomError(contract, "PropertyNotFound");
    await registerProperty(contract, owner, { title: "One" });
    await registerProperty(contract, owner, { title: "Two" });
    await registerProperty(contract, owner, { title: "Three" });

    expect((await contract.getProperties(1n, 1n)).map((p: any) => p.title)).to.deep.equal(["Two"]);
    expect((await contract.getProperties(0n, 10n)).map((p: any) => p.id)).to.deep.equal([1n, 2n, 3n]);
    expect(await contract.getProperties(3n, 1n)).to.have.length(0);
    expect(await contract.getProperties(0n, 0n)).to.have.length(0);
    expect(await contract.getAllProperties()).to.have.length(3);
  });

  it("blocks term changes while requests or agreements lock the property", async function () {
    const { contract, owner, tenant } = fixture;
    await registerProperty(contract, owner);
    const input = {
      title: "Updated",
      location: "Test City",
      monthlyRent: RENT + 1n,
      metadataHash: METADATA_HASH,
      metadataURI: "",
    };
    await contract.connect(tenant).createRentalRequest(1n, 2);
    await expect(contract.connect(owner).updateProperty(1n, input))
      .to.be.revertedWithCustomError(contract, "PropertyHasOpenRequests");
    await contract.connect(owner).acceptRentalRequest(1n);
    await expect(contract.connect(owner).updateProperty(1n, input))
      .to.be.revertedWithCustomError(contract, "PropertyLocked");
  });

  it("allows term updates only while the property is available", async function () {
    const { contract, owner } = fixture;
    await registerProperty(contract, owner);
    await contract.connect(owner).changePropertyAvailability(1n, false);
    await expect(
      contract.connect(owner).updateProperty(1n, {
        title: "Unavailable edit",
        location: "Test City",
        monthlyRent: RENT + 1n,
        metadataHash: METADATA_HASH,
        metadataURI: "",
      }),
    ).to.be.revertedWithCustomError(contract, "PropertyUnavailable");
  });
});
