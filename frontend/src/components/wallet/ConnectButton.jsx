import Button from '../ui/Button.jsx'
import NetworkBadge from './NetworkBadge.jsx'
import { useWallet } from '../../hooks/useWallet.js'
import { shortAddress } from '../../utils/format.js'

export default function ConnectButton() {
  const { isWalletInstalled, isConnected, isConnecting, address, connect, disconnect } = useWallet()

  if (!isWalletInstalled) {
    return (
      <a
        href="https://metamask.io/download/"
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center justify-center rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-brand-700"
      >
        Install MetaMask
      </a>
    )
  }

  if (!isConnected) {
    return (
      <Button size="sm" onClick={connect} disabled={isConnecting}>
        {isConnecting ? 'Connecting...' : 'Connect Wallet'}
      </Button>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <NetworkBadge />
      <span
        title={address}
        className="rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-sm text-slate-700"
      >
        {shortAddress(address)}
      </span>
      <Button size="sm" variant="secondary" onClick={disconnect}>
        Disconnect
      </Button>
    </div>
  )
}