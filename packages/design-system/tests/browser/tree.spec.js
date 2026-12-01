// Tree, proved in real browsers against the contract
// (docs/implementation/contracts/tree.md, revision 1).
//
// Evidence labels used in titles and comments:
//   real        trusted Playwright input (keyboard, mouse) through the real element.
//   unit        the behaviour module attached directly in the page (attachTree).
//
// Not covered here, deliberately: TREE-009 (drag reparenting), TREE-011 (virtualised
// rendering) and the VIRTUALIZER 110, 111, 016 and 010 rows. They are not built.
import { expect, test } from '@playwright/test';
import { componentFile } from './support/component-file.js';
import { expectReleased } from './support/diagnostics.js';
import { pointerPress } from './support/input.js';

const suite = componentFile(test, {
    entry: '/build/elements/tree.js',
    tags: ['ui-tree'],
    controlledClock: true,
    styleOwnership: [],
    verifyReleased: expectReleased,
});

// ---------------------------------------------------------------------------
// Page-side kit, installed once per file attempt.
// ---------------------------------------------------------------------------
async function installKit() {
    if (window.__kit) return;
    const { TreeElement } = await import('/build/elements/tree.js');
    const behaviour = await import('/build/behaviours/tree.js');
    const EVENTS = ['ui-value-request', 'ui-value-change', 'ui-expanded-request', 'ui-expanded-change', 'ui-action'];
    const summarise = (detail) => {
        const out = {};
        for (const [name, value] of Object.entries(detail ?? {})) {
            if (name === 'originalEvent') continue;
            if (name === 'element') out.key = value?.getAttribute?.('data-ui-key') ?? null;
            else out[name] = value;
        }
        return out;
    };
    const kit = {
        TreeElement,
        behaviour,
        EVENTS,
        trees() {
            return [...document.querySelectorAll('#fixture ui-tree')];
        },
        box(index = 0) {
            return kit.trees()[index] ?? null;
        },
        watch(element) {
            element.__log = [];
            for (const name of EVENTS) {
                element.addEventListener(name, (event) => {
                    element.__log.push({ type: event.type, key: event.target?.getAttribute?.('data-ui-key') ?? null, detail: summarise(event.detail), event });
                });
            }
        },
        log(index = 0) {
            return (kit.box(index)?.__log ?? []).map(({ event, ...rest }) => ({ ...rest, defaultPrevented: event.defaultPrevented }));
        },
    };
    if (!customElements.get('ui-test-nested')) customElements.define('ui-test-nested', class extends HTMLElement {});
    window.__kit = kit;
}

// ---------------------------------------------------------------------------
// Node-side fixtures and helpers
// ---------------------------------------------------------------------------
// Rows in document order: docs(readme, guide), src(index, lib(util)), notes.
// Overrides add attributes or inner markup to individual rows.
const INNER = (o = {}) => `
  <div data-ui-part="item" data-ui-key="docs"${o.docs ?? ''}>Docs${o.docsInner ?? ''}</div>
  <div data-ui-part="group" data-ui-owner="docs">
    <div data-ui-part="item" data-ui-key="readme">Readme</div>
    <div data-ui-part="item" data-ui-key="guide"${o.guide ?? ''}>Guide</div>
  </div>
  <div data-ui-part="item" data-ui-key="src"${o.src ?? ''}>Src</div>
  <div data-ui-part="group" data-ui-owner="src">
    <div data-ui-part="item" data-ui-key="index">Index</div>
    <div data-ui-part="item" data-ui-key="lib">Lib</div>
    <div data-ui-part="group" data-ui-owner="lib">
      <div data-ui-part="item" data-ui-key="util">Util</div>
    </div>
  </div>
  <div data-ui-part="item" data-ui-key="notes"${o.notes ?? ''}>Notes${o.notesInner ?? ''}</div>`;
