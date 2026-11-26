import { Link, useParams } from 'react-router'
import Container from '../components/ui/Container.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'

export default function PropertyDetails() {
  const { propertyId } = useParams()

  return (
    <Container>
      <Link to="/properties" className="mb-4 inline-block text-sm text-brand-600 hover:underline">
        Back to properties
      </Link>
      <PageHeader
        title={`Property #${propertyId}`}
        description="Details, rent and the rental request form will appear here."
      />
      <EmptyState title="Details not loaded" description="This page is a placeholder for the property detail view." />
    </Container>
  )
}