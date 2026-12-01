# Phase 8 — System Integration

## Scope and audit

Phase 8 integrates the existing React/Vite, Express/TypeScript, MongoDB, MetaMask, Ethers.js, Hardhat 3, DecentraRent, ERC-721, and SHA-256 components. It preserves the Phase 1 rental rules and keeps all transactions on local Hardhat chain 31337 with test ETH. It does not add public-chain deployment, backend signing, or legal real-estate claims.

| Component | Responsibility | Dependencies |
|---|---|---|
| React + Vite | Property/rental/NFT screens and transaction status | Express API, MetaMask, local RPC |
| Express + TypeScript | Metadata drafts, uploads, receipt confirmation, integrity and NFT API | MongoDB, local RPC, ABI artifact and contract address |
| MongoDB | Off-chain metadata, pending drafts, file references and confirmation snapshots | Backend |
| `DecentraRent.sol` | Property/rental/payment rules, ownership, credits and property NFTs | Hardhat local network |
| MetaMask | Wallet identity and signing owner/tenant transactions | Hardhat local network, chain ID 31337 |

The Solidity contract remains authoritative for property IDs, current ownership, rental lifecycle, payments and NFT ownership. Property ID equals ERC-721 token ID. MongoDB is a metadata store and confirmation record, never the source of current ownership. The backend has no signer or private-key configuration.

## Integration flows

### Property metadata, uploads and hash anchoring

1. The frontend uploads images or PDF files through `POST /api/uploads`. The backend checks the declared type and file signature, enforces a 5 MiB per-file cap, stores bytes under a random UUID filename, and returns the SHA-256 digest and storage key.
2. The frontend sends metadata (including file digests) to `POST /api/properties/drafts`. The backend normalizes fields, serializes them deterministically, calculates SHA-256, and creates a `pending` draft.
3. MetaMask signs `registerProperty` or `updateProperty` with the returned rent, URI and digest. The contract transaction also mints/synchronizes its ERC-721 as defined in Phase 6.
4. After mining, the frontend calls the draft confirmation endpoint. The backend checks the receipt, expected event, sender, and current on-chain values before marking the draft confirmed and upserting `(chainId, propertyId)` metadata in MongoDB.
5. Verification recalculates each file digest and the canonical metadata digest, then compares metadata terms/hash/URI and NFT ownership with current chain state. A mismatch or inaccessible dependency never returns `verified: true`.

MongoDB and a blockchain transaction cannot be atomic. If confirmation fails after the wallet transaction succeeds, the draft remains pending; retain the transaction hash and retry confirmation when the backend/database is available. Draft confirmation is idempotent for the same receipt. Files are local and served by the backend; PDFs and images are public in this academic prototype. Do not upload personal, confidential, or legally sensitive files.

Metadata without PDF documents keeps the Phase 5 canonical schema version 1 byte representation, preserving existing SHA-256 anchors. Metadata with one or more PDFs uses schema version 2 and includes PDF content digests, MIME types and sizes. Random storage keys are intentionally excluded from the hash; the original file bytes are verified against each digest. Images and PDFs remain off-chain.

### Rental, payment and NFT actions

Rental requests, owner decisions, agreement activation, monthly rent, completion/cancellation, credit withdrawal and NFT transfer are submitted by the connected MetaMask account directly to `DecentraRent`. The contract enforces the approved state transitions, authorization, 30-day billing, three-day grace and activation windows, payment amounts, and transfer locks. After transactions, the frontend reloads authoritative state from contract reads. The API reads current ownership and verifies property/token identity and URI; it does not determine ownership from request data or MongoDB.

The API verifies registration, update and unlisting receipt events. The frontend listens for MetaMask `accountsChanged`/`chainChanged` and prompts for local chain 31337 before writes. There is no persistent event indexer or contract-event subscription; lists and dashboards read current contract state, with transaction receipts used for metadata synchronization.

### Transaction submission and nonce handling

All state-changing calls, including property registration/update, rental requests and decisions, agreement/payment actions, withdrawals, and NFT transfers, are signed by MetaMask. The backend has no signer, and the frontend does not set transaction nonces. The shared frontend transaction service prevents overlapping writes from the same account until the receipt confirms, uses the browser Web Locks API to coordinate tabs where available, rechecks the selected account and chain before send, and records signing/pending/confirmed/failed UI states. Screens refresh chain state after confirmation.

Hardhat's local EDR node rejects a transaction whose nonce is ahead of the account's current nonce instead of queueing a gap. If Hardhat is restarted, its in-memory account nonce resets while MetaMask may still show activity from the previous node session. A `Nonce too high` response is surfaced with recovery guidance: wait for any pending request, confirm the selected local account/network, and if the node was restarted clear that local account's activity in MetaMask before retrying. This is a local wallet/network synchronization issue; no contract business rule changes are involved.

