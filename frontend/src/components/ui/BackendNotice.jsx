export default function BackendNotice({ message }) {
  if (!message) return null
  return (
    <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
      Off-chain metadata is unavailable: {message} On-chain property and rental state remain authoritative.
    </div>
  )
}
