import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const kitRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function fieldIds(record) {
  const ids = new Set();
  for (const key of ['fields', 'staticFields', 'protectedFields', 'protectedStaticFields']) {
    for (const id of record[key] ?? []) ids.add(id);
  }
  for (const signature of [...(record.callSignatures ?? []), ...(record.signatures ?? [])]) {
    for (const key of ['returnFields', 'returnProtectedFields']) {
      for (const id of signature[key] ?? []) ids.add(id);
    }
  }
  return ids;
}

export function buildSlice(catalogue, family) {
  const all = Object.entries(catalogue.packages).flatMap(([pkg, data]) =>
    data.records.map(record => ({ ...record, package: pkg, recordId: `${pkg}/${record.name}` })));
  const names = new Map();
  for (const record of all) {
    for (const name of new Set([record.name, record.declaredName].filter(Boolean))) {
      if (!names.has(name)) names.set(name, []);
      names.get(name).push(record);
    }
  }
  // ownedParts are Keel ownership labels and can describe a capability rather
  // than an identically named Adobe export. Only sourceSymbols are strict seeds.
  const seeds = new Set(family.sourceSymbols ?? []);
  const unresolvedSeeds = [...seeds].filter(name => !names.has(name));
  const selected = new Map();
  const queue = [];
  const add = record => {
    if (!selected.has(record.recordId)) {
      selected.set(record.recordId, record);
      queue.push(record);
    }
  };
  for (const name of seeds) for (const record of names.get(name) ?? []) add(record);
  // Parts and prop interfaces often share a public source file. Include them as
  // evidence, without claiming that every included name is owned by this family.
  const sourceFiles = new Set([...selected.values()]
    .filter(record => record.package === 'react-aria-components')
    .map(record => record.source?.path).filter(Boolean));
  for (const record of all) {
    if (record.package === 'react-aria-components' && sourceFiles.has(record.source?.path)) add(record);
  }
  // Expand references to known public type names. This is a conservative public
  // symbol closure, not a replacement for the compiler or a complete module graph.
  while (queue.length) {
    const record = queue.shift();
    const members = [...fieldIds(record)].map(id => catalogue.fields[id]);
    const typeText = JSON.stringify({
      declaration: record.declaration,
      type: record.type,
      valueType: record.valueType,
      heritage: record.heritage,
      signatures: record.callSignatures ?? record.signatures,
      fields: members.map(field => field?.type),
    });
    for (const name of new Set(typeText.match(/[A-Za-z_$][\w$]*/g) ?? [])) {
      for (const dependency of names.get(name) ?? []) add(dependency);
    }
  }
  const records = [...selected.values()].sort((a, b) => a.recordId.localeCompare(b.recordId));
  const fields = {};
  for (const record of records) {
    for (const id of fieldIds(record)) fields[id] = catalogue.fields[id];
  }
  return {
    schemaVersion: 1,
    familyId: family.id,
    sourceCommit: catalogue.sourceCommit,
    sourceBase: catalogue.sourceBase,
    extraction: catalogue.extraction,
    scope: 'Seed symbols, same-source-file component parts and conservative referenced public-type closure. Review exact declarations and source; included symbols may belong to dependencies.',
    seedSymbols: [...seeds],
    ownedParts: family.ownedParts ?? [],
    unresolvedSeeds,
    records,
    fields,
  };
}

async function main() {
  const [familyId, ...args] = process.argv.slice(2);
  const manifest = JSON.parse(await readFile(resolve(kitRoot, 'component-manifest.json'), 'utf8'));
  if (!familyId || familyId === '--list') {
    console.log(manifest.families.map(family => `${family.id}\t${family.name}`).join('\n'));
    return;
  }
  const family = manifest.families.find(item => item.id === familyId);
  if (!family) throw new Error(`Unknown family: ${familyId}`);
  const catalogue = JSON.parse(await readFile(resolve(kitRoot, 'reference/api-catalogue.json'), 'utf8'));
  const slice = buildSlice(catalogue, family);
  const outputIndex = args.indexOf('--out');
  if (outputIndex >= 0) {
    if (!args[outputIndex + 1]) throw new Error('--out requires a path');
    const output = resolve(args[outputIndex + 1]);
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, `${JSON.stringify(slice, null, 2)}\n`);
    console.log(JSON.stringify({ familyId, output, records: slice.records.length, fields: Object.keys(slice.fields).length, unresolvedSeeds: slice.unresolvedSeeds }));
  } else {
    console.log(JSON.stringify(slice, null, 2));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
