// Chain the frontend expects. Hardhat's local network always uses 31337.
export const EXPECTED_CHAIN_ID = Number(import.meta.env.VITE_CHAIN_ID ?? 31337)
export const LOCAL_RPC_URL = import.meta.env.VITE_RPC_URL ?? 'http://127.0.0.1:8545'

const NETWORK_NAMES = {
  1: 'Ethereum Mainnet',
  11155111: 'Sepolia Testnet',
  31337: 'Hardhat Local',
}

export function getNetworkName(chainId) {
  return NETWORK_NAMES[Number(chainId)] ?? `Unknown network (${chainId})`
}

// Parameters for wallet_addEthereumChain (0x7a69 = 31337)
export const LOCAL_NETWORK_PARAMS = {
  chainId: '0x7a69',
  chainName: 'Hardhat Local',
  rpcUrls: [LOCAL_RPC_URL],
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
}