# DecentraRent — Phase 1: Analysis and System Design

*Technical specification for a decentralized real estate rental platform on Ethereum. Academic prototype: local Hardhat network, test ETH only, no real personal data.*

## 1. Project Description and Problem Statement

**DecentraRent** is a decentralized application (DApp) where property owners publish listings, tenants browse them and submit rental requests, and owners accept or reject those requests. An accepted request becomes a rental agreement whose rules, state and rent payments are enforced by a Solidity smart contract on Ethereum.

**Problem statement.** In a traditional rental platform, one company controls the database: it can edit or delete records, payment histories live in private systems, disputes depend on whichever records the platform chooses to show, and both parties must trust an intermediary (and pay for it). There is no neutral, tamper-resistant record of *who rented what, when, and what was paid*.

**Proposed solution.** Move the trust-critical logic (ownership of a listing, request/agreement state machine, rent payments and their history) into smart contracts. The rules are public, execute identically for everyone, and the history cannot be silently altered. Bulky, non-critical data (descriptions, images) stays off-chain.

**Scope disclaimer.** This is a prototype. It does not create legally binding agreements, does not handle real money, KYC, taxes or eviction law, and must only be run on a local network or a public testnet.

## 2. Objectives and Expected Benefits

**Objectives**

- O1. Demonstrate a complete rental lifecycle (listing → request → agreement → payments → completion) enforced by smart contracts.
- O2. Show wallet-based identity and role-based permissions without a user database.
- O3. Provide an auditable, immutable record of agreements and payments.
- O4. Apply Solidity and Ethereum best practices (access control, checks-effects-interactions, pull payments, events, tests).
- O5. Keep the architecture small enough for 2–3 students to finish, test and present.

**Expected benefits**

- **Transparency:** rules and state are readable by anyone.
- **Traceability:** every state change emits an on-chain event; payment history is permanent.
- **Trust minimization:** no party can alter an agreement or erase a payment unilaterally.
- **Automation:** the contract refuses invalid actions (double rental, duplicate payment, unauthorized calls).
- **Lower intermediation:** no platform operator is needed to hold funds or records.

## 3. Centralized Platform vs. DecentraRent

| Aspect | Centralized platform | DecentraRent (Ethereum) |
| --- | --- | --- |
| Trust model | Trust the operator | Trust public code and the network |
| Data integrity | Operator can edit/delete records | Immutable history, tamper-evident |
| Transparency | Private database, opaque rules | Open rules; all state and events verifiable |
| Identity | Email/password, KYC database | Wallet address (pseudonymous) |
| Payments | Card processors, intermediary fees | Direct ETH transfer held by contract; gas fees only |
| Availability | Single point of failure | Replicated across nodes |
| Dispute evidence | Operator-provided logs | Public event log with timestamps |
| Privacy | Private (but breachable) | Public by default; personal data must stay off-chain |
| Cost | Server and operating costs | Gas costs per transaction |
| Error correction | Operator can fix or refund | Immutable; mistakes need explicit contract functions |
| UX / maturity | Familiar, fast | Wallet required, slower, more complex |
| Legal enforceability | Established | None in this prototype |

**Takeaway:** blockchain wins on integrity, transparency and automation; it loses on privacy, cost and UX. The design below therefore puts only *integrity-critical* data on-chain.

## 4. Actors and Permissions

**Key design decision: roles are contextual, not stored.** There is no registration. Any wallet can be an owner (by publishing a property) or a tenant (by requesting one). The contract derives "owner of property X" and "tenant of agreement Y" from stored addresses. This removes a user registry, saves gas, and still distinguishes owners from tenants per action. The UI shows an "Owner" or "Tenant" dashboard based on what the connected wallet owns or rents.

**Admin: reduced and optional.** A powerful admin contradicts the decentralization story. We keep a minimal `owner` (the deployer) with only two powers: **pause/unpause** the contract in an emergency and **no ability** to move funds, edit agreements or delete listings. (Optional stretch: act as a dispute arbiter in Phase 7+.) This is the one place we deliberately simplify versus a four-role model.

