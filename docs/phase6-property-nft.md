# Phase 6 — Property NFTs

## Architecture

The existing single `DecentraRent` contract also implements OpenZeppelin ERC-721 metadata. This keeps registration, rental state, property terms, and NFT ownership under one contract and one transaction boundary. The NFT is a digital listing record for this educational prototype; it is not legally recognized real-estate ownership or title.

The property ID is the token ID. `propertyTokenId(propertyId)` exposes this identity and rejects nonexistent property IDs. The ERC-721 owner is canonical; `Property.owner` is synchronized as a compatibility mirror for the existing rental code and events. The original Phase 1 statement that ownership is immutable is amended: an eligible NFT transfer changes the mirrored property owner.

## Minting and ownership

`registerProperty` creates the property and safely mints the NFT to the registering owner in the same transaction. A receiver that rejects the ERC-721 callback causes the complete registration to revert. Duplicate minting is impossible because property IDs are monotonically assigned and each registration mints exactly that ID.

Standard ERC-721 `approve`, `setApprovalForAll`, `transferFrom`, and `safeTransferFrom` behavior is available. Every transfer passes through the contract's `_update` hook. It synchronizes the owner mirror and owner property index. The operation reverts if the mirror is inconsistent, the contract is paused, an open rental request exists, or `activeAgreementId` is nonzero. Acceptance reserves a property by assigning a pending agreement ID, so pending agreements are covered as well as active agreements. Existing property management authorization continues to check the synchronized owner.

## Metadata and integrity

The token URI is the existing on-chain `metadataURI`, exposed through ERC-721 `tokenURI`. Updating property metadata updates both the property URI and token URI atomically. The backend stages canonical metadata, computes SHA-256 over the canonical off-chain property document, and the owner's MetaMask transaction anchors that hash and API URI. The API's `/api/nft-metadata/:draftId` serves ERC-721 JSON after the draft is confirmed and its integrity and NFT association checks pass. The `/api/properties/:id/nft` endpoint reports the token ID, current blockchain owner, URI, and association status.

MongoDB's confirmed `ownerAddress` is historical confirmation data, not ownership authority. Current owner is read from the ERC-721 and checked against the contract property mirror. Verification checks the canonical metadata digest, file digests, on-chain metadata hash, terms, URI, token ID, and owner synchronization. SHA-256 can detect changes relative to the on-chain anchor; it cannot establish that statements or images are truthful. Files remain off-chain and their byte digests are included in the canonical metadata.

## Frontend and backend

The property details page includes a Property NFT panel with token ID, current owner, token URI, and integrity status. The local backend defaults to `http://localhost:3001` and the frontend reads that base from `VITE_API_BASE_URL`. A connected current owner on local chain 31337 can submit `safeTransferFrom` through MetaMask. The UI surfaces common lock, pause, network, and authorization errors; the contract remains the enforcement point. The frontend does not hold a private key.

Backend endpoints added:

- `GET /api/properties/:id/nft` — current NFT association and ownership data. This chain lookup works even when MongoDB has no confirmed metadata record; in that case `metadataRecordAvailable` and integrity verification are false. For an ID above the on-chain property count, it returns HTTP 200 with `hasNft: false`, so sample preview listings can show an empty state without a failed request.
- `GET /api/nft-metadata/:draftId` — ERC-721 JSON metadata for a confirmed, verified draft.

The backend reads ownership and token data from the configured contract. It does not sign or submit owner transactions. MongoDB must be running for metadata endpoints; blockchain RPC failures are reported as errors and never as verified results.

## Security and deployment

Minting uses safe mint and is part of property registration. Transfer restrictions are enforced in Solidity, including for approved operators. The contract's ERC-721 update hook makes ownership/index synchronization atomic with the transfer. Pause blocks transfers, while no new administrative ownership override was added. Registration costs more gas because it now stores an ERC-721 token and URI.

No additional Ignition module or constructor parameter is required: `DecentraRent` remains the single deployment and its existing billing/grace constructor values are unchanged. Deploy and verify locally only:

The Hardhat gas-profile test measured 312,611 gas for property registration with NFT minting and URI storage. Other measured operations in that profile were: property update 60,108; request creation 260,597; request acceptance 394,254; agreement activation 204,532; monthly payment 146,234; agreement completion 93,482; and withdrawal 32,417 gas. These local measurements can vary with compiler and dependency versions.

```powershell
cd "C:\Users\youssef fned\Desktop\fned\Projects\DecentraRent\blockchain"
npx hardhat compile
npx hardhat test
npm run deploy:local
npm run verify:local
```

Copy the local address printed by Ignition to `backend/.env` (`CONTRACT_ADDRESS`) and `frontend/.env.local` (`VITE_DECENTRARENT_ADDRESS`). Keep RPC at `http://127.0.0.1:8545`, use chain ID 31337, and use local Hardhat test ETH only. The ABI can be imported from the Hardhat artifact `artifacts/contracts/DecentraRent.sol/DecentraRent.json` for integrations that need the full contract ABI.

## Tests

`blockchain/test/DecentraRent/nft.test.ts` covers safe mint, unique property/token identity, metadata URI and ERC-721 interfaces, rejected receiver rollback, authorized/unauthorized transfer, owner-index synchronization, open-request and pending/active agreement locks, and pause behavior. Existing property, request, agreement, payment, access-control, and security tests remain in the same suite.

Backend tests exercise NFT association responses and ERC-721 metadata serialization with chain adapters. A local-chain integration check can verify the mined registration receipt. The React application has a production build check. MongoDB-backed end-to-end persistence requires a locally running MongoDB service and configured test database.

## Limitations

- This is an academic local-chain prototype and the NFT is not legal real-estate title.
- Transfers are intentionally blocked while rental requests or agreements reserve the property; users may need to resolve or withdraw open requests first.
- Metadata JSON is served by the backend and depends on the backend and MongoDB remaining available. No decentralized storage is configured.
- A legitimate token transfer changes current on-chain ownership while MongoDB retains the original confirmation snapshot.
- The frontend's existing rental/property application is still the prior preview architecture; this phase adds the focused NFT panel rather than replacing the broader mock-data flow.
- Local deployment addresses change when a fresh Ignition reset deployment is made. Update environment files with that deployment's address.
