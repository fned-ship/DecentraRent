import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import Container from '../components/ui/Container.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import StatCard from '../components/ui/StatCard.jsx'
import Table from '../components/ui/Table.jsx'
import Button from '../components/ui/Button.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import AgreementCard from '../components/agreement/AgreementCard.jsx'
import PropertyForm from '../components/property/PropertyForm.jsx'
import BackendNotice from '../components/ui/BackendNotice.jsx'
import TransactionFeedback from '../components/ui/TransactionFeedback.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import ConnectButton from '../components/wallet/ConnectButton.jsx'
import { useWallet } from '../hooks/useWallet.js'
import { useTransaction } from '../hooks/useTransaction.js'
import { loadOwnerDashboard } from '../services/decentraRentService.js'
import { formatWei, shortAddress } from '../utils/format.js'

export default function OwnerDashboard() {
  const { address, isConnected, isCorrectNetwork, switchNetwork } = useWallet()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editProperty, setEditProperty] = useState(null)
  const tx = useTransaction()

  const refresh = useCallback(async () => {
    if (!address) return
    setLoading(true)
    setError('')
    try { setData(await loadOwnerDashboard(address)) }
    catch (failure) { setError(failure.message) }
    finally { setLoading(false) }
  }, [address])
  useEffect(() => { void refresh() }, [refresh])

  async function action(method, id, args = []) {
    try { await tx.run(method, [BigInt(id), ...args]); await refresh() }
    catch { /* transaction feedback shows the failure */ }
  }

  const requestColumns = [
    { key: 'property', header: 'Property', render: (request) => <Link to={`/properties/${request.propertyId}`} className="font-medium text-brand-700 hover:underline">{request.propertyTitle}</Link> },
    { key: 'tenant', header: 'Tenant', render: (request) => <span className="font-mono">{shortAddress(request.tenant)}</span> },
    { key: 'duration', header: 'Duration', render: (request) => `${request.durationMonths} months` },
    { key: 'status', header: 'Status', render: (request) => <StatusBadge status={request.status} /> },
    { key: 'actions', header: 'Actions', render: (request) => request.status === 'Open' && isCorrectNetwork ? <div className="flex gap-2"><Button size="sm" disabled={tx.busy} onClick={() => action('acceptRentalRequest', request.id)}>Accept</Button><Button size="sm" variant="secondary" disabled={tx.busy} onClick={() => action('rejectRentalRequest', request.id)}>Reject</Button></div> : '—' },
  ]

  function agreementActions(agreement) {
    const now = Math.floor(Date.now() / 1000)
    const actions = []
    if (!isCorrectNetwork) return null
    if (agreement.status === 'Pending') {
      if (now > agreement.activationDeadlineTimestamp) actions.push(<Button key="expire" size="sm" variant="secondary" disabled={tx.busy} onClick={() => action('cancelExpiredAgreement', agreement.id)}>Release expired reservation</Button>)
      actions.push(<Button key="cancel" size="sm" variant="secondary" disabled={tx.busy} onClick={() => action('cancelPendingAgreement', agreement.id)}>Cancel pending agreement</Button>)
    }
    if (agreement.status === 'Active') {
      if (agreement.paidPeriods < agreement.durationMonths && now > agreement.startDateTimestamp + agreement.paidPeriods * data.billingPeriodSeconds + data.gracePeriodSeconds) actions.push(<Button key="default" size="sm" variant="secondary" disabled={tx.busy} onClick={() => action('terminateForDefault', agreement.id)}>Terminate for payment default</Button>)
      if (now >= agreement.endDateTimestamp && agreement.paidPeriods === agreement.durationMonths) actions.push(<Button key="complete" size="sm" disabled={tx.busy} onClick={() => action('completeAgreement', agreement.id)}>Complete agreement</Button>)
    }
    return actions
  }

  return (
    <Container>
      <PageHeader role="owner" title="Owner Dashboard" description="Manage on-chain listings, review rental requests, monitor agreements, and withdraw credited test ETH." actions={isConnected && isCorrectNetwork ? <Button onClick={() => { setEditProperty(null); setShowForm((value) => !value) }}>{showForm ? 'Close form' : 'Register property'}</Button> : null} />
      {!isConnected ? <EmptyState title="Connect your wallet" description="Your property list and owner permissions are read from the connected wallet."><ConnectButton /></EmptyState> : <>
        {!isCorrectNetwork && <div className="mb-5 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">Switch MetaMask to Hardhat Local before sending transactions.<Button className="ml-3" size="sm" onClick={switchNetwork}>Switch network</Button></div>}
        <BackendNotice message={data?.backendError} />
        {error && <div className="mb-5 rounded-lg bg-red-50 p-4 text-sm text-red-800" role="alert">Could not load owner data from the contract: {error}</div>}
        {showForm && <div className="mb-6"><PropertyForm onClose={() => setShowForm(false)} onSaved={refresh} /></div>}
        {editProperty && <div className="mb-6"><PropertyForm property={editProperty} onClose={() => setEditProperty(null)} onSaved={refresh} /></div>}
        {loading && <p className="mb-5 text-sm text-slate-500">Loading owner records from Hardhat Local…</p>}
        {data && <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard tone="owner" label="Properties" value={data.properties.length} />
            <StatCard tone="owner" label="Open requests" value={data.requests.filter((request) => request.status === 'Open').length} />
            <StatCard tone="owner" label="Active agreements" value={data.agreements.filter((agreement) => agreement.status === 'Active').length} />
            <StatCard tone="owner" label="Credited balance" value={formatWei(data.withdrawableWei)} hint="Local test ETH" />
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3"><Button variant="secondary" disabled={!isCorrectNetwork || tx.busy || BigInt(data.withdrawableWei) === 0n} onClick={() => void tx.run('withdraw').then(refresh).catch(() => {})}>Withdraw credited balance</Button><span className="text-xs text-slate-500">Wallet {shortAddress(address)} · owner actions are checked by the contract</span></div>
          <TransactionFeedback {...tx} />

          <h2 className="mb-3 mt-10 text-lg font-semibold text-slate-900">My properties</h2>
          {data.properties.length === 0 ? <p className="rounded-xl bg-white p-6 text-sm text-slate-600 ring-1 ring-slate-200">This wallet has no registered properties yet. Register one above; the NFT is minted in the same transaction.</p> : <div className="grid gap-4 md:grid-cols-2">{data.properties.map((property) => <div key={property.id} className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200"><div className="flex items-start justify-between gap-3"><div><Link to={`/properties/${property.id}`} className="font-semibold text-slate-900 hover:text-brand-700">{property.title}</Link><p className="mt-1 text-sm text-slate-500">#{property.id} · {property.location}</p></div><StatusBadge status={property.status} /></div><p className="mt-3 text-sm">{formatWei(property.monthlyRentWei)} / month</p><div className="mt-4 flex flex-wrap gap-2"><Button size="sm" variant="secondary" onClick={() => setEditProperty(property)} disabled={!property.isAvailable || !isCorrectNetwork}>Update metadata</Button><Button size="sm" variant="secondary" onClick={() => void action('changePropertyAvailability', property.id, [!property.isAvailable])} disabled={!isCorrectNetwork || tx.busy || BigInt(property.activeAgreementId) > 0n}>{property.isAvailable ? 'Unlist' : 'List property'}</Button></div></div>)}</div>}

          <h2 className="mb-3 mt-10 text-lg font-semibold text-slate-900">Incoming rental requests</h2>
          <Table columns={requestColumns} rows={data.requests} emptyMessage="No rental requests have been submitted for your properties." />

          <h2 className="mb-3 mt-10 text-lg font-semibold text-slate-900">Agreements</h2>
          <div className="space-y-4">{data.agreements.length ? data.agreements.map((agreement) => <AgreementCard key={agreement.id} agreement={agreement} actions={agreementActions(agreement)} />) : <p className="rounded-xl bg-white p-6 text-sm text-slate-600 ring-1 ring-slate-200">No rental agreements yet.</p>}</div>
        </>}
      </>}
    </Container>
  )
}
