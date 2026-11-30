# Phase 5 — Backend and Data Integrity

## Architecture

`backend/` is an optional Express service for shared off-chain property metadata. The DecentraRent contract remains authoritative for property IDs, owners, rent terms, availability, and rental state. MongoDB stores descriptions, optional full address/contact note, amenities, image descriptors, and a confirmed copy of metadata. Backend records are keyed by `(chainId, propertyId)`; a pending draft has a separate UUID until the contract assigns its ID.

No Solidity change was needed. `DecentraRent.PropertyInput` already accepts a `bytes32 metadataHash` and `metadataURI`; `registerProperty` and owner-only `updateProperty` store them. SHA-256 is 32 bytes, so the digest is represented as `0x` plus 64 lowercase hexadecimal characters. The backend does not hold a wallet key or submit owner transactions.

The React app is still a mock-data prototype. It was not changed in this phase. The API is intentionally suitable for future integration without moving rental business rules off-chain.

## MongoDB records

The `PropertyDraft` collection stores staged metadata and a `pending`, `confirmed`, or `failed` sync state. Abandoned pending drafts expire after 24 hours; confirmation removes their expiry so an on-chain `metadataURI` remains resolvable. `Property` stores only records whose transaction was confirmed and whose values were checked against the contract. A unique compound index prevents duplicate `(chainId, propertyId)` records.

Stored fields include the chain/property IDs, owner snapshot from the confirmed transaction, title, location, description, optional full address and contact note, rent as a decimal wei string, amenities, image storage key/hash/MIME/size, metadata hash/URI, transaction hash, confirmation time, and archive flag. Money is never converted to JavaScript floating point.

`ownerAddress` is a confirmation snapshot for historical display only. The API resolves current ownership from the contract (and, in Phase 6, confirms it matches the ERC-721 owner). Authorization decisions must use the contract’s current owner. MongoDB does not establish ownership.

## API

Base URL defaults to `http://localhost:3001`; all JSON routes are under `/api`.

| Method and path | Purpose |
|---|---|
| `GET /health` | Process health (does not imply MongoDB/RPC health) |
| `POST /api/uploads` | Upload one image as multipart field `file`; returns generated storage key, SHA-256, MIME type, byte size, and URL |
| `POST /api/properties/drafts` | Stage a create/update draft |
| `POST /api/properties` | Alias for draft creation |
| `GET /api/nft-metadata/:draftId` | Read confirmed ERC-721 JSON metadata; its URL is used as `metadataURI` |
| `POST /api/properties/drafts/:draftId/confirm` | Confirm a mined owner-signed registration/update transaction |
| `GET /api/properties?offset=0&limit=20` | List confirmed, non-archived off-chain records |
| `GET /api/properties/:id` | Return stored metadata and current integrity result |
| `GET /api/properties/:id/hash` | Return stored, recalculated, and on-chain hashes |
| `GET /api/properties/:id/verify` | Return integrity result |
| `GET /api/properties/:id/nft` | Read token ID, current on-chain owner, URI, and property/NFT association status |
| `PUT /api/properties/:id` | Stage metadata update; does not change chain or confirmed data |
| `DELETE /api/properties/:id` | Archive off-chain metadata after a confirmed owner unlisting transaction |

Create draft request:

```json
{
  "operation": "create",
  "metadata": {
    "title": "Central flat",
    "location": "Tunis",
    "description": "Two bedrooms and balcony",
    "fullAddress": null,
    "monthlyRentWei": "500000000000000000",
    "amenities": ["balcony", "lift"],
    "contactNote": null,
    "images": []
  }
}
```

Use `operation: "update"` and a positive decimal `propertyId` for updates. `monthlyRentWei` is a base-10 integer string, not an ETH decimal. Images must first be uploaded; include the returned `storageKey`, `sha256`, `mimeType`, and `sizeBytes` in the metadata. The draft response contains `draftId`, `metadataHash`, `metadataURI`, and a `propertyInput`; convert `monthlyRent` to `BigInt` before passing it to Ethers.