const tree = (attrs = '', o = {}) => `<ui-tree aria-label="Files" ${attrs}>${INNER(o)}</ui-tree>`;
const LAZY = `<ui-tree aria-label="Lazy"><div data-ui-part="item" data-ui-key="remote" data-ui-has-children>Remote</div><div data-ui-part="item" data-ui-key="local">Local</div></ui-tree>`;

/**
 * Mount `html`. `options` is assigned to the first tree before connection, `code` runs
 * with (tree, kit, host) before connection, and every tree gets its events logged.
 */
async function mount(html, { options, code } = {}) {
    await suite.page.evaluate(installKit);
    await suite.mount(html, async (fixture) => {
        await fixture.evaluate(async (host, config) => {
            const kit = window.__kit;
            for (const element of host.querySelectorAll('ui-tree')) kit.watch(element);
            const first = host.querySelector('ui-tree');
            if (first && config.options) first.options = config.options;
            if (config.code) await new Function('tree', 'kit', 'host', `return (async () => { ${config.code} })();`)(first, kit, host);
        }, { options: options ?? null, code: code ?? null });
    });
}

const page = () => suite.page;
const ev = (fn, arg) => page().evaluate(fn, arg);
const item = (key) => page().locator(`#fixture [data-ui-key="${key}"]`).first();
const toggleOf = (key) => page().locator(`#fixture [data-ui-key="${key}"] [data-ui-part="toggle"]`).first();
const press = (key) => page().keyboard.press(key);
const log = (type, index = 0) => ev(([t, i]) => window.__kit.log(i).filter((entry) => !t || entry.type === t), [type, index]);
const expansionRequests = async () => (await log('ui-expanded-request')).map((entry) => entry.detail);
const expansionChanges = async () => (await log('ui-expanded-change')).map((entry) => entry.detail);
const selectionRequests = async () => (await log('ui-value-request')).map((entry) => entry.detail);
const selectionChanges = async () => (await log('ui-value-change')).map((entry) => entry.detail);
const actions = async () => (await log('ui-action')).map((entry) => entry.detail);
const attr = (key, name) => ev(([k, n]) => document.querySelector(`#fixture [data-ui-key="${k}"]`)?.getAttribute(n) ?? null, [key, name]);
const treeAttr = (name, index = 0) => ev(([n, i]) => window.__kit.box(i)?.getAttribute(n) ?? null, [name, index]);
const rowKeys = (index = 0) => ev((i) => [...window.__kit.box(i).querySelectorAll('[data-ui-part="item"]')].map((el) => el.getAttribute('data-ui-key')), index);
/** Rows whose boxes are rendered: a row inside a hidden group has no client rects. */
const visibleKeys = () => ev(() => [...document.querySelectorAll('#fixture [data-ui-part="item"]')].filter((el) => el.getClientRects().length > 0).map((el) => el.getAttribute('data-ui-key')));
const selectedKeys = (index = 0) => ev((i) => window.__kit.box(i).selectedKeys, index);
const expandedKeys = () => ev(() => window.__kit.box().expandedKeys);
const tabStops = (index = 0) => ev((i) => [...window.__kit.box(i).querySelectorAll('[data-ui-part="item"][tabindex="0"]')].map((el) => el.getAttribute('data-ui-key')), index);
/** The focused row's key, or what else holds focus. */
const active = () => ev(() => {
    const focused = document.activeElement;
    if (!focused) return null;
    const row = focused.closest?.('[data-ui-part="item"]');
    if (row === focused) return focused.getAttribute('data-ui-key');
    return focused.localName;
});
const focusItem = (key) => ev((k) => document.querySelector(`#fixture [data-ui-key="${k}"]`).focus(), key);
const clickItem = (key) => pointerPress(page(), item(key));
const refuse = (name) => ev((n) => window.__kit.box().addEventListener(n, (event) => event.preventDefault()), name);

