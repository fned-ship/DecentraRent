import Badge from './Badge.jsx'

const tones = {
  Available: 'success',
  Active: 'success',
  Accepted: 'success',
  Completed: 'success',
  Open: 'warning',
  Pending: 'warning',
  Reserved: 'warning',
  Rented: 'neutral',
  Withdrawn: 'neutral',
  Unlisted: 'neutral',
  Rejected: 'danger',
  Cancelled: 'danger',
}

export default function StatusBadge({ status }) {
  return <Badge tone={tones[status] ?? 'neutral'}>{status}</Badge>
}