Confirmation request:

```json
{ "transactionHash": "0x<mined transaction hash>" }
```

Confirmation verifies a successful receipt, the expected contract event, event values, transaction sender, current on-chain owner, and current property hash/rent/title/location/URI. Registration gets its property ID from `PropertyRegistered`; updates must match the requested ID. Only after those checks does MongoDB expose the record as confirmed. A failed MongoDB write can be retried with the same receipt. A newer chain update that makes the draft stale will fail confirmation.

Verification recalculates the metadata hash and every stored file hash, then compares those values with MongoDB and the current on-chain hash. It also checks that duplicated title/location/rent/URI fields match the contract and that the NFT owner matches the contract's property owner. The historical MongoDB owner snapshot is not expected to match after a legitimate NFT transfer. Verification response:

```json
{
  "verified": true,
  "storedHash": "0x…",
  "calculatedHash": "0x…",
  "onChainHash": "0x…",
  "message": "Metadata and referenced files match the anchored on-chain hash."
}
```

RPC failures return an HTTP error and never return a successful verification. A hash match detects change relative to the anchor; it does not prove that a listing is truthful.

## Canonical hashing

The hashed version-1 object covers `title`, `location`, `description`, `fullAddress`, `monthlyRentWei`, `amenities`, `contactNote`, and ordered image descriptors (`sha256`, `mimeType`, `sizeBytes`). It excludes database IDs, timestamps, sync state, transaction hash, owner, property ID, metadata URI, and local storage key. Storage keys are deployment-specific and must not make identical metadata hash differently. File bytes are represented by their SHA-256 digest.

Text uses Unicode NFC normalization and surrounding whitespace is trimmed. Missing optional address/contact note is represented as JSON `null`; missing arrays are empty arrays. The canonical serializer recursively sorts object keys, preserves array order, emits JSON UTF-8, and hashes those bytes with Node.js `crypto` SHA-256. Hashes use lowercase hex; the chain value uses `0x` plus that digest. A future change to covered fields or normalization must increment `schemaVersion` and retain a verifier for old records.

## File handling

Uploads are limited to one file/request, 5 MiB, and PNG/JPEG/WebP. MIME type is checked against the file signature, filenames on disk are random UUIDs, and user-supplied filenames are not used as paths. SHA-256 is calculated over the original bytes. The generated files are served under `/uploads/` and are ignored by Git. Verification recalculates the file digest and then recalculates the metadata digest. Uploads are local disk storage; backup, malware scanning, image decoding/re-encoding, and cloud object storage are outside this prototype.

## Blockchain and consistency

`EthersChainService` uses a read-only `JsonRpcProvider`, configured contract address and ABI artifact, and checks the connected chain ID. Startup refuses non-loopback RPC URLs and any chain ID other than 31337. It reads `getProperty` and verifies receipt logs; there is no unrestricted backend signer. Owners use MetaMask to call the existing Solidity functions.

The frontend flow is: upload files → stage metadata → call `registerProperty`/`updateProperty` with returned hash and URI from the connected owner wallet → wait for the receipt → call the confirm endpoint. MongoDB and chain cannot be one atomic transaction. A draft remains `pending` until receipt verification; users must retry confirmation if the database is unavailable. Listing reads do not guarantee that every record is currently synchronized; the detail/hash/verify endpoints compare to current chain state.

The API uses no wallet-address-only authentication. Draft creation is non-authoritative; the confirmed record can only be written when the on-chain transaction sender is the current property owner (or the registration sender is the recorded owner). Archive requires a successful `changePropertyAvailability(propertyId, false)` transaction from that owner and verifies the property has no active agreement. There is no event listener/indexer; synchronization is receipt-driven.

## Security and reliability

