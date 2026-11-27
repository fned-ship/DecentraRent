const accents = {
  owner: 'border-emerald-500',
  tenant: 'border-sky-500',
  neutral: 'border-slate-300',
}

export default function StatCard({ label, value, hint, tone = 'neutral' }) {
  return (
    <div className={`rounded-xl border-l-4 bg-white p-5 shadow-sm ring-1 ring-slate-200 ${accents[tone]}`}>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  )
}