import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import Container from '../components/ui/Container.jsx'
import Card from '../components/ui/Card.jsx'
import Button from '../components/ui/Button.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import PropertyImage from '../components/property/PropertyImage.jsx'
import PropertyNFTPanel from '../components/property/PropertyNFTPanel.jsx'
import PropertyForm from '../components/property/PropertyForm.jsx'
import BackendNotice from '../components/ui/BackendNotice.jsx'
import TransactionFeedback from '../components/ui/TransactionFeedback.jsx'
import ConnectButton from '../components/wallet/ConnectButton.jsx'
import { useWallet } from '../hooks/useWallet.js'
import { useTransaction } from '../hooks/useTransaction.js'
import { loadPropertyDetails, getPropertyImageUrl } from '../services/decentraRentService.js'
import { api } from '../services/apiService.js'
import { formatWei } from '../utils/format.js'

export default function PropertyDetails() {
  const { propertyId } = useParams()
  const { address, isConnected, isCorrectNetwork, switchNetwork } = useWallet()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [months, setMonths] = useState(6)
  const [editing, setEditing] = useState(false)
  const [verification, setVerification] = useState(null)
  const [verificationMessage, setVerificationMessage] = useState('')
  const tx = useTransaction()
  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await loadPropertyDetails(propertyId)
      setData(result)
      setVerification(result.property.verification ?? null)
    } catch (failure) { setError(failure.message) }
    finally { setLoading(false) }
  }, [propertyId])

  useEffect(() => { void refresh() }, [refresh])

  async function verifyMetadata() {
    setVerificationMessage('')
    try {
      setVerification(await api.verifyProperty(propertyId))
      setVerificationMessage('Metadata verification completed against the current chain state.')
    } catch (failure) { setVerificationMessage(failure.message) }
  }

  async function requestRental() {
    try {
      await tx.run('createRentalRequest', [BigInt(propertyId), months])
      await refresh()
    } catch { /* transaction feedback contains the readable failure */ }
  }

  async function toggleAvailability() {
    try {
      await tx.run('changePropertyAvailability', [BigInt(propertyId), !property.isAvailable])
      await refresh()
    } catch { /* transaction feedback contains the readable failure */ }
  }

  if (loading && !data) return <Container><p className="py-16 text-center text-slate-500">Loading property from the local blockchain…</p></Container>
  if (error && !data) return <Container><EmptyState title="Property could not be loaded" description={error}><Link to="/properties"><Button>Back to properties</Button></Link></EmptyState></Container>
  const property = data?.property
  if (!property) return null

  const isOwner = Boolean(address && property.owner.toLowerCase() === address.toLowerCase())
  const canManage = isOwner && isCorrectNetwork && BigInt(property.activeAgreementId) === 0n
  return (
    <Container>
      <Link to="/properties" className="text-sm text-brand-600 hover:underline">Back to properties</Link>
      <BackendNotice message={data.backendError} />
      {data.metadataMissing && !data.backendError && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">No confirmed MongoDB metadata record is linked to this on-chain property yet. The contract title, location, rent, and owner below come directly from the blockchain.</p>}

      <div className="mt-4 grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <PropertyImage id={property.id} src={getPropertyImageUrl(property)} alt={property.title} className="h-72 rounded-xl" />
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">{property.title}</h1>
            <StatusBadge status={property.status} />
          </div>
          <p className="mt-1 text-slate-500">{property.location || 'Location not supplied'}</p>
          <p className="mt-2 text-sm text-slate-500">On-chain property ID <span className="font-mono">{property.id}</span> · Version {property.version}</p>

          <dl className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg bg-white p-4 ring-1 ring-slate-200"><dt className="text-xs text-slate-500">Monthly rent</dt><dd className="mt-1 font-semibold">{formatWei(property.monthlyRentWei)}</dd></div>
            <div className="rounded-lg bg-white p-4 ring-1 ring-slate-200"><dt className="text-xs text-slate-500">Property owner (on-chain)</dt><dd className="mt-1 break-all font-mono text-sm">{property.owner}</dd></div>
          </dl>

          <h2 className="mt-8 text-lg font-semibold text-slate-900">About this property</h2>
          <p className="mt-2 whitespace-pre-wrap text-slate-600">{property.description || 'No off-chain description is available.'}</p>
          {property.amenities?.length > 0 && <><h2 className="mt-8 text-lg font-semibold text-slate-900">Amenities</h2><ul className="mt-3 flex flex-wrap gap-2">{property.amenities.map((amenity) => <li key={amenity} className="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700">{amenity}</li>)}</ul></>}

          <section className="mt-8 rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="integrity-title">
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="integrity-title" className="text-lg font-semibold">Metadata integrity</h2><Button size="sm" variant="secondary" onClick={verifyMetadata} disabled={!property.metadataRecordAvailable}>Verify metadata</Button></div>
            {verification ? <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-slate-500">Status</dt><dd className={verification.verified ? 'font-medium text-emerald-700' : 'font-medium text-amber-700'}>{verification.verified ? 'Verified against the current chain state' : 'Not verified or mismatch detected'}</dd></div>
              <div><dt className="text-slate-500">File hashes</dt><dd>{verification.fileHashesMatch ? 'Match' : 'Unavailable or mismatched'}</dd></div>
              <div className="break-all"><dt className="text-slate-500">Expected SHA-256</dt><dd className="font-mono text-xs">{verification.storedHash ?? property.metadataHash}</dd></div>
              <div className="break-all"><dt className="text-slate-500">Calculated SHA-256</dt><dd className="font-mono text-xs">{verification.calculatedHash ?? 'Unavailable'}</dd></div>
              <div className="break-all sm:col-span-2"><dt className="text-slate-500">On-chain SHA-256</dt><dd className="font-mono text-xs">{verification.onChainHash ?? property.metadataHash}</dd></div>
            </dl> : <p className="mt-3 text-sm text-amber-800">No confirmed metadata record is available for verification. Hashing detects changes relative to an anchor; it does not prove that listing information is true.</p>}
            {verificationMessage && <p className="mt-3 text-sm text-slate-600" role="status">{verificationMessage}</p>}
          </section>

          <PropertyNFTPanel propertyId={propertyId} />
          {isOwner && canManage && <div className="mt-6 flex flex-wrap gap-3">{property.isAvailable && <Button variant="secondary" onClick={() => setEditing((value) => !value)}>{editing ? 'Close editor' : 'Update property metadata'}</Button>}<Button variant="secondary" onClick={toggleAvailability} disabled={tx.busy}>{property.isAvailable ? 'Unlist property' : 'List property'}</Button></div>}
          {editing && isOwner && <div className="mt-5"><PropertyForm property={property} onClose={() => setEditing(false)} onSaved={refresh} /></div>}
        </div>

        <aside>
          <Card className="lg:sticky lg:top-24">
            <p className="text-sm text-slate-500">Monthly rent</p>
            <p className="text-3xl font-bold text-slate-900">{formatWei(property.monthlyRentWei)}</p>
            <label className="mt-5 block text-sm font-medium text-slate-700">Rental duration<select value={months} onChange={(event) => setMonths(Number(event.target.value))} className="mt-1 block w-full rounded-lg border-0 bg-white px-3 py-2 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-600 focus:outline-none">{Array.from({ length: 12 }, (_, index) => index + 1).map((month) => <option key={month} value={month}>{month} {month === 1 ? 'month' : 'months'}</option>)}</select></label>
            <dl className="mt-5 space-y-2 text-sm"><div className="flex justify-between"><dt className="text-slate-500">Security deposit</dt><dd className="font-medium">{formatWei(property.monthlyRentWei)}</dd></div><div className="flex justify-between"><dt className="text-slate-500">Due at activation</dt><dd className="font-medium">{formatWei(BigInt(property.monthlyRentWei) * 2n)}</dd></div><div className="flex justify-between border-t border-slate-100 pt-2"><dt className="text-slate-500">Rent over term</dt><dd className="font-medium">{formatWei(BigInt(property.monthlyRentWei) * BigInt(months))}</dd></div></dl>
            {!isConnected ? <div className="mt-6"><ConnectButton /></div> : !isCorrectNetwork ? <Button className="mt-6 w-full" onClick={switchNetwork}>Switch to Hardhat Local</Button> : !isOwner ? <Button className="mt-6 w-full" onClick={requestRental} disabled={!property.isAvailable || tx.busy}>{property.isAvailable ? 'Request to rent' : 'Not available'}</Button> : <p className="mt-6 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Connected as the property owner. Tenant requests are disabled for your own property.</p>}
            <p className="mt-4 border-t border-slate-100 pt-4 text-xs text-slate-500">Transactions use local test ETH. The contract enforces availability, ownership, timing, and payment rules.</p>
          </Card>
          <TransactionFeedback {...tx} />
        </aside>
      </div>
    </Container>
  )
}