// ---------------------------------------------------------------------------
// TREE-001 Semantics and levels of leaf, branch, unloaded and empty trees
// ---------------------------------------------------------------------------
test('TREE-001 rows, levels and positions', async () => {
    await mount(tree('', {}), { options: { defaultExpandedKeys: ['src', 'lib'] } });
    expect(await treeAttr('role')).toBe('treegrid');
    const rows = await ev(() => [...window.__kit.box().querySelectorAll('[data-ui-part="item"]')].map((el) => [
        el.getAttribute('data-ui-key'),
        el.getAttribute('role'),
        el.getAttribute('aria-level'),
        el.getAttribute('aria-posinset'),
        el.getAttribute('aria-setsize'),
        el.getAttribute('aria-expanded'),
    ]));
    expect(rows).toEqual([
        ['docs', 'row', '1', '1', '3', 'false'],
        ['readme', 'row', '2', '1', '2', null],
        ['guide', 'row', '2', '2', '2', null],
        ['src', 'row', '1', '2', '3', 'true'],
        ['index', 'row', '2', '1', '2', null],
        ['lib', 'row', '2', '2', '2', 'true'],
        ['util', 'row', '3', '1', '1', null],
        ['notes', 'row', '1', '3', '3', null],
    ]);
    expect(await ev(() => [...document.querySelectorAll('#fixture [data-ui-part="group"]')].map((el) => el.getAttribute('role')))).toEqual(['rowgroup', 'rowgroup', 'rowgroup']);
});

test('TREE-001 an unloaded branch exposes expansion without children', async () => {
    await mount(LAZY);
    expect(await attr('remote', 'aria-expanded')).toBe('false');
    expect(await attr('remote', 'aria-level')).toBe('1');
    expect(await attr('local', 'aria-expanded')).toBeNull();
    expect(await ev(() => document.querySelectorAll('#fixture [data-ui-part="group"]').length)).toBe(0);
});

test('TREE-001 an empty tree is a ready treegrid without rows', async () => {
    await mount('<ui-tree aria-label="Empty"></ui-tree>');
    expect(await treeAttr('role')).toBe('treegrid');
    expect(await ev(() => window.__kit.box().getAttribute('data-ui-ready'))).toBe('true');
    expect(await rowKeys()).toEqual([]);
});

// ---------------------------------------------------------------------------
// TREE-002 Visible-only navigation, Home and End, expand and collapse, RTL
// ---------------------------------------------------------------------------
test('TREE-002 Down and Up visit visible rows only, without wrapping', async () => {
    await mount(tree());
    await focusItem('docs');
    await press('ArrowDown');
    expect(await active()).toBe('src');
    await press('ArrowDown');
    expect(await active()).toBe('notes');
    await press('ArrowDown');
    expect(await active()).toBe('notes');
    await press('ArrowUp');
    expect(await active()).toBe('src');
    expect(await tabStops()).toEqual(['src']);
});

test('TREE-002 Home and End go to the first and last visible rows', async () => {
    await mount(tree('', {}), { options: { defaultExpandedKeys: ['src', 'lib'] } });
    await focusItem('src');
    await press('End');
    expect(await active()).toBe('notes');
    await press('Home');
    expect(await active()).toBe('docs');
});

test('TREE-002 Right expands, enters the first child, Left leaves it and collapses', async () => {
    await mount(tree());
    await focusItem('src');
    await press('ArrowRight');
    expect(await expansionRequests()).toEqual([{ value: ['src'], key: 'src', reason: 'keyboard' }]);
    expect(await attr('src', 'aria-expanded')).toBe('true');
    expect(await visibleKeys()).toContain('index');
    await press('ArrowRight');
    expect(await active()).toBe('index');
    await press('ArrowLeft');
    expect(await active()).toBe('src');
    await press('ArrowLeft');
    expect(await expansionRequests()).toEqual([
        { value: ['src'], key: 'src', reason: 'keyboard' },
        { value: [], key: 'src', reason: 'keyboard' },
    ]);
    expect(await visibleKeys()).not.toContain('index');
});

