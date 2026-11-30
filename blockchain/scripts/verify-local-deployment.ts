import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { network } from "hardhat";

const { ethers } = await network.create({ network: "localhost" });
const deploymentFile = new URL("../ignition/deployments/chain-31337/deployed_addresses.json", import.meta.url);
const deployedAddresses = JSON.parse(await readFile(deploymentFile, "utf8"));
const address = deployedAddresses["DecentraRentModule#DecentraRent"];
assert.ok(address, "Ignition deployment address exists");

const code = await ethers.provider.getCode(address);
assert.notEqual(code, "0x", "runtime bytecode exists at deployed address");
const contract = await ethers.getContractAt("DecentraRent", address);
assert.equal(await contract.BILLING_PERIOD(), 30n * 24n * 60n * 60n);
assert.equal(await contract.GRACE_PERIOD(), 3n * 24n * 60n * 60n);
assert.equal(await contract.name(), "DecentraRent Property");
assert.equal(await contract.symbol(), "DRP");
assert.equal(await contract.supportsInterface("0x80ac58cd"), true, "ERC-721 interface is enabled");
assert.equal(await contract.supportsInterface("0x5b5e139f"), true, "ERC-721 metadata interface is enabled");

console.log(`Verified DecentraRent at ${address}`);
console.log(`Runtime bytecode: ${(code.length - 2) / 2} bytes`);
console.log(`Billing period: ${await contract.BILLING_PERIOD()} seconds`);
console.log(`Grace period: ${await contract.GRACE_PERIOD()} seconds`);
console.log(`ERC-721: ${await contract.name()} (${await contract.symbol()})`);
