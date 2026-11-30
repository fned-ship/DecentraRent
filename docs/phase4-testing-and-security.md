# Phase 4 — Testing and Security

## 1. Scope and environment

Phase 4 validates the existing single-contract Phase 3 design. It does not add backend hashing or House NFT behavior. All tests run against Hardhat's local EDR network with funded development accounts and test ETH.

Verified stack: Hardhat 3.23.0, Solidity 0.8.39, Ethers 6, `hardhat-toolbox-mocha-ethers` 4.0.0, and OpenZeppelin Contracts 5.6.1. No new package dependency was added. Solidity optimization remains enabled with 200 runs. The contract's constructor accepts only chain ID 31337 and the approved 30-day billing / 3-day grace values.

The final optimized runtime bytecode is 17,764 bytes, below the EVM 24,576-byte deployment limit.

## 2. Test organization

The TypeScript Mocha suite is under `blockchain/test/DecentraRent/`; each test deploys a fresh contract to isolate state. Shared deployment, property, request, and timestamp helpers are in `test/helpers/fixtures.ts`. `contracts/test/AdversarialReceiver.sol` is test-only code used to make withdrawals call back into the contract or reject ETH.

| File | Coverage |
| --- | --- |
| `property.test.ts` | Registration, fields/events, owner checks, updates, availability, invalid input, pagination, activity locks, BR-14 regression |
| `rental-request.test.ts` | Creation, duplicate/own/unavailable/invalid requests, owner decision, tenant withdrawal, status, stale and competing requests |
| `agreement.test.ts` | Pending creation, activation-window boundaries, expiry, owner cancellation, completion timing/permissions, property exclusivity |
| `payment.test.ts` | Exact activation/rent amounts, periods, early/late boundaries, default, payment history, failed credit cases, terminal payments |
| `access-control.test.ts` | Admin pause, operation pause behavior, withdrawals during pause, expiry cleanup, account permissions |
| `security.test.ts` | Renunciation regression, reentrant and rejecting recipients, ETH solvency, terminal-state and property invariants |
| `invariant.test.ts` | Repeated lifecycle sequences, one accepted request per property, state consistency, credit solvency |
| `gas.test.ts` | Receipt-based gas measurements for the primary flow |

The tests use Chai matchers included in the installed Hardhat toolbox. Time boundaries use `networkHelpers.time.setNextBlockTimestamp`, `increase`, and `increaseTo`; no real waiting is used.

## 3. Functional and time-boundary coverage

The suite covers property validation and metadata, read pagination, request state transitions, owner/tenant authorization, version-based stale request handling, pending agreement creation, and the full activation-to-completion path. It also covers permissionless expired-activation cleanup, owner pending cancellation, owner default termination, competing requests, and the property availability lock/release rules.

Boundary behavior is asserted from the contract's comparisons:

- Activation is allowed at the activation deadline (`block.timestamp <= deadline`) and fails one second later.
- Expiry cleanup is rejected at the deadline and allowed after it.
- The next rent period can be paid up to one billing period early; earlier payment is rejected. Periods remain sequential.
- Rent at exactly `dueDate + gracePeriod` is accepted and not marked late. It is marked late strictly after that point.
- Default termination is rejected at the grace boundary and allowed strictly after it.
- Completion is rejected before `endDate`, allowed at `endDate`, and requires all rent periods paid.

Deposit plus first rent must match exactly during activation. Later payments must equal monthly rent. The suite checks owner credits, tenant deposit refunds, default forfeiture, payment records, withdrawals while paused, and contract solvency (`contract balance = tracked user credits + funded active deposits`) throughout repeated lifecycle transitions.

## 4. Security findings and fixes

| Severity | Finding and impact | Fix / status |
| --- | --- | --- |
| Medium | Inherited `Ownable.renounceOwnership()` could be called while paused. Renouncing would remove the only account able to unpause, permanently preventing normal agreement and payment operations. | Disabled ownership renunciation with `OwnershipRenunciationDisabled`; regression verifies ownership remains and the admin can unpause. Fixed and tested. |
| Low | `updateProperty` checked request/agreement locks but did not require `isAvailable`, conflicting with Phase 1 BR-14 and allowing an owner to change terms on a manually unavailable listing. | Added an availability check; regression verifies the update reverts and state is unchanged. Fixed and tested. |
| Informational | Request, agreement, payment-history, and `getAllProperties` view methods can return growing arrays. Large responses can exceed RPC/provider limits even though the reads do not consume user gas. | Kept the existing API for the prototype; `getProperties(offset, limit)` is the paginated property read. Prefer event indexing or add pagination before scaling. |
| Informational | Competing open requests are rejected lazily by property-version mismatch and surfaced as rejected by getters. Clients should process `CompetingRentalRequestsInvalidated` and refresh the affected property's requests. | No acceptance loop is used, so request acceptance stays constant-time. This behavior is covered by request/invariant tests. |
| Informational | Storing each payment record on-chain makes `getPaymentHistory` directly readable but costs more storage gas than the event-only Phase 1 suggestion. | Kept the getter because the Phase 3 interface requires it; the measured monthly-payment cost is included below. |

