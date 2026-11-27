import { Link } from 'react-router'
import Container from '../components/ui/Container.jsx'
import Card from '../components/ui/Card.jsx'
import Badge from '../components/ui/Badge.jsx'
import Button from '../components/ui/Button.jsx'
import PropertyGrid from '../components/property/PropertyGrid.jsx'
import { properties } from '../data/mockData.js'

const steps = [
  { title: 'Publish', text: 'Owners list a property with its monthly rent.' },
  { title: 'Request', text: 'Tenants browse listings and send a rental request.' },
  { title: 'Agree', text: 'The owner accepts and a rental agreement is created on-chain.' },
  { title: 'Pay', text: 'Rent is paid in test ETH and every payment is recorded.' },
]

const featured = properties.filter((property) => property.status === 'Available').slice(0, 3)

export default function Home() {
  return (
    <>
      <section className="bg-brand-900 text-white">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h1 className="max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">
            Transparent rentals, enforced by smart contracts.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-brand-100">
            Publish properties, send rental requests and track agreements and payments on a
            public ledger instead of a private database.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/properties">
              <Button size="lg" className="bg-white text-brand-900 hover:bg-brand-50">
                Browse properties
              </Button>
            </Link>
            <Link to="/owner">
              <Button size="lg" variant="ghost" className="text-white hover:bg-white/10">
                I own a property
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <Container>
        <div className="flex items-end justify-between">
          <h2 className="text-2xl font-bold text-slate-900">Featured properties</h2>
          <Link to="/properties" className="text-sm font-medium text-brand-600 hover:underline">
            View all
          </Link>
        </div>
        <div className="mt-6">
          <PropertyGrid properties={featured} />
        </div>

        <h2 className="mt-14 text-2xl font-bold text-slate-900">How it works</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => (
            <Card key={step.title}>
              <span className="text-sm font-semibold text-brand-600">Step {index + 1}</span>
              <h3 className="mt-1 text-lg font-semibold text-slate-900">{step.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{step.text}</p>
            </Card>
          ))}
        </div>

        <h2 className="mt-14 text-2xl font-bold text-slate-900">Choose your role</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Card>
            <Badge tone="owner">Property Owner</Badge>
            <p className="mt-3 text-sm text-slate-600">
              Manage listings, review rental requests and receive rent.
            </p>
            <Link to="/owner" className="mt-4 inline-block text-sm font-medium text-emerald-700 hover:underline">
              Open owner dashboard
            </Link>
          </Card>
          <Card>
            <Badge tone="tenant">Tenant</Badge>
            <p className="mt-3 text-sm text-slate-600">
              Track your requests, activate agreements and pay monthly rent.
            </p>
            <Link to="/tenant" className="mt-4 inline-block text-sm font-medium text-sky-700 hover:underline">
              Open tenant dashboard
            </Link>
          </Card>
        </div>
      </Container>
    </>
  )
}