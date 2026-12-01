import { isAddress } from 'ethers'
import { api } from './apiService.js'
import { hasContractConfiguration, transactionError } from './contractService.js'
import { executeContractTransaction } from './transactionService.js'

export const hasNftContractConfiguration = hasContractConfiguration
export const fetchPropertyNft = (propertyId, signal) => api.getPropertyNft(propertyId, signal)

export async function transferPropertyNft(tokenId, recipient, options = {}) {
  if (!isAddress(recipient)) throw new Error('Enter a valid recipient wallet address.')
  try {
    const { transaction, receipt } = await executeContractTransaction(
      'safeTransferFrom(address,address,uint256)',
      [],
      undefined,
      {
        ...options,
        resolveArgs: async (contract, sender) => {
          const currentOwner = await contract.ownerOf(BigInt(tokenId))
          if (currentOwner.toLowerCase() !== sender.toLowerCase()) throw new Error('Only the current property NFT owner can transfer this token.')
          return [sender, recipient, BigInt(tokenId)]
        },
      },
    )
    return { receipt, transactionHash: transaction.hash }
  } catch (error) {
    throw new Error(transactionError(error))
  }
}
