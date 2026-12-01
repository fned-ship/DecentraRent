import { Contract, Interface, JsonRpcProvider, isAddress } from 'ethers'
import { EXPECTED_CHAIN_ID, LOCAL_RPC_URL } from '../config/networks.js'
import { getSigner, isWalletInstalled } from './walletService.js'
import { nonceTransactionError } from './transactionCoordinator.js'

export const CONTRACT_ADDRESS = import.meta.env.VITE_DECENTRARENT_ADDRESS ?? ''

export const DECENTRARENT_ABI = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function paused() view returns (bool)',
  'function BILLING_PERIOD() view returns (uint64)',
  'function GRACE_PERIOD() view returns (uint64)',
  'function ACTIVATION_PERIOD() view returns (uint64)',
  'function getPropertyCount() view returns (uint256)',
  'function getProperties(uint256 offset,uint256 limit) view returns ((uint256 id,address owner,uint64 createdAt,uint32 version,bool isAvailable,uint256 monthlyRent,uint256 activeAgreementId,bytes32 metadataHash,string title,string location,string metadataURI)[])',
  'function getProperty(uint256 propertyId) view returns ((uint256 id,address owner,uint64 createdAt,uint32 version,bool isAvailable,uint256 monthlyRent,uint256 activeAgreementId,bytes32 metadataHash,string title,string location,string metadataURI))',
  'function getPropertiesByOwner(address account) view returns ((uint256 id,address owner,uint64 createdAt,uint32 version,bool isAvailable,uint256 monthlyRent,uint256 activeAgreementId,bytes32 metadataHash,string title,string location,string metadataURI)[])',
  'function getRentalRequestsByTenant(address tenant) view returns ((uint256 id,uint256 propertyId,address tenant,uint8 durationMonths,uint8 status,uint64 createdAt,uint32 propertyVersion)[])',
  'function getRentalRequestsByOwner(address propertyOwner) view returns ((uint256 id,uint256 propertyId,address tenant,uint8 durationMonths,uint8 status,uint64 createdAt,uint32 propertyVersion)[])',
  'function getRentalAgreementsByTenant(address tenant) view returns ((uint256 id,uint256 propertyId,uint256 requestId,address owner,address tenant,uint256 monthlyRent,uint256 deposit,uint8 durationMonths,uint64 createdAt,uint64 activationDeadline,uint64 startDate,uint64 endDate,uint8 paidPeriods,uint8 status,uint8 cancelReason)[])',
  'function getRentalAgreementsByOwner(address propertyOwner) view returns ((uint256 id,uint256 propertyId,uint256 requestId,address owner,address tenant,uint256 monthlyRent,uint256 deposit,uint8 durationMonths,uint64 createdAt,uint64 activationDeadline,uint64 startDate,uint64 endDate,uint8 paidPeriods,uint8 status,uint8 cancelReason)[])',
  'function getRentalAgreement(uint256 agreementId) view returns ((uint256 id,uint256 propertyId,uint256 requestId,address owner,address tenant,uint256 monthlyRent,uint256 deposit,uint8 durationMonths,uint64 createdAt,uint64 activationDeadline,uint64 startDate,uint64 endDate,uint8 paidPeriods,uint8 status,uint8 cancelReason))',
  'function getPaymentHistory(uint256 agreementId) view returns ((uint256 agreementId,uint8 periodIndex,address tenant,uint256 amount,uint64 timestamp,bool late)[])',
  'function propertyTokenId(uint256 propertyId) view returns (uint256)',
  'function ownerOf(uint256 tokenId) view returns (address)',
  'function tokenURI(uint256 tokenId) view returns (string)',
  'function pendingWithdrawals(address account) view returns (uint256)',
  'function isRequestStale(uint256 requestId) view returns (bool)',
  'function registerProperty((string title,string location,uint256 monthlyRent,bytes32 metadataHash,string metadataURI) input) returns (uint256 propertyId)',
  'function updateProperty(uint256 propertyId,(string title,string location,uint256 monthlyRent,bytes32 metadataHash,string metadataURI) input)',
  'function changePropertyAvailability(uint256 propertyId,bool isAvailable)',
  'function createRentalRequest(uint256 propertyId,uint8 durationMonths) returns (uint256 requestId)',
  'function acceptRentalRequest(uint256 requestId) returns (uint256 agreementId)',
  'function rejectRentalRequest(uint256 requestId)',
  'function cancelRentalRequest(uint256 requestId)',
  'function activateAgreement(uint256 agreementId) payable',
  'function payMonthlyRent(uint256 agreementId) payable',
  'function cancelExpiredAgreement(uint256 agreementId)',
  'function cancelPendingAgreement(uint256 agreementId)',
  'function terminateForDefault(uint256 agreementId)',
  'function completeAgreement(uint256 agreementId)',
  'function withdraw()',
  'function safeTransferFrom(address from,address to,uint256 tokenId)',
  'event PropertyRegistered(uint256 indexed propertyId,address indexed propertyOwner,uint256 monthlyRent,bytes32 metadataHash)',
  'event RentalRequestCreated(uint256 indexed requestId,uint256 indexed propertyId,address indexed tenant,uint8 durationMonths,uint32 propertyVersion)',
  'event RentalRequestAccepted(uint256 indexed requestId,uint256 indexed propertyId,uint256 indexed agreementId)',
  'event RentalAgreementCreated(uint256 indexed agreementId,uint256 indexed requestId,uint256 indexed propertyId,address owner,address tenant,uint256 monthlyRent,uint256 deposit,uint8 durationMonths,uint64 activationDeadline)',
  'event RentalAgreementActivated(uint256 indexed agreementId,uint64 startDate,uint64 endDate,uint256 deposit)',
  'event RentPaid(uint256 indexed agreementId,uint8 indexed periodIndex,address indexed tenant,uint256 amount,uint64 timestamp,bool late)',
  'event BalanceWithdrawn(address indexed beneficiary,uint256 amount)',
]

