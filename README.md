# DecentraRent

Decentralized real estate rental platform on Ethereum. University prototype:
local Hardhat network and test ETH only. No real payments or personal data.

## Status

- Phase 1: Analysis and system design (approved)
- Phase 2: Environment setup and project initialization (complete)
- Phase 3: Smart contract development (complete)
- Phase 4: Smart contract testing and security (complete; see [`docs/phase4-testing-and-security.md`](docs/phase4-testing-and-security.md))
- Phase 5: Backend and metadata integrity (implemented; requires a reachable configured MongoDB service; see [`docs/phase5-backend-and-data-integrity.md`](docs/phase5-backend-and-data-integrity.md))
- Phase 6: Property ERC-721 NFTs (implemented; local verification steps and limitations are in [`docs/phase6-property-nft.md`](docs/phase6-property-nft.md))
- Phase 7: Frontend integration (implemented; local setup and API/contract integration are in [`docs/phase7-frontend-integration.md`](docs/phase7-frontend-integration.md))
- Phase 8: Full system integration (health/readiness checks, local service startup, PDF/image hashing, and integration status in [`docs/phase8-system-integration.md`](docs/phase8-system-integration.md))

## Repository layout

| Folder | Purpose |
|---|---|
| `frontend/` | React + Vite + Tailwind CSS web application |
| `blockchain/` | Hardhat project: Solidity contracts, tests, deployment |
| `backend/` | TypeScript Express API, MongoDB models, metadata/file hashing |
| `docs/` | Specification and design documents |

## Smart contract checks

Run these commands from PowerShell:

```powershell
cd "C:\Users\youssef fned\Desktop\fned\Projects\DecentraRent\blockchain"
npx hardhat compile
npx tsc --noEmit
npx hardhat test
npm run smoke:requests
npm run deploy:local
npm run verify:local
```

For local Ignition deployment and verification, see [`blockchain/PHASE3.md`](blockchain/PHASE3.md). Use local Hardhat accounts and test ETH only.

Each registered property now safely mints one ERC-721 whose token ID equals its property ID. The token is a digital listing record in an educational prototype, not legal real-estate ownership. Transfers synchronize the on-chain property owner and are blocked while requests or agreements reserve the property.

The local deployment verifier also checks ERC-721 name, symbol, and interface support. The frontend Property Details page displays the token association and offers owner-signed transfers through MetaMask on local chain 31337. See [`docs/phase6-property-nft.md`](docs/phase6-property-nft.md) for metadata, APIs, limitations, and setup.

## Backend development

Start a local MongoDB service and the existing Hardhat node, then deploy DecentraRent locally using the blockchain instructions. From PowerShell:

```powershell
cd "C:\Users\youssef fned\Desktop\fned\Projects\DecentraRent\backend"
Copy-Item .env.example .env
# Set CONTRACT_ADDRESS to the local Ignition deployment address in .env
npm ci
npm run build
npm test
npm run dev
```

The backend reads `.env` and defaults to `http://localhost:3001`, MongoDB `decentrarent`, RPC `http://127.0.0.1:8545`, and local chain ID 31337. The frontend API base URL is configured by `VITE_API_BASE_URL` (also defaulting to `http://localhost:3001`). Restart both dev servers after changing either API URL. The backend does not submit owner transactions; use the connected wallet for contract writes. All blockchain interaction is local test ETH only.

For an actual backend-to-contract receipt check after local deployment:

```powershell
cd "C:\Users\youssef fned\Desktop\fned\Projects\DecentraRent\backend"
$env:CONTRACT_ADDRESS = "<local Ignition address>"
npm run integration:local
Remove-Item Env:CONTRACT_ADDRESS
```

## Frontend integration

The frontend now reads properties, rental requests, agreements, payments, and NFT ownership from the deployed local contract. MetaMask signs state-changing operations. The backend supplies confirmed MongoDB metadata and validated image/PDF uploads; it does not act as a wallet or authority for ownership. See [`docs/phase7-frontend-integration.md`](docs/phase7-frontend-integration.md) for the screen/API mapping and [`docs/phase8-system-integration.md`](docs/phase8-system-integration.md) for integration health and startup details.

After starting the local Hardhat node, deploying with `npm run deploy:local` from `blockchain`, and starting MongoDB, configure `backend/.env` with the deployment's `CONTRACT_ADDRESS`, and configure `frontend/.env` with the same `VITE_DECENTRARENT_ADDRESS`. Then start the applications in separate PowerShell terminals:

```powershell
cd "C:\Users\youssef fned\Desktop\fned\Projects\DecentraRent\backend"
npm run dev
```

```powershell
cd "C:\Users\youssef fned\Desktop\fned\Projects\DecentraRent\frontend"
npm run dev
```

Use Hardhat Local (chain ID `31337`) and local test accounts only. The NFT is an educational digital property record and does not represent legal real-estate title.

## Phase 8 integration

The backend waits for MongoDB before listening. `GET /health` checks MongoDB, local RPC/chain ID, deployed contract bytecode, and ABI availability; `GET /health/live` checks process liveness. Metadata uploads accept signature-validated PNG/JPEG/WebP images and PDF documents (5 MiB per file), with file digests included in metadata integrity checks. Existing metadata without documents retains its Phase 5 hash representation. See [`docs/phase8-system-integration.md`](docs/phase8-system-integration.md) for the integration map, known limitations, and reproducible PowerShell setup.
