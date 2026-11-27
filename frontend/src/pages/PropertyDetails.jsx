import { useState } from 'react'
import { Link, useParams } from 'react-router'
import Container from '../components/ui/Container.jsx'
import Card from '../components/ui/Card.jsx'
import Button from '../components/ui/Button.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import StatusBadge from '../components/ui/StatusBadge.jsx'
import PropertyImage from '../components/property/PropertyImage.jsx'
import { getPropertyById } from '../data/mockData.js'
import { formatEth, shortAddress } from '../utils/format.js'

export default function PropertyDetails() {
  const { propertyId } = useParams()
  const property = getPropertyById(propertyId)
  const [months, setMonths] = useState(6)

  if (!property) {
    return (
      <Container>
        <EmptyState title="Property not found" description="This property does not exist.">
          <Link to="/properties">
            <Button>Back to properties</Button>
          </Link>
        </EmptyState>
      </Container>
    )
  }

  const rent = property.monthlyRentEth
  const available = property.status === 'Available'
  const specs = [
    ['Type', property.type],
    ['Bedrooms', property.bedrooms === 0 ? 'Studio' : property.bedrooms],
    ['Bathrooms', property.bathrooms],
    ['Area', `${property.areaM2} m²`],
  ]

  return (
    <Container>
      <Link to="/properties" className="text-sm text-brand-600 hover:underline">
        Back to properties
      </Link>

      <div className="mt-4 grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="overflow-hidden rounded-xl">
            <PropertyImage id={property.id} className="h-72" />
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">{property.title}</h1>
            <StatusBadge status={property.status} />
          </div>
          <p className="mt-1 text-slate-500">
            {property.area}, {property.city}
          </p>

          <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {specs.map(([label, value]) => (
              <div key={label} className="rounded-lg bg-white p-4 ring-1 ring-slate-200">
                <dt className="text-xs text-slate-500">{label}</dt>
                <dd className="mt-1 font-semibold text-slate-900">{value}</dd>
              </div>
            ))}
          </dl>

          <h2 className="mt-8 text-lg font-semibold text-slate-900">About this property</h2>
          <p className="mt-2 text-slate-600">{property.description}</p>

          <h2 className="mt-8 text-lg font-semibold text-slate-900">Amenities</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {property.amenities.map((amenity) => (
              <li key={amenity} className="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700">
                {amenity}
              </li>
            ))}
          </ul>
        </div>

        <aside>
          <Card className="lg:sticky lg:top-24">
            <p className="text-sm text-slate-500">Monthly rent</p>
            <p className="text-3xl font-bold text-slate-900">{formatEth(rent)}</p>

            <label className="mt-5 block text-sm font-medium text-slate-700">
              Rental duration
              <select
                value={months}
                onChange={(event) => setMonths(Number(event.target.value))}
                className="mt-1 block w-full rounded-lg border-0 bg-white px-3 py-2 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-600 focus:outline-none"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {m} {m === 1 ? 'month' : 'months'}
                  </option>
                ))}
              </select>
            </label>

            <dl className="mt-5 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Security deposit (1 × rent)</dt>
                <dd className="font-medium text-slate-900">{formatEth(rent)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Due at activation</dt>
                <dd className="font-medium text-slate-900">{formatEth(rent * 2)}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2">
                <dt className="text-slate-500">Total rent over term</dt>
                <dd className="font-medium text-slate-900">{formatEth(rent * months)}</dd>
              </div>
            </dl>

            <Button className="mt-6 w-full" disabled title="Rental requests are enabled in Phase 6">
              {available ? 'Request to rent' : 'Not available'}
            </Button>
            <p className="mt-3 text-xs text-slate-500">
              Preview only. Requests are sent through the smart contract in Phase 6.
            </p>
            <p className="mt-4 border-t border-slate-100 pt-4 text-xs text-slate-500">
              Owner <span className="font-mono">{shortAddress(property.owner)}</span>
            </p>
          </Card>
        </aside>
      </div>
    </Container>
  )
}