Withdrawal review: `withdraw()` zeroes the caller credit before the external call, uses OpenZeppelin `ReentrancyGuard`, and restores state automatically if the call reverts. Tests show a callback cannot withdraw twice and a rejecting receiver retains its credit for retry. ETH only leaves through withdrawal; payable business functions require exact values and direct transfers revert.

No Critical or High findings remain from this review. This is a code review plus local test suite, not a third-party audit or formal verification.

## 5. Invariants

Deterministic sequence tests (no fuzzing dependency) check:

1. A property has at most one Pending/Active agreement and its `activeAgreementId` matches that agreement.
2. Once a request is accepted, it cannot be processed again; competing requests read as rejected.
3. Completed and Cancelled agreements cannot be activated or accept rent.
4. Only the agreed tenant can activate/pay, and only the owner can default-terminate.
5. Sequential payment counters and exact values prevent duplicate or skipped periods.
6. Completion refunds the active deposit to the tenant; default credits it to the owner.
7. The contract balance matches tracked user credits plus active funded deposits throughout the tested flows.
8. Property availability is false during reservation/rental and true after release.

Full randomized/property-based fuzzing was not added because the project has no property-testing dependency and Phase 4 should avoid unnecessary packages. The repeated deterministic sequences exercise several competing tenants and agreements.

## 6. Gas measurements

Measured from transaction receipts on the optimized local build (Solidity 0.8.39, optimizer runs 200). Values are local EDR execution gas units and are useful for comparison, not a production fee estimate.

| Operation | Gas |
| --- | ---: |
| Property registration | 256,117 |
| Property update | 56,021 |
| Rental request creation | 260,662 |
| Request acceptance and pending agreement creation | 394,186 |
| Agreement activation | 204,508 |
| Monthly rent payment | 146,210 |
| Agreement completion | 93,551 |
| Withdrawal | 32,373 |

Acceptance does not iterate through an unbounded competitor list. Historical getters do iterate to construct returned arrays, so large histories should be paginated/indexed before production use.

## 7. Known limitations

- Tenant early exit remains out of scope, consistent with the approved Phase 3 plan; Phase 1 listed it as optional.
- The property uses an availability boolean rather than a full Available/Reserved/Rented/Unlisted enum. `activeAgreementId` and agreement status distinguish reservation from an active tenancy.
- Some history view calls are unpaginated and intended for local/off-chain reads.
- Default termination is passive: an owner must submit the transaction after the grace period.
- The local-chain guard checks chain ID 31337; it is a useful safeguard, not proof that every chain using that ID is private.
- No coverage percentage or third-party static-analysis report is claimed. The measured evidence is compilation, type-checking, the 43-test suite, smoke checks, and local deployment verification.

## 8. Commands

From PowerShell:

```powershell
cd "C:\Users\youssef fned\Desktop\fned\Projects\DecentraRent\blockchain"
npx hardhat compile
npx tsc --noEmit
npx hardhat test
npm run smoke:requests
```

For deployment compatibility, run `npm run node` in one terminal, then `npm run deploy:local` and `npm run verify:local` in another. Do not use real funds or a public network.

## 9. Verification results

| Check | Result | Evidence |
| --- | --- | --- |
| Compilation | Passed | `npx hardhat compile --force`; 2 Solidity files compiled with solc 0.8.39 |
| TypeScript | Passed | `npx tsc --noEmit` |
| Automated tests | Passed | `npx hardhat test`; 46 Mocha tests, 0 failures |
| Phase 3 smoke | Passed | `npm run smoke:requests` |
| Local deployment | Passed | Ignition deployment plus `npm run verify:local`; 30-day/3-day getters and 17,764-byte runtime confirmed |

The verified local run reported address `0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512`. A local address is valid only for the corresponding Hardhat node state; redeploy against the node you intend to use and keep it running for frontend connections.
