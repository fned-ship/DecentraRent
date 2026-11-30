import { isAddress } from 'ethers'
import { api } from './apiService.js'
import { getWriteContract, hasContractConfiguration, transactionError } from './contractService.js'

export const hasNftContractConfiguration = hasContractConfiguration
export const fetchPropertyNft = (propertyId, signal) => api.getPropertyNft(propertyId, signal)

export async function transferPropertyNft(tokenId, recipient) {
  if (!isAddress(recipient)) throw new Error('Enter a valid recipient wallet address.')
  try {
    const contract = await getWriteContract()
    const sender = await contract.runner.getAddress()
    const currentOwner = await contract.ownerOf(BigInt(tokenId))
    if (currentOwner.toLowerCase() !== sender.toLowerCase()) throw new Error('Only the current property NFT owner can transfer this token.')
    const transaction = await contract['safeTransferFrom(address,address,uint256)'](sender, recipient, BigInt(tokenId))
    const receipt = await transaction.wait()
    if (receipt.status !== 1) throw new Error('The NFT transfer transaction reverted.')
    return { receipt, transactionHash: transaction.hash }
  } catch (error) {
    throw new Error(transactionError(error))
  }
}
