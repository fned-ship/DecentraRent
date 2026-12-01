import assert from 'node:assert/strict'
import test from 'node:test'
import { subscribeWalletEvents } from './walletEvents.js'

test('wallet account and chain change events normalize data and unsubscribe cleanly', () => {
  const listeners = new Map()
  const ethereum = {
    on(event, callback) { listeners.set(event, callback) },
    removeListener(event, callback) { if (listeners.get(event) === callback) listeners.delete(event) },
  }
  const changes = []
  const unsubscribe = subscribeWalletEvents(ethereum, {
    onAccountsChanged: (accounts) => changes.push(['account', accounts]),
    onChainChanged: (chainId) => changes.push(['chain', chainId]),
  })
  listeners.get('accountsChanged')(['0x1111111111111111111111111111111111111111'])
  listeners.get('chainChanged')('0x7a69')
  assert.deepEqual(changes, [
    ['account', ['0x1111111111111111111111111111111111111111']],
    ['chain', 31337],
  ])
  unsubscribe()
  assert.equal(listeners.size, 0)
})
