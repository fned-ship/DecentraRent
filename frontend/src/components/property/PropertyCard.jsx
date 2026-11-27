import { Link } from 'react-router'
import PropertyImage from './PropertyImage.jsx'
import StatusBadge from '../ui/StatusBadge.jsx'
import { formatEth } from '../../utils/format.js'

export default function PropertyCard({ property }) {
  const { id, title, city, area, bedrooms, bathrooms, areaM2, monthlyRentEth, status } = property

  return (
    <Link
      to={`/properties/${id}`}
      className="group block overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200 transition hover:shadow-md"
    >
      <PropertyImage id={id}>
        <div className="absolute left-3 top-3">
          <StatusBadge status={status} />
        </div>
      </PropertyImage>
      <div className="p-4">
        <h3 className="font-semibold text-slate-900 group-hover:text-brand-700">{title}</h3>
        <p className="mt-1 text-sm text-slate-500">
          {area}, {city}
        </p>
        <p className="mt-3 text-sm text-slate-600">
          {bedrooms === 0 ? 'Studio' : `${bedrooms} bed`} · {bathrooms} bath · {areaM2} m²
        </p>
        <p className="mt-3 text-lg font-bold text-slate-900">
          {formatEth(monthlyRentEth)} <span className="text-sm font-normal text-slate-500">/ month</span>
        </p>
      </div>
    </Link>
  )
}