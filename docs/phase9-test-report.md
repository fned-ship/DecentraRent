# Phase 9 — End-to-End Testing and Quality Assurance

## Status and scope

This report records checks actually run in the local DecentraRent repository. The contract suite and existing service tests provide substantial regression coverage, but Phase 9 is **partially verified**: a browser-to-MetaMask-to-API-to-MongoDB owner/tenant journey has not been run. The current environment had no local MongoDB service, local Hardhat RPC, backend server, or Vite server listening. The repository has no Playwright or MongoDB Memory Server dependency. The configured backend `.env` points outside the local test environment; it was not read out or used, and no external database was contacted.

The system remains an educational prototype. Tests used Hardhat's local in-process network and funded test accounts only. No public network or real funds were used.

## Existing testing architecture

| Layer | Existing verification | Real service or controlled test? |
|---|---|---|
| Solidity | Hardhat 3 / Mocha / Chai tests in `blockchain/test/DecentraRent/` | Real contract deployments on isolated local Hardhat networks |
| Contract lifecycle | `blockchain/scripts/smoke-requests.ts` | Real contract on an ephemeral local Hardhat network; separate test signers model owner and tenants |
| Backend | Node test runner tests in `backend/test/` | Service tests use memory repositories and fake chain adapters; API test starts Express on loopback and uses controlled services |
| Backend + local chain | `backend/scripts/verify-local-chain.mjs` (`npm run integration:local`) | Uses a real local RPC/contract but an in-memory repository; this pass did not run it because no local node/deployment was available |
| Frontend transaction/wallet services | Node tests in `frontend/src/services/*.test.js` | Controlled wallet/provider objects; these are not MetaMask/browser tests |
| Frontend UI | Vite production build and Oxlint | No React component or browser E2E suite is configured |
| MongoDB | Mongoose model/schema tests | No live MongoDB or MongoDB Memory Server was available in this pass |

## Results

### Passed

- `blockchain`: `npx hardhat test --no-compile` — **52 passing**. Covers contract authorization, pause behavior, property lifecycle, request restrictions, agreement lifecycle, payment timing/default/refund/withdrawal, NFT ownership and transfer restrictions, and invariants.
- `blockchain`: `npx tsc --noEmit` — passed.
- `blockchain`: `npx hardhat run --no-compile scripts/smoke-requests.ts` — passed. Exercises separate owner, tenant, rival, and admin accounts; property registration; duplicate and competing requests; acceptance and pending agreement; activation; scheduled rent; completion; withdrawals; rejection and withdrawal; late payment; activation expiry; default handling; and deposit credit behavior.
- `backend`: `npm test` — **21 passing** (includes TypeScript build). API, ABI compatibility, deterministic/compatible metadata hashing, PDF and image integrity, model validation, property services, NFT reads/transfers, and upload/file modification cases are represented. Tests use controlled repositories/chains except that the API test exercises an actual local Express HTTP listener.
- `frontend`: `npm test` — **6 passing**. Exercises same-account serialization, independent account locks, lock release after failure, pending/confirmed/failed states and receipt waits, account/network changes, and wallet event cleanup.
- `frontend`: `npm run build` — passed. Vite emitted a chunk-size warning for a minified JS chunk over 500 kB.
- `frontend`: `npm run lint` — exited successfully with **8 warnings** (render-time `Date.now` and synchronous state updates in effects across dashboard/list/detail pages); no lint errors.

### Failed or environment-limited

- First `backend npm test` attempt: API test could not connect to its ephemeral `127.0.0.1` listener (`EACCES`). Rerunning with local loopback access passed all 21 tests. This was a sandbox permission limitation, not an application test failure.
- `npm run smoke:requests` (which invokes Hardhat compilation): failed before executing the smoke assertions because Hardhat timed out acquiring the Windows compiler download-list cache mutex (60 seconds). Running the same script with `--no-compile` against existing compiled artifacts passed. Do not run multiple compiler jobs concurrently in this environment.

### Not run