export const contractInterface = new Interface(DECENTRARENT_ABI)

export function hasContractConfiguration() {
  return isAddress(CONTRACT_ADDRESS) && CONTRACT_ADDRESS !== '0x0000000000000000000000000000000000000000'
}

function requireContractConfiguration() {
  if (!hasContractConfiguration()) throw new Error('Set VITE_DECENTRARENT_ADDRESS to the active local Ignition deployment address, then restart Vite.')
}

export function getReadContract() {
  requireContractConfiguration()
  return new Contract(CONTRACT_ADDRESS, DECENTRARENT_ABI, new JsonRpcProvider(LOCAL_RPC_URL))
}

export async function getWriteContract() {
  requireContractConfiguration()
  if (!isWalletInstalled()) throw new Error('MetaMask was not detected. Install it and reload the application.')
  const signer = await getSigner()
  const network = await signer.provider.getNetwork()
  if (network.chainId !== BigInt(EXPECTED_CHAIN_ID) || network.chainId !== 31337n) {
    throw new Error('Switch MetaMask to the local Hardhat network (chain ID 31337) before submitting transactions.')
  }
  return new Contract(CONTRACT_ADDRESS, DECENTRARENT_ABI, signer)
}

export function transactionError(error) {
  const code = error?.code ?? error?.info?.error?.code
  if (code === 4001 || code === 'ACTION_REJECTED') return 'You rejected the transaction in MetaMask.'
  if (code === 'INSUFFICIENT_FUNDS') return 'This local account does not have enough test ETH for the value and gas.'
  if (error?.name === 'TransactionInProgressError' || error?.name === 'WalletSessionChangedError') return error.message
  const nonceMessage = nonceTransactionError(error)
  if (nonceMessage) return nonceMessage
  const data = error?.data ?? error?.info?.error?.data ?? error?.error?.data
  try {
    const parsed = data ? contractInterface.parseError(data) : null
    const friendly = {
      PropertyUnavailable: 'This property is not available for that action.',
      CannotRequestOwnProperty: 'You cannot request your own property.',
      DuplicateOpenRequest: 'You already have an open request for this property.',
      PropertyHasOpenRequests: 'This property has open rental requests.',
      PropertyLocked: 'This property is reserved by a pending or active agreement.',
      StaleRentalRequest: 'This request is stale because the property terms changed.',
      ActivationDeadlinePassed: 'The agreement activation window has expired.',
      NoDefaultToTerminate: 'The payment grace period has not expired yet.',
      AgreementTermNotComplete: 'The agreement term has not ended yet.',
      UnpaidRentPeriods: 'All scheduled rent periods must be paid before completion.',
      InvalidDuration: 'Choose a rental duration from 1 to 12 months.',
      IncorrectPayment: 'The ETH amount does not match the exact payment required.',
      ERC721InsufficientApproval: 'Only the current NFT owner can transfer this property.',
    }
    if (parsed && friendly[parsed.name]) return friendly[parsed.name]
  } catch { /* use the wallet/provider message */ }
  if (error?.shortMessage) return error.shortMessage
  if (error?.reason) return error.reason
  return 'The transaction failed. Check the wallet, network, property state, and required test ETH.'
}
