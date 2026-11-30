// @ts-nocheck
// Throwaway check for Task 3.3 (delete it in Phase 4, when real tests replace it).
// Step 1 inspects the compiled artifact. Step 2 runs the request flow.
import { network } from "hardhat";

const { ethers } = await network.connect();

// ---------------------------------------------------------------------------
// 1. Preflight: compare what this script needs with the compiled artifact
// ---------------------------------------------------------------------------
const factory = await ethers.getContractFactory("DecentraRent");
const iface = factory.interface;

const ctorInputs = iface.deploy.inputs;
console.log(
  "Constructor in compiled artifact:",
  ctorInputs.length === 0 ? "(no arguments)" : ctorInputs.map((i) => `${i.type} ${i.name}`).join(", "),
);

const required = [
  "registerProperty",
  "getProperty",
  "createRentalRequest",
  "acceptRentalRequest",
  "getRentalRequestsByOwner",
  "isRequestStale",
];
const missing = required.filter((name) => !iface.hasFunction(name));
for (const name of required) {
  if (iface.hasFunction(name)) console.log("  ", iface.getFunction(name).format("full"));
}

const ctorOk = ctorInputs.length === 2 && ctorInputs.every((input) => input.type === "uint64");
if (!ctorOk || missing.length > 0) {
  throw new Error(
    "The compiled DecentraRent artifact is not the Task 3.3 version.\n" +
      `  Expected constructor: (uint64, uint64). Found: ${ctorInputs.length} argument(s).\n` +
      `  Missing functions: ${missing.length ? missing.join(", ") : "none"}.\n` +
      "  Fix: make sure contracts\\DecentraRent.sol contains the complete Task 3.3 contract, then run\n" +
      "  `npm run clean` and `npm run compile`, and run this script again.",
  );
}

// ---------------------------------------------------------------------------
// 2. Request flow
// ---------------------------------------------------------------------------
const [, owner, tenant, rival] = await ethers.getSigners();

const BILLING = 30n * 24n * 60n * 60n; // 30 days in seconds
const GRACE = 3n * 24n * 60n * 60n; // 3 days in seconds
const rent = ethers.parseEther("0.5");
const hash = ethers.keccak256(ethers.toUtf8Bytes('{"nonce":"smoke"}'));

const contract = await ethers.deployContract("DecentraRent", [BILLING, GRACE]);
console.log(
  "Deployed with BILLING_PERIOD =",
  (await contract.BILLING_PERIOD()).toString(),
  "and GRACE_PERIOD =",
  (await contract.GRACE_PERIOD()).toString(),
);

await (
  await contract.connect(owner).registerProperty({
    title: "Smoke test flat",
    location: "Test City",
    monthlyRent: rent,
    metadataHash: hash,
    metadataURI: "",
  })
).wait();

await (await contract.connect(tenant).createRentalRequest(1, 6, rent)).wait();
await (await contract.connect(rival).createRentalRequest(1, 3, rent)).wait();
console.log("Requests received by owner:", (await contract.getRentalRequestsByOwner(owner.address)).length);

try {
  await contract.connect(tenant).createRentalRequest.staticCall(1, 6, rent);
  console.log("ERROR: duplicate request was accepted");
} catch {
  console.log("Duplicate request rejected as expected");
}

const receipt = await (await contract.connect(owner).acceptRentalRequest(1)).wait();
const events = receipt.logs.map((log) => contract.interface.parseLog(log)).filter(Boolean);
console.log("Events:", events.map((e) => e.name).join(", "));

const property = await contract.getProperty(1);
console.log(
  "isAvailable:",
  property.isAvailable,
  "| activeAgreementId:",
  property.activeAgreementId.toString(),
  "| version:",
  property.version.toString(),
);

const created = events.find((e) => e.name === "RentalAgreementCreated");
console.log("Agreement tenant is the accepted tenant:", created.args.tenant === tenant.address);
console.log("Agreement length in days:", ((created.args.endDate - created.args.startDate) / 86400n).toString());

console.log("Rival request is stale:", await contract.isRequestStale(2));
try {
  await contract.connect(owner).acceptRentalRequest.staticCall(2);
  console.log("ERROR: stale request was accepted");
} catch {
  console.log("Stale request rejected as expected");
}