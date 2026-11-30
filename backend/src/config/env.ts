import path from 'node:path';

const backendRoot = process.cwd();

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3001),
  mongoUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/decentrarent',
  rpcUrl: process.env.RPC_URL ?? 'http://127.0.0.1:8545',
  chainId: BigInt(process.env.CHAIN_ID ?? '31337'),
  contractAddress: process.env.CONTRACT_ADDRESS ?? '',
  contractAbiPath: path.resolve(backendRoot, process.env.CONTRACT_ABI_PATH ?? '../blockchain/artifacts/contracts/DecentraRent.sol/DecentraRent.json'),
  uploadDir: path.resolve(backendRoot, process.env.UPLOAD_DIR ?? 'uploads'),
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173',
  publicApiBaseUrl: process.env.PUBLIC_API_BASE_URL ?? 'http://localhost:3001',
};

export function validateEnv(): void {
  if (!Number.isInteger(env.port) || env.port < 1 || env.port > 65535) throw new Error('PORT must be a valid TCP port.');
  if (!/^https?:\/\//i.test(env.rpcUrl)) throw new Error('RPC_URL must be an HTTP(S) URL.');
  const rpcHost = new URL(env.rpcUrl).hostname;
  if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(rpcHost)) throw new Error('This academic prototype only permits a loopback RPC URL.');
  if (env.chainId !== 31337n) throw new Error('This academic prototype only permits local Hardhat chain ID 31337.');
  if (!/^0x[0-9a-f]{40}$/i.test(env.contractAddress) || /^0x0{40}$/i.test(env.contractAddress)) throw new Error('CONTRACT_ADDRESS must be the deployed local DecentraRent address.');
  if (env.publicApiBaseUrl.length > 100) throw new Error('PUBLIC_API_BASE_URL must be 100 characters or fewer.');
}