// Source: Tree.tsx 390-399 (expand ArrowRight/ArrowLeft, reversed in RTL); useGridListItem.ts 484-521.
for (const [direction, expand, collapse] of [
    ['ltr', 'ArrowRight', 'ArrowLeft'],
    ['rtl', 'ArrowLeft', 'ArrowRight'],
]) {
    test(`TREE-002 expand and collapse follow ${direction}`, async () => {
        await mount(`<ui-tree aria-label="Files" dir="${direction}">${INNER()}</ui-tree>`);
        await focusItem('src');
        await press(expand);
        expect(await attr('src', 'aria-expanded')).toBe('true');
        await press(collapse);
        expect(await attr('src', 'aria-expanded')).toBe('false');
        expect(await expansionRequests()).toEqual([
            { value: ['src'], key: 'src', reason: 'keyboard' },
            { value: [], key: 'src', reason: 'keyboard' },
        ]);
    });
}

test('TREE-002 a printable key moves focus to the next visible row that starts with it', async () => {
    await mount(tree());
    await focusItem('docs');
    await press('n');
    expect(await active()).toBe('notes');
});

// ---------------------------------------------------------------------------
// TREE-003 Selection modes, controlled refusal, and independence from expansion
// ---------------------------------------------------------------------------
for (const mode of ['single', 'multiple']) {
    test(`TREE-003 ${mode} selection selects and deselects by pointer`, async () => {
        await mount(tree(`selection-mode="${mode}"`));
        await clickItem('notes');
        expect(await selectedKeys()).toEqual(['notes']);
        await clickItem('notes');
        expect(await selectedKeys()).toEqual([]);
        expect(await selectionRequests()).toEqual([
            { value: ['notes'], reason: 'pointer' },
            { value: [], reason: 'pointer' },
        ]);
        expect(await selectionChanges()).toEqual([
            { value: ['notes'], reason: 'pointer' },
            { value: [], reason: 'pointer' },
        ]);
    });
}

test('TREE-003 multiple selection reports keys in collection order', async () => {
    await mount(tree('selection-mode="multiple"'));
    await clickItem('notes');
    await clickItem('src');
    expect(await selectedKeys()).toEqual(['src', 'notes']);
    expect(await selectionRequests()).toEqual([
        { value: ['notes'], reason: 'pointer' },
        { value: ['src', 'notes'], reason: 'pointer' },
    ]);
});

test('TREE-003 controlled refusal keeps the selection and reports the request', async () => {
    await mount(tree('selection-mode="single"'), { options: { selectedKeys: ['notes'] } });
    await refuse('ui-value-request');
    await clickItem('src');
    expect(await selectedKeys()).toEqual(['notes']);
    expect(await selectionRequests()).toEqual([{ value: ['src'], reason: 'pointer' }]);
    expect(await selectionChanges()).toEqual([]);
});

test('TREE-003 selecting a branch does not expand it', async () => {
    await mount(tree('selection-mode="single"'));
    await clickItem('docs');
    expect(await selectedKeys()).toEqual(['docs']);
    expect(await expandedKeys()).toEqual([]);
    expect(await visibleKeys()).not.toContain('readme');
});

test('TREE-003 a branch row toggles its expansion when selection is none', async () => {
    await mount(tree());
    await clickItem('docs');
    expect(await expansionRequests()).toEqual([{ value: ['docs'], key: 'docs', reason: 'pointer' }]);
    expect(await selectedKeys()).toEqual([]);
    expect(await attr('docs', 'aria-selected')).toBeNull();
});

test('TREE-003 Enter and Space select and deselect the focused row', async () => {
    await mount(tree('selection-mode="single"'));
    await focusItem('notes');
    await press('Enter');
    expect(await selectedKeys()).toEqual(['notes']);
    await press(' ');
    expect(await selectedKeys()).toEqual([]);
    expect(await selectionRequests()).toEqual([
        { value: ['notes'], reason: 'keyboard' },
        { value: [], reason: 'keyboard' },
    ]);
});