| Actor | Responsibilities | Permitted actions | Forbidden |
| --- | --- | --- | --- |
| **Property Owner** (wallet that created the listing) | Publish and manage listings, decide on requests, receive rent | Create/update/unlist own property (when no open request or agreement blocks it); accept/reject requests on own property; cancel a *Pending* agreement; terminate an *Active* agreement for default; withdraw earned rent | Touch other owners' properties; accept requests on a rented property; cancel an Active agreement without a default |
| **Tenant** (wallet that submits a request) | Request, activate and pay | Browse; submit/withdraw request; activate an accepted agreement by paying deposit + first rent; pay monthly rent; end agreement at term; withdraw refunds | Request own property; pay for someone else's agreement; pay twice for the same period; modify listings |
| **Visitor** (any connected wallet) | Browse | Read listings, details, public agreement/payment history | Any state-changing action except becoming owner/tenant via the flows above |
| **Admin (deployer)** | Emergency stop | Pause/unpause | Move funds, alter data, override agreements |
| **Smart Contract** | Single source of truth and rule enforcement | Validate every call, hold deposits/rent in escrow, change states, credit balances, emit events | Act without a transaction (it cannot self-trigger; see Limitations) |

## 5. Functional Requirements

Priority: **M** = Must, **S** = Should, **C** = Could.

**Wallet and identity**

- FR-01 (M) Connect/disconnect MetaMask and display address and balance.
- FR-02 (M) Detect wrong network and prompt to switch to the local Hardhat network.
- FR-03 (M) Derive roles from on-chain data (owner of property, tenant of agreement); no password or registration.
- FR-04 (M) Every state-changing function enforces permissions in the contract, never only in the UI.

**Property management**

- FR-05 (M) An owner can publish a property: title, location, monthly rent (in wei/ETH), metadata reference.
- FR-06 (M) Browse all *Available* properties and view property details.
- FR-07 (M) An owner can update rent/metadata only while the property has no open request or agreement.
- FR-08 (M) An owner can unlist (soft-remove) a property only while it has no active or pending agreement. Records are never physically deleted.
- FR-09 (S) Filter/search by location and maximum rent (done client-side).

**Rental requests**

- FR-10 (M) A tenant can submit a request for an *Available* property with a desired duration in months.
- FR-11 (M) A tenant cannot request own property or submit a duplicate open request for the same property.
- FR-12 (M) The owner can accept or reject an open request; the tenant can withdraw it.
- FR-13 (M) Accepting a request reserves the property and automatically rejects all other open requests for it.
- FR-14 (S) The owner sees the list of requests per property; the tenant sees their requests and status.

**Rental agreements**

- FR-15 (M) Accepting a request creates an agreement in **Pending** state storing tenant, owner, property ID, duration, monthly rent and security deposit.
- FR-16 (M) The tenant activates the agreement by sending deposit + first month's rent within the activation window; the agreement becomes **Active**, start and end dates are set, the property becomes *Rented*.
- FR-17 (M) If the tenant does not activate in time, anyone can cancel the agreement; the property returns to *Available*.
- FR-18 (M) At or after the end date, with all periods paid, either party can complete the agreement; state becomes **Completed**, deposit becomes refundable to the tenant, property returns to *Available*.
- FR-19 (M) The owner can terminate an Active agreement only if a rent period is overdue beyond the grace period (**Cancelled**, deposit forfeited to owner).
- FR-20 (S) A tenant can leave early (**Cancelled**), forfeiting the deposit.
- FR-21 (M) A property can have at most one Pending or Active agreement at any time.

**Payment simulation (test ETH)**

