import { Contract, FetchRequest, JsonRpcProvider, getAddress, type TransactionReceipt } from 'ethers';
import { readFile } from 'node:fs/promises';

const RPC_REQUEST_TIMEOUT_MS = 5_000;

function createRpcProvider(rpcUrl: string): JsonRpcProvider {
  const request = new FetchRequest(rpcUrl);
  request.timeout = RPC_REQUEST_TIMEOUT_MS;
  return new JsonRpcProvider(request);
}

export type ChainProperty = {
  owner: string;
  monthlyRent: bigint;
  metadataHash: string;
  metadataURI: string;
  title: string;
  location: string;
  isAvailable: boolean;
  activeAgreementId: bigint;
};

export type ConfirmedProperty = ChainProperty & { propertyId: string; transactionHash: string; ownerAddress: string };
export type NftAssociation = { tokenId: string; ownerAddress: string; metadataURI: string };

export type BlockchainHealth = {
  rpc: 'connected' | 'unavailable';
  chain: 'correct' | 'mismatch' | 'unavailable';
  contract: 'deployed' | 'not_configured' | 'not_found' | 'unavailable';
  abi: 'available' | 'invalid' | 'unavailable';
};

/** Read-only readiness probe. It reports statuses only and never returns addresses or RPC details. */
export async function checkBlockchainHealth(config: { rpcUrl: string; chainId: bigint; contractAddress: string; abiPath: string }): Promise<BlockchainHealth> {
  const result: BlockchainHealth = {
    rpc: 'unavailable', chain: 'unavailable',
    contract: config.contractAddress ? 'unavailable' : 'not_configured', abi: 'unavailable',
  };
  let provider: JsonRpcProvider | undefined;
  try {
    provider = createRpcProvider(config.rpcUrl);
    const network = await provider.getNetwork();
    result.rpc = 'connected';
    result.chain = network.chainId === config.chainId ? 'correct' : 'mismatch';
    if (result.chain === 'correct' && /^0x[0-9a-f]{40}$/i.test(config.contractAddress) && !/^0x0{40}$/i.test(config.contractAddress)) {
      const code = await provider.getCode(getAddress(config.contractAddress));
      result.contract = code === '0x' ? 'not_found' : 'deployed';
    }
  } catch { /* Status-only response; detailed RPC errors stay in server logs, never health output. */ }
  try {
    const artifact = JSON.parse(await readFile(config.abiPath, 'utf8')) as { abi?: unknown };
    result.abi = Array.isArray(artifact.abi) && artifact.abi.length > 0 ? 'available' : 'invalid';
  } catch { result.abi = 'unavailable'; }
  await provider?.destroy();
  return result;
}

export type ChainAdapter = {
  getPropertyCount(): Promise<bigint>;
  getProperty(propertyId: string): Promise<ChainProperty>;
  getNftAssociation(propertyId: string): Promise<NftAssociation>;
  verifyPropertyTransaction(operation: 'create' | 'update', propertyId: string | null, transactionHash: string, expected: { monthlyRentWei: string; metadataHash: string; metadataURI: string; title: string; location: string }): Promise<ConfirmedProperty>;
  verifyUnlistTransaction(propertyId: string, transactionHash: string): Promise<string>;
};

export class EthersChainService implements ChainAdapter {
  readonly provider: JsonRpcProvider;
  private readonly contractAddress: string;

  constructor(rpcUrl: string, contractAddress: string, abiPath: string, private readonly expectedChainId?: bigint) {
    if (!/^0x[0-9a-f]{40}$/i.test(contractAddress) || /^0x0{40}$/i.test(contractAddress)) {
      throw new Error('CONTRACT_ADDRESS must be a deployed non-zero contract address.');
    }
    this.provider = createRpcProvider(rpcUrl);
    this.contractAddress = getAddress(contractAddress);
    this.abiPath = abiPath;
    this.artifactPromise = readFile(abiPath, 'utf8');
  }

  private readonly abiPath: string;
  private readonly artifactPromise: Promise<string>;
  private async loadContract(): Promise<Contract> {
    const artifact = JSON.parse(await this.artifactPromise) as { abi: any[] };
    return new Contract(this.contractAddress, artifact.abi, this.provider);
  }

  private async ensureExpectedNetwork(): Promise<void> {
    if (this.expectedChainId === undefined) return;
    const network = await this.provider.getNetwork();
    if (network.chainId !== this.expectedChainId) throw new Error(`Connected chain ${network.chainId} does not match configured chain ${this.expectedChainId}.`);
  }

  async getProperty(propertyId: string): Promise<ChainProperty> {
    await this.ensureExpectedNetwork();
    const contract = await this.loadContract();
    const p = await contract.getFunction('getProperty')(BigInt(propertyId));
    return {
      owner: String(p.owner), monthlyRent: BigInt(p.monthlyRent), metadataHash: String(p.metadataHash).toLowerCase(),
      metadataURI: String(p.metadataURI), title: String(p.title), location: String(p.location),
      isAvailable: Boolean(p.isAvailable), activeAgreementId: BigInt(p.activeAgreementId),
    };
  }

