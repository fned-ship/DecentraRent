import Container from '../components/ui/Container.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'

export default function TenantDashboard() {
  return (
    <Container>
      <PageHeader
        role="tenant"
        title="Tenant Dashboard"
        description="Track your rental requests and pending agreements."
      />
      <EmptyState
        title="Nothing here yet"
        description="Your requests and agreements awaiting activation will be listed here."
      />
    </Container>
  )
}