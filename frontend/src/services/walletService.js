import { BrowserProvider, getAddress } from 'ethers'
import { EXPECTED_CHAIN_ID, LOCAL_NETWORK_PARAMS } from '../config/networks.js'

const SESSION_KEY = 'decentrarent:wallet-session'

export const WalletErrorCode = Object.freeze({
  NOT_INSTALLED: 'NOT_INSTALLED',
  USER_REJECTED: 'USER_REJECTED',
  REQUEST_PENDING: 'REQUEST_PENDING',
  NO_ACCOUNT: 'NO_ACCOUNT',
  UNKNOWN_NETWORK: 'UNKNOWN_NETWORK',
  UNKNOWN: 'UNKNOWN',
})

export class WalletError extends Error {
  constructor(code, message, cause) {
    super(message)
    this.name = 'WalletError'
    this.code = code
    this.cause = cause
  }
}

// Turns any MetaMask / Ethers error into a WalletError with a readable message.
export function toWalletError(error) {
  if (error instanceof WalletError) return error

  const code = error?.code ?? error?.data?.originalError?.code
  if (code === 4001 || code === 'ACTION_REJECTED') {
    return new WalletError(
      WalletErrorCode.USER_REJECTED,
      'You rejected the request in MetaMask. Click "Connect Wallet" to try again.',
      error,
    )
  }
  if (code === -32002) {
    return new WalletError(
      WalletErrorCode.REQUEST_PENDING,
      'A MetaMask request is already open. Open the MetaMask extension and complete or cancel it.',
      error,
    )
  }
  if (code === 4902) {
    return new WalletError(
      WalletErrorCode.UNKNOWN_NETWORK,
      'This network is not added to MetaMask yet. Add it manually (see the README).',
      error,
    )
  }
  return new WalletError(
    WalletErrorCode.UNKNOWN,
    error?.message ? `Wallet error: ${error.message}` : 'Something went wrong while talking to the wallet.',
    error,
  )
}

export function getEthereum() {
  return typeof window !== 'undefined' ? window.ethereum : undefined
}

export function isWalletInstalled() {
  return Boolean(getEthereum())
}

function requireEthereum() {
  const ethereum = getEthereum()
  if (!ethereum) {
    throw new WalletError(
      WalletErrorCode.NOT_INSTALLED,
      'MetaMask was not detected. Install the MetaMask extension, then reload this page.',
    )
  }
  return ethereum
}

async function readChainId(ethereum) {
  return Number(await ethereum.request({ method: 'eth_chainId' }))
}

// Opens the MetaMask popup if needed and returns { address, chainId }.
export async function requestConnection() {
  const ethereum = requireEthereum()
  try {
    const accounts = await ethereum.request({ method: 'eth_requestAccounts' })
    if (!accounts?.length) {
      throw new WalletError(
        WalletErrorCode.NO_ACCOUNT,
        'No account is available. Unlock MetaMask and select an account.',
      )
    }
    return { address: getAddress(accounts[0]), chainId: await readChainId(ethereum) }
  } catch (error) {
    throw toWalletError(error)
  }
}

// Reads the already-authorized account without any popup. Returns null if none.
export async function readSession() {
  const ethereum = getEthereum()
  if (!ethereum) return null
  const accounts = await ethereum.request({ method: 'eth_accounts' })
  if (!accounts?.length) return null
  return { address: getAddress(accounts[0]), chainId: await readChainId(ethereum) }
}

// Best effort: asks MetaMask to forget this site's account permission.
export async function revokePermissions() {
  const ethereum = getEthereum()
  if (!ethereum) return
  try {
    await ethereum.request({ method: 'wallet_revokePermissions', params: [{ eth_accounts: {} }] })
  } catch {
    // Unsupported by this wallet: clearing the app session is still enough.
  }
}

// Switches MetaMask to the expected chain, adding the local network if it is unknown.
export async function switchToExpectedNetwork() {
  const ethereum = requireEthereum()
  const chainIdHex = `0x${EXPECTED_CHAIN_ID.toString(16)}`
  try {
    await ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: chainIdHex }] })
  } catch (error) {
    const code = error?.code ?? error?.data?.originalError?.code
    const canAdd = EXPECTED_CHAIN_ID === Number(LOCAL_NETWORK_PARAMS.chainId)
    if (code === 4902 && canAdd) {
      try {
        await ethereum.request({ method: 'wallet_addEthereumChain', params: [LOCAL_NETWORK_PARAMS] })
        return
      } catch (addError) {
        throw toWalletError(addError)
      }
    }
    throw toWalletError(error)
  }
}

// Listens to MetaMask events. Returns an unsubscribe function.
export function subscribe({ onAccountsChanged, onChainChanged }) {
  const ethereum = getEthereum()
  if (!ethereum?.on) return () => {}

  const handleAccounts = (accounts) => onAccountsChanged?.(accounts.map((a) => getAddress(a)))
  const handleChain = (chainIdHex) => onChainChanged?.(Number(chainIdHex))

  ethereum.on('accountsChanged', handleAccounts)
  ethereum.on('chainChanged', handleChain)
  return () => {
    ethereum.removeListener('accountsChanged', handleAccounts)
    ethereum.removeListener('chainChanged', handleChain)
  }
}

// Fresh provider per call: a cached one throws "network changed" after a chain switch.
export function getBrowserProvider() {
  return new BrowserProvider(requireEthereum())
}

// Used from Phase 6 on, to sign contract transactions.
export function getSigner() {
  return getBrowserProvider().getSigner()
}

// Remembers (in this browser only) that the user connected, to restore the session on reload.
export function hasSession() {
  try {
    return localStorage.getItem(SESSION_KEY) === '1'
  } catch {
    return false
  }
}

export function saveSession() {
  try {
    localStorage.setItem(SESSION_KEY, '1')
  } catch {
    // Storage unavailable (private mode): the session just won't survive a reload.
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    // Nothing to clear.
  }
}