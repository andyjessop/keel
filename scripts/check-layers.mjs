import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const src = fileURLToPath(new URL('../packages/ds/src/', import.meta.url));
const failures = [];
function visit(directory) {
    for (const item of readdirSync(directory, { withFileTypes: true })) {
        const path = join(directory, item.name);
        if (item.isDirectory()) { visit(path); continue; }
        if (!/\.tsx?$/.test(path) || /\.(spec|fixture)\./.test(path)) continue;
        const file = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
        const name = relative(src, path);
        const presentation = name.startsWith('presentation/');
        function check(node) {
            if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
                const from = node.moduleSpecifier?.text;
                if (ts.isExportDeclaration(node) && from) {
                    failures.push(name + ' re-exports from ' + from + '. Import from the defining module directly.');
                }
                if (presentation && from && (from.includes('/react/') || from === 'uplot' || from.startsWith('@keel/ds'))) {
                    failures.push(name + ' depends on an interactive module: ' + from);
                }
                if (!name.startsWith('composites/') && from?.startsWith('.') &&
                    relative(src, resolve(dirname(path), from)).startsWith('composites/')) {
                    failures.push(name + ' depends on a composition: ' + from);
                }
                if (from === 'react' && ts.isImportDeclaration(node)) {
                    const bindings = node.importClause?.namedBindings;
                    if (bindings && ts.isNamedImports(bindings)) {
                        for (const specifier of bindings.elements) {
                            const hook = (specifier.propertyName ?? specifier.name).text;
                            if (hook === 'useState' || (presentation && /^use[A-Z]/.test(hook) && !['useId','useCallback','useMemo'].includes(hook))) {
                                failures.push(name + ' imports ' + hook);
                            }
                        }
                    }
                }
            }
            if (ts.isPropertyAccessExpression(node) && node.name.text === 'useState') failures.push(name + ' uses ' + node.getText());
            ts.forEachChild(node, check);
        }
        check(file);
    }
}
visit(src);
if (failures.length) throw Error(failures.join('\n'));
console.log('Layer checks passed.');