- FR-22 (M) The tenant pays each monthly rent with an exact-amount transaction.
- FR-23 (M) Each payment is recorded (agreement, period index, amount, payer, timestamp) and emits an event.
- FR-24 (M) The contract rejects duplicate, over/under-payments, payments by non-tenants and payments on non-Active agreements.
- FR-25 (M) Rent and refunds are credited to internal balances and withdrawn by the beneficiary (pull-payment pattern).
- FR-26 (S) The UI shows the payment schedule, paid/due/late status and full payment history.

**Administration and traceability**

- FR-27 (S) Admin can pause and unpause the contract.
- FR-28 (M) Every state change emits an event; the UI builds history views by reading events.

## 6. Non-Functional Requirements

| Category | Requirement |
| --- | --- |
| **Security** | Role checks via modifiers; reentrancy protection; checks-effects-interactions; no `tx.origin`; Solidity ≥ 0.8.x; audited OpenZeppelin base contracts; static analysis (Slither) clean of high issues |
| **Correctness** | Explicit state machines; invariants documented and unit-tested; ≥ 90% line coverage on contracts |
| **Performance / gas** | No unbounded loops over user-growing arrays; mapping-based storage; reads paginated; compact structs |
| **Usability** | Clear transaction feedback (pending/confirmed/failed), human-readable revert reasons, ETH shown instead of wei |
| **Transparency** | Complete event coverage for every state change |
| **Maintainability** | Modular contracts, NatSpec comments, consistent naming, README with setup in ≤ 5 commands |
| **Reproducibility** | One-command local chain + deploy + seed script; deterministic test data |
| **Portability** | Runs on Hardhat local node; deployable to Sepolia testnet without code changes |
| **Privacy** | No personal data on-chain; wallet addresses only |
| **Scope control** | No backend unless justified (see Section 11) |

## 7. Business Rules and Constraints

- BR-01 One wallet can own many properties and rent many properties; it cannot rent its own property.
- BR-02 Monthly rent must be > 0. Rent is fixed per agreement at the moment of acceptance (later listing edits do not affect it).
- BR-03 Security deposit = 1 × monthly rent (constant for simplicity).
- BR-04 Duration is an integer number of months between 1 and 12.
- BR-05 A **billing period is 30 days** (a deployment constant, shortened on the local network to demo late payments).
- BR-06 Property states: *Available → Reserved → Rented → Available*; or *Unlisted*. Only *Available* properties accept requests.
- BR-07 Request states: *Open → Accepted / Rejected / Withdrawn*. At most one Accepted request per property.
- BR-08 Agreement states: *Pending → Active → Completed*, or *Pending/Active → Cancelled*. Terminal states are final.
- BR-09 The activation window is 3 days after acceptance; after that the agreement is cancellable by anyone.
- BR-10 Period *k* (k = 0…n−1) is due at `startDate + k × 30 days`. Period 0 is paid at activation. A tenant may pay at most one period ahead; periods must be paid in order.
- BR-11 **Late rule:** a period is *late* once `now > dueDate + grace (3 days)` and unpaid. Late payments are still accepted (and flagged in the event), but the owner may terminate after the grace period.
- BR-12 On termination for default, the deposit is credited to the owner; on normal completion or owner-side cancellation of a Pending agreement, it is credited to the tenant.
- BR-13 Funds are never sent automatically to external addresses on state change; they are credited and withdrawn (pull payments).
- BR-14 Only the owner of a property may change it, only while it is Available with no open requests.
- BR-15 Time uses `block.timestamp` only. Dates are not user-supplied (start is the activation time), which removes date-mismatch bugs.
- BR-16 No real-world legal effect; test ETH only.

## 8. Complete Rental Workflow

