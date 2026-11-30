import { useCallback, useEffect, useState } from 'react'
import Container from '../components/ui/Container.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Button from '../components/ui/Button.jsx'
import ConnectButton from '../components/wallet/ConnectButton.jsx'
import AgreementCard from '../components/agreement/AgreementCard.jsx'
import BackendNotice from '../components/ui/BackendNotice.jsx'
import TransactionFeedback from '../components/ui/TransactionFeedback.jsx'
import { useWallet } from '../hooks/useWallet.js'
import { useTransaction } from '../hooks/useTransaction.js'
import { loadMyAgreements } from '../services/decentraRentService.js'
import { formatWei } from '../utils/format.js'

export default function MyAgreements() {
  const { isConnected, address, networkName, chainId, isCorrectNetwork, switchNetwork } = useWallet()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const tx = useTransaction()
  const refresh = useCallback(async () => {
    if (!address) return
    setLoading(true)
    setError('')
    try { setData(await loadMyAgreements(address)) }
    catch (failure) { setError(failure.message) }
    finally { setLoading(false) }
  }, [address])
  useEffect(() => { void refresh() }, [refresh])

  async function act(method, id, overrides) {
    try { await tx.run(method, [BigInt(id)], overrides); await refresh() }
    catch { /* transaction feedback contains the failure */ }
  }

  function actionsFor(agreement) {
    if (!isCorrectNetwork) return null
    const now = Math.floor(Date.now() / 1000)
    const isTenant = agreement.tenant.toLowerCase() === address.toLowerCase()
    const isOwner = agreement.owner.toLowerCase() === address.toLowerCase()
    if (agreement.status === 'Pending') {
      const actions = []
      if (isTenant && now <= agreement.activationDeadlineTimestamp) actions.push(<Button key="activate" size="sm" disabled={tx.busy} onClick={() => void act('activateAgreement', agreement.id, { value: BigInt(agreement.monthlyRentWei) + BigInt(agreement.depositWei) })}>Activate · {formatWei(BigInt(agreement.monthlyRentWei) + BigInt(agreement.depositWei))}</Button>)
      if (isOwner) actions.push(<Button key="cancel" size="sm" variant="secondary" disabled={tx.busy} onClick={() => void act('cancelPendingAgreement', agreement.id)}>Cancel pending agreement</Button>)
      if (now > agreement.activationDeadlineTimestamp) actions.push(<Button key="expire" size="sm" variant="secondary" disabled={tx.busy} onClick={() => void act('cancelExpiredAgreement', agreement.id)}>Release expired reservation</Button>)
      return actions
    }
    if (agreement.status !== 'Active') return null
    const actions = []
    if (isTenant && agreement.paidPeriods < agreement.durationMonths) {
      const earliest = agreement.startDateTimestamp + Math.max(0, agreement.paidPeriods - 1) * data.billingPeriodSeconds
      if (now >= earliest) actions.push(<Button key="pay" size="sm" disabled={tx.busy} onClick={() => void act('payMonthlyRent', agreement.id, { value: BigInt(agreement.monthlyRentWei) })}>Pay rent · {formatWei(agreement.monthlyRentWei)}</Button>)
    }
    if (isOwner && agreement.paidPeriods < agreement.durationMonths && now > agreement.startDateTimestamp + agreement.paidPeriods * data.billingPeriodSeconds + data.gracePeriodSeconds) actions.push(<Button key="default" size="sm" variant="secondary" disabled={tx.busy} onClick={() => void act('terminateForDefault', agreement.id)}>Terminate for payment default</Button>)
    if ((isOwner || isTenant) && now >= agreement.endDateTimestamp && agreement.paidPeriods === agreement.durationMonths) actions.push(<Button key="complete" size="sm" disabled={tx.busy} onClick={() => void act('completeAgreement', agreement.id)}>Complete and release deposit</Button>)
    return actions
  }

  return (
    <Container>
      <PageHeader title="My Rental Agreements" description="Live requests, agreement state, rent history, and contract dates for the connected wallet." />
      {!isConnected ? <EmptyState title="Connect your wallet" description="Agreements and payment records are read from the connected wallet on Hardhat Local."><ConnectButton /></EmptyState> : <>
        <div className="mb-6 grid gap-4 rounded-xl bg-white p-5 text-sm shadow-sm ring-1 ring-slate-200 sm:grid-cols-3"><div><p className="text-slate-500">Wallet</p><p className="mt-1 break-all font-mono">{address}</p></div><div><p className="text-slate-500">Network</p><p className="mt-1">{networkName} · chain {chainId}</p></div><div><p className="text-slate-500">Available credited balance</p><p className="mt-1 font-semibold">{data ? formatWei(data.withdrawableWei) : '—'}</p></div></div>
        {!isCorrectNetwork && <div className="mb-5 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">Switch to Hardhat Local to submit transactions.<Button className="ml-3" size="sm" onClick={switchNetwork}>Switch network</Button></div>}
        <BackendNotice message={data?.backendError} />
        {error && <div className="mb-5 rounded-lg bg-red-50 p-4 text-sm text-red-800" role="alert">Could not load agreements from the contract: {error}</div>}
        {data && <Button variant="secondary" disabled={!isCorrectNetwork || tx.busy || BigInt(data.withdrawableWei) === 0n} onClick={() => void tx.run('withdraw').then(refresh).catch(() => {})}>Withdraw credited balance</Button>}
        <TransactionFeedback {...tx} />
        {loading && <p className="my-5 text-sm text-slate-500">Loading requests and agreements…</p>}
        <h2 className="mb-3 mt-8 text-lg font-semibold text-slate-900">Agreements</h2>
        {data?.agreements.length ? <div className="space-y-4">{data.agreements.map((agreement) => <AgreementCard key={agreement.id} agreement={agreement} actions={actionsFor(agreement)} />)}</div> : !loading && <p className="rounded-xl bg-white p-6 text-sm text-slate-600 ring-1 ring-slate-200">No agreements are associated with this wallet.</p>}
      </>}
    </Container>
  )
}
