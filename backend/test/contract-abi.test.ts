import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Interface } from 'ethers';

test('frontend Ethers ABI fragments remain compatible with the compiled DecentraRent contract', async () => {
  const root = process.cwd();
  const frontendSource = await readFile(path.resolve(root, '../frontend/src/services/contractService.js'), 'utf8');
  const artifact = JSON.parse(await readFile(path.resolve(root, '../blockchain/artifacts/contracts/DecentraRent.sol/DecentraRent.json'), 'utf8')) as { abi: unknown[] };
  const array = frontendSource.match(/export const DECENTRARENT_ABI = \[([\s\S]*?)\n\]/);
  assert.ok(array, 'frontend ABI export was found');
  const fragments = [...array[1]!.matchAll(/'([^']+)'/g)].map((match) => match[1]!);
  const frontendAbi = new Interface(fragments);
  const contractAbi = new Interface(artifact.abi as any[]);
  for (const fragment of frontendAbi.fragments) {
    if (fragment.type !== 'function' && fragment.type !== 'event') continue;
    const signature = fragment.format('sighash');
    assert.ok(
      fragment.type === 'function' ? contractAbi.getFunction(signature) : contractAbi.getEvent(signature),
      `compiled contract is missing frontend ${fragment.type} ${signature}`,
    );
  }
  assert.equal(frontendAbi.fragments.filter((fragment) => fragment.type === 'function').length, 36, 'all frontend function fragments were checked');
  assert.equal(frontendAbi.fragments.filter((fragment) => fragment.type === 'event').length, 7, 'all frontend event fragments were checked');
});