1. **Setup.** Contracts are deployed on the local Hardhat network; the frontend is configured with their addresses; test accounts are imported into MetaMask.
2. **Connect.** User connects MetaMask; the app verifies the network and reads the address.
3. **Publish.** The owner fills in the property form. The frontend stores the description/images off-chain, computes a metadata hash/reference, and calls `createProperty` (title, location, monthly rent, metadata reference). Status: *Available*. Event: `PropertyCreated`.
4. **Browse.** Any user reads properties and details (view calls, no gas).
5. **Request.** A tenant calls `submitRequest(propertyId, durationMonths)`. Checks: property Available, caller ≠ owner, no duplicate open request. Event: `RequestSubmitted`.
6. **Decision.** The owner calls `acceptRequest` or `rejectRequest`.
   - Reject → request *Rejected*; property stays *Available*.
   - Accept → request *Accepted*; other open requests become *Rejected*; property becomes *Reserved*; an **agreement is created in Pending** with rent and deposit fixed; the activation deadline starts. Events: `RequestAccepted`, `AgreementCreated`.
7. **Activation.** The tenant calls `activateAgreement{value: deposit + rent}` within 3 days. The contract sets start/end dates, marks period 0 paid, holds the deposit, credits the first rent to the owner's withdrawable balance, sets the agreement *Active* and the property *Rented*. Events: `AgreementActivated`, `RentPaid`.
   - *Alternative:* no activation in time → anyone calls `cancelExpiredAgreement` → *Cancelled*, property *Available*.
8. **Monthly payments.** For each period, the tenant calls `payRent{value: rent}`. The contract validates caller, state, amount and period order, records the payment and credits the owner. Event: `RentPaid` (with a `late` flag if applicable).
9. **Late payment.** If a period passes dueDate + grace unpaid, the owner may call `terminateForDefault`: agreement *Cancelled*, deposit credited to the owner, property *Available*. Event: `AgreementCancelled(reason = Default)`. If the tenant pays before the owner acts, the agreement continues.
10. **Completion.** After the end date and with all periods paid, the tenant or owner calls `completeAgreement`: agreement *Completed*, deposit credited to the tenant, property *Available* (or *Unlisted* if the owner chose so). Event: `AgreementCompleted`.
11. **Withdrawal.** Owner and tenant call `withdraw()` to receive their credited balances.
12. **Audit.** Anyone can read the agreement and payment history from state and events.

## 9. Entities and Relationships

- **Wallet (User)**: not stored; identified by address. One wallet → many Properties (as owner), many Requests and Agreements (as tenant).
- **Property**: owned by exactly one wallet; has 0..n Requests; has 0..n Agreements over time but **at most one Pending/Active at once**.
- **RentalRequest**: made by one tenant for one property; becomes at most one Agreement.
- **RentalAgreement**: links one property, one owner, one tenant, one accepted request; has 1..n Payments.
- **Payment**: belongs to exactly one agreement and one period index.
- **Balance (internal)**: withdrawable amount per address (pull-payment ledger).

Cardinalities: Owner 1—N Property; Property 1—N Request; Request 1—0..1 Agreement; Agreement 1—N Payment; Tenant 1—N Request.

## 10. Proposed Data Model

Types are indicative (Solidity-oriented) and will be finalized in Phase 2.

**Property** (on-chain)

| Field | Type | Notes |
| --- | --- | --- |
| id | uint256 | Auto-increment |
| owner | address | Mirrors the associated property NFT owner; NFT transfers update it. Transfers are blocked while requests or agreements reserve the property. |
| title | string (short) | Optional on-chain for convenience; can move off-chain |
| location | string (short) | City/area only, no exact address |
| monthlyRent | uint256 | In wei |
| metadataURI / metadataHash | string / bytes32 | Pointer and integrity hash of the off-chain JSON |
| status | enum | Available, Reserved, Rented, Unlisted |
| createdAt | uint64 | Timestamp |

**RentalRequest** (on-chain)

| Field | Type | Notes |
| --- | --- | --- |
| id | uint256 |  |
| propertyId | uint256 |  |
| tenant | address |  |
| durationMonths | uint8 | 1–12 |
| status | enum | Open, Accepted, Rejected, Withdrawn |
| createdAt | uint64 |  |

**RentalAgreement** (on-chain)

