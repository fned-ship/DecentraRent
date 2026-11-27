import { Link } from 'react-router'
import Card from '../ui/Card.jsx'
import StatusBadge from '../ui/StatusBadge.jsx'
import { getPropertyById } from '../../data/mockData.js'
import { formatDate, formatEth, shortAddress } from '../../utils/format.js'

export default function AgreementCard({ agreement }) {
  const property = getPropertyById(agreement.propertyId)
  const {
    status, monthlyRentEth, depositEth, durationMonths, paidPeriods,
    startDate, endDate, activationDeadline, owner, tenant,
  } = agreement
  const progress = Math.round((paidPeriods / durationMonths) * 100)

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            to={`/properties/${agreement.propertyId}`}
            className="text-lg font-semibold text-slate-900 hover:text-brand-700"
          >
            {property?.title ?? `Property #${agreement.propertyId}`}
          </Link>
          {property && (
            <p className="text-sm text-slate-500">
              {property.area}, {property.city}
            </p>
          )}
        </div>
        <StatusBadge status={status} />
      </div>

      <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-slate-500">Monthly rent</dt>
          <dd className="mt-1 font-medium text-slate-900">{formatEth(monthlyRentEth)}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Security deposit</dt>
          <dd className="mt-1 font-medium text-slate-900">{formatEth(depositEth)}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Term</dt>
          <dd className="mt-1 font-medium text-slate-900">
            {startDate ? `${formatDate(startDate)} to ${formatDate(endDate)}` : `${durationMonths} months`}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Parties</dt>
          <dd className="mt-1 font-mono text-xs text-slate-900">
            <span className="text-emerald-700">Owner</span> {shortAddress(owner)}
            <br />
            <span className="text-sky-700">Tenant</span> {shortAddress(tenant)}
          </dd>
        </div>
      </dl>

      <div className="mt-5">
        <div className="flex justify-between text-xs text-slate-500">
          <span>
            {paidPeriods} of {durationMonths} months paid
          </span>
          {status === 'Pending' && <span>Activate before {formatDate(activationDeadline)}</span>}
        </div>
        <div className="mt-1 h-2 rounded-full bg-slate-100">
          <div className="h-2 rounded-full bg-brand-600" style={{ width: `${progress}%` }} />
        </div>
      </div>
    </Card>
  )
}