import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('package.json', root)));
const lock = JSON.parse(readFileSync(new URL('package-lock.json', root)));

test('audio and assets resolve to the Expo SDK 54 dependency family', () => {
  assert.match(manifest.dependencies.expo, /54\./);
  assert.equal(manifest.dependencies['expo-asset'], '~12.0.13');
  assert.match(lock.packages['node_modules/expo-asset'].version, /^12\.0\./);
  assert.match(lock.packages['node_modules/expo-audio'].version, /^1\.1\./);
  assert.match(lock.packages['node_modules/expo-constants'].version, /^18\./);
  assert.ok(!Object.keys(lock.packages).some(p => p.startsWith('node_modules/expo-asset/node_modules/')));
});

test('lockfile and manifest declare the same direct dependencies', () => {
  assert.deepEqual(lock.packages[''].dependencies, manifest.dependencies);
  assert.deepEqual(lock.packages[''].devDependencies, manifest.devDependencies);
});