| Field | Type | Notes |
| --- | --- | --- |
| id | uint256 |  |
| propertyId | uint256 |  |
| owner, tenant | address | Copied at creation (snapshot) |
| monthlyRent, deposit | uint256 | Fixed at acceptance |
| durationMonths | uint8 |  |
| startDate, endDate | uint64 | Set at activation |
| activationDeadline | uint64 | Acceptance time + 3 days |
| paidPeriods | uint8 | Counter that prevents duplicate payments |
| status | enum | Pending, Active, Completed, Cancelled |
| cancelReason | enum | None, NotActivated, Default, TenantLeft, OwnerCancelled |

**Payment** (event log, plus counter in the agreement)

| Field | Type | Notes |
| --- | --- | --- |
| agreementId | uint256 |  |
| periodIndex | uint8 |  |
| amount | uint256 |  |
| payer | address |  |
| timestamp | uint64 |  |
| late | bool |  |

*Design note:* payment history is mostly kept in **events** rather than storage to save gas; the agreement only stores the `paidPeriods` counter that enforces correctness. A small `mapping(agreementId => mapping(period => bool))` is acceptable if the team wants on-chain readable history.

**Off-chain metadata (JSON)**: `{ title, description, fullAddress?, images[], amenities[], contactNote }`.

## 11. On-Chain vs. Off-Chain Data

| Data | Where | Why |
| --- | --- | --- |
| Property owner, rent, status | On-chain | Integrity and permission checks depend on it |
| Request and agreement state | On-chain | Core business logic and state machine |
| Deposit and rent funds | On-chain (contract balance) | Escrow and enforcement |
| Payment records | On-chain (events + counters) | Traceability and anti-duplication |
| Metadata hash | On-chain | Proves off-chain content was not altered |
| Description, images, amenities, full address | Off-chain | Large, costly, possibly personal; not needed for rules |
| UI state, filters, drafts | Off-chain (browser) | Not trust-critical |

**Off-chain storage decision (with reasoning).** Recommended default: **no backend**. Store property JSON and images as static files/seed data (or browser local storage for quick demos) and keep the hash on-chain. Limitation: browser local storage is not shared across machines. If the team wants listings visible across several computers during the demo, add a *minimal* Express + MongoDB service that only stores/serves metadata (no business logic), or use IPFS via a pinning service. We recommend deciding this in Phase 2 and treating the backend as optional, since it adds deployment and security surface without improving the blockchain learning goals.

**Reading data without a backend:** the frontend uses view functions and `queryFilter` on events through Ethers.js. A subgraph (The Graph) is deliberately *out of scope*.

## 12. Proposed Smart Contracts and Responsibilities

**Decision: two project contracts plus OpenZeppelin libraries.** A single contract is simplest but mixes concerns and becomes hard to test; a contract-per-agreement factory is elegant but adds complexity. Two contracts show modular design while staying manageable.

| Contract | Responsibilities |
| --- | --- |
| **PropertyRegistry** | Stores properties; create/update/unlist; enforces owner-only edits; exposes read functions; exposes a restricted function (callable only by RentalManager) to change property status (Available/Reserved/Rented) |
| **RentalManager** | Handles requests, agreements and payments: submit/accept/reject/withdraw requests; create, activate, complete, cancel, terminate agreements; holds deposits; payment validation and recording; internal balances and `withdraw()`; emits all events; pausable by admin |
| **OpenZeppelin** (imported, not written) | `Ownable` (admin), `Pausable`, `ReentrancyGuard` |

**Operations that MUST run through smart contracts:** publishing/unlisting properties, request lifecycle, agreement creation and state transitions, every payment and refund, balance withdrawals, and all permission checks.

**May stay off-chain:** descriptions, images, search/filter, notifications, UI presentation.

**Contract interaction:** RentalManager is registered in PropertyRegistry as the only authorized status-updater (set once at deployment). The frontend talks to both contracts through Ethers.js using their ABIs.

## 13. System Architecture Diagram

The browser talks to the chain directly through MetaMask and Ethers.js; no backend sits in the critical path.

