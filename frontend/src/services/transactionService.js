import { getWriteContract } from './contractService.js'
import { readSession } from './walletService.js'
import { assertWalletSession, submitAndConfirm, withAccountTransaction } from './transactionCoordinator.js'

export async function executeContractTransaction(method, args = [], overrides, options = {}) {
  const contract = await getWriteContract()
  const signerAddress = await contract.runner.getAddress()

  return withAccountTransaction(signerAddress, async () => {
    assertWalletSession(await readSession(), signerAddress)
    await options.beforeSend?.(contract, signerAddress)
    const finalArgs = options.resolveArgs
      ? await options.resolveArgs(contract, signerAddress, args)
      : args
    assertWalletSession(await readSession(), signerAddress)
    return submitAndConfirm(
      () => overrides === undefined
        ? contract[method](...finalArgs)
        : contract[method](...finalArgs, overrides),
      options,
    )
  })
}