  async getPropertyCount(): Promise<bigint> {
    await this.ensureExpectedNetwork();
    const contract = await this.loadContract();
    return BigInt(await contract.getFunction('getPropertyCount')());
  }

  async getNftAssociation(propertyId: string): Promise<NftAssociation> {
    await this.ensureExpectedNetwork();
    const contract = await this.loadContract();
    const [mappedTokenId, ownerAddress, metadataURI] = await Promise.all([
      contract.getFunction('propertyTokenId')(BigInt(propertyId)),
      contract.getFunction('ownerOf')(BigInt(propertyId)),
      contract.getFunction('tokenURI')(BigInt(propertyId)),
    ]);
    if (BigInt(mappedTokenId).toString() !== propertyId) throw new Error('On-chain NFT token ID does not match the property ID.');
    return { tokenId: BigInt(mappedTokenId).toString(), ownerAddress: getAddress(String(ownerAddress)), metadataURI: String(metadataURI) };
  }

  private async successfulTransaction(transactionHash: string): Promise<{ contract: Contract; receipt: TransactionReceipt; from: string }> {
    await this.ensureExpectedNetwork();
    if (!/^0x[0-9a-f]{64}$/i.test(transactionHash)) throw new Error('A valid transaction hash is required.');
    const contract = await this.loadContract();
    const receipt = await this.provider.getTransactionReceipt(transactionHash);
    if (!receipt || receipt.status !== 1) throw new Error('Transaction is missing, unconfirmed, or failed.');
    const transaction = await this.provider.getTransaction(transactionHash);
    if (!transaction || transaction.to?.toLowerCase() !== (await contract.getAddress()).toLowerCase()) throw new Error('Transaction did not call the configured DecentraRent contract.');
    return { contract, receipt, from: getAddress(transaction.from) };
  }

  async verifyPropertyTransaction(operation: 'create' | 'update', propertyId: string | null, transactionHash: string, expected: { monthlyRentWei: string; metadataHash: string; metadataURI: string; title: string; location: string }): Promise<ConfirmedProperty> {
    const { contract, receipt, from } = await this.successfulTransaction(transactionHash);
    const eventName = operation === 'create' ? 'PropertyRegistered' : 'PropertyUpdated';
    const eventInterface = contract.interface;
    let eventId: string | null = null;
    for (const log of receipt.logs) {
      try {
        if (log.address.toLowerCase() !== this.contractAddress.toLowerCase()) continue;
        const parsed = eventInterface.parseLog(log);
        if (parsed?.name !== eventName) continue;
        if (operation === 'create') {
          if (getAddress(String(parsed.args.propertyOwner)) !== from) continue;
          if (String(parsed.args.monthlyRent) !== expected.monthlyRentWei || String(parsed.args.metadataHash).toLowerCase() !== expected.metadataHash.toLowerCase()) continue;
        } else {
          if (String(parsed.args.propertyId) !== propertyId || String(parsed.args.monthlyRent) !== expected.monthlyRentWei || String(parsed.args.metadataHash).toLowerCase() !== expected.metadataHash.toLowerCase()) continue;
        }
        eventId = String(parsed.args.propertyId);
        break;
      } catch { /* Ignore logs from unrelated contracts. */ }
    }
    if (!eventId || (propertyId && eventId !== propertyId)) throw new Error(`Transaction does not contain the expected ${eventName} event.`);
    const property = await this.getProperty(eventId);
    if (getAddress(property.owner) !== from || property.monthlyRent.toString() !== expected.monthlyRentWei || property.metadataHash !== expected.metadataHash.toLowerCase() || property.metadataURI !== expected.metadataURI || property.title !== expected.title || property.location !== expected.location) {
      throw new Error('Current on-chain property values do not match the submitted metadata draft.');
    }
    return { ...property, propertyId: eventId, transactionHash: transactionHash.toLowerCase(), ownerAddress: getAddress(property.owner) };
  }

  async verifyUnlistTransaction(propertyId: string, transactionHash: string): Promise<string> {
    const { contract, receipt, from } = await this.successfulTransaction(transactionHash);
    let matchingEvent = false;
    for (const log of receipt.logs) {
      try {
        if (log.address.toLowerCase() !== this.contractAddress.toLowerCase()) continue;
        const parsed = contract.interface.parseLog(log);
        if (parsed?.name === 'PropertyAvailabilityChanged' && String(parsed.args.propertyId) === propertyId && parsed.args.isAvailable === false) matchingEvent = true;
      } catch { /* Ignore unrelated logs. */ }
    }
    const property = await this.getProperty(propertyId);
    if (!matchingEvent || getAddress(property.owner) !== from || property.isAvailable || property.activeAgreementId !== 0n) throw new Error('A confirmed owner unlisting transaction is required before archiving.');
    return getAddress(property.owner).toLowerCase();
  }
}
