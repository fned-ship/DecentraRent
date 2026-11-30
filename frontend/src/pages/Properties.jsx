import { useEffect, useMemo, useState } from 'react'
import Container from '../components/ui/Container.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Button from '../components/ui/Button.jsx'
import BackendNotice from '../components/ui/BackendNotice.jsx'
import PropertyFilters from '../components/property/PropertyFilters.jsx'
import PropertyGrid from '../components/property/PropertyGrid.jsx'
import { loadProperties } from '../services/decentraRentService.js'
import { parseEther } from 'ethers'

const initialFilters = { query: '', maxRent: '', status: 'Available' }

export default function Properties() {
  const [filters, setFilters] = useState(initialFilters)
  const [data, setData] = useState({ properties: [], backendError: null })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function refresh() {
    setLoading(true)
    setError('')
    try { setData(await loadProperties()) }
    catch (failure) { setError(failure.message) }
    finally { setLoading(false) }
  }

  useEffect(() => { void refresh() }, [])

  const visible = useMemo(() => {
    const query = filters.query.trim().toLowerCase()
    return data.properties.filter((property) => {
      const matchesQuery =
        !query || [property.title, property.location].some((v) => v.toLowerCase().includes(query))
      const matchesRent = !filters.maxRent || BigInt(property.monthlyRentWei) <= parseEther(filters.maxRent)
      const matchesStatus = filters.status === 'All' || property.status === filters.status
      return matchesQuery && matchesRent && matchesStatus
    })
  }, [filters, data.properties])

  return (
    <Container>
      <PageHeader
        title="Properties"
        description="Browse rental properties published on DecentraRent."
      />
      <BackendNotice message={data.backendError} />
      {error && <div className="mb-5 rounded-lg bg-red-50 p-4 text-sm text-red-800" role="alert">Could not load on-chain properties: {error}</div>}
      <PropertyFilters filters={filters} onChange={setFilters} />
      <p className="mb-4 text-sm text-slate-500">
        {loading ? 'Loading properties from Hardhat Local…' : `${visible.length} ${visible.length === 1 ? 'property' : 'properties'} found on-chain`}
      </p>
      {loading ? <p className="py-10 text-center text-slate-500">Reading the local blockchain…</p> : visible.length === 0 ? (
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
