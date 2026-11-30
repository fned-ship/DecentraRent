import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import Container from '../components/ui/Container.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import StatCard from '../components/ui/StatCard.jsx'
import Table from '../components/ui/Table.jsx'
import Button from '../components/ui/Button.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import AgreementCard from '../components/agreement/AgreementCard.jsx'
import BackendNotice from '../components/ui/BackendNotice.jsx'
import TransactionFeedback from '../components/ui/TransactionFeedback.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import ConnectButton from '../components/wallet/ConnectButton.jsx'
import { useWallet } from '../hooks/useWallet.js'
import { useTransaction } from '../hooks/useTransaction.js'
import { loadTenantDashboard } from '../services/decentraRentService.js'
import { formatWei, shortAddress } from '../utils/format.js'

export default function TenantDashboard() {
  const { address, isConnected, isCorrectNetwork, switchNetwork } = useWallet()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const tx = useTransaction()
  const refresh = useCallback(async () => {
    if (!address) return
    setLoading(true)
    setError('')
    try { setData(await loadTenantDashboard(address)) }
    catch (failure) { setError(failure.message) }
    finally { setLoading(false) }
  }, [address])
  useEffect(() => { void refresh() }, [refresh])

  async function act(method, id, overrides) {
    try { await tx.run(method, [BigInt(id)], overrides); await refresh() }
    catch { /* transaction feedback shows the failure */ }
  }

  const requestColumns = [
    { key: 'property', header: 'Property', render: (request) => <Link to={`/properties/${request.propertyId}`} className="font-medium text-brand-700 hover:underline">{request.propertyTitle}</Link> },
    { key: 'location', header: 'Location' },
    { key: 'duration', header: 'Requested term', render: (request) => `${request.durationMonths} months` },
    { key: 'status', header: 'Status', render: (request) => <StatusBadge status={request.status} /> },
    { key: 'actions', header: 'Actions', render: (request) => request.status === 'Open' && isCorrectNetwork ? <Button size="sm" variant="secondary" disabled={tx.busy} onClick={() => void act('cancelRentalRequest', request.id)}>Withdraw request</Button> : '—' },
  ]

  function agreementActions(agreement) {
    const now = Math.floor(Date.now() / 1000)
    if (!isCorrectNetwork) return null
    if (agreement.status === 'Pending' && now <= agreement.activationDeadlineTimestamp) {
      const activationValue = BigInt(agreement.depositWei) + BigInt(agreement.monthlyRentWei)
      return <Button key="activate" size="sm" disabled={tx.busy} onClick={() => void act('activateAgreement', agreement.id, { value: activationValue })}>Activate · {formatWei(activationValue)}</Button>
    }
    if (agreement.status === 'Pending') return <p key="expired" className="text-sm text-amber-800">Activation deadline passed. The owner or any account can release this reservation.</p>
    if (agreement.status === 'Active' && agreement.paidPeriods < agreement.durationMonths) {
      const earliest = agreement.startDateTimestamp + Math.max(0, agreement.paidPeriods - 1) * data.billingPeriodSeconds
      return now >= earliest ? <Button key="pay" size="sm" disabled={tx.busy} onClick={() => void act('payMonthlyRent', agreement.id, { value: BigInt(agreement.monthlyRentWei) })}>Pay next rent · {formatWei(agreement.monthlyRentWei)}</Button> : <p key="early" className="text-sm text-slate-600">Next payment window opens {new Date(earliest * 1000).toLocaleString()}.</p>
    }
    if (agreement.status === 'Active' && now >= agreement.endDateTimestamp && agreement.paidPeriods === agreement.durationMonths) return <Button key="complete" size="sm" disabled={tx.busy} onClick={() => void act('completeAgreement', agreement.id)}>Complete agreement and claim deposit</Button>
    return null
  }

  const activeAgreement = data?.agreements.find((agreement) => agreement.status === 'Active' && agreement.paidPeriods < agreement.durationMonths)
  const nextDue = activeAgreement ? new Date((activeAgreement.startDateTimestamp + activeAgreement.paidPeriods * (data?.billingPeriodSeconds ?? 0)) * 1000).toLocaleDateString() : '—'

  return (
    <Container>
      <PageHeader role="tenant" title="Tenant Dashboard" description="Track requests, activate agreements, pay scheduled rent, and claim eligible refunds." />
      {!isConnected ? <EmptyState title="Connect your wallet" description="Requests, agreements, and payment history are read for the connected wallet."><ConnectButton /></EmptyState> : <>
        {!isCorrectNetwork && <div className="mb-5 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">Switch MetaMask to Hardhat Local before sending transactions.<Button className="ml-3" size="sm" onClick={switchNetwork}>Switch network</Button></div>}
        <BackendNotice message={data?.backendError} />
        {error && <div className="mb-5 rounded-lg bg-red-50 p-4 text-sm text-red-800" role="alert">Could not load tenant data from the contract: {error}</div>}
        {loading && <p className="mb-5 text-sm text-slate-500">Loading tenant records from Hardhat Local…</p>}
        {data && <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"><StatCard tone="tenant" label="Open requests" value={data.requests.filter((request) => request.status === 'Open').length} /><StatCard tone="tenant" label="Awaiting activation" value={data.agreements.filter((agreement) => agreement.status === 'Pending').length} hint="Deposit plus first rent" /><StatCard tone="tenant" label="Active agreements" value={data.agreements.filter((agreement) => agreement.status === 'Active').length} /><StatCard tone="tenant" label="Next rent due" value={nextDue} /><StatCard tone="tenant" label="Available credit" value={formatWei(data.withdrawableWei)} hint="Local test ETH" /></div>
          <div className="mt-5 flex flex-wrap items-center gap-3"><Button variant="secondary" disabled={!isCorrectNetwork || tx.busy || BigInt(data.withdrawableWei) === 0n} onClick={() => void tx.run('withdraw').then(refresh).catch(() => {})}>Withdraw available credit/refund</Button><span className="text-xs text-slate-500">Connected wallet {shortAddress(address)} · test ETH only</span></div>
          <TransactionFeedback {...tx} />
          <h2 className="mb-3 mt-10 text-lg font-semibold text-slate-900">My rental requests</h2><Table columns={requestColumns} rows={data.requests} emptyMessage="You have not submitted a rental request." />
          <h2 className="mb-3 mt-10 text-lg font-semibold text-slate-900">Agreements and payments</h2><div className="space-y-4">{data.agreements.length ? data.agreements.map((agreement) => <AgreementCard key={agreement.id} agreement={agreement} actions={agreementActions(agreement)} />) : <p className="rounded-xl bg-white p-6 text-sm text-slate-600 ring-1 ring-slate-200">No agreements are associated with this wallet.</p>}</div>
        </>}
      </>}
    </Container>
  )
}
