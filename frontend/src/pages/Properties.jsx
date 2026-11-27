import { useMemo, useState } from 'react'
import Container from '../components/ui/Container.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Button from '../components/ui/Button.jsx'
import SampleDataNotice from '../components/ui/SampleDataNotice.jsx'
import PropertyFilters from '../components/property/PropertyFilters.jsx'
import PropertyGrid from '../components/property/PropertyGrid.jsx'
import { properties } from '../data/mockData.js'

const initialFilters = { query: '', maxRent: '', status: 'Available' }

export default function Properties() {
  const [filters, setFilters] = useState(initialFilters)

  const visible = useMemo(() => {
    const query = filters.query.trim().toLowerCase()
    return properties.filter((property) => {
      const matchesQuery =
        !query || [property.title, property.city, property.area].some((v) => v.toLowerCase().includes(query))
      const matchesRent = !filters.maxRent || property.monthlyRentEth <= Number(filters.maxRent)
      const matchesStatus = filters.status === 'All' || property.status === filters.status
      return matchesQuery && matchesRent && matchesStatus
    })
  }, [filters])

  return (
    <Container>
      <PageHeader
        title="Properties"
        description="Browse rental properties published on DecentraRent."
      />
      <SampleDataNotice />
      <PropertyFilters filters={filters} onChange={setFilters} />
      <p className="mb-4 text-sm text-slate-500">
        {visible.length} {visible.length === 1 ? 'property' : 'properties'} found
      </p>
      {visible.length === 0 ? (
        <EmptyState title="No properties match your filters" description="Try a different search or price.">
          <Button variant="secondary" onClick={() => setFilters(initialFilters)}>
            Reset filters
          </Button>
        </EmptyState>
      ) : (
        <PropertyGrid properties={visible} />
      )}
    </Container>
  )
}