import assert from 'node:assert/strict'
import test from 'node:test'
import { assertWalletSession, nonceTransactionError, TransactionInProgressError, submitAndConfirm, withAccountTransaction } from './transactionCoordinator.js'

const account = '0x1111111111111111111111111111111111111111'
const secondAccount = '0x2222222222222222222222222222222222222222'

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

test('same-account transactions are serialized; another account has an independent lock', async () => {
  const gate = deferred()
  const first = withAccountTransaction(account, () => gate.promise)
  await assert.rejects(withAccountTransaction(account, async () => 'duplicate'), TransactionInProgressError)
  assert.equal(await withAccountTransaction(secondAccount, async () => 'other account'), 'other account')
  gate.resolve('first confirmed')
  assert.equal(await first, 'first confirmed')
  assert.equal(await withAccountTransaction(account, async () => 'next confirmed'), 'next confirmed')
})

test('a failed transaction releases the account lock for the next attempt', async () => {
  await assert.rejects(withAccountTransaction(account, async () => { throw new Error('RPC failed') }), /RPC failed/)
  assert.equal(await withAccountTransaction(account, async () => 'retry'), 'retry')
})

test('submission records pending, confirmed, and failed states and waits for receipts', async () => {
  const states = []
  const wait = deferred()
  const running = submitAndConfirm(async () => ({ hash: '0xabc', wait: () => wait.promise }), { onState: (state) => states.push(state.status) })
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(states, ['signing', 'pending'])
  wait.resolve({ status: 1 })
  await running
  assert.deepEqual(states, ['signing', 'pending', 'confirmed'])

  const failedStates = []
  await assert.rejects(submitAndConfirm(async () => ({ hash: '0xdef', wait: async () => ({ status: 0 }) }), { onState: (state) => failedStates.push(state.status) }), /reverted/)
  assert.deepEqual(failedStates, ['signing', 'pending', 'failed'])
})

test('submission is blocked when the wallet account or network changed after signer creation', () => {
  assert.throws(() => assertWalletSession({ address: secondAccount, chainId: 31337 }, account), /account changed/)
  assert.throws(() => assertWalletSession({ address: account, chainId: 1 }, account), /network changed/)
  assert.throws(() => assertWalletSession(null, account), /disconnected/)
  assert.doesNotThrow(() => assertWalletSession({ address: account, chainId: 31337 }, account))
})

test('nonce errors explain pending-transaction and local-node recovery without assigning a nonce', () => {
  assert.match(nonceTransactionError({ message: 'Nonce too high. Expected nonce 1 but got 2.' }), /Hardhat was restarted/)
  assert.match(nonceTransactionError({ code: 'NONCE_EXPIRED' }), /pending transaction/)
  assert.match(nonceTransactionError({ message: 'nonce too low' }), /refresh the page/)
  assert.equal(nonceTransactionError({ message: 'execution reverted' }), null)
})