// Source: useSelectableCollection.ts 160 and 365-369 (escapeKeyBehavior defaults to clearSelection).
for (const [name, attrs, expected] of [
    ['clears the selection', 'selection-mode="multiple"', [{ value: [], reason: 'escape' }]],
    ['keeps the last key when disallow-empty-selection is set', 'selection-mode="multiple" disallow-empty-selection', []],
]) {
    test(`TREE-003 Escape ${name}`, async () => {
        await mount(tree(attrs), { options: { defaultSelectedKeys: ['notes'] } });
        await focusItem('notes');
        await press('Escape');
        expect(await selectionRequests()).toEqual(expected);
        expect(await selectedKeys()).toEqual(expected.length ? [] : ['notes']);
    });
}

// ---------------------------------------------------------------------------
// TREE-004 Collapse with focus inside recovers focus; hidden selection is kept
// ---------------------------------------------------------------------------
test('TREE-004 a host collapse moves focus from a hidden row to its branch', async () => {
    await mount(tree(), { options: { expandedKeys: ['src', 'lib'] } });
    await focusItem('util');
    expect(await active()).toBe('util');
    await ev(() => {
        const element = window.__kit.box();
        element.options = { ...element.options, expandedKeys: [] };
    });
    expect(await active()).toBe('src');
    expect(await visibleKeys()).not.toContain('util');
    expect(await attr('src', 'aria-expanded')).toBe('false');
});

test('TREE-004 keyboard collapse keeps focus on the branch and the hidden selection', async () => {
    await mount(tree('selection-mode="multiple"'), { options: { defaultExpandedKeys: ['src', 'lib'], defaultSelectedKeys: ['util'] } });
    await focusItem('src');
    await press('ArrowLeft');
    expect(await active()).toBe('src');
    expect(await visibleKeys()).not.toContain('util');
    expect(await selectedKeys()).toEqual(['util']);
    expect(await attr('util', 'aria-selected')).toBe('true');
});

// ---------------------------------------------------------------------------
// TREE-005 Lazy children: requests, and stale results that must stay hidden
// ---------------------------------------------------------------------------
test('TREE-005 an unloaded branch requests expansion by pointer', async () => {
    await mount(LAZY);
    await clickItem('remote');
    expect(await expansionRequests()).toEqual([{ value: ['remote'], key: 'remote', reason: 'pointer' }]);
    expect(await attr('remote', 'aria-expanded')).toBe('true');
});

test('TREE-005 an unloaded branch requests expansion by keyboard', async () => {
    await mount(LAZY);
    await focusItem('remote');
    await press('ArrowRight');
    expect(await expansionRequests()).toEqual([{ value: ['remote'], key: 'remote', reason: 'keyboard' }]);
});

test('TREE-005 children that arrive for a collapsed or missing branch stay hidden', async () => {
    await mount(LAZY);
    await focusItem('remote');
    await press('ArrowRight');
    await press('ArrowLeft');
    expect(await attr('remote', 'aria-expanded')).toBe('false');
    // The host answers late: the branch was collapsed before the children arrived, and an owner was removed.
    await ev(() => {
        const tree = window.__kit.box();
        const local = tree.querySelector('[data-ui-key="local"]');
        const stale = document.createElement('div');
        stale.setAttribute('data-ui-part', 'group');
        stale.setAttribute('data-ui-owner', 'remote');
        stale.innerHTML = '<div data-ui-part="item" data-ui-key="child">Child</div>';
        const orphan = document.createElement('div');
        orphan.setAttribute('data-ui-part', 'group');
        orphan.setAttribute('data-ui-owner', 'gone');
        orphan.innerHTML = '<div data-ui-part="item" data-ui-key="orphan">Orphan</div>';
        tree.insertBefore(stale, local);
        tree.insertBefore(orphan, local);
    });
    expect(await visibleKeys()).toEqual(['remote', 'local']);
    await press('ArrowRight');
    expect(await visibleKeys()).toEqual(['remote', 'child', 'local']);
});

