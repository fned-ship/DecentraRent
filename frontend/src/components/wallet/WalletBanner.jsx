import Button from '../ui/Button.jsx'
import { useWallet } from '../../hooks/useWallet.js'
import { EXPECTED_CHAIN_ID, getNetworkName } from '../../config/networks.js'

export default function WalletBanner() {
  const { error, clearError, isConnected, isCorrectNetwork, networkName, switchNetwork } = useWallet()
  const wrongNetwork = isConnected && !isCorrectNetwork
  if (!error && !wrongNetwork) return null

  const isError = Boolean(error)

  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`border-b px-4 py-3 text-sm ${
        isError
          ? 'border-red-200 bg-red-50 text-red-800'
          : 'border-amber-200 bg-amber-50 text-amber-900'
      }`}
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
        <p>
          {isError
            ? error
            : `You are connected to ${networkName}. DecentraRent expects ${getNetworkName(EXPECTED_CHAIN_ID)}.`}
        </p>
        {isError ? (
          <Button size="sm" variant="secondary" onClick={clearError}>
            Dismiss
          </Button>
        ) : (
          <Button size="sm" onClick={switchNetwork}>
            Switch network
          </Button>
        )}
      </div>
    </div>
  )
}