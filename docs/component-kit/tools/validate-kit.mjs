import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSlice } from './api-slice.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(await readFile(resolve(root, 'component-manifest.json'), 'utf8'));
const catalogue = JSON.parse(await readFile(resolve(root, 'reference/api-catalogue.json'), 'utf8'));
const sourceNames = new Set(Object.values(catalogue.packages).flatMap(pkg => pkg.records.map(record => record.name)));
const families = new Map(manifest.families.map(family => [family.id, family]));
const testFiles = new Set();
const requirementIds = new Set();
const owners = new Map();
const completed = new Set();
const visiting = new Set();
const unknownSourceSymbols = [];
const linkErrors = [];
let relativeLinks = 0;

assert.equal(families.size, 55, 'The audited family inventory must contain 55 unique entries');
assert.equal(manifest.families.length, families.size, 'Duplicate family ID');
assert.equal(manifest.sourceCommit, catalogue.sourceCommit);

function visit(id, trail = []) {
  assert.ok(families.has(id), `Unknown dependency ${id}`);
  assert.ok(!visiting.has(id), `Dependency cycle: ${[...trail, id].join(' -> ')}`);
  if (completed.has(id)) return;
  visiting.add(id);
  for (const dependency of families.get(id).dependencies) visit(dependency, [...trail, id]);
  visiting.delete(id);
  completed.add(id);
}

for (const family of families.values()) {
  visit(family.id);
  const body = await readFile(resolve(root, family.contract), 'utf8');
  const hash = createHash('sha256').update(body).digest('hex');
  assert.equal(hash, family.briefSha256, `Brief changed after manifest: ${family.id}`);
  assert.ok(!testFiles.has(family.testFile), `Duplicate component spec ${family.testFile}`);
  testFiles.add(family.testFile);
  assert.ok(family.testFile.endsWith('.spec.js'), `Spec must be JavaScript: ${family.id}`);
  const ids = [...body.matchAll(/\*\*([A-Z][A-Z0-9-]*-\d{3})\*\*/g)].map(match => match[1]);
  assert.equal(ids.length, family.requirementCount, `Requirement count mismatch: ${family.id}`);
  for (const id of ids) {
    assert.ok(!requirementIds.has(id), `Duplicate requirement ${id}`);
    requirementIds.add(id);
  }
  for (const part of family.ownedParts) {
    assert.ok(!owners.has(part), `Part ${part} owned by both ${owners.get(part)} and ${family.id}`);
    owners.set(part, family.id);
  }
  for (const symbol of family.sourceSymbols) {
    if (!sourceNames.has(symbol)) unknownSourceSymbols.push({ family: family.id, symbol });
  }
  assert.equal((body.match(/^```/gm) ?? []).length % 2, 0, `Unbalanced fence: ${family.contract}`);
}
assert.deepEqual(unknownSourceSymbols, [], 'Source seeds must resolve to actual public names');
const requirements = JSON.parse(await readFile(resolve(root, 'acceptance-requirements.json'), 'utf8')).requirements;
assert.equal(requirements.length, requirementIds.size, 'Acceptance manifest count mismatch');
assert.equal(new Set(requirements.map(record => record.id)).size, requirements.length, 'Duplicate acceptance manifest ID');
for (const record of requirements) {
  assert.ok(requirementIds.has(record.id), `Unknown acceptance manifest ID: ${record.id}`);
  assert.equal(families.get(record.familyId)?.testFile, record.testFile, `Wrong spec owner: ${record.id}`);
  assert.equal(record.status, 'not-implemented', 'The instruction kit must not claim implementation evidence');
}

async function walk(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (['node_modules', 'test-results', 'playwright-report'].includes(entry.name)) continue;
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(path));
    else files.push(path);
  }
  return files;
}

for (const path of await walk(root)) {
  if (!path.endsWith('.md')) continue;
  const body = await readFile(path, 'utf8');
  for (const match of body.matchAll(/\[[^\]\n]+\]\(([^)\s]+)\)/g)) {
    const destination = match[1];
    if (/^(?:[a-z]+:|#)/i.test(destination)) continue;
    const withoutFragment = destination.split('#')[0];
    if (!withoutFragment || /[<>]/.test(withoutFragment)) continue;
    relativeLinks++;
    const target = resolve(dirname(path), withoutFragment);
    try { await stat(target); } catch { linkErrors.push({ path, destination }); }
  }
}
assert.deepEqual(linkErrors, [], 'Broken relative file links');

const buttonSlice = buildSlice(catalogue, families.get('button'));
const props = buttonSlice.records.find(record => record.package === 'react-aria-components' && record.name === 'ButtonProps');
assert.ok(props, 'Button source extraction must retain its public props');
assert.ok(props.fields.some(id => buttonSlice.fields[id]?.name === 'isPending'), 'Source extraction lost a declared member');
assert.ok(props.fields.some(id => buttonSlice.fields[id]?.name === 'isDisabled'), 'Source extraction lost an inherited member');
assert.deepEqual(buttonSlice.unresolvedSeeds, []);

console.log(JSON.stringify({
  scope: 'Kit integrity and source-slice checks only; no Keel implementation conformance is asserted.',
  families: families.size,
  componentSpecNames: testFiles.size,
  acceptanceRequirements: requirementIds.size,
  uniquelyOwnedParts: owners.size,
  relativeFileLinksChecked: relativeLinks,
  sourceExports: Object.values(catalogue.packages).reduce((count, pkg) => count + pkg.records.length, 0),
  buttonSliceRecords: buttonSlice.records.length,
  status: 'passed',
}, null, 2));
