import Container from '../components/ui/Container.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'

export default function OwnerDashboard() {
  return (
    <Container>
      <PageHeader
        role="owner"
        title="Owner Dashboard"
        description="Manage your listings, review rental requests and withdraw rent."
      />
      <EmptyState
        title="Nothing here yet"
        description="Your properties and incoming requests will be listed here."
      />
    </Container>
  )
}