import { useCallback, useRef, useState } from 'react'
import { executeContractTransaction } from '../services/transactionService.js'
import { transactionError } from '../services/contractService.js'

export function useTransaction() {
  const [state, setState] = useState({ status: 'idle', hash: '', error: '' })
  const inFlight = useRef(false)

  const run = useCallback(async (method, args = [], overrides) => {
    if (inFlight.current) throw new Error('A transaction is already pending for this action.')
    inFlight.current = true
    setState({ status: 'signing', hash: '', error: '' })
    try {
      return await executeContractTransaction(method, args, overrides, { onState: setState })
    } catch (error) {
      const message = transactionError(error)
      setState((previous) => ({ status: 'failed', hash: previous.hash, error: message }))
      throw new Error(message)
    } finally {
      inFlight.current = false
    }
  }, [])

  const reset = useCallback(() => setState({ status: 'idle', hash: '', error: '' }), [])
  return { ...state, run, reset, busy: state.status === 'signing' || state.status === 'pending' }
}