```mermaid
flowchart LR
  subgraph Browser["User Browser"]
    UI["React + Tailwind UI"]
    ETH["Ethers.js"]
    MM["MetaMask wallet"]
    LS[("Static JSON or local storage<br/>property metadata")]
  end
  subgraph Chain["Local Hardhat Network - Ethereum"]
    PR["PropertyRegistry"]
    RM["RentalManager"]
    OZ["OpenZeppelin<br/>Ownable, Pausable, ReentrancyGuard"]
  end
  subgraph Optional["Optional off-chain service, only if needed"]
    API["Minimal Express API"]
    DB[("MongoDB or IPFS")]
  end
  UI --> ETH
  ETH -->|"request signature"| MM
  MM -->|"signed transactions via JSON-RPC"| RM
  MM -->|"signed transactions via JSON-RPC"| PR
  ETH -->|"view calls and event queries"| Chain
  RM -->|"restricted status updates"| PR
  RM -.->|"inherits"| OZ
  UI --> LS
  UI -.->|"optional"| API
  API --> DB
```

**Reading the diagram:** solid lines are the mandatory path (UI, Ethers.js, MetaMask, contracts); dotted lines are optional. Metadata hashes stored on-chain let the UI verify off-chain content.

## 14. UML Use-Case Diagram

Mermaid has no native use-case notation, so actors are stadium shapes and use cases are ellipses inside a system boundary. Tenant and Owner specialize Visitor, so they inherit its use cases.

```mermaid
flowchart LR
  V(["Visitor"])
  T(["Tenant"])
  O(["Property Owner"])
  A(["Admin"])
  T -.->|"is a"| V
  O -.->|"is a"| V
  subgraph SYS["DecentraRent System - enforced by smart contracts"]
    UC1(("Connect MetaMask wallet"))
    UC2(("Browse properties"))
    UC3(("View property details"))
    UC12(("View payment history"))
    UC4(("Publish, update or unlist property"))
    UC6(("Accept or reject request"))
    UC10(("Terminate for default"))
    UC5(("Submit or withdraw request"))
    UC7(("Activate agreement"))
    UC8(("Pay monthly rent"))
    UC9(("Complete agreement"))
    UC11(("Withdraw balance"))
    UC13(("Pause or unpause contract"))
  end
  V --- UC1
  V --- UC2
  V --- UC3
  V --- UC12
  O --- UC4
  O --- UC6
  O --- UC10
  O --- UC9
  O --- UC11
  T --- UC5
  T --- UC7
  T --- UC8
  T --- UC9
  T --- UC11
  A --- UC13
```

**Reading the diagram:** only Admin has no overlap with the other roles, and its single use case cannot move funds or edit agreements.

## 15. Sequence Diagram: Complete Rental Process

