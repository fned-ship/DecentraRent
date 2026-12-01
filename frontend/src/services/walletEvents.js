import { getAddress } from 'ethers'

export function subscribeWalletEvents(ethereum, { onAccountsChanged, onChainChanged } = {}) {
  if (!ethereum?.on) return () => {}

  const handleAccounts = (accounts) => onAccountsChanged?.(accounts.map((account) => getAddress(account)))
  const handleChain = (chainIdHex) => onChainChanged?.(Number(chainIdHex))
  ethereum.on('accountsChanged', handleAccounts)
  ethereum.on('chainChanged', handleChain)

  return () => {
    ethereum.removeListener('accountsChanged', handleAccounts)
    ethereum.removeListener('chainChanged', handleChain)
  }
}
