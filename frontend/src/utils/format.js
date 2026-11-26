// 0x1234...abcd
export function shortAddress(address, head = 6, tail = 4) {
  if (!address) return ''
  return `${address.slice(0, head)}...${address.slice(-tail)}`
}