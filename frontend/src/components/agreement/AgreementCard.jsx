import { Link } from 'react-router'
import Card from '../ui/Card.jsx'
import StatusBadge from '../ui/StatusBadge.jsx'
import { formatDate, formatWei, shortAddress } from '../../utils/format.js'

function dateOnly(value) { return value ? value.slice(0, 10) : null }

export default function AgreementCard({ agreement, actions }) {
  const progress = agreement.durationMonths ? Math.round((agreement.paidPeriods / agreement.durationMonths) * 100) : 0
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to={`/properties/${agreement.propertyId}`} className="text-lg font-semibold text-slate-900 hover:text-brand-700">{agreement.propertyTitle ?? `Property #${agreement.propertyId}`}</Link>
          {agreement.location && <p className="text-sm text-slate-500">{agreement.location}</p>}
          <p className="mt-1 text-xs text-slate-500">Agreement #{agreement.id} · Property #{agreement.propertyId}</p>
        </div>
        <StatusBadge status={agreement.status} />
      </div>

      <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div><dt className="text-slate-500">Monthly rent</dt><dd className="mt-1 font-medium text-slate-900">{formatWei(agreement.monthlyRentWei)}</dd></div>
        <div><dt className="text-slate-500">Deposit currently held</dt><dd className="mt-1 font-medium text-slate-900">{formatWei(agreement.depositWei)}</dd></div>
        <div><dt className="text-slate-500">Term / dates</dt><dd className="mt-1 font-medium text-slate-900">{agreement.startDate ? `${formatDate(dateOnly(agreement.startDate))} – ${formatDate(dateOnly(agreement.endDate))}` : `${agreement.durationMonths} months`}</dd></div>
        <div><dt className="text-slate-500">Owner / tenant</dt><dd className="mt-1 break-all font-mono text-xs text-slate-900"><span className="text-emerald-700">Owner</span> {shortAddress(agreement.owner)}<br /><span className="text-sky-700">Tenant</span> {shortAddress(agreement.tenant)}</dd></div>
      </dl>

      {agreement.status === 'Pending' && <p className="mt-4 text-sm text-amber-800">Activation deadline: {formatDate(dateOnly(agreement.activationDeadline))}. Tenant pays deposit plus first rent to activate.</p>}
      {agreement.status === 'Cancelled' && <p className="mt-3 text-sm text-slate-600">Cancellation reason: {agreement.cancelReason}</p>}
      <div className="mt-5"><div className="flex justify-between text-xs text-slate-500"><span>{agreement.paidPeriods} of {agreement.durationMonths} rent periods paid</span><span>{progress}%</span></div><div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-brand-600" style={{ width: `${progress}%` }} /></div></div>

      {agreement.payments?.length > 0 && <details className="mt-5"><summary className="cursor-pointer text-sm font-medium text-brand-700">Payment history ({agreement.payments.length})</summary><ul className="mt-3 space-y-2 text-xs text-slate-600">{agreement.payments.map((payment) => <li key={payment.periodIndex} className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-2"><span>Period {payment.periodIndex + 1} · {formatDate(dateOnly(payment.timestamp))} {payment.late && <span className="font-medium text-amber-700">(late)</span>}</span><span>{formatWei(payment.amountWei)} · {shortAddress(payment.tenant)}</span></li>)}</ul></details>}
      {actions && <div className="mt-5 flex flex-wrap gap-2">{actions}</div>}
    </Card>
  )
}
