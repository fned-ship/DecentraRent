# DecentraRent Phase 3 Contract

## Architecture

`contracts/DecentraRent.sol` is the one deployed contract used by this academic prototype. Keeping the existing property registry and adding rental flows in the same contract avoids cross-contract authorization and deployment setup; request, agreement, and payment business rules still follow the Phase 1 specification.

The constructor also restricts deployment to chain ID `31337`, the configured local Hardhat chain, so the prototype cannot be accidentally deployed to Ethereum mainnet or a public testnet.

The deployer is the OpenZeppelin owner and can only pause or unpause state-changing rental/property operations. Withdrawals remain available while paused. Tenants and owners are identified by wallet addresses stored in each request and agreement.

Property descriptions and images remain off-chain. The contract stores a short title/location and a metadata hash/optional URI. It accepts no direct ETH transfers: payable activation and rent functions accept exact amounts, while beneficiaries receive internal credits and withdraw explicitly.

## Rental lifecycle

1. An owner registers an available property.
2. A tenant requests it for 1–12 months. A tenant cannot request their own property or create a second open request for the same property.
3. The owner accepts or rejects an open request. Acceptance snapshots the rent, creates a Pending agreement, reserves the property, and invalidates competing requests. Competing request invalidation uses the property's version and a single event, avoiding an unbounded write loop.
4. The accepted tenant activates within three days with exactly one month's rent as deposit plus first month's rent. Activation sets the start/end dates and records period zero as paid.
5. Later rent payments are exact and sequential. Each period is 30 days; the next period can be paid at most one period early. Payments after the due date plus the three-day grace period are marked late, but remain possible until the owner terminates for default.
6. At term end, either party can complete after all periods are paid; the deposit becomes tenant credit. After a missed activation deadline, anyone can cancel the Pending agreement. The owner can also cancel a Pending reservation. On payment default, only the owner can cancel and the deposit becomes owner credit.
7. Owners withdraw rent and any forfeited deposit; tenants withdraw refundable deposits through `withdraw()`.

The early-tenant-exit option is not implemented in this Phase 3 scope. In Phase 1 it is an optional “Should” requirement and a decision to confirm; the approved Phase 3 plan focused on non-activation and default cancellation.

## Important state and payment rules

- Agreement states: `Pending`, `Active`, `Completed`, `Cancelled`.
- Request states: `Open`, `Accepted`, `Rejected`, `Withdrawn`. Invalidated competing open requests read as `Rejected` when their recorded property version no longer matches.
- `startDate` is the activation transaction timestamp. `endDate = startDate + durationMonths × BILLING_PERIOD`.
- Period `k` is due at `startDate + k × BILLING_PERIOD`; activation pays period zero. `paidPeriods` enforces sequential, non-duplicate payment.
- The contract holds deposits and rent. Rent is credited to the owner; completion refunds the deposit to the tenant; default credits it to the owner. Pending agreements have not collected a deposit, so expiry does not require a refund.
- `withdraw()` clears the beneficiary balance before the ETH call, is protected by OpenZeppelin `ReentrancyGuard`, and reverts if the transfer fails.
- The contract has on-chain payment history for frontend reads as well as `RentPaid` events. This uses more storage than the Phase 1 event-only suggestion but implements the requested `getPaymentHistory` function.

## Local deployment (PowerShell)

Run commands from `blockchain/`. Start the JSON-RPC node in one terminal:

```powershell
npm run node
```

In a second terminal, deploy with Hardhat Ignition:

```powershell
npm run deploy:local
```

This is equivalent to:

```powershell
npx hardhat ignition deploy ignition/modules/DecentraRent.ts --network localhost --parameters ignition/parameters.local.json --reset
```

Ignition prints the deployed `DecentraRent` address. It also records it under `ignition/deployments/chain-31337/deployed_addresses.json` (the directory is generated and ignored by Git). `--reset` clears the previous Ignition deployment state for this module/network, making the command repeatable against a fresh local node.

The local Hardhat node uses chain ID `31337` and RPC URL `http://127.0.0.1:8545`, matching `frontend/src/config/networks.js`.

## ABI export and React/Ethers integration

After `npm run compile`, the authoritative ABI is in:

```text
artifacts/contracts/DecentraRent.sol/DecentraRent.json
```

To export just the ABI into the frontend source tree from PowerShell:

```powershell
New-Item -ItemType Directory -Force ..\frontend\src\contracts | Out-Null
$artifact = Get-Content .\artifacts\contracts\DecentraRent.sol\DecentraRent.json -Raw | ConvertFrom-Json
$artifact.abi | ConvertTo-Json -Depth 100 | Set-Content ..\frontend\src\contracts\DecentraRent.abi.json
```

Configure the frontend with the address printed by Ignition and import the exported ABI. With Ethers v6, use `new BrowserProvider(window.ethereum)`, get the connected signer for writes, and construct `new Contract(address, abi, signer)`; use a provider-only contract for reads and event history. Continue checking chain ID `31337` before transactions. The current React app has wallet connection/network detection but does not yet implement contract screens or consume this ABI; those are later frontend tasks.

## Reproduce Phase 3 checks

```powershell
npm run compile
npm run smoke:requests
```

With the local node running, check a deployed instance with:

```powershell
npm run verify:local
```

The smoke script checks the compiled constructor/functions/events and demonstrates duplicate rejection, acceptance, stale competing-request handling, activation, a scheduled payment, completion/refund, withdrawals while paused, activation expiry, and default termination. It is a focused Phase 3 smoke check, not a Phase 4 test suite or security audit.

## Limitations

- This prototype handles local test ETH only and has no legal effect.
- Rental requests and agreement/payment arrays grow over time; array-returning view functions are intended for off-chain calls and may become expensive to query at scale.
- A late payment remains accepted until an owner submits a default termination transaction; the contract does not act on its own.
- The property record has an availability boolean rather than a distinct `Reserved`/`Rented`/`Unlisted` enum. Agreement status and `activeAgreementId` distinguish Pending from Active; release after completion or cancellation makes the property available again.
- Withdrawals are pull payments. A beneficiary must call `withdraw()` to receive credited ETH.
- On-chain state and wallet addresses are public. Do not put personal rental data on-chain.
