import { useCallback, useState } from 'react'
import { sendTransaction } from '../services/decentraRentService.js'
import { transactionError } from '../services/contractService.js'

export function useTransaction() {
  const [state, setState] = useState({ status: 'idle', hash: '', error: '' })

  const run = useCallback(async (method, args = [], overrides) => {
    setState({ status: 'signing', hash: '', error: '' })
    try {
      const transaction = await sendTransaction(method, args, overrides)
      setState({ status: 'pending', hash: transaction.hash, error: '' })
      const receipt = await transaction.wait()
      if (receipt.status !== 1) throw new Error('The blockchain transaction reverted.')
      setState({ status: 'confirmed', hash: transaction.hash, error: '' })
      return { transaction, receipt }
    } catch (error) {
      const message = transactionError(error)
      setState((previous) => ({ status: 'failed', hash: previous.hash, error: message }))
      throw new Error(message)
    }
  }, [])

  const reset = useCallback(() => setState({ status: 'idle', hash: '', error: '' }), [])
  return { ...state, run, reset, busy: state.status === 'signing' || state.status === 'pending' }
}