// ---------------------------------------------------------------------------
// TREE-006 Disabled rows under each disabled behaviour
// ---------------------------------------------------------------------------
test('TREE-006 disabled rows are skipped by navigation under disabled-behavior all', async () => {
    await mount(tree('disabled-behavior="all"', { guide: ' data-ui-disabled' }), { options: { defaultExpandedKeys: ['docs'] } });
    await focusItem('readme');
    await press('ArrowDown');
    expect(await active()).toBe('src');
    expect(await tabStops()).toEqual(['src']);
});

test('TREE-006 selection-only disabling keeps navigation and blocks selection', async () => {
    await mount(tree('selection-mode="single" disabled-behavior="selection"', { guide: ' data-ui-disabled' }), { options: { defaultExpandedKeys: ['docs'] } });
    await focusItem('readme');
    await press('ArrowDown');
    expect(await active()).toBe('guide');
    await press('Enter');
    await clickItem('guide');
    expect(await selectionRequests()).toEqual([]);
});

test('TREE-006 a disabled branch neither selects nor expands under disabled-behavior all', async () => {
    await mount(tree('selection-mode="single"', { src: ' data-ui-disabled' }));
    await clickItem('src');
    expect(await selectionRequests()).toEqual([]);
    expect(await expansionRequests()).toEqual([]);
    expect(await attr('src', 'aria-expanded')).toBe('false');
});

// ---------------------------------------------------------------------------
// TREE-007 Embedded controls and toggle parts do not double-activate
// ---------------------------------------------------------------------------
test('TREE-007 an embedded button keeps its clicks and keys and does not select its row', async () => {
    await mount(tree('selection-mode="single"', { notesInner: ' <button type="button" data-ui-part="share">Share</button>' }), {
        code: "window.__kit.clicks = 0; tree.querySelector('button').addEventListener('click', () => { window.__kit.clicks += 1; });",
    });
    await page().locator('#fixture [data-ui-key="notes"] button').focus();
    await press('Enter');
    expect(await ev(() => window.__kit.clicks)).toBe(1);
    expect(await selectionRequests()).toEqual([]);
    await press('ArrowDown');
    expect(await active()).toBe('button');
});

test('TREE-007 the toggle part expands its branch without selecting it', async () => {
    await mount(tree('selection-mode="single"', { docsInner: ' <button type="button" data-ui-part="toggle">+</button>' }));
    await pointerPress(page(), toggleOf('docs'));
    expect(await expansionRequests()).toEqual([{ value: ['docs'], key: 'docs', reason: 'pointer' }]);
    expect(await selectionRequests()).toEqual([]);
    expect(await attr('readme', 'role')).toBe('row');
    expect(await visibleKeys()).toContain('readme');
});

test('TREE-007 actions fire once per activation and selection still applies', async () => {
    await mount(tree('actions selection-mode="single"'));
    await clickItem('notes');
    expect(await actions()).toEqual([{ key: 'notes', reason: 'pointer' }]);
    expect(await selectedKeys()).toEqual(['notes']);
    await focusItem('src');
    await press('Enter');
    expect(await actions()).toEqual([
        { key: 'notes', reason: 'pointer' },
        { key: 'src', reason: 'keyboard' },
    ]);
});

// ---------------------------------------------------------------------------
// TREE-008 Expansion and selection kept by key across removal and reorder
// ---------------------------------------------------------------------------
test('TREE-008 expansion and selection survive removal and reinsertion', async () => {
    await mount(tree('selection-mode="multiple"', { docsInner: ' <button type="button" data-ui-part="toggle">+</button>' }));
    await pointerPress(page(), toggleOf('docs'));
    await clickItem('readme');
    expect(await selectedKeys()).toEqual(['readme']);
    await ev(() => {
        const docs = document.querySelector('#fixture [data-ui-key="docs"]');
        const group = docs.nextElementSibling;
        window.__saved = [docs, group];
        docs.remove();
        group.remove();
    });
    expect(await visibleKeys()).not.toContain('readme');
    await ev(() => {
        const tree = window.__kit.box();
        const notes = tree.querySelector('[data-ui-key="notes"]');
        tree.insertBefore(window.__saved[0], notes);
        tree.insertBefore(window.__saved[1], notes);
    });
    expect(await attr('docs', 'aria-expanded')).toBe('true');
    expect(await attr('readme', 'aria-selected')).toBe('true');
    expect(await selectedKeys()).toEqual(['readme']);
});

