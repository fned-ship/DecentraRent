import Container from '../components/ui/Container.jsx'
import PageHeader from '../components/ui/PageHeader.jsx'
import StatCard from '../components/ui/StatCard.jsx'
import Table from '../components/ui/Table.jsx'
import Button from '../components/ui/Button.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import SampleDataNotice from '../components/ui/SampleDataNotice.jsx'
import AgreementCard from '../components/agreement/AgreementCard.jsx'
import { TENANT_ADDRESS, agreements, getPropertyById, requests } from '../data/mockData.js'
import { addDays, formatDate, formatEth } from '../utils/format.js'

const myRequests = requests.filter((request) => request.tenant === TENANT_ADDRESS)
const myAgreements = agreements.filter((agreement) => agreement.tenant === TENANT_ADDRESS)
const active = myAgreements.find((agreement) => agreement.status === 'Active')
// Period k is due at startDate + k x 30 days (business rule BR-10)
const nextDue = active ? formatDate(addDays(active.startDate, active.paidPeriods * 30)) : '-'

const requestColumns = [
  { key: 'property', header: 'Property', render: (r) => getPropertyById(r.propertyId)?.title },
  { key: 'rent', header: 'Monthly rent', render: (r) => formatEth(getPropertyById(r.propertyId)?.monthlyRentEth) },
  { key: 'duration', header: 'Duration', render: (r) => `${r.durationMonths} months` },
  { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
  {
    key: 'actions',
    header: 'Actions',
    render: (r) =>
      r.status === 'Open' ? (
        <Button size="sm" variant="secondary" disabled title="Enabled in Phase 6">Withdraw</Button>
      ) : (
        '-'
      ),
  },
]

export default function TenantDashboard() {
  const pending = myAgreements.filter((a) => a.status === 'Pending')

  return (
    <Container>
      <PageHeader
        role="tenant"
        title="Tenant Dashboard"
        description="Track your rental requests, activate agreements and pay monthly rent."
      />
      <SampleDataNotice />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard tone="tenant" label="Open requests" value={myRequests.filter((r) => r.status === 'Open').length} />
        <StatCard tone="tenant" label="Awaiting activation" value={pending.length} hint="Deposit plus first rent" />
        <StatCard tone="tenant" label="Active agreements" value={myAgreements.filter((a) => a.status === 'Active').length} />
        <StatCard tone="tenant" label="Next rent due" value={nextDue} />
      </div>

      <h2 className="mb-3 mt-10 text-lg font-semibold text-slate-900">My requests</h2>
      <Table columns={requestColumns} rows={myRequests} emptyMessage="You have not sent any request yet." />

      <h2 className="mb-3 mt-10 text-lg font-semibold text-slate-900">Agreements</h2>
      <div className="space-y-4">
        {myAgreements.map((agreement) => (
          <div key={agreement.id}>
            <AgreementCard agreement={agreement} />
            {agreement.status === 'Pending' && (
              <div className="mt-2 flex justify-end">
                <Button size="sm" disabled title="Enabled in Phase 6">
                  Activate ({formatEth(agreement.monthlyRentEth + agreement.depositEth)})
                </Button>
              </div>
            )}
            {agreement.status === 'Active' && (
              <div className="mt-2 flex justify-end">
                <Button size="sm" disabled title="Enabled in Phase 6">
                  Pay rent ({formatEth(agreement.monthlyRentEth)})
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>
    </Container>
  )
}