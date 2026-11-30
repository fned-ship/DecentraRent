export const BILLING_PERIOD = 30n * 24n * 60n * 60n;
export const GRACE_PERIOD = 3n * 24n * 60n * 60n;
export const ACTIVATION_PERIOD = GRACE_PERIOD;
export const RENT = 500_000_000_000_000_000n;
export const METADATA_HASH = `0x${"11".repeat(32)}`;

export async function deployFixture(ethers: any) {
  const [admin, owner, tenant, unrelated, otherTenant] = await ethers.getSigners();
  const contract = await ethers.deployContract("DecentraRent", [BILLING_PERIOD, GRACE_PERIOD]);
  return { contract, admin, owner, tenant, unrelated, otherTenant };
}

export async function registerProperty(
  contract: any,
  owner: any,
  overrides: Record<string, unknown> = {},
) {
  const input = {
    title: "Test apartment",
    location: "Test City",
    monthlyRent: RENT,
    metadataHash: METADATA_HASH,
    metadataURI: "ipfs://metadata",
    ...overrides,
  };
  const receipt = await (await contract.connect(owner).registerProperty(input)).wait();
  const event = parseEvent(contract, receipt, "PropertyRegistered");
  return { propertyId: event.args.propertyId as bigint, input, receipt };
}

export async function createRequest(contract: any, tenant: any, propertyId: bigint, months = 2) {
  const receipt = await (
    await contract.connect(tenant).createRentalRequest(propertyId, months)
  ).wait();
  const event = parseEvent(contract, receipt, "RentalRequestCreated");
  return { requestId: event.args.requestId as bigint, receipt };
}

export async function acceptRequest(contract: any, owner: any, requestId: bigint) {
  const receipt = await (
    await contract.connect(owner).acceptRentalRequest(requestId)
  ).wait();
  const event = parseEvent(contract, receipt, "RentalRequestAccepted");
  return { agreementId: event.args.agreementId as bigint, receipt };
}

export async function createPendingAgreement(
  ethers: any,
  contract: any,
  owner: any,
  tenant: any,
  months = 2,
  overrides: Record<string, unknown> = {},
) {
  const { propertyId, input } = await registerProperty(contract, owner, overrides);
  const { requestId } = await createRequest(contract, tenant, propertyId, months);
  const { agreementId } = await acceptRequest(contract, owner, requestId);
  const agreement = await contract.getRentalAgreement(agreementId);
  const now = BigInt((await ethers.provider.getBlock("latest")).timestamp);
  return { propertyId, requestId, agreementId, agreement, input, acceptedAt: now };
}

export async function activateAgreement(contract: any, tenant: any, agreementId: bigint) {
  return contract.connect(tenant).activateAgreement(agreementId, { value: RENT * 2n });
}

export function parseEvent(contract: any, receipt: any, eventName: string) {
  for (const log of receipt.logs) {
    try {
      const parsed = contract.interface.parseLog(log);
      if (parsed?.name === eventName) return parsed;
    } catch {
      // Logs from inherited contracts do not need to match the DecentraRent interface.
    }
  }
  throw new Error(`Expected ${eventName} event was not emitted`);
}

export async function setNextTimestamp(networkHelpers: any, timestamp: bigint) {
  await networkHelpers.time.setNextBlockTimestamp(Number(timestamp));
}