test('TREE-008 reordering keeps selection by key and follows the new order', async () => {
    await mount(tree('selection-mode="multiple"'));
    await clickItem('src');
    expect(await selectedKeys()).toEqual(['src']);
    await ev(() => {
        const tree = window.__kit.box();
        tree.insertBefore(tree.querySelector('[data-ui-key="notes"]'), tree.querySelector('[data-ui-key="docs"]'));
    });
    expect(await attr('notes', 'aria-posinset')).toBe('1');
    expect(await selectedKeys()).toEqual(['src']);
    await clickItem('notes');
    expect(await selectionRequests()).toEqual([
        { value: ['src'], reason: 'pointer' },
        { value: ['notes', 'src'], reason: 'pointer' },
    ]);
});

// ---------------------------------------------------------------------------
// TREE-010 Removal of the focused row repairs the roving focus
// ---------------------------------------------------------------------------
test('TREE-010 removing the focused row moves the roving stop to the first navigable row', async () => {
    await mount(tree(), { options: { defaultExpandedKeys: ['docs'] } });
    await focusItem('readme');
    await ev(() => document.querySelector('#fixture [data-ui-key="readme"]').remove());
    expect(await tabStops()).toEqual(['docs']);
    expect(await attr('docs', 'tabindex')).toBe('0');
});

test('TREE-010 removing the branch that holds focus repairs focus and keeps the tree usable', async () => {
    await mount(tree(), { options: { defaultExpandedKeys: ['src'] } });
    await focusItem('index');
    await ev(() => {
        const src = document.querySelector('#fixture [data-ui-key="src"]');
        const group = src.nextElementSibling;
        src.remove();
        group.remove();
    });
    expect(await tabStops()).toEqual(['docs']);
    await focusItem('docs');
    await press('ArrowDown');
    expect(await active()).toBe('notes');
});

// ---------------------------------------------------------------------------
// TREE-012 Attachment contract: options before connection, complete snapshots
// ---------------------------------------------------------------------------
test('TREE-012 options set before connection apply on first attach', async () => {
    await mount(tree(), { options: { selectionMode: 'multiple' } });
    expect(await treeAttr('aria-multiselectable')).toBe('true');
    expect(await attr('notes', 'aria-selected')).toBe('false');
    expect(await selectionRequests()).toEqual([]);
});

test('TREE-012 options replacement is synchronous and makes no request', async () => {
    await mount(tree());
    const seen = await ev(() => {
        const element = window.__kit.box();
        element.options = { selectionMode: 'multiple' };
        return element.getAttribute('aria-multiselectable');
    });
    expect(seen).toBe('true');
    expect(await selectionRequests()).toEqual([]);
    expect(await expansionRequests()).toEqual([]);
});

test('TREE-012 an update that omits a field reverts it to its default', async () => {
    await mount(tree(), { options: { selectionMode: 'multiple' } });
    expect(await attr('notes', 'aria-selected')).toBe('false');
    await ev(() => {
        window.__kit.box().options = {};
    });
    expect(await treeAttr('aria-multiselectable')).toBeNull();
    expect(await attr('notes', 'aria-selected')).toBeNull();
});

