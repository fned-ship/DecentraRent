const rentOptions = [
  { value: '', label: 'Any price' },
  { value: '0.8', label: 'Up to 0.8 ETH' },
  { value: '1.2', label: 'Up to 1.2 ETH' },
  { value: '1.6', label: 'Up to 1.6 ETH' },
]
const statusOptions = ['All', 'Available', 'Reserved', 'Rented']

const field =
  'mt-1 block w-full rounded-lg border-0 bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-600 focus:outline-none'

export default function PropertyFilters({ filters, onChange }) {
  const update = (key) => (event) => onChange({ ...filters, [key]: event.target.value })

  return (
    <div className="mb-6 grid gap-4 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:grid-cols-3">
      <label className="text-sm font-medium text-slate-700">
        Search
        <input
          type="search"
          value={filters.query}
          onChange={update('query')}
          placeholder="City, area or title"
          className={field}
        />
      </label>
      <label className="text-sm font-medium text-slate-700">
        Maximum rent
        <select value={filters.maxRent} onChange={update('maxRent')} className={field}>
          {rentOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm font-medium text-slate-700">
        Status
        <select value={filters.status} onChange={update('status')} className={field}>
          {statusOptions.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}