- Live MongoDB startup/readiness, persistence round trip, and disconnect/recovery: no local MongoDB listener or `mongod` executable was present. The remote URI configured for development was intentionally not used because Phase 9 prohibits production/external data.
- Full backend-to-deployed-contract integration script: no local Hardhat RPC/deployment was available; the script also uses a memory repository, so it would not establish Mongo persistence even if run.
- Browser E2E and actual MetaMask acceptance: no Playwright/browser automation dependency or running app stack is configured. The frontend service tests do not prove MetaMask extension behavior, visual UI workflows, or browser persistence.
- Full owner/tenant journey with the same property simultaneously verified in MongoDB and on-chain: not established. The contract smoke journey is real on-chain, while backend tests use controlled storage/chain adapters.
- Failure cases that require live services (API timeout against a running app, database outage/reconnect, RPC outage from the browser, refresh during a wallet prompt) remain manual/integration gaps.

## Scenario coverage and gaps

The Phase 1 contract rules are exercised across the Solidity suite and smoke flow: allowed request duration (1–12 months), duplicate open requests, owner/tenant authorization, competing requests, stale/version behavior, accepted-request reservation, activation deadline and exact deposit-plus-first-rent, 30-day billing, sequential/duplicate payment prevention, grace period and default, completion/refund, and pull-withdrawal restrictions. NFT tests cover one-token association, URI/owner mapping, unauthorized/blocked transfers, and synchronization after permitted transfers. Backend hashing tests cover deterministic serialization, legacy metadata compatibility without documents, file byte digests, PDF integrity, and changed/missing-file outcomes.

Remaining Phase 9 work is a real local-service pass: start a dedicated local MongoDB database and Hardhat node, deploy a fresh local contract, run the backend integration script against that deployment, then exercise the frontend with two local MetaMask accounts. If repeatable browser automation is required, add a compatible browser runner and controlled wallet provider as a separately identified mock-wallet suite; actual MetaMask acceptance must remain a manual check unless a safe local extension harness is established. Do not point those tests at the existing remote development URI.

## Manual MetaMask acceptance checklist

Use a fresh local Hardhat node/deployment and test accounts only. Configure the backend and frontend to the same local contract address and chain ID 31337. Start MongoDB using a dedicated disposable local test database, never the configured remote database.

1. Import two funded Hardhat development accounts into a local MetaMask profile; connect the owner and verify chain 31337 is selected.
2. Register a property, wait for the receipt, and verify it appears on-chain, in the API metadata listing, and with an associated NFT/token ID.
3. Upload a supported image and/or PDF, verify metadata integrity, then alter/remove a test copy and confirm verification fails rather than showing success.
4. Switch to the tenant account, browse/open the property, create a request, and verify the request status from chain.
5. Switch back to owner, accept the request, then tenant activates with the exact displayed deposit plus first rent. Confirm the property is reserved and agreement is active.
6. Advance local chain time or use the contract's eligible period, pay rent, and confirm payment history and owner withdrawable credit; complete the agreement at term and check deposit credit/refund behavior.
7. Try invalid owner/tenant actions, duplicate requests/payments, wrong network, rejected wallet prompt, insufficient test balance, and double-click while pending. Confirm failures are understandable and no UI success is reported before receipt confirmation.
8. During pending transactions, change MetaMask account/network and refresh a separate test operation. Confirm the app requires reconnection/reload and does not submit using stale account/network state.
9. Stop MongoDB or the Hardhat node in a disposable run and verify health/readiness and UI error states. Restore services and verify recovery before continuing.

Record screenshots/logs and transaction hashes in the team's acceptance record, omitting private keys and seed phrases.

## Bugs and fixes

No new application defect was confirmed during this verification pass, so no source changes were made. The compiler-cache timeout and initial loopback denial were environment constraints with successful alternate verification paths noted above. Existing frontend lint warnings and the bundle-size warning are recorded as quality follow-ups, not silently suppressed.

## Reproducible commands

Run commands from their respective folders and sequentially (avoid concurrent Hardhat compilation):

```powershell
# blockchain
npx hardhat test --no-compile
npx tsc --noEmit
npx hardhat run --no-compile scripts/smoke-requests.ts

# backend (the API test needs local loopback access)
npm test

# frontend
npm test
npm run build
npm run lint
```

For the omitted real-service checks, first start a dedicated local MongoDB test database and local Hardhat node, deploy locally, configure both applications to that deployment, then run `npm run integration:local` from `backend`. Do not use a public RPC or the configured remote Mongo URI.

## Readiness assessment

**Contract and isolated service regression: ready/passing. Full Phase 9 system E2E: not yet demonstrated.** The next safe step is to provision a disposable local MongoDB test instance and run the documented local deployment/integration flow, followed by manual MetaMask owner/tenant acceptance. A browser E2E harness and database-backed integration suite are not currently part of the repository.