- Strict JSON shape/type/size validation, wei strings, contract-range checks, and positive decimal property IDs.
- Helmet headers, one configured CORS origin, a 64 KiB JSON limit, upload limits, and rate limiting on mutation/upload routes.
- Mongoose strict schemas and unique chain/property indexes.
- Hash comparisons use `timingSafeEqual` for valid 32-byte digests.
- Generated file paths prevent traversal; static file serving rejects dotfiles.
- RPC, missing record, invalid receipt, stale content, and database errors do not become successful verification results.
- No passwords, personal wallet credentials, seed phrases, or private keys are stored. Backend has no signing key.

### Review findings

| Severity | Finding | Correction/status |
|---|---|---|
| Critical / High | None identified in the inspected Phase 5 implementation. The backend does not sign transactions, and confirmations are checked against the existing owner-gated contract. | No critical/high issue remains known. |
| Low | Draft and image upload endpoints are publicly callable. Request size/rate limits and 24-hour expiry for abandoned drafts limit individual abuse, but repeated uploads and confirmed files can still consume disk over time. | Partially mitigated for this local academic prototype. Add per-wallet authentication, storage quotas, and orphan-file cleanup before exposing it beyond localhost. |
| Informational | MongoDB and blockchain writes are not atomic; a confirmed chain transaction can exist while MongoDB is unavailable. | Pending drafts and idempotent receipt confirmation support retry; operational reconciliation is still needed for a persistent deployment. |
| Informational | Property-list responses come from confirmed MongoDB records and can become stale after later contract changes. | Detail/hash/verify endpoints compare with current chain state; a live event indexer is deferred. |

Production deployment would also need TLS, persistent object storage/backups, monitoring, and operational reconciliation. Those are outside this local academic prototype.

## Tests and limitations

`backend/test/` has 13 tests for deterministic serialization, field sensitivity, UTF-8, Mongo model validators/indexes, file digest behavior, metadata staging/confirmation, failed confirmation behavior, tamper detection, archive behavior, and REST request/response flow. Service/API tests use a fresh in-memory repository and fake chain adapter. `npm run integration:local` is an additional local-only check: it uses an unlocked Hardhat development account, submits one test property, and drives the actual transaction receipt through the Ethers confirmation and verification services. It requires a running local deployment and an environment `CONTRACT_ADDRESS`.

No `mongod` executable was present during implementation. MongoDB connection/startup is implemented and the Mongoose schemas are unit-tested, but persistence could not be exercised against a real MongoDB service in this environment. The real chain adapter was verified against the project's local Hardhat deployment. The local RPC endpoint, MongoDB service, and configured contract deployment must all be running for the backend server to operate end-to-end.

## Environment and local setup

Copy `backend/.env.example` to `backend/.env`, then fill the local Ignition deployment address. The example contains placeholders only. Start MongoDB separately and run the Hardhat node/deployment using the existing instructions in `blockchain/README.md`.

PowerShell:

```powershell
cd "C:\Users\youssef fned\Desktop\fned\Projects\DecentraRent\backend"
Copy-Item .env.example .env
npm ci
npm run build
npm test
npm run dev
```

Set `CONTRACT_ADDRESS` in the local `.env` to the address printed by the existing local Ignition deployment. For a receipt-to-chain integration check, run the project deployment first, then from the backend folder:

```powershell
$env:CONTRACT_ADDRESS = "<local Ignition address>"
npm run integration:local
Remove-Item Env:CONTRACT_ADDRESS
```

The integration check registers one test property on the local chain. `CONTRACT_ABI_PATH` defaults to `../blockchain/artifacts/contracts/DecentraRent.sol/DecentraRent.json` relative to the backend directory. Runtime commands read `.env` using Node's `--env-file-if-exists` option.

Environment variables: `NODE_ENV`, `PORT`, `MONGODB_URI`, `RPC_URL`, `CHAIN_ID`, `CONTRACT_ADDRESS`, `CONTRACT_ABI_PATH`, `UPLOAD_DIR`, `FRONTEND_ORIGIN`, and `PUBLIC_API_BASE_URL`. The Phase 6 frontend uses `VITE_API_BASE_URL=http://localhost:3001` for backend requests.