// ---------------------------------------------------------------------------
// TREE-013 Fixture replacement, reconnect and duplicate attachment
// ---------------------------------------------------------------------------
test('TREE-013 reconnect keeps uncontrolled expansion', async () => {
    await mount(tree('', { docsInner: ' <button type="button" data-ui-part="toggle">+</button>' }), { options: { selectionMode: 'single' } });
    await pointerPress(page(), toggleOf('docs'));
    expect(await attr('docs', 'aria-expanded')).toBe('true');
    await ev(() => {
        const element = window.__kit.box();
        const parent = element.parentNode;
        const next = element.nextSibling;
        element.remove();
        parent.insertBefore(element, next);
    });
    expect(await attr('docs', 'aria-expanded')).toBe('true');
    expect(await visibleKeys()).toContain('readme');
});

test('TREE-013 a duplicate attachment is refused with the attachment error', async () => {
    await mount(tree());
    const message = await ev(() => {
        try {
            window.__kit.behaviour.attachTree(window.__kit.box());
            return 'attached';
        } catch (error) {
            return error.message;
        }
    });
    expect(message).toBe('tree is already attached');
});

// ---------------------------------------------------------------------------
// TREE-014 Isolation between instances; destroy restores only owned writes
// ---------------------------------------------------------------------------
test('TREE-014 two instances are isolated', async () => {
    const docsInner = ' <button type="button" data-ui-part="toggle">+</button>';
    await mount(tree('', { docsInner }) + tree('', { docsInner }));
    await pointerPress(page(), page().locator('#fixture ui-tree').nth(0).locator('[data-ui-key="docs"] [data-ui-part="toggle"]'));
    expect(await ev(() => window.__kit.trees()[0].querySelector('[data-ui-key="docs"]').getAttribute('aria-expanded'))).toBe('true');
    const second = await ev(() => {
        const other = window.__kit.trees()[1];
        return {
            expanded: other.querySelector('[data-ui-key="docs"]').getAttribute('aria-expanded'),
            stops: [...other.querySelectorAll('[data-ui-part="item"][tabindex="0"]')].map((el) => el.getAttribute('data-ui-key')),
        };
    });
    expect(second).toEqual({ expanded: 'false', stops: ['docs'] });
    await ev(() => window.__kit.trees()[0].querySelector('[data-ui-key="src"]').focus());
    expect(await ev(() => window.__kit.trees()[1].querySelectorAll('[data-ui-part="item"][tabindex="0"]').length)).toBe(1);
    expect(await ev(() => window.__kit.trees()[0].querySelector('[data-ui-key="src"]').getAttribute('tabindex'))).toBe('0');
    expect(await ev(() => window.__kit.trees()[0].querySelector('[data-ui-key="docs"]').getAttribute('tabindex'))).toBe('-1');
});

test('TREE-014 destroy removes owned attributes and keeps host attributes', async () => {
    await mount(tree('selection-mode="multiple"'));
    const after = await ev(() => {
        const element = window.__kit.box();
        const rows = [...element.querySelectorAll('[data-ui-part="item"]')];
        element.remove();
        return {
            root: element.getAttribute('role'),
            label: element.getAttribute('aria-label'),
            rows: rows.map((row) => [row.getAttribute('role'), row.getAttribute('aria-level'), row.getAttribute('tabindex')]),
        };
    });
    expect(after.root).toBeNull();
    expect(after.label).toBe('Files');
    expect(after.rows.every((row) => row.every((value) => value === null))).toBe(true);
    expect(after.rows.length).toBe(8);
});

// ---------------------------------------------------------------------------
// TREE-015 Repeated mounts return to the baseline
// ---------------------------------------------------------------------------
test('TREE-015 a repeated mount starts from the baseline', async () => {
    await mount(tree('selection-mode="multiple"', { docsInner: ' <button type="button" data-ui-part="toggle">+</button>' }));
    await pointerPress(page(), toggleOf('docs'));
    await clickItem('notes');
    expect(await selectedKeys()).toEqual(['notes']);
    await mount(tree('selection-mode="multiple"', { docsInner: ' <button type="button" data-ui-part="toggle">+</button>' }));
    expect(await selectedKeys()).toEqual([]);
    expect(await attr('docs', 'aria-expanded')).toBe('false');
    expect(await log('ui-value-request')).toEqual([]);
});
