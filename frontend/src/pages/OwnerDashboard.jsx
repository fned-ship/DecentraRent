import Container from '../components/ui/Container.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import StatCard from '../components/ui/StatCard.jsx'
import Table from '../components/ui/Table.jsx'
import Button from '../components/ui/Button.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import SampleDataNotice from '../components/ui/SampleDataNotice.jsx'
import { OWNER_ADDRESS, agreements, getPropertyById, properties, requests } from '../data/mockData.js'
import { formatEth, shortAddress } from '../utils/format.js'

const myProperties = properties.filter((property) => property.owner === OWNER_ADDRESS)
const myPropertyIds = new Set(myProperties.map((property) => property.id))
const incomingRequests = requests.filter((request) => myPropertyIds.has(request.propertyId))
const myAgreements = agreements.filter((agreement) => agreement.owner === OWNER_ADDRESS)
const rentReceived = myAgreements.reduce((sum, a) => sum + a.monthlyRentEth * a.paidPeriods, 0)

const propertyColumns = [
  { key: 'title', header: 'Property' },
  { key: 'location', header: 'Location', render: (p) => `${p.area}, ${p.city}` },
  { key: 'rent', header: 'Monthly rent', render: (p) => formatEth(p.monthlyRentEth) },
  { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
]

const requestColumns = [
  { key: 'property', header: 'Property', render: (r) => getPropertyById(r.propertyId)?.title },
  { key: 'tenant', header: 'Tenant', render: (r) => <span className="font-mono">{shortAddress(r.tenant)}</span> },
  { key: 'duration', header: 'Duration', render: (r) => `${r.durationMonths} months` },
  { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
  {
    key: 'actions',
    header: 'Actions',
    render: (r) =>
      r.status === 'Open' ? (
        <div className="flex gap-2">
          <Button size="sm" disabled title="Enabled in Phase 6">Accept</Button>
          <Button size="sm" variant="secondary" disabled title="Enabled in Phase 6">Reject</Button>
        </div>
      ) : (
        '-'
      ),
  },
]

export default function OwnerDashboard() {
  return (
    <Container>
      <PageHeader
        role="owner"
        title="Owner Dashboard"
        description="Manage your listings, review rental requests and withdraw rent."
        actions={<Button disabled title="Enabled in Phase 6">Add property</Button>}
      />
      <SampleDataNotice />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard tone="owner" label="Listings" value={myProperties.length} />
        <StatCard
          tone="owner"
          label="Open requests"
          value={incomingRequests.filter((r) => r.status === 'Open').length}
          hint="Waiting for your decision"
        />
        <StatCard
          tone="owner"
          label="Active agreements"
          value={myAgreements.filter((a) => a.status === 'Active').length}
        />
        <StatCard tone="owner" label="Rent received" value={formatEth(rentReceived)} hint="Test ETH" />
      </div>

      <h2 className="mb-3 mt-10 text-lg font-semibold text-slate-900">My properties</h2>
      <Table columns={propertyColumns} rows={myProperties} emptyMessage="You have not published any property yet." />

      <h2 className="mb-3 mt-10 text-lg font-semibold text-slate-900">Rental requests</h2>
      <Table columns={requestColumns} rows={incomingRequests} emptyMessage="No rental requests yet." />
    </Container>
  )
}