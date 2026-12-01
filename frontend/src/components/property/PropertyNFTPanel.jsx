import { useCallback, useEffect, useRef, useState } from 'react'
import { useWallet } from '../../hooks/useWallet.js'
import Button from '../ui/Button.jsx'
import { fetchPropertyNft, hasNftContractConfiguration, transferPropertyNft } from '../../services/propertyNftService.js'
import TransactionFeedback from '../ui/TransactionFeedback.jsx'

export default function PropertyNFTPanel({ propertyId }) {
  const { address, isConnected, isCorrectNetwork } = useWallet()
  const [nft, setNft] = useState(null)
  const [loadedPropertyId, setLoadedPropertyId] = useState(null)
  const [recipient, setRecipient] = useState('')
  const [busy, setBusy] = useState(false)
  const transferLock = useRef(false)
  const [transaction, setTransaction] = useState({ status: 'idle', hash: '', error: '' })
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const refresh = useCallback(async (signal) => {
    setError('')
    try {
      setNft(await fetchPropertyNft(propertyId, signal))
    } catch (e) {
      if (e.name !== 'AbortError') {
        setError(e.status === 404
          ? 'This preview listing is not registered on the configured local blockchain, so it has no NFT yet.'
          : e.message)
      }
    } finally {
      if (!signal?.aborted) setLoadedPropertyId(propertyId)
    }
  }, [propertyId])

  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => void refresh(controller.signal), 0)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [refresh])

  const isOwner = Boolean(address && nft?.ownerAddress && address.toLowerCase() === nft.ownerAddress.toLowerCase())
  const canTransfer = isConnected && isCorrectNetwork && isOwner && hasNftContractConfiguration()
  const loading = loadedPropertyId !== propertyId

  async function handleTransfer(event) {
    event.preventDefault()
    if (transferLock.current) return
    transferLock.current = true
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await transferPropertyNft(nft.tokenId, recipient.trim(), { onState: setTransaction })
      setMessage('Transfer confirmed on the local blockchain.')
      setRecipient('')
      await refresh()
    } catch (e) {
      const message = e.message
      setError('')
      setTransaction((current) => ({ status: 'failed', hash: current.hash, error: message }))
    } finally {
      transferLock.current = false
      setBusy(false)
    }
  }

  return (
    <section className="mt-8 rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="property-nft-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="property-nft-title" className="text-lg font-semibold text-slate-900">Property NFT</h2>
          <p className="mt-1 text-sm text-slate-500">A digital record for this educational prototype; it is not legal real-estate title.</p>
        </div>
        {nft?.hasNft && <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">Minted</span>}
      </div>

      {loading && <p className="mt-4 text-sm text-slate-500">Checking the local chain…</p>}
      {!loading && error && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{error}</p>}
      {!loading && nft?.hasNft === false && (
        <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{nft.message} Register this property on the configured local blockchain to mint its NFT.</p>
      )}
      {!loading && nft?.hasNft && (
        <>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-slate-500">Token ID</dt><dd className="font-mono text-slate-900">{nft.tokenId}</dd></div>
            <div><dt className="text-slate-500">Current on-chain owner</dt><dd className="break-all font-mono text-slate-900">{nft.ownerAddress}</dd></div>
            <div className="sm:col-span-2"><dt className="text-slate-500">Metadata URI</dt><dd><a className="break-all text-brand-700 underline" href={nft.metadataURI} target="_blank" rel="noreferrer">{nft.metadataURI}</a></dd></div>
            <div className="sm:col-span-2"><dt className="text-slate-500">SHA-256 integrity</dt><dd className={nft.integrity?.verified && nft.associationVerified ? 'text-emerald-700' : 'text-amber-700'}>{nft.integrity?.verified && nft.associationVerified ? 'Verified against the property record and chain.' : !nft.metadataRecordAvailable ? 'NFT ownership is read from the blockchain, but no confirmed MongoDB metadata record is available to verify.' : 'The NFT association or metadata needs attention.'}</dd></div>
          </dl>

          {canTransfer && (
            <form onSubmit={handleTransfer} className="mt-5 flex flex-col gap-3 sm:flex-row">
              <label className="sr-only" htmlFor={`nft-recipient-${propertyId}`}>Recipient wallet address</label>
              <input
                id={`nft-recipient-${propertyId}`}
                value={recipient}
                onChange={(event) => setRecipient(event.target.value)}
                placeholder="Recipient wallet address"
                className="min-w-0 flex-1 rounded-lg border-0 px-3 py-2 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-600 focus:outline-none"
                required
              />
              <Button type="submit" disabled={busy}>{transaction.status === 'pending' ? 'Waiting for confirmation…' : busy ? 'Waiting for MetaMask…' : 'Transfer NFT'}</Button>
            </form>
          )}
          {isConnected && isCorrectNetwork && !isOwner && <p className="mt-3 text-xs text-slate-500">Only the current NFT owner can initiate a transfer.</p>}
          {isConnected && !isCorrectNetwork && <p className="mt-3 text-xs text-amber-700">Switch MetaMask to Hardhat Local (31337) to transfer.</p>}
        </>
      )}
      {message && <p className="mt-3 text-sm text-emerald-700" role="status">{message}</p>}
      <TransactionFeedback {...transaction} />
      {error && !loading && nft && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
    </section>
  )
}