Every step that changes state is a signed transaction through MetaMask; reads are free view calls.

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  actor T as Tenant
  participant UI as DApp (React + MetaMask)
  participant S as Off-chain storage
  participant PR as PropertyRegistry
  participant RM as RentalManager

  Note over O,RM: 1. Publish property
  O->>UI: Fill listing form
  UI->>S: Save description and images
  S-->>UI: Metadata reference and hash
  UI->>PR: createProperty(title, location, rent, metadata)
  PR-->>UI: PropertyCreated event, status Available

  Note over T,RM: 2. Rental request
  T->>UI: Browse and select a property
  UI->>PR: Read property details (view call)
  T->>UI: Choose duration in months
  UI->>RM: submitRequest(propertyId, months)
  RM->>PR: Check status is Available and caller is not owner
  RM-->>UI: RequestSubmitted event

  Note over O,RM: 3. Owner decision
  O->>UI: Review open requests
  alt Owner rejects
    UI->>RM: rejectRequest(requestId)
    RM-->>UI: RequestRejected event
  else Owner accepts
    UI->>RM: acceptRequest(requestId)
    RM->>PR: setStatus(Reserved)
    RM-->>UI: RequestAccepted and AgreementCreated, state Pending
  end

  Note over T,RM: 4. Activation within 3 days
  T->>UI: Confirm deposit plus first month
  UI->>RM: activateAgreement(id) with value = deposit + rent
  RM->>PR: setStatus(Rented)
  RM-->>UI: AgreementActivated and RentPaid for period 0

  Note over T,RM: 5. Monthly payments
  loop Each billing period
    T->>UI: Pay rent
    UI->>RM: payRent(id) with value = rent
    RM-->>UI: RentPaid for period k, late flag if overdue
  end

  Note over O,RM: 6. Ending the agreement
  alt Period overdue beyond grace
    O->>UI: Terminate for default
    UI->>RM: terminateForDefault(id)
    RM->>PR: setStatus(Available)
    RM-->>UI: AgreementCancelled, deposit credited to owner
  else Term ended and all periods paid
    T->>UI: Complete agreement
    UI->>RM: completeAgreement(id)
    RM->>PR: setStatus(Available)
    RM-->>UI: AgreementCompleted, deposit credited to tenant
  end

  Note over O,RM: 7. Withdrawals (pull payments)
  O->>UI: Withdraw earned rent
  UI->>RM: withdraw()
  RM-->>O: Transfer test ETH
  T->>UI: Withdraw deposit refund
  UI->>RM: withdraw()
  RM-->>T: Transfer test ETH
