import Container from '../components/ui/Container.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'

export default function MyAgreements() {
  return (
    <Container>
      <PageHeader
        title="My Rental Agreements"
        description="Active, completed and cancelled agreements for the connected wallet, with payment history."
      />
      <EmptyState
        title="No agreements found"
        description="Connect a wallet to see agreements where you are the owner or the tenant."
      />
    </Container>
  )
}