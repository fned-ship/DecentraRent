import { useWallet } from '../../hooks/useWallet.js'

export default function NetworkBadge() {
  const { isConnected, isCorrectNetwork, networkName, switchNetwork } = useWallet()
  if (!isConnected) return null

  if (isCorrectNetwork) {
    return (
      <span className="hidden items-center gap-2 rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-800 md:inline-flex">
        <span className="h-2 w-2 rounded-full bg-green-500" aria-hidden="true" />
        {networkName}
      </span>
    )
  }

  return (
    <button
      type="button"
      onClick={switchNetwork}
      className="hidden items-center gap-2 rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-900 hover:bg-amber-200 md:inline-flex"
    >
      <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
      Wrong network: switch
    </button>
  )
}