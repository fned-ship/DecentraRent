import { formatEther, parseEther } from 'ethers'

// 0x1234...abcd
export function shortAddress(address, head = 6, tail = 4) {
  if (!address) return ''
  return `${address.slice(0, head)}...${address.slice(-tail)}`
}

// 0.55 -> "0.55 ETH"
export function formatEth(value) {
  return `${Number(value).toLocaleString('en-US', { maximumFractionDigits: 4 })} ETH`
}

export function formatWei(value, maximumFractionDigits = 4) {
  if (value === null || value === undefined || value === '') return '— ETH'
  const exact = formatEther(BigInt(value))
  const [whole, fraction = ''] = exact.split('.')
  const trimmed = fraction.slice(0, maximumFractionDigits).replace(/0+$/, '')
  return `${trimmed ? `${whole}.${trimmed}` : whole} ETH`
}

export function ethToWei(value) {
  return parseEther(String(value).trim())
}

// "2026-09-01" -> "01 Sep 2026"
export function formatDate(isoDate) {
  if (!isoDate) return '-'
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

// "2026-09-01" + 90 -> "2026-11-30"
export function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
