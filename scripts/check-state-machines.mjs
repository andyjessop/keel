import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const src = join(root, 'packages/ds/src');
const audit = join(root, 'docs/audits/state-conflicts');
const index = join(audit, 'source-index.md');
const record = process.argv[2] === '--record';
if (process.argv.length !== (record ? 3 : 2)) throw Error('Usage: npm run check:state-machines -- [--record]');

// Start with the filesystem. An unfamiliar source or asset must get a decision too.
function inventory(directory, prefix = '') {
    return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const path = prefix + entry.name;
        if (entry.isDirectory() && entry.name === '__screenshots__') return [];
        if (entry.isDirectory()) return inventory(join(directory, entry.name), path + '/');
        if (/\.(spec|fixture)\.tsx?$/.test(path)) return [];
        if (!entry.isFile()) throw Error('Review unsupported source entry: ' + path);
        return [path];
    });
}

const files = inventory(src).sort();
const manifest = JSON.parse(readFileSync(join(root, 'packages/ds/package.json'), 'utf8'));
const entries = new Map(files.map(file => [file, []]));
function addExport(name, target, conditions = []) {
    if (target === null) return; // A blocked package export exposes no implementation.
    if (typeof target === 'object') {
        for (const [condition, next] of Object.entries(target)) addExport(name, next, [...conditions, condition]);
        return;
    }
    const file = typeof target === 'string' && target.startsWith('./src/') && target.slice(6);
    if (!entries.has(file) || name.includes('*')) throw Error('Review unmapped public export: ' + name + ' → ' + target);
    const label = conditions.length ? name + ' (' + conditions.join('/') + ')' : name;
    entries.get(file).push(label);
}
for (const [name, target] of Object.entries(manifest.exports)) addExport(name, target);

const decisions = new Map();
for (const line of readFileSync(join(audit, 'decisions.md'), 'utf8').split('\n')) {
    if (!line.startsWith('| `')) continue;
    const [names, local, action, reason] = line.slice(1, -1).split('|').map(cell => cell.trim());
    if (!['Yes', 'No'].includes(local) || !['Keep', 'Change', 'Delegate', 'Decide'].includes(action) || !reason)
        throw Error('Incomplete decision: ' + line);
    for (const name of names.split(', ')) {
        const file = /^`([^`]+)`$/.exec(name)?.[1];
        if (!entries.has(file)) throw Error('Decision refers to a missing source: ' + name);
        if (decisions.has(file)) throw Error('Duplicate decision for ' + file);
        decisions.set(file, { local, action });
    }
}
const missing = files.filter(file => !decisions.has(file));
if (missing.length) throw Error('Add a decision in decisions.md for: ' + missing.join(', '));

const yes = files.filter(file => decisions.get(file).local === 'Yes').length;
const styles = files.filter(file => file.endsWith('.css')).length;
const summary = Object.keys(manifest.exports).length + ' public package entries, ' + files.length +
    ' reviewed files (' + styles + ' stylesheets). Local machine required in ' + yes +
    ' files, no local machine required in ' + (files.length - yes) + '.';
// Inventory named exports (including aliases and types) and useful starting points for
// tracing events. Classification always comes from the human decision, never this scan.
const program = ts.createProgram(files.filter(file => /\.tsx?$/.test(file)).map(file => join(src, file)), {
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
});
const checker = program.getTypeChecker();
function sourceEvidence(file) {
    const source = program.getSourceFile(join(src, file));
    if (!source) return ['—', '—'];
    const symbol = checker.getSymbolAtLocation(source);
    const names = symbol ? checker.getExportsOfModule(symbol).map(item => item.name).sort() : [];
    const signals = new Set();
    function visit(node) {
        if (ts.isIdentifier(node) && /^on[A-Z]/.test(node.text)) signals.add(node.text);
        if (ts.isAwaitExpression(node)) signals.add('await');
        if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
            const callee = node.expression;
            const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : '';
            if (/^(use[A-Z]|setTimeout$|setInterval$|requestAnimationFrame$|.*Observer$)/.test(name)) signals.add(name);
            const first = node.arguments?.[0];
            if (name === 'addEventListener') signals.add(first && ts.isStringLiteral(first) ? first.text : name);
        }
        ts.forEachChild(node, visit);
    }
    visit(source);
    return [names.join(', ') || '—', [...signals].sort().join(', ') || '—'];
}
const rows = files.map(file => {
    const { local, action } = decisions.get(file);
    const digest = createHash('sha256').update(readFileSync(join(src, file))).digest('hex');
    const names = entries.get(file).map(name => '`' + name + '`').join(', ') || 'Internal';
    const [symbols, signals] = sourceEvidence(file);
    return '| [' + file + '](../../../packages/ds/src/' + file + ' "SHA-256 ' + digest + '") | ' + names +
        ' | ' + symbols + ' | ' + signals + ' | ' + local + ' | ' + action + ' |';
});
const output = ['# Reviewed DS sources', '', summary, '',
    'The [decision register](decisions.md) explains each verdict. Each source link carries a SHA-256 digest of the exact bytes reviewed. ' +
    'The check enumerates all files under the package source directory except TypeScript specs, fixtures and browser-test screenshot directories. ' +
    'It also resolves each public export against that inventory, including conditional targets. TypeScript supplies the exported names (including types) and the scan lists callback identifiers, hooks, listeners, timers, observers and await expressions. These are leads for tracing behaviour. A blank signal column cannot establish a No.', '',
    '| Source | Public package entry | Exported names | Event and lifecycle signals | Local machine? | Action |',
    '| --- | --- | --- | --- | --- | --- |', ...rows, ''].join('\n');
if (record) {
    writeFileSync(index, output);
} else {
    const saved = existsSync(index) ? readFileSync(index, 'utf8') : '';
    if (output !== saved) {
        const previous = new Set(saved.split('\n'));
        const changed = files.filter((_, n) => !previous.has(rows[n]));
        throw Error('Source index is stale. Review the affected decisions, then run npm run check:state-machines -- --record. ' +
            'Changed or new entries: ' + (changed.join(', ') || 'index metadata or removed entries'));
    }
}
console.log(summary);