To reproduce overlapping submissions, connect one local account and trigger two write actions rapidly from separate controls/tabs while the first wallet request is still pending. Before the shared lock, those controls had independent React busy state and could submit concurrently. To exercise a restart-related mismatch, submit a transaction, restart the Hardhat node while MetaMask retains the prior activity, then send again; the node may expect an earlier nonce than the wallet presents. The browser coordinator prevents app-originated overlap; it cannot reconcile stale activity retained by MetaMask after an external node reset.

## API and health checks

Base URL defaults to `http://localhost:3001`; API paths are under `/api`.

| Method and path | Purpose |
|---|---|
| `GET /health/live` | Process liveness only |
| `GET /health` | Readiness: API, MongoDB state, RPC, chain match, contract bytecode and ABI availability; returns HTTP 503 when a dependency is not ready |
| `POST /api/uploads` | Upload PNG/JPEG/WebP image or PDF document as multipart field `file` |
| `POST /api/properties/drafts` | Stage metadata for a wallet-signed registration/update |
| `POST /api/properties/drafts/:draftId/confirm` | Verify mined transaction and persist confirmed metadata |
| `GET /api/properties` | List confirmed, non-archived metadata with pagination |
| `GET /api/properties/:id` | Metadata plus current on-chain state and integrity result |
| `GET /api/properties/:id/verify` | Recalculate file/metadata hashes and verify on-chain terms |
| `GET /api/properties/:id/hash` | Return stored, calculated and anchored hashes |
| `GET /api/properties/:id/nft` | Return token mapping, current owner, URI and association/integrity status |
| `GET /api/nft-metadata/:draftId` | Serve ERC-721 JSON only for confirmed, integrity-checked metadata |
| `PUT /api/properties/:id` | Stage metadata update; the wallet must submit the contract transaction |
| `DELETE /api/properties/:id` | Archive the off-chain record after a verified owner unlisting receipt |

The readiness response contains status labels only. It excludes endpoint URLs, credentials, wallet keys and raw internal exceptions. The API process validates that it targets a loopback RPC and chain ID 31337, connects to MongoDB before listening, and exits with a sanitized startup error if MongoDB connection fails. If MongoDB disconnects after startup, `/health` reports `disconnected` and metadata calls surface a service-unavailable error. The frontend can still read on-chain state directly when metadata API access is unavailable.

## Environment

Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`. Never commit `.env` files. Configure the same local Ignition address in `CONTRACT_ADDRESS` and `VITE_DECENTRARENT_ADDRESS`.

Backend variables: `NODE_ENV`, `PORT`, `MONGODB_URI`, `RPC_URL`, `CHAIN_ID` (must be `31337`), `CONTRACT_ADDRESS`, `CONTRACT_ABI_PATH`, `UPLOAD_DIR`, `FRONTEND_ORIGIN`, and `PUBLIC_API_BASE_URL`.

Frontend variables: `VITE_CHAIN_ID` (31337), `VITE_RPC_URL` (Hardhat loopback RPC), `VITE_API_BASE_URL`, and `VITE_DECENTRARENT_ADDRESS`.

`CONTRACT_ABI_PATH` is resolved from the backend working directory and defaults to `../blockchain/artifacts/contracts/DecentraRent.sol/DecentraRent.json`. The contract ABI used by the frontend is maintained in `frontend/src/services/contractService.js`; it must be checked against the compiled artifact whenever the contract interface changes. No Phase 8 Solidity interface change was required.

## Local startup (Windows PowerShell)

Start MongoDB using the local installation/service configured on the developer machine. Then use separate PowerShell terminals:

**1. Start Hardhat local node:**

```powershell
cd "C:\Users\youssef fned\Desktop\fned\Projects\DecentraRent\blockchain"
npx hardhat node
```

**2. Deploy contracts locally and copy the printed DecentraRent address:**

```powershell
cd "C:\Users\youssef fned\Desktop\fned\Projects\DecentraRent\blockchain"
npm run deploy:local
```

**3. Configure and start the backend:**

```powershell
cd "C:\Users\youssef fned\Desktop\fned\Projects\DecentraRent\backend"
Copy-Item .env.example .env
# Edit .env: set CONTRACT_ADDRESS to the address printed by Ignition.
npm ci
npm run build
npm run dev
```

Check readiness from another terminal:

```powershell
Invoke-RestMethod http://localhost:3001/health
```

The response must show `status: ok`, `database: connected`, `blockchain.rpc: connected`, `blockchain.chain: correct`, `contract: deployed`, and `abi: available`.

**4. Configure and start the frontend with the same contract address:**

```powershell
cd "C:\Users\youssef fned\Desktop\fned\Projects\DecentraRent\frontend"
Copy-Item .env.example .env
# Edit .env: set VITE_DECENTRARENT_ADDRESS to the same Ignition address.
npm ci
npm run dev
```

Open the printed Vite URL and connect MetaMask to Hardhat Local (`http://127.0.0.1:8545`, chain ID `31337`). Import only a local Hardhat test account into a local MetaMask profile. Use local test ETH exclusively.

