const activeAccounts = new Set()
const EXPECTED_CHAIN_ID = 31337

export class TransactionInProgressError extends Error {
  constructor() {
    super('A transaction for this wallet is already pending. Wait for it to finish before submitting another.')
    this.name = 'TransactionInProgressError'
  }
}

export class WalletSessionChangedError extends Error {
  constructor(message) {
    super(message)
    this.name = 'WalletSessionChangedError'
  }
}

export function assertWalletSession(session, signerAddress) {
  if (!session) throw new WalletSessionChangedError('MetaMask is disconnected. Reconnect your wallet before submitting.')
  if (session.address.toLowerCase() !== signerAddress.toLowerCase()) {
    throw new WalletSessionChangedError('The MetaMask account changed before submission. Review the selected account and retry.')
  }
  if (session.chainId !== EXPECTED_CHAIN_ID) {
    throw new WalletSessionChangedError('The MetaMask network changed before submission. Switch to Hardhat Local (chain ID 31337) and retry.')
  }
}

export function nonceTransactionError(error) {
  const code = error?.code ?? error?.info?.error?.code
  const message = [error?.shortMessage, error?.message, error?.info?.error?.message, error?.error?.message].filter(Boolean).join(' ')
  if (code === 'NONCE_EXPIRED' || /nonce too high/i.test(message)) {
    return 'The local chain rejected a nonce ahead of its current account state. Wait for any pending transaction; if Hardhat was restarted, clear this local account’s activity in MetaMask, reconnect, and retry.'
  }
  if (/nonce too low|already known/i.test(message)) {
    return 'This account nonce may already be used by a pending or confirmed transaction. Check MetaMask activity and refresh the page before retrying.'
  }
  return null
}

function accountKey(account) {
  if (typeof account !== 'string' || !/^0x[0-9a-f]{40}$/i.test(account)) {
    throw new Error('A valid connected wallet account is required before submitting a transaction.')
  }
  return account.toLowerCase()
}

export async function withAccountTransaction(account, operation) {
  const key = accountKey(account)
  if (activeAccounts.has(key)) throw new TransactionInProgressError()
  activeAccounts.add(key)

  const execute = async () => {
    try {
      return await operation()
    } finally {
      activeAccounts.delete(key)
    }
  }

  const locks = globalThis.navigator?.locks
  if (!locks?.request) return execute()

  try {
    return await locks.request(`decentrarent:transaction:${key}`, { mode: 'exclusive', ifAvailable: true }, (lock) => {
      if (!lock) throw new TransactionInProgressError()
      return execute()
    })
  } catch (error) {
    activeAccounts.delete(key)
    throw error
  }
}

export async function submitAndConfirm(send, { onState, onSubmitted } = {}) {
  let hash = ''
  onState?.({ status: 'signing', hash, error: '' })
  try {
    const transaction = await send()
    hash = transaction.hash
    onState?.({ status: 'pending', hash, error: '' })
    onSubmitted?.(transaction)
    const receipt = await transaction.wait()
    if (!receipt || receipt.status !== 1) throw new Error('The blockchain transaction reverted.')
    onState?.({ status: 'confirmed', hash, error: '' })
    return { transaction, receipt }
  } catch (error) {
    onState?.({ status: 'failed', hash, error: error instanceof Error ? error.message : 'Transaction failed.' })
    throw error
  }
}
