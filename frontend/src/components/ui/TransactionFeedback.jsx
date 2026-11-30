export default function TransactionFeedback({ status, hash, error, message }) {
  if ((!status || status === 'idle') && !error && !message) return null
  const tone = error || status === 'failed' ? 'border-red-200 bg-red-50 text-red-800' : status === 'confirmed' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-sky-200 bg-sky-50 text-sky-800'
  const label = status === 'signing' ? 'Waiting for wallet approval…' : status === 'pending' ? 'Transaction submitted; waiting for confirmation…' : status === 'confirmed' ? 'Transaction confirmed.' : ''
  return (
    <div className={`mt-4 rounded-lg border px-4 py-3 text-sm ${tone}`} role={error || status === 'failed' ? 'alert' : 'status'}>
      <p>{error || message || label}</p>
      {hash && <p className="mt-1 break-all font-mono text-xs">Transaction: {hash}</p>}
    </div>
  )
}