## Verification and test results

Phase 8 checks run during this integration pass:

| Check | Result |
|---|---|
| Backend TypeScript build | Passed |
| Backend automated tests | 21 passed, 0 failed with loopback access; includes REST/NFT API, ABI compatibility, hashing, PDF/image storage, and tamper checks |
| Frontend lint | Passed with existing React purity/effect warnings |
| Frontend production build | Passed; Vite reports the main JS chunk above 500 kB |
| Frontend dev service | An existing Vite service on port 5173 returned HTTP 200 and the app root; a second instance was not started because Vite reported its active process lock |
| Hardhat 3 Solidity compile | `npx hardhat compile` passed and reported no contracts needed recompilation; a forced fresh compiler download was not performed because the Windows compiler cache lock timed out |
| Hardhat TypeScript | Passed (`npx tsc --noEmit`) |
| Hardhat regression suite | 52 passed with `npx hardhat test --no-compile` |
| Request smoke script | Passed all Task 3.3–3.5 assertions with `npx hardhat run --no-compile scripts/smoke-requests.ts` |
| Local deployment verification | Passed against the already-running local chain at `0x5FbDB2315678afecb367f032d93F642f64180aa3`; chain 31337, runtime bytecode present, 30-day billing, 3-day grace, ERC-721 metadata support |
| Fresh-node deployment | Not run: port 8545 was already occupied by an active local RPC. Its chain ID and deployment were verified; the process was left undisturbed. |
| Backend/local-chain integration | Passed using local account #0: registered property ID 3, verified token ID 3 association, receipt, metadata hash, and NFT metadata |
| Real MongoDB persistence | Passed against the configured MongoDB: a temporary test draft was confirmed and retrieved with integrity passing, then owner-unlisted locally and archived in MongoDB |
| Local test-data cleanup | Integration property ID 3 and persistence property ID 4 were verified and soft-unlisted; property ID 4's MongoDB metadata is archived |
| Readiness and metadata read | Passed through the running API: HTTP 200, API/database/RPC/chain/contract/ABI healthy; a confirmed metadata list read returned a record |
| RPC timeout handling | Passed: a local RPC endpoint that accepted but never answered was reported unavailable in about 5 seconds |
| Wallet transaction coordinator | Added focused frontend tests for sequential sends, same-account overlap rejection, failure lock release, receipt state transitions, and account/network changes |
| MongoDB startup guard | Passed negative check: an unavailable local MongoDB endpoint caused a sanitized startup error and the API did not start listening |
| PDF upload API | Valid PDF returned 201 with SHA-256; invalid signature and missing file returned 400; oversized file returned 413. The valid test upload was removed after verification. |
| Browser end-to-end / MetaMask UI | No automated browser test framework is configured |

The backend test that binds an ephemeral local HTTP server requires loopback access; without it the REST test fails with `EACCES`. The suite passed with local loopback access. The default Hardhat test command encountered a 60-second Windows compiler-cache mutex timeout, so the regression suite ran sequentially with `--no-compile` against the repository's existing compiled artifacts. The fresh-node deployment workflow and post-start MongoDB disconnection recovery were not exercised in this pass.

## Known limitations

- MongoDB is a required backend startup dependency. The API fails closed instead of accepting metadata requests without a database connection.
- A live MongoDB connection and metadata persistence round trip were verified. Recovery after a MongoDB disconnect and the complete browser-to-Mongo flow remain to be verified.
- PDF/image storage is local disk, publicly served, and has no authentication, quota system, malware scanning, backup, or cloud storage. Only non-sensitive educational sample files should be uploaded.
- There is no browser/MetaMask end-to-end test suite or persistent contract event indexer.
- The frontend contract ABI is a maintained local fragment set, not generated at runtime from the artifact.
- Lists and dashboards read current contract state. Larger property histories will need event indexing and server-side pagination.
- This system uses local test ETH only. NFTs are educational digital records, not legal real-estate title. SHA-256 detects changes relative to an on-chain anchor; it does not prove that a listing claim is true.
