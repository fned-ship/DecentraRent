import Container from '../components/ui/Container.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Card from '../components/ui/Card.jsx'
import SampleDataNotice from '../components/ui/SampleDataNotice.jsx'
import ConnectButton from '../components/wallet/ConnectButton.jsx'
import AgreementCard from '../components/agreement/AgreementCard.jsx'
import { useWallet } from '../hooks/useWallet.js'
import { agreements } from '../data/mockData.js'

export default function MyAgreements() {
  const { isConnected, address, chainId, networkName, isCorrectNetwork } = useWallet()

  return (
    <Container>
      <PageHeader
        title="My Rental Agreements"
        description="Active, completed and cancelled agreements for the connected wallet, with payment progress."
      />

      {!isConnected ? (
        <EmptyState
          title="Connect your wallet"
          description="Connect MetaMask to see agreements where you are the owner or the tenant."
        >
          <ConnectButton />
        </EmptyState>
      ) : (
        <>
          <Card className="mb-6">
            <h2 className="text-lg font-semibold text-slate-900">Wallet session</h2>
            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-slate-500">Address</dt>
                <dd className="mt-1 break-all font-mono text-slate-900">{address}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Network</dt>
                <dd className="mt-1 text-slate-900">{networkName}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Chain ID</dt>
                <dd className="mt-1 font-mono text-slate-900">
                  {chainId}
                  {!isCorrectNetwork && ' (unexpected network)'}
                </dd>
              </div>
            </dl>
          </Card>

          <SampleDataNotice />
          <div className="space-y-4">
            {agreements.map((agreement) => (
              <AgreementCard key={agreement.id} agreement={agreement} />
            ))}
          </div>
        </>
      )}
    </Container>
  )
}