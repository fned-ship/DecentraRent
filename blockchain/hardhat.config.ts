import { defineConfig } from "hardhat/config";
import hardhatIgnition from "@nomicfoundation/hardhat-ignition";
import hardhatToolboxMochaEthersPlugin from "@nomicfoundation/hardhat-toolbox-mocha-ethers";

export default defineConfig({
  plugins: [hardhatToolboxMochaEthersPlugin, hardhatIgnition],

  solidity: {
    version: "0.8.39",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },

  networks: {
    // In-process simulated chain: used automatically by `hardhat test`
    hardhatMainnet: {
      type: "edr-simulated",
      chainType: "l1",
    },
    // The standalone node started with `npx hardhat node` (Task 4).
    // MetaMask and the frontend connect to this same address.
    localhost: {
      type: "http",
      chainType: "l1",
      url: "http://127.0.0.1:8545",
    },
  },
});