```

**Reading the diagram:** the three mutually exclusive endings (rejected request, default termination, normal completion) are the `alt` branches; everything else is the happy path.

## 16. Security Risks and Mitigations

| Risk | How it could hurt | Mitigation |
| --- | --- | --- |
| **Reentrancy** | A malicious owner/tenant contract re-enters `withdraw` or payment functions to drain funds | Checks-effects-interactions (zero the balance *before* sending); OpenZeppelin `ReentrancyGuard` on every function that sends ETH |
| **Broken access control** | Someone accepts requests on another owner's property or edits a listing | Ownership checks in modifiers (`onlyPropertyOwner`, `onlyTenant`); `PropertyRegistry` status setter callable only by `RentalManager`; never use `tx.origin` |
| **Push-payment failure / DoS** | A receiving contract that reverts blocks rent or refunds | Pull-payment pattern: credit internal balances, recipients call `withdraw()`; use `call` with result check, not `transfer` |
| **Duplicate or wrong payments** | Same period paid twice, or over/under-payment locks funds | `paidPeriods` counter, exact `msg.value == monthlyRent`, sequential periods, state checks |
| **Unbounded loops (gas DoS)** | Looping over all requests/properties exceeds the block gas limit | Mapping-based storage; auto-reject other requests via a bounded per-property list or lazy status check; paginate reads off-chain |
| **Double rental / race conditions** | Two requests accepted for one property | Property status gate (`Available` → `Reserved`) set atomically in the accept transaction; tests for the sequence |
| **Timestamp manipulation** | Miners shift `block.timestamp` by seconds | Only coarse deadlines (days); never use timestamps for randomness |
| **Owner removes property mid-agreement** | Tenant loses housing record or funds | Unlist/update blocked while a request is open or an agreement is Pending/Active |
| **Frozen funds** | A bug leaves ETH stuck in the contract | Small, simple state machine; invariant tests (`contract balance == sum of balances + held deposits`); pause only blocks new actions, never withdrawals |
| **Admin abuse** | Admin steals or censors | Admin limited to pause/unpause; documented and visible in code |
| **Privacy leakage** | Personal data becomes public forever | Wallet addresses only; no names, phone numbers or exact addresses on-chain |
| **Front-end tampering / phishing** | A fake UI sends users to a malicious contract | Show contract address in UI; verify network and address; MetaMask confirmation screens; local network only |
| **Integer issues** | Over/underflow in payment math | Solidity ≥ 0.8 checked arithmetic; bounded `uint8` durations |
| **Unaudited code** | Hidden vulnerabilities | Unit tests, Slither, code review checklist, avoid custom crypto and upgradeable proxies |

**Testing strategy:** unit tests for every revert path, one full-lifecycle integration test, time-travel tests (Hardhat `time.increase`) for late payments and completion, and a gas report.

## 17. Limitations of Using Blockchain for This Project

- **Privacy:** all state is public; sensitive rental data cannot live on-chain.
- **No legal force:** a smart contract is not a lease; real enforcement (eviction, damages, tenant screening) cannot be performed by code.
- **Physical world gap:** the contract cannot verify that the property exists, that the owner really owns it, or that keys were handed over (the "oracle problem"). A trusted authority or oracle would be needed in production.
- **No identity or KYC:** wallets are pseudonymous, so one person can hold many addresses and fraud is hard to deter.
- **Gas costs and UX:** every write costs gas and needs a wallet confirmation; this is free on a local network but not in production.
- **Immutability:** bugs cannot be patched easily; fixing mistakes needs new contracts and migrations.
- **Time-based logic is passive:** contracts cannot trigger themselves, so "late payment" is only detected when someone sends a transaction.
- **Price volatility:** rent in ETH fluctuates against fiat; stablecoins or an oracle would be needed in production.
- **Dispute resolution:** there is no neutral arbiter for disputes (damages, deposit disagreements) beyond the simple default rule.
- **Off-chain trust:** descriptions and images can be edited unless hashed; the hash proves integrity, not truthfulness.
- **Scalability and search:** on-chain data is poorly suited to search and filtering; a database or indexer is normally added.

These limits are worth presenting honestly: they show that blockchain is a good fit for *integrity and traceability* but not a replacement for the whole rental ecosystem.

## 18. Recommended Implementation Roadmap

Phases 2–8 stay blocked until you approve this Phase 1 document.

| Phase | Goal | Expected deliverables | Suggested owner |
| --- | --- | --- | --- |
| **1. Analysis and design** (this document) | Agree scope and architecture | Specification, diagrams, data model, risk list | All |
| **2. Smart contract design** | Turn the model into precise contract specs, with no code yet | Function list with signatures and modifiers, state-transition table, event list, storage layout, error list, test-case list | Blockchain lead + 1 |
| **3. Contract implementation and tests** | Build and verify the on-chain logic | Hardhat project, `PropertyRegistry` and `RentalManager`, unit and lifecycle tests, ≥ 90% coverage, gas report | Blockchain lead |
| **4. Local deployment and seed data** | Reproducible environment | Deploy script, seed script (sample properties and requests), exported ABIs and addresses, README quick start | Blockchain lead |
| **5. Frontend foundation** | Wallet and read paths | React + Tailwind app, MetaMask connection, network check, property list and detail pages, event-based history | Frontend lead |
| **6. Frontend workflows** | Complete user journeys | Owner dashboard, tenant dashboard, request/accept/activate/pay/withdraw flows, loading and error states, off-chain metadata handling | Frontend lead + 1 |
| **7. Integration and security review** | Prove the whole system works | End-to-end demo script, Slither report, fixes, edge-case tests (late payment, double payment, unauthorized calls) | All |
| **8. Documentation and presentation** | Defend the project | Final report, architecture and sequence diagrams, demo video or live-demo plan, slides, limitations discussion | All |

**Team split (3 students):** one on contracts and tests (Phases 2–4), one on frontend (5–6), one on integration, security, documentation and demo (starts in Phase 3, leads 7–8). With 2 students, merge the integration role into the other two.

**Decisions to confirm before Phase 2**

- Security deposit fixed at 1 × monthly rent, with deposit forfeiture on default.
- Billing period of 30 days (shortened on the local chain for demos), 3-day grace period and 3-day activation window.
- Two contracts (`PropertyRegistry`, `RentalManager`) rather than one or a factory.
- Admin limited to pause/unpause.
- Off-chain metadata: no backend (static JSON or local storage) versus a minimal Express + MongoDB service.
- Early termination by the tenant allowed, at the cost of the deposit.
