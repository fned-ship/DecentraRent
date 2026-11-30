# DecentraRent Smart Contract

The Hardhat 3 project contains the DecentraRent property, rental-request, agreement, and test-ETH payment logic in one deployable Solidity contract. The implementation follows the rental lifecycle in [`../docs/phase1-specification.md`](../docs/phase1-specification.md); this is an academic prototype for local accounts, not a real-world rental or financial service.

## Local workflow

From this directory, open two PowerShell terminals:

```powershell
npm run node
```

```powershell
npm run deploy:local
```

The Ignition module pins the billing period to 30 days and the grace period to 3 days. The command resets only the generated local Ignition deployment state so it can be repeated against a fresh local node. The local node provides test ETH accounts. Do not import real wallet keys or use a public network for this project.

Verify the deployed address and on-chain timing parameters while the node is running:

```powershell
npm run verify:local
```

Compile and run the Phase 3 smoke workflow:

```powershell
npm run compile
npm run smoke:requests
```

For deployment, ABI export, frontend connection, and lifecycle details, see [`PHASE3.md`](PHASE3.md).
