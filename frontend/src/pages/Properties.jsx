import Container from '../components/ui/Container.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'

export default function Properties() {
  return (
    <Container>
      <PageHeader
        title="Properties"
        description="Browse available rental properties published on DecentraRent."
      />
      <EmptyState
        title="No properties to show yet"
        description="Property cards will appear here once sample data (Task 6) and later the smart contracts (Phase 6) are connected."
      />
    </Container>
  )
}