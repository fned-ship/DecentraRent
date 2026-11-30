import { expect } from "chai";
import { network } from "hardhat";
import {
  BILLING_PERIOD,
  createRequest,
  deployFixture,
  METADATA_HASH,
  parseEvent,
  RENT,
} from "../helpers/fixtures.js";

const { ethers, networkHelpers } = await network.create();

describe("DecentraRent gas profile", function () {
  it("measures the principal user operations on the optimized local build", async function () {
    const { contract, owner, tenant } = await deployFixture(ethers);
    const gas: Record<string, bigint> = {};

    let receipt = await (
      await contract.connect(owner).registerProperty({
        title: "Gas profile property",
        location: "Test City",
        monthlyRent: RENT,
        metadataHash: METADATA_HASH,
        metadataURI: "",
      })
    ).wait();
    gas.propertyRegistration = receipt.gasUsed;

    receipt = await (
      await contract.connect(owner).updateProperty(1n, {
        title: "Updated gas property",
        location: "Test City",
        monthlyRent: RENT,
        metadataHash: METADATA_HASH,
        metadataURI: "",
      })
    ).wait();
    gas.propertyUpdate = receipt.gasUsed;

    const { requestId, receipt: requestReceipt } = await createRequest(contract, tenant, 1n, 2);
    gas.requestCreation = requestReceipt.gasUsed;

    receipt = await (await contract.connect(owner).acceptRentalRequest(requestId)).wait();
    gas.requestAcceptance = receipt.gasUsed;
    const agreementId = parseEvent(contract, receipt, "RentalRequestAccepted").args.agreementId as bigint;

    receipt = await (
      await contract.connect(tenant).activateAgreement(agreementId, { value: RENT * 2n })
    ).wait();
    gas.agreementActivation = receipt.gasUsed;

    await networkHelpers.time.increase(Number(BILLING_PERIOD));
    receipt = await (
      await contract.connect(tenant).payMonthlyRent(agreementId, { value: RENT })
    ).wait();
    gas.monthlyPayment = receipt.gasUsed;

    await networkHelpers.time.increase(Number(BILLING_PERIOD));
    receipt = await (await contract.connect(owner).completeAgreement(agreementId)).wait();
    gas.agreementCompletion = receipt.gasUsed;

    receipt = await (await contract.connect(owner).withdraw()).wait();
    gas.withdrawal = receipt.gasUsed;

    console.log("Gas usage (units):");
    for (const [operation, units] of Object.entries(gas)) {
      console.log(`  ${operation}: ${units.toString()}`);
      expect(units).to.be.greaterThan(0n);
    }
  });
});
