import { useCallback, useEffect, useMemo, useState } from 'react'
import * as wallet from '../services/walletService.js'
import { EXPECTED_CHAIN_ID, getNetworkName } from '../config/networks.js'
import { WalletContext } from './walletContext.js'

export function WalletProvider({ children }) {
  const [address, setAddress] = useState(null)
  const [chainId, setChainId] = useState(null)
  const [status, setStatus] = useState('idle') // 'idle' | 'connecting' | 'connected'
  const [error, setError] = useState(null)

  const reset = useCallback(() => {
    wallet.clearSession()
    setAddress(null)
    setChainId(null)
    setStatus('idle')
  }, [])

  const connect = useCallback(async () => {
    setError(null)
    setStatus('connecting')
    try {
      const session = await wallet.requestConnection()
      wallet.saveSession()
      setAddress(session.address)
      setChainId(session.chainId)
      setStatus('connected')
    } catch (e) {
      setStatus('idle')
      setError(wallet.toWalletError(e).message)
    }
  }, [])

  const disconnect = useCallback(async () => {
    await wallet.revokePermissions()
    reset()
    setError(null)
  }, [reset])

  const switchNetwork = useCallback(async () => {
    setError(null)
    try {
      await wallet.switchToExpectedNetwork()
      // The new chain ID arrives through the 'chainChanged' listener below.
    } catch (e) {
      setError(wallet.toWalletError(e).message)
    }
  }, [])

  const clearError = useCallback(() => setError(null), [])

  // Restore a previous session after a page reload (no popup).
  useEffect(() => {
    if (!wallet.isWalletInstalled() || !wallet.hasSession()) return undefined
    let cancelled = false
    wallet
      .readSession()
      .then((session) => {
        if (cancelled) return
        if (session) {
          setAddress(session.address)
          setChainId(session.chainId)
          setStatus('connected')
        } else {
          wallet.clearSession()
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  // While connected, react to account and network changes made inside MetaMask.
  useEffect(() => {
    if (status !== 'connected') return undefined
    return wallet.subscribe({
      onAccountsChanged: (accounts) => {
        if (accounts.length === 0) {
          reset() // wallet locked or site disconnected from MetaMask
        } else {
          setAddress(accounts[0])
        }
      },
      onChainChanged: (newChainId) => setChainId(newChainId),
    })
  }, [status, reset])

  const value = useMemo(
    () => ({
      address,
      chainId,
      status,
      error,
      isWalletInstalled: wallet.isWalletInstalled(),
      isConnected: status === 'connected',
      isConnecting: status === 'connecting',
      isCorrectNetwork: chainId === EXPECTED_CHAIN_ID,
      networkName: chainId ? getNetworkName(chainId) : null,
      connect,
      disconnect,
      switchNetwork,
      clearError,
    }),
    [address, chainId, status, error, connect, disconnect, switchNetwork, clearError],
  )

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
}