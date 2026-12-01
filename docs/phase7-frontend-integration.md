# Phase 7 — Frontend Integration

## Architecture

The React + Vite frontend reads properties, rental requests, agreements, payment history, NFT ownership, and credited balances from the local DecentraRent contract through Ethers.js. Mutating rental, property, and payment operations are signed by the connected MetaMask account. The Express API supplies confirmed off-chain metadata and image uploads; it does not authorize owners or submit transactions for them. On-chain ownership and rental state remain authoritative.

The browser uses `VITE_DECENTRARENT_ADDRESS` for the active local Ignition deployment and `VITE_API_BASE_URL` for the backend. The contract read provider uses `VITE_RPC_URL` (default `http://127.0.0.1:8545`). Writes require MetaMask on chain ID `31337`. Transactions use local test ETH only. The NFT is an educational digital listing record, not legal real-estate title.

## Integrated screens

- **Home and Properties:** read and paginate contract properties, join confirmed Mongo metadata/images, filter locally by title/location/rent/status, and show backend availability separately from chain read failures.
- **Property Details:** load contract terms and owner, show off-chain description/images, request rentals, unlist/list where permitted, update metadata, verify the SHA-256 anchor, and display/transfer the associated NFT.
- **Owner Dashboard:** read owned properties, incoming requests, agreements, and withdrawable credits; register/update metadata, accept/reject requests, manage agreements, and withdraw credits.
- **Tenant Dashboard:** read submitted requests and agreements, withdraw open requests, activate with exact deposit plus first rent, pay sequential scheduled rent, complete eligible agreements, and withdraw credits/refunds.
- **My Agreements:** combine owner and tenant agreement views, expose payment history and contract dates, and offer actions to the appropriate participant.
- **Wallet UI:** connect/disconnect MetaMask, react to account/network changes, and prompt switching to local chain 31337 before writes.

The contract still enforces authorization, payment amounts, activation windows, billing/grace periods, transfer restrictions, and state transitions. UI time-based action buttons are convenience hints and are not substitutes for contract checks.

## Backend API use

The API base defaults to `http://localhost:3001` and is overridden with `VITE_API_BASE_URL` in `frontend/.env`. The frontend calls:

| Method | Path | Frontend use |
|---|---|---|
| `GET` | `/api/properties?offset=&limit=` | Join confirmed off-chain metadata with the on-chain property list |
| `GET` | `/api/properties/:id` | Load detail metadata and verification status |
| `GET` | `/api/properties/:id/verify` | Recalculate metadata/file hashes and compare with the chain |
| `GET` | `/api/properties/:id/nft` | Read NFT association, owner, URI, and integrity status |
| `POST` | `/api/uploads` | Upload and SHA-256 hash an allowed image |
| `POST` | `/api/properties/drafts` | Stage normalized metadata before a user-signed register/update transaction |
| `POST` | `/api/properties/drafts/:draftId/confirm` | Confirm metadata only after the contract transaction is mined and verified |

Images support PNG, JPEG, and WebP, up to the backend's configured per-file limit. Phase 8 adds hashed PDF document uploads (see [`phase8-system-integration.md`](phase8-system-integration.md)). If MongoDB/API access fails, on-chain property data remains readable and the UI reports the metadata limitation; it does not report metadata as verified. A registered contract property without a Mongo record can still be displayed from chain data.

## Hash and NFT relationship

The backend normalizes metadata and computes SHA-256 over its documented canonical representation. The frontend stages that digest, then submits it as part of the property registration/update transaction signed by the owner. After mining, the backend verifies the transaction and stores the confirmed metadata. The property ID equals the ERC-721 token ID in the current contract. NFT ownership is queried from the blockchain, and the token URI refers to the backend metadata resource. Hash verification detects divergence from the anchored bytes/metadata; it does not establish that listing claims are true.

## Local setup (PowerShell)

Use three terminals. Start local MongoDB first. In terminal 1:

```powershell
cd "C:\Users\youssef fned\Desktop\fned\Projects\DecentraRent\blockchain"
npx hardhat node
```

In terminal 2, deploy to the local node and copy the address printed by Ignition. Then start the backend with that address in `backend/.env` as `CONTRACT_ADDRESS`:

```powershell
cd "C:\Users\youssef fned\Desktop\fned\Projects\DecentraRent\blockchain"
npm run deploy:local

cd "C:\Users\youssef fned\Desktop\fned\Projects\DecentraRent\backend"
Copy-Item .env.example .env
# Set CONTRACT_ADDRESS to the local Ignition address in .env
npm ci
npm run dev
```

In terminal 3, set the same Ignition address in `frontend/.env` as `VITE_DECENTRARENT_ADDRESS`, then:

```powershell
cd "C:\Users\youssef fned\Desktop\fned\Projects\DecentraRent\frontend"
Copy-Item .env.example .env
# Set VITE_DECENTRARENT_ADDRESS in .env; keep API URL at http://localhost:3001
npm ci
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`), connect MetaMask, and add/select Hardhat Local (`http://127.0.0.1:8545`, chain ID `31337`). Import a local Hardhat test account only into the local MetaMask profile. Do not use a real wallet or public network.

For checks, run `npm run lint` and `npm run build` in `frontend`, `npm test` in `backend`, and `npx hardhat test` plus `npm run smoke:requests` in `blockchain`. The backend integration script can be run with `npm run integration:local` after setting its `CONTRACT_ADDRESS` to the current local deployment.

## Known limitations

- There is no frontend unit/component test framework configured; validation uses lint/build plus backend and blockchain tests.
- The UI enumerates up to 1,000 properties for its current browse screen; larger datasets need server/indexer pagination rather than increasing the browser's full-chain scan.
- Metadata is unavailable when MongoDB is offline; contract fields and NFT ownership remain available directly from the local chain.
- Date-based buttons can become stale while a page is open. The contract remains authoritative and rejects premature or expired actions.
- The frontend targets the local Hardhat network and uses local test ETH only.

## Verification performed

| Check | Result |
|---|---|
| Frontend lint | Passed with non-blocking React warnings about async refresh effects and render-time clock reads |
| Frontend production build | Passed; Vite reports a 592.33 kB minified JavaScript bundle and suggests future code splitting |
| Frontend ABI compatibility | Passed; all 36 function fragments parse and exist in the compiled `DecentraRent` ABI |
| Backend build and tests | Passed, 17/17 tests |
| Hardhat 3 compilation | Passed; no Solidity sources needed recompilation |
| Hardhat 3 regression tests | Passed, 52/52 tests |
| Request lifecycle smoke script | Passed all Task 3.3–3.5 assertions |
| Local deployment verification | Passed at local chain ID 31337; 30-day billing, 3-day grace period, and ERC-721 metadata/interface checked |
| Backend/local-chain integration | Passed; property ID 2 mapped to token ID 2 and metadata verification returned true |

The API integration test starts an ephemeral loopback server, so its test command may need local-network permission in a restricted shell. The backend test suite uses its test repository and does not prove that an independently installed MongoDB service is running or reachable.
