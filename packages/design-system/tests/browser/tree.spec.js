// Tree, proved in real browsers against the contract
// (docs/implementation/contracts/tree.md, revision 2, passes 1 and 2).
//
// Evidence labels used in titles and comments:
//   real        trusted Playwright input (keyboard, mouse) through the real element.
//   sim-pointer SIMULATION: PointerEvents of pointerType touch dispatched from page code (touch long press).
//   sim-dt      SIMULATION: DragEvents carrying a real DataTransfer (drag hover and the Firefox drag path).
//   unit        the behaviour module attached directly in the page (attachTree).
//
// Pass 3 (contract revision 2, section 9): virtualised rendering (TREE-011, a virtualizer on the tree root with a
// source, decision 37), page keys (decision 14), per-branch load-more parts (D-32a) and the status part (decision 35).
// The VIRTUALIZER 110, 111, 016 and 010 rows are mapped to TREE-011 cases in section 7 of the contract.
import { expect, test } from '@playwright/test';
import { componentFile } from './support/component-file.js';
import { expectReleased, readResources } from './support/diagnostics.js';
import { pointerPress, pointerPressAt } from './support/input.js';

const suite = componentFile(test, {
    entry: '/build/elements/tree.js',
    tags: ['ui-tree'],
    controlledClock: true,
    // A virtualised tree is styled by its virtualizer (functional geometry only, as the virtualizer spec allows).
    styleOwnership: [
        { selector: 'ui-tree, [data-ui-root]', properties: ['display', 'overflow-x', 'overflow-y', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'width', 'height'] },
        { selector: '[data-ui-part="render-region"]', properties: ['position', 'width', 'height'] },
        {
            selector: '[data-ui-key]',
            properties: ['position', 'display', 'top', 'left', 'right', 'width', 'height', 'overflow-x', 'overflow-y', 'z-index', 'opacity', 'transform', 'contain'],
        },
    ],
    verifyReleased: expectReleased,
});

// ---------------------------------------------------------------------------
// Page-side kit, installed once per file attempt.
// ---------------------------------------------------------------------------
async function installKit() {
    if (window.__kit) return;
    const { TreeElement } = await import('/build/elements/tree.js');
    const behaviour = await import('/build/behaviours/tree.js');
    const EVENTS = ['ui-value-request', 'ui-value-change', 'ui-expanded-request', 'ui-expanded-change', 'ui-action', 'ui-load-more', 'ui-drag-start', 'ui-drag-end', 'ui-drop', 'ui-drop-exit'];
    const summarise = (detail) => {
        const out = {};
        for (const [name, value] of Object.entries(detail ?? {})) {
            if (name === 'originalEvent') continue;
            if (name === 'element') out.key = value?.getAttribute?.('data-ui-key') ?? null;
            else if (value instanceof Set) out[name] = [...value];
            else out[name] = value;
        }
        return out;
    };
    /** A native drag made from constructed DragEvents with a real DataTransfer (SIMULATION, sim-dt). */
    const transfer = ({ strings = [], effectAllowed = 'all' } = {}) => {
        const dt = new DataTransfer();
        for (const [type, data] of strings) dt.items.add(data, type);
        let effect = effectAllowed;
        let drop = 'none';
        Object.defineProperty(dt, 'effectAllowed', { get: () => effect, set: (v) => { effect = v; }, configurable: true });
        Object.defineProperty(dt, 'dropEffect', { get: () => drop, set: (v) => { drop = v; }, configurable: true });
        return dt;
    };
    const fire = (target, type, { dt, x, y } = {}) => {
        const r = target.getBoundingClientRect();
        const event = new DragEvent(type, { bubbles: true, cancelable: true, composed: true, dataTransfer: dt, clientX: x ?? r.left + r.width / 2, clientY: y ?? r.top + r.height / 2 });
        target.dispatchEvent(event);
        return event.defaultPrevented;
    };
    const point = (el, pos = 'on') => {
        const r = el.getBoundingClientRect();
        return { x: r.left + Math.min(r.width / 2, 40), y: pos === 'before' ? r.top + 2 : pos === 'after' ? r.bottom - 2 : r.top + r.height / 2 };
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
        /** SIMULATION: a drag held over `target` (dragstart, dragenter, dragover), for the drop-activate timer (sim-dt). */
        hoverDrag(source, target, pos = 'on') {
            window.__dt = transfer();
            fire(source, 'dragstart', { dt: window.__dt });
            const p = point(target, pos);
            fire(target, 'dragenter', { dt: window.__dt, ...p });
            fire(target, 'dragover', { dt: window.__dt, ...p });
        },
        endHover(source, target) {
            fire(target, 'dragleave', { dt: window.__dt });
            fire(source, 'dragend', { dt: window.__dt });
        },
        /** SIMULATION: a whole native drag from `source` to `target` (sim-dt). */
        simDrag(source, target, pos = 'on', transferInit) {
            const dt = transfer(transferInit);
            fire(source, 'dragstart', { dt });
            const p = point(target, pos);
            fire(target, 'dragenter', { dt, ...p });
            fire(target, 'dragover', { dt, ...p });
            const prevented = fire(target, 'drop', { dt, ...p });
            fire(source, 'dragend', { dt });
            return prevented;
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
const SECTIONED = `<ui-tree aria-label="Files">
  <div data-ui-part="section" data-ui-key="pinned" aria-label="Pinned">
    <div data-ui-part="header">Pinned files</div>
    <div data-ui-part="item" data-ui-key="alpha">Alpha</div>
    <div data-ui-part="item" data-ui-key="beta">Beta</div>
  </div>
  <div data-ui-part="item" data-ui-key="gamma">Gamma</div>
</ui-tree>`;
const TOGGLE_BUTTON = ' <button type="button" data-ui-part="toggle">+</button>';
const BUTTON = (label) => ` <button type="button">${label}</button>`;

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
/** The text of the focused element, so an embedded control can be told apart from another. */
const activeText = () => ev(() => document.activeElement?.textContent?.trim() ?? null);
/** Apple platforms use Meta as the control modifier and Alt for non-contiguous selection (navigation.ts). */
const isApple = () => ev(() => /mac|iphone|ipad|ipod/i.test(navigator.userAgentData?.platform ?? navigator.platform ?? ''));
const controlKey = async () => ((await isApple()) ? 'Meta' : 'Control');
const nonContiguousKey = async () => ((await isApple()) ? 'Alt' : 'Control');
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

test('TREE-001 a section is a rowgroup named by its header, and its items keep the section level', async () => {
    await mount(SECTIONED);
    const section = await ev(() => {
        const el = window.__kit.box().querySelector('[data-ui-part="section"]');
        const header = el.querySelector('[data-ui-part="header"]');
        return { role: el.getAttribute('role'), labelledby: el.getAttribute('aria-labelledby'), id: el.id, header: header.id, headerRole: header.getAttribute('role') };
    });
    expect(section.role).toBe('rowgroup');
    expect(section.headerRole).toBe('row');
    // The section has its own aria-label, so the name is its label and its heading, as the source's labels combine.
    expect(section.labelledby).toBe(`${section.id} ${section.header}`);
    const rows = await ev(() => [...window.__kit.box().querySelectorAll('[data-ui-part="item"]')].map((el) => [el.getAttribute('data-ui-key'), el.getAttribute('aria-level'), el.getAttribute('aria-posinset'), el.getAttribute('aria-setsize')]));
    expect(rows).toEqual([
        ['alpha', '1', '1', '2'],
        ['beta', '1', '2', '2'],
        ['gamma', '1', '1', '1'],
    ]);
});

test('TREE-001 aria-selected is written only on rows that can be selected', async () => {
    await mount(tree('selection-mode="multiple"', { guide: ' data-ui-disabled' }), { options: { defaultExpandedKeys: ['docs'], defaultSelectedKeys: ['readme'] } });
    const states = await ev(() => ['docs', 'readme', 'guide', 'src', 'notes'].map((key) => [key, document.querySelector(`[data-ui-key="${key}"]`).getAttribute('aria-selected')]));
    expect(states).toEqual([
        ['docs', 'false'],
        ['readme', 'true'],
        ['guide', null],
        ['src', 'false'],
        ['notes', 'false'],
    ]);
});

test('TREE-001 the toggle is named Expand or Collapse in the locale, and labelled by its row', async () => {
    await mount(tree('lang="en-US"', { docsInner: TOGGLE_BUTTON }));
    const before = await ev(() => {
        const toggle = document.querySelector('[data-ui-key="docs"] [data-ui-part="toggle"]');
        const row = document.querySelector('[data-ui-key="docs"]');
        return { label: toggle.getAttribute('aria-label'), labelledby: toggle.getAttribute('aria-labelledby'), toggleId: toggle.id, rowId: row.id };
    });
    expect(before.label).toBe('Expand');
    expect(before.labelledby).toBe(`${before.toggleId} ${before.rowId}`);
    await pointerPress(page(), toggleOf('docs'));
    expect(await ev(() => document.querySelector('[data-ui-key="docs"] [data-ui-part="toggle"]').getAttribute('aria-label'))).toBe('Collapse');
});

test('TREE-001 the toggle name follows the tree language (de-DE)', async () => {
    await mount(tree('lang="de-DE"', { docsInner: TOGGLE_BUTTON }));
    expect(await ev(() => document.querySelector('[data-ui-key="docs"] [data-ui-part="toggle"]').getAttribute('aria-label'))).toBe('Erweitern');
    await pointerPress(page(), toggleOf('docs'));
    expect(await ev(() => document.querySelector('[data-ui-key="docs"] [data-ui-part="toggle"]').getAttribute('aria-label'))).toBe('Reduzieren');
});

test('TREE-001 a toggle with a host-given name keeps that name', async () => {
    await mount(tree('lang="en-US"', { docsInner: ' <button type="button" data-ui-part="toggle" aria-label="Open the docs folder">+</button>' }));
    expect(await ev(() => document.querySelector('[data-ui-key="docs"] [data-ui-part="toggle"]').getAttribute('aria-label'))).toBe('Open the docs folder');
    expect(await ev(() => document.querySelector('[data-ui-key="docs"] [data-ui-part="toggle"]').getAttribute('aria-labelledby'))).toBeNull();
});

// ---------------------------------------------------------------------------
// TREE-002 Visible-only navigation, Home and End, arrow mode, tab stop, RTL, typeahead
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

// Verified against the source (useTypeSelect.ts 131-136 only sets the focused key; useSelectableCollection 462-469 returns
// early on focus that is already inside the collection), so typeahead never replaces the selection, in any mode.
test('TREE-002 typeahead in replace mode moves focus and leaves the selection alone', async () => {
    await mount(tree('selection-mode="multiple" selection-behavior="replace"'), { options: { defaultExpandedKeys: ['docs'], defaultSelectedKeys: ['docs'] } });
    await focusItem('docs');
    await press('n');
    expect(await active()).toBe('notes');
    expect(await selectedKeys()).toEqual(['docs']);
    expect(await selectionRequests()).toEqual([]);
});

test('TREE-002 an empty tree is itself a tab stop', async () => {
    await mount('<ui-tree aria-label="Empty"></ui-tree>');
    expect(await treeAttr('tabindex')).toBe('0');
});

test('TREE-002 with rows present, the tree yields its tab stop to the roving row', async () => {
    await mount(tree());
    expect(await treeAttr('tabindex')).toBe('-1');
    await focusItem('src');
    expect(await treeAttr('tabindex')).toBe('-1');
    expect(await tabStops()).toEqual(['src']);
});

test('TREE-002 Up and Down from an embedded control move to the next row', async () => {
    await mount(tree('', { docsInner: BUTTON('Open') }), { options: { defaultExpandedKeys: ['docs'] } });
    await page().locator('#fixture [data-ui-key="docs"] button').focus();
    await press('ArrowDown');
    expect(await active()).toBe('readme');
    await press('ArrowUp');
    expect(await active()).toBe('docs');
});

test('TREE-002 Home and End from an embedded control move to the first and last rows', async () => {
    await mount(tree('', { notesInner: BUTTON('Share') }));
    await page().locator('#fixture [data-ui-key="notes"] button').focus();
    await press('Home');
    expect(await active()).toBe('docs');
    await page().locator('#fixture [data-ui-key="docs"]').focus();
    await press('End');
    expect(await active()).toBe('notes');
});

test('TREE-002 tab mode leaves the keys of an embedded control to the control', async () => {
    await mount(tree('keyboard-navigation-behavior="tab"', { docsInner: BUTTON('Open') }), { options: { defaultExpandedKeys: ['docs'] } });
    await page().locator('#fixture [data-ui-key="docs"] button').focus();
    await press('ArrowDown');
    expect(await active()).toBe('button');
    // The row's own keys still move between rows in tab mode.
    await focusItem('src');
    await press('ArrowDown');
    expect(await active()).toBe('notes');
});

test('TREE-002 Right on an expanded branch enters its first child, not its toggle', async () => {
    await mount(tree('', { docsInner: TOGGLE_BUTTON }), { options: { defaultExpandedKeys: ['docs'] } });
    await focusItem('docs');
    await press('ArrowRight');
    expect(await active()).toBe('readme');
});

// ---------------------------------------------------------------------------
// TREE-003 Selection: modes, presses, Shift, Mod+A, Escape, replace on focus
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

test('TREE-003 Shift-click selects the range from the anchor in collection order', async () => {
    await mount(tree('selection-mode="multiple"'), { options: { defaultExpandedKeys: ['docs', 'src', 'lib'] } });
    await clickItem('readme');
    await page().keyboard.down('Shift');
    await clickItem('util');
    await page().keyboard.up('Shift');
    expect(await selectedKeys()).toEqual(['readme', 'guide', 'src', 'index', 'lib', 'util']);
    expect((await selectionRequests()).at(-1)).toEqual({ value: ['readme', 'guide', 'src', 'index', 'lib', 'util'], reason: 'pointer' });
});

test('TREE-003 Shift and an arrow key extend the selection while focus moves', async () => {
    await mount(tree('selection-mode="multiple"'), { options: { defaultExpandedKeys: ['docs'] } });
    await clickItem('readme');
    await page().keyboard.down('Shift');
    await press('ArrowDown');
    await press('ArrowDown');
    await page().keyboard.up('Shift');
    expect(await active()).toBe('src');
    expect(await selectedKeys()).toEqual(['readme', 'guide', 'src']);
});

test('TREE-003 Mod+A selects every visible selectable row, and not a disabled or hidden row', async () => {
    await mount(tree('selection-mode="multiple"', { guide: ' data-ui-disabled' }), { options: { defaultExpandedKeys: ['docs'] } });
    await focusItem('readme');
    await page().keyboard.press(`${await controlKey()}+a`);
    expect(await selectedKeys()).toEqual(['docs', 'readme', 'src', 'notes']);
    expect(await selectionRequests()).toEqual([{ value: ['docs', 'readme', 'src', 'notes'], reason: 'keyboard' }]);
});

for (const mode of ['none', 'single']) {
    test(`TREE-003 Mod+A does nothing when selection mode is ${mode}`, async () => {
        await mount(tree(`selection-mode="${mode}"`));
        await focusItem('docs');
        await page().keyboard.press(`${await controlKey()}+a`);
        expect(await selectedKeys()).toEqual([]);
        expect(await selectionRequests()).toEqual([]);
    });
}

test('TREE-003 with replace behaviour, a keyboard move selects the row it lands on', async () => {
    await mount(tree('selection-mode="multiple" selection-behavior="replace"'), { options: { defaultExpandedKeys: ['docs'] } });
    await focusItem('docs');
    await press('ArrowDown');
    expect(await selectedKeys()).toEqual(['readme']);
    expect(await selectionRequests()).toEqual([{ value: ['readme'], reason: 'keyboard' }]);
    await press('ArrowDown');
    expect(await selectedKeys()).toEqual(['guide']);
});

test('TREE-003 with replace behaviour, a move with the non-contiguous modifier keeps the selection', async () => {
    await mount(tree('selection-mode="multiple" selection-behavior="replace"'), { options: { defaultExpandedKeys: ['docs'] } });
    await focusItem('readme');
    await press('ArrowDown');
    expect(await selectedKeys()).toEqual(['guide']);
    await page().keyboard.press(`${await nonContiguousKey()}+ArrowDown`);
    expect(await active()).toBe('src');
    expect(await selectedKeys()).toEqual(['guide']);
});

// Decision 20, settled from the source (useSelectableCollection 476-507). The first version of this case asserted that Tab
// into a remembered row replaces the selection. The source does not: only an entry with no remembered row can replace.
test('TREE-003 with replace behaviour, Tab back into a tree keeps the remembered row and the selection', async () => {
    await mount(`<button id="before" type="button">Before</button>${tree('selection-mode="multiple" selection-behavior="replace"')}`, { options: { defaultSelectedKeys: ['notes'] } });
    await ev(() => window.__kit.box().focusKey('src'));
    await ev(() => document.getElementById('before').focus());
    await page().keyboard.press('Tab');
    expect(await active()).toBe('src');
    expect(await selectedKeys()).toEqual(['notes']);
    expect(await selectionRequests()).toEqual([]);
});

test('TREE-003 with replace behaviour, a first entry from before the tree selects the first row', async () => {
    await mount(`<button id="before" type="button">Before</button>${tree('selection-mode="multiple" selection-behavior="replace"')}`);
    await ev(() => document.getElementById('before').focus());
    await page().keyboard.press('Tab');
    expect(await active()).toBe('docs');
    expect(await selectedKeys()).toEqual(['docs']);
    expect(await selectionRequests()).toEqual([{ value: ['docs'], reason: 'keyboard' }]);
});

test('TREE-003 a backward entry from after the tree takes the last selected row and keeps the selection', async () => {
    await mount(`${tree('selection-mode="multiple" selection-behavior="replace"')}<button id="after" type="button">After</button>`, { options: { defaultExpandedKeys: ['docs'], defaultSelectedKeys: ['readme', 'notes'] } });
    await ev(() => document.getElementById('after').focus());
    await page().keyboard.press('Shift+Tab');
    expect(await active()).toBe('notes');
    expect(await selectedKeys()).toEqual(['readme', 'notes']);
    expect(await selectionRequests()).toEqual([]);
});

// Decision 36. A touch long press is a SIMULATION in every engine: Playwright's touchscreen offers only tap, so a held
// touch cannot be driven, and these cases dispatch touch PointerEvents from page code, timed by the controlled clock.
const touch = (type, key, extra = {}) =>
    ev(
        ([t, k, e]) => {
            const target = document.querySelector(`#fixture [data-ui-key="${k}"]`);
            const r = target.getBoundingClientRect();
            target.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, composed: true, isPrimary: true, button: 0, pointerType: 'touch', pointerId: 7, clientX: r.left + 4, clientY: r.top + 4, ...e }));
        },
        [type, key, extra],
    );

test('TREE-003 a touch long press selects the row, switches replace to toggle, and suppresses the click (sim-pointer, clock)', async () => {
    await mount(tree('selection-mode="multiple" selection-behavior="replace" actions'), { options: { defaultExpandedKeys: ['docs', 'src', 'lib'] } });
    await touch('pointerdown', 'notes');
    await suite.advance(499);
    expect(await selectionRequests()).toEqual([]);
    await suite.advance(1);
    expect(await selectionRequests()).toEqual([{ value: ['notes'], reason: 'touch' }]);
    expect(await selectedKeys()).toEqual(['notes']);
    await touch('pointerup', 'notes');
    const prevented = await ev(() => {
        const e = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
        document.querySelector('#fixture [data-ui-key="notes"]').dispatchEvent(e);
        return e.defaultPrevented;
    });
    expect(prevented).toBe(true);
    expect(await actions()).toEqual([]);
    // The runtime behaviour is now toggle, so a keyboard move adds nothing: the selection stays on notes.
    await focusItem('notes');
    await press('ArrowUp');
    expect(await active()).toBe('util');
    expect(await selectedKeys()).toEqual(['notes']);
});

test('TREE-003 the runtime behaviour returns to replace once the committed selection is empty (sim-pointer, clock)', async () => {
    await mount(tree('selection-mode="multiple" selection-behavior="replace" actions'), { options: { defaultExpandedKeys: ['docs', 'src', 'lib'] } });
    await touch('pointerdown', 'notes');
    await suite.advance(500);
    await touch('pointerup', 'notes');
    expect(await selectedKeys()).toEqual(['notes']);
    await focusItem('notes');
    await press('Escape');
    expect(await selectedKeys()).toEqual([]);
    await press('ArrowUp');
    expect(await selectedKeys()).toEqual(['util']);
});

test('TREE-003 Space selects and never performs the action, and Enter performs it', async () => {
    await mount(tree('actions selection-mode="multiple"'));
    await focusItem('notes');
    await press('Enter');
    expect(await actions()).toEqual([{ key: 'notes', reason: 'keyboard' }]);
    expect(await selectedKeys()).toEqual([]);
    await press(' ');
    expect(await selectedKeys()).toEqual(['notes']);
    expect(await actions()).toEqual([{ key: 'notes', reason: 'keyboard' }]);
});

test('TREE-003 a double click performs the secondary action in replace mode', async () => {
    await mount(tree('actions selection-mode="multiple" selection-behavior="replace"'));
    await item('notes').dblclick();
    expect(await selectionRequests()).toEqual([{ value: ['notes'], reason: 'pointer' }]);
    expect(await actions()).toEqual([{ key: 'notes', reason: 'double-click' }]);
});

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
// TREE-005 (load-more part, decision 32): one request per cycle, a row only while loading, and a re-arm when the list changes
// ---------------------------------------------------------------------------
const LAZY_MORE = '<ui-tree aria-label="Lazy"><div data-ui-part="item" data-ui-key="remote" data-ui-has-children>Remote</div><div data-ui-part="group" data-ui-owner="remote"><div data-ui-part="load-more"><div data-ui-part="cell">Loading more</div></div></div><div data-ui-part="item" data-ui-key="local">Local</div></ui-tree>';
const loadMoreCount = async () => (await log('ui-load-more')).length;
/** One real rendering turn: an IntersectionObserver callback runs after layout, so this lets a pending report arrive. */
const frame = () => ev(() => new Promise((resolve) => { const io = new IntersectionObserver(() => { io.disconnect(); resolve(); }); io.observe(document.body); }));
const loadMoreState = () => ev(() => {
    const part = document.querySelector('#fixture [data-ui-part="load-more"]');
    const cell = part.querySelector('[data-ui-part="cell"]');
    return [part.getAttribute('role'), part.getAttribute('aria-level'), part.getAttribute('data-ui-activity'), cell.getAttribute('role')];
});

test('TREE-005 the load-more part requests one page when it comes into view, and not again while the host loads', async () => {
    await mount(LAZY_MORE, { options: { defaultExpandedKeys: ['remote'] } });
    await expect.poll(() => loadMoreCount()).toBe(1);
    expect((await log('ui-load-more'))[0].detail).toEqual({ reason: 'sentinel' });
    await ev(() => { window.__kit.box().options = { defaultExpandedKeys: ['remote'], loading: true }; });
    expect(await loadMoreState()).toEqual(['row', '2', 'loading', 'gridcell']);
    await frame();
    expect(await loadMoreCount()).toBe(1);
    await ev(() => { window.__kit.box().options = { defaultExpandedKeys: ['remote'], loading: false }; });
    expect(await loadMoreState()).toEqual([null, null, 'idle', null]);
    await frame();
    expect(await loadMoreCount()).toBe(1);
});

test('TREE-005 the host appending rows before the load-more part re-arms it, and a second request follows', async () => {
    await mount(LAZY_MORE, { options: { defaultExpandedKeys: ['remote'] } });
    await expect.poll(() => loadMoreCount()).toBe(1);
    await ev(() => {
        const part = document.querySelector('#fixture [data-ui-part="load-more"]');
        part.insertAdjacentHTML('beforebegin', '<div data-ui-part="item" data-ui-key="more">More</div>');
    });
    await expect.poll(() => loadMoreCount()).toBe(2);
});

test('TREE-001 the load-more part is not a data row and takes no position in its set', async () => {
    await mount(LAZY_MORE, { options: { defaultExpandedKeys: ['remote'] } });
    expect(await attr('local', 'aria-posinset')).toBe('2');
    expect(await attr('local', 'aria-setsize')).toBe('2');
    expect(await ev(() => document.querySelector('#fixture [data-ui-part="load-more"]').hasAttribute('aria-posinset'))).toBe(false);
    expect(await ev(() => document.querySelector('#fixture [data-ui-part="load-more"]').hasAttribute('aria-selected'))).toBe(false);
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

test('TREE-006 a disabled row has no tab stop and a press on it does not move focus', async () => {
    await mount(tree('selection-mode="single"', { guide: ' data-ui-disabled' }), { options: { defaultExpandedKeys: ['docs'] } });
    expect(await attr('guide', 'tabindex')).toBeNull();
    await focusItem('readme');
    await pointerPress(page(), item('guide'));
    expect(await active()).toBe('readme');
    expect(await selectionRequests()).toEqual([]);
});

// ---------------------------------------------------------------------------
// TREE-007 Embedded controls, child focus mode, the toggle part and actions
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

test('TREE-007 Right and Left move across the embedded controls of a row, and return to the row', async () => {
    await mount(tree('', { notesInner: BUTTON('Share') + BUTTON('Delete') }));
    await focusItem('notes');
    await press('ArrowRight');
    expect(await activeText()).toBe('Share');
    await press('ArrowRight');
    expect(await activeText()).toBe('Delete');
    await press('ArrowRight');
    expect(await active()).toBe('notes');
    // From the row, Left goes to the last control: the ring wraps at the start, as the source does.
    await press('ArrowLeft');
    expect(await activeText()).toBe('Delete');
});

test('TREE-007 a row in child focus mode focuses its first tabbable child', async () => {
    await mount(tree('selection-mode="single"', { notes: ' data-ui-focus-mode="child"', notesInner: BUTTON('Share') }));
    await focusItem('notes');
    expect(await active()).toBe('button');
    expect(await activeText()).toBe('Share');
});

test('TREE-007 the toggle part expands its branch without selecting it', async () => {
    await mount(tree('selection-mode="single"', { docsInner: ' <button type="button" data-ui-part="toggle">+</button>' }));
    await pointerPress(page(), toggleOf('docs'));
    expect(await expansionRequests()).toEqual([{ value: ['docs'], key: 'docs', reason: 'pointer' }]);
    expect(await selectionRequests()).toEqual([]);
    expect(await attr('readme', 'role')).toBe('row');
    expect(await visibleKeys()).toContain('readme');
});

test('TREE-007 a press on the toggle does not move focus', async () => {
    await mount(tree('selection-mode="single"', { docsInner: TOGGLE_BUTTON }));
    await focusItem('src');
    await pointerPress(page(), toggleOf('docs'));
    expect(await expansionRequests()).toEqual([{ value: ['docs'], key: 'docs', reason: 'pointer' }]);
    expect(await active()).toBe('src');
});

test('TREE-007 Enter on the focused toggle expands its branch from the keyboard', async () => {
    await mount(tree('', { docsInner: TOGGLE_BUTTON }));
    await page().locator('#fixture [data-ui-key="docs"] [data-ui-part="toggle"]').focus();
    await press('Enter');
    expect(await expansionRequests()).toEqual([{ value: ['docs'], key: 'docs', reason: 'keyboard' }]);
});

test('TREE-007 a primary action fires on click while nothing is selected, and does not select', async () => {
    await mount(tree('actions selection-mode="single"'));
    await clickItem('notes');
    expect(await actions()).toEqual([{ key: 'notes', reason: 'pointer' }]);
    expect(await selectionRequests()).toEqual([]);
    expect(await selectedKeys()).toEqual([]);
});

test('TREE-007 once something is selected, a click selects and does not act', async () => {
    await mount(tree('actions selection-mode="single"'), { options: { defaultSelectedKeys: ['docs'] } });
    await clickItem('notes');
    expect(await selectedKeys()).toEqual(['notes']);
    expect(await actions()).toEqual([]);
});

test('TREE-007 Enter performs the primary action on key release and selects nothing while the selection is empty', async () => {
    await mount(tree('actions selection-mode="single"'));
    await focusItem('src');
    await press('Enter');
    expect(await actions()).toEqual([{ key: 'src', reason: 'keyboard' }]);
    expect(await selectedKeys()).toEqual([]);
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
// TREE-009 Keyboard and pointer reparent and reorder go out as ui-drop requests (decision 35)
// ---------------------------------------------------------------------------
// The tree never changes the DOM for a drop. The host applies an accepted request by moving the row, and a refused one (a
// host preventDefault, a cycle, or a stale target) leaves the DOM alone. The host below runs in the page.
function dndHost(root) {
    window.__refuse = false;
    root.addEventListener('ui-drop', (event) => {
        if (window.__refuse) {
            event.preventDefault();
            return;
        }
        const { route, target, keys } = event.detail;
        const dragged = root.querySelector(`[data-ui-key="${[...keys][0]}"]`);
        if (route === 'move') {
            root.querySelector(`[data-ui-owner="${target.key}"]`).append(dragged);
            return;
        }
        const row = root.querySelector(`[data-ui-key="${target.key}"]`);
        if (target.dropPosition === 'before') row.before(dragged);
        else (root.querySelector(`[data-ui-owner="${target.key}"]`) ?? row).after(dragged);
    });
}
const DND_SETUP = "tree.options = { ...tree.options, dragAndDrop: { getItems: (keys) => [...keys].map((k) => ({ 'text/plain': k })), routes: ['reorder', 'move'] } };";
const DND_HOST = `(${dndHost.toString()})(tree);`;
const DND_OPTIONS = { defaultExpandedKeys: ['docs', 'src', 'lib'] };
const isFirefox = () => test.info().project.name === 'firefox';
const downAt = (x, y) => pointerPressAt(page(), x, y, { release: false });
/** The row order and the owner of each row's container: a drop that changes parentage changes this. */
const structure = () => ev(() => [...window.__kit.box().querySelectorAll('[data-ui-part="item"]')].map((el) => [el.getAttribute('data-ui-key'), el.parentElement.closest('[data-ui-owner]')?.getAttribute('data-ui-owner') ?? null]));
const dragTypes = () => ev(() => window.__kit.log().filter((entry) => entry.type.startsWith('ui-drag') || entry.type.startsWith('ui-drop')).map((entry) => entry.type));
/** A pointer drag: real mouse input in Chromium and WebKit, a constructed drag in Firefox (sim-dt). */
async function dragItem(from, to, pos = 'on') {
    if (isFirefox()) {
        await ev(([f, t, p]) => window.__kit.simDrag(document.querySelector(`#fixture [data-ui-key="${f}"]`), document.querySelector(`#fixture [data-ui-key="${t}"]`), p), [from, to, pos]);
        return;
    }
    const a = await item(from).boundingBox();
    const b = await item(to).boundingBox();
    await downAt(a.x + 4, a.y + a.height / 2);
    await page().mouse.move(a.x + 12, a.y + a.height / 2 + 4, { steps: 4 });
    const y = pos === 'before' ? b.y + 2 : pos === 'after' ? b.y + b.height - 2 : b.y + b.height / 2;
    await page().mouse.move(b.x + 10, y, { steps: 8 });
    await page().mouse.move(b.x + 11, y, { steps: 2 });
    await page().mouse.up();
}
/**
 * A keyboard drag: Enter starts it on the focused row (no action, so the start key is Enter), each ArrowUp moves the drop
 * target one step back through the visible targets (before the first row, then on and after each row), and Enter drops.
 * Thirteen presses reach `docs` after, measured against the dnd module rather than derived from the target list.
 */
async function keyboardDrag(from, steps) {
    await focusItem(from);
    await press('Enter');
    for (let i = 0; i < steps; i++) await press('ArrowUp');
    await press('Enter');
}

test('TREE-009 a keyboard reorder sends one reorder request, and the host moves the row', async () => {
    await mount(tree(''), { options: DND_OPTIONS, code: DND_SETUP + DND_HOST });
    await keyboardDrag('notes', 13);
    const drops = await log('ui-drop');
    expect(drops).toHaveLength(1);
    expect(drops[0].detail).toMatchObject({ route: 'reorder', reason: 'keyboard', isInternal: true, keys: ['notes'], target: { type: 'item', key: 'docs', dropPosition: 'after' } });
    expect(drops[0].defaultPrevented).toBe(false);
    expect(await rowKeys()).toEqual(['docs', 'readme', 'guide', 'notes', 'src', 'index', 'lib', 'util']);
    expect((await log('ui-drag-end')).at(-1).detail).toMatchObject({ reason: 'drop', keys: ['notes'] });
    // The host's move can take focus out of the moved row. The controller restores it to that row once the move has settled.
    await suite.advance(50);
    expect(await active()).toBe('notes');
});

test('TREE-009 a pointer drag onto a branch sends a move request, and the host reparents the row', async () => {
    await mount(tree(''), { options: DND_OPTIONS, code: DND_SETUP + DND_HOST });
    await dragItem('notes', 'src', 'on');
    const drops = await log('ui-drop');
    expect(drops).toHaveLength(1);
    expect(drops[0].detail).toMatchObject({ route: 'move', reason: 'drop', isInternal: true, keys: ['notes'], target: { type: 'item', key: 'src', dropPosition: 'on' } });
    expect(await attr('notes', 'aria-level')).toBe('2');
    expect(await rowKeys()).toEqual(['docs', 'readme', 'guide', 'src', 'index', 'lib', 'util', 'notes']);
});

test('TREE-009 a pointer drop into the dragged row’s own descendant is refused, and nothing in the tree changes', async () => {
    await mount(tree(''), { options: DND_OPTIONS, code: DND_SETUP + DND_HOST });
    const before = await structure();
    await dragItem('src', 'index', 'on');
    expect(await log('ui-drop')).toEqual([]);
    expect((await log('ui-drag-end')).at(-1).detail).toMatchObject({ dropOperation: 'cancel' });
    expect(await structure()).toEqual(before);
});

test('TREE-009 a keyboard drop onto a row that has gone is refused, and the DOM is unchanged', async () => {
    await mount(tree(''), { options: DND_OPTIONS, code: DND_SETUP + DND_HOST });
    await focusItem('notes');
    await press('Enter');
    for (let i = 0; i < 13; i++) await press('ArrowUp');
    // The target row (and its group) leave the tree while the drag is in progress.
    await ev(() => {
        document.querySelector('#fixture [data-ui-owner="docs"]')?.remove();
        document.querySelector('#fixture [data-ui-key="docs"]').remove();
    });
    await press('Enter');
    expect(await log('ui-drop')).toEqual([]);
    expect(await rowKeys()).toEqual(['src', 'index', 'lib', 'util', 'notes']);
});

test('TREE-009 a host that refuses the drop leaves the DOM as it was, and the drag ends refused', async () => {
    await mount(tree(''), { options: DND_OPTIONS, code: DND_SETUP + DND_HOST + 'window.__refuse = true;' });
    const before = await structure();
    await keyboardDrag('notes', 13);
    const drops = await log('ui-drop');
    expect(drops).toHaveLength(1);
    expect(drops[0].detail).toMatchObject({ route: 'reorder', keys: ['notes'] });
    expect(drops[0].defaultPrevented).toBe(true);
    expect(await structure()).toEqual(before);
    expect((await log('ui-drag-end')).at(-1).detail).toMatchObject({ reason: 'refused', dropOperation: 'cancel' });
});

test('TREE-009 a drag held over a collapsed branch opens it after the activate delay, and dropping nothing changes nothing (sim-dt, clock)', async () => {
    await mount(tree(''), { code: DND_SETUP + DND_HOST });
    const select = (key) => `#fixture [data-ui-key="${key}"]`;
    await ev(([s, t]) => window.__kit.hoverDrag(document.querySelector(s), document.querySelector(t), 'on'), [select('notes'), select('docs')]);
    await suite.advance(799);
    expect(await log('ui-expanded-request')).toEqual([]);
    await suite.advance(1);
    expect((await log('ui-expanded-request')).map((entry) => entry.detail)).toEqual([expect.objectContaining({ key: 'docs', reason: 'pointer' })]);
    expect(await attr('docs', 'aria-expanded')).toBe('true');
    await ev(([s, t]) => window.__kit.endHover(document.querySelector(s), document.querySelector(t)), [select('notes'), select('docs')]);
    expect(await log('ui-drop')).toEqual([]);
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

test('TREE-010 removing the focused row moves the roving stop to the first selected row when one is visible', async () => {
    await mount(tree('selection-mode="multiple"'), { options: { defaultExpandedKeys: ['docs'], defaultSelectedKeys: ['notes'] } });
    await focusItem('readme');
    await ev(() => document.querySelector('#fixture [data-ui-key="readme"]').remove());
    expect(await tabStops()).toEqual(['notes']);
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

// ---------------------------------------------------------------------------
// Pass 3: virtualised trees (TREE-011), page keys, per-branch load-more and the status part.
// ---------------------------------------------------------------------------

/**
 * Page-side harness for a virtualised tree (decision 37). The host owns the rows and the expansion, mounts the visible rows with
 * an attached virtualizer on the tree's root, and gives the tree a source over the same rows. The virtualizer's model is the
 * visible rows as flat entries, rebuilt only when the list or the expansion changes.
 */
async function installVirtual() {
    if (window.__vt) return;
    const virtualizer = await import('/build/behaviours/virtualizer.js');
    const vt = { virtualizer, handle: null, entries: [], expanded: new Set(), version: 0, cache: null, config: null, tree: null };
    const model = () => {
        const sig = `${vt.version}|${[...vt.expanded].join('\u0001')}`;
        if (vt.cache?.sig === sig) return vt.cache.list;
        const index = new Map(vt.entries.map((entry) => [entry.key, entry]));
        const shown = (entry) => {
            for (let parent = entry.parentKey; parent !== null; parent = index.get(parent)?.parentKey ?? null) {
                if (!vt.expanded.has(parent) || !index.has(parent)) return false;
            }
            return true;
        };
        const list = vt.entries
            .filter(shown)
            .map((entry, i) => ({ key: entry.key, type: 'item', parentKey: null, level: 0, index: i, textValue: entry.textValue }));
        vt.cache = { sig, list };
        return list;
    };
    const snapshot = (layout) => ({
        layout,
        model: { entries: model },
        render(view, recycled) {
            const el = recycled ?? document.createElement('div');
            el.setAttribute('data-ui-part', 'item');
            el.textContent = view.entry?.textValue ?? '';
            return el;
        },
        update(view, el) {
            el.textContent = view.entry?.textValue ?? '';
        },
        dispose() {},
        viewportHeight: vt.config.viewportHeight,
    });
    // A layout with an estimate measures its rows, so a measurement frame follows the mount. A fixed size does not.
    const layoutFor = () => (vt.config.estimatedRowSize ? new virtualizer.ListLayout({ estimatedRowSize: vt.config.estimatedRowSize }) : new virtualizer.ListLayout({ rowSize: vt.config.rowSize }));
    vt.destroy = () => {
        vt.handle?.destroy();
        vt.handle = null;
    };
    vt.mount = (tree, config) => {
        vt.destroy();
        vt.tree = tree;
        vt.config = { rowSize: 48, viewportHeight: 200, ...config };
        vt.entries = config.entries;
        vt.version = 0;
        vt.cache = null;
        vt.expanded = new Set(config.defaultExpandedKeys ?? []);
        const region = tree.querySelector(':scope > [data-ui-part="render-region"]');
        vt.handle = virtualizer.attachVirtualizer(region.parentElement, snapshot(layoutFor()));
        // The source reads the handle at call time, so it stays valid across a layout replacement.
        const source = {
            entries: () => vt.entries,
            reveal: (key) => vt.handle?.reveal(key) ?? null,
            retain: (keys) => vt.handle?.retain(keys),
            layout: {
                rectOf: (key) => vt.handle?.rectOf(key) ?? null,
                visibleRect: () => vt.handle.visibleRect(),
                contentSize: () => vt.handle.contentSize(),
            },
        };
        window.__kit.watch(tree);
        // Expansion changed by the tree: the host's model follows it, and the virtualizer re-reads the model.
        tree.addEventListener('ui-expanded-change', (event) => {
            vt.expanded = new Set(event.detail.value);
            vt.handle.refresh();
        });
        tree.options = {
            source,
            selectionMode: config.selectionMode ?? 'none',
            ...(config.selectionBehavior ? { selectionBehavior: config.selectionBehavior } : {}),
            ...(config.actions ? { actions: true } : {}),
            defaultExpandedKeys: [...vt.expanded],
        };
        return vt.handle;
    };
    /** Model replacement (VIRTUALIZER-010): the host's list changes and both the virtualizer and the tree are told. */
    vt.setEntries = (entries) => {
        vt.entries = entries;
        vt.version += 1;
        vt.handle.refresh();
        vt.tree.handle.refresh();
    };
    /** Layout replacement (VIRTUALIZER-010): a new layout object with the same entries. */
    vt.setLayout = (rowSize) => {
        vt.config = { ...vt.config, rowSize, estimatedRowSize: undefined };
        vt.handle.update(snapshot(layoutFor()));
    };
    window.__vt = vt;
}

const flat = (count, prefix = 'item-') => Array.from({ length: count }, (_, index) => ({ key: `${prefix}${index}`, textValue: `Item ${index}`, parentKey: null }));
/** Keys `item-from` to `item-to`, in order. */
const keyRange = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => `item-${from + index}`);
const VIRTUAL_MARKUP = '<ui-tree id="vt" aria-label="Virtual files"><div data-ui-part="render-region"></div></ui-tree>';

/** Mounts a virtualised tree with `config` (entries, rowSize, viewportHeight, selection options, defaultExpandedKeys). */
async function vmount(config, markup = VIRTUAL_MARKUP) {
    await suite.page.evaluate(installKit);
    await suite.page.evaluate(installVirtual);
    await suite.mount(markup);
    await suite.page.evaluate((c) => window.__vt.mount(document.querySelector('#fixture ui-tree'), c), config);
}
/** Destroys the virtualizer and unmounts, which runs the release check. Every virtual case ends with this. */
const vend = async () => {
    await suite.page.evaluate(() => window.__vt.destroy());
    await suite.unmount();
};
const vmounted = () => ev(() => window.__vt.handle.mountedKeys());
const scrollTop = () => ev(() => document.querySelector('#fixture ui-tree').scrollTop);
/** Scrolls the tree and waits for the browser's scroll event, which the virtualizer listens to. */
const vscroll = (top) =>
    ev(
        (t) =>
            new Promise((resolve) => {
                const el = document.querySelector('#fixture ui-tree');
                if (el.scrollTop === t) {
                    resolve();
                    return;
                }
                el.addEventListener('scroll', () => resolve(), { once: true });
                el.scrollTop = t;
            }),
        top,
    );
/** Role, level, position and set size of a mounted row, in that order. */
const rowShape = (key) => ev((k) => {
    const el = document.querySelector(`#fixture [data-ui-key="${k}"]`);
    return el ? [el.getAttribute('role'), el.getAttribute('aria-level'), el.getAttribute('aria-posinset'), el.getAttribute('aria-setsize')] : null;
}, key);
const rowText = (key) => ev((k) => document.querySelector(`#fixture [data-ui-key="${k}"]`)?.textContent ?? null, key);
/** Frames the controlled clock has not yet run. A nonzero count means a measurement frame is pending. */
const pendingFrames = async () => (await readResources(suite.page)).totals.frames;

// ---------------------------------------------------------------------------
// TREE-011 Virtualised rendering (decision 37; VIRTUALIZER 110, 111, 016 and 010 in the contract's mapping)
// ---------------------------------------------------------------------------

test('TREE-011 a virtualised tree mounts only its window and writes level, position and set size from the whole model', async () => {
    await vmount({ entries: flat(1000) });
    // 200px of viewport plus a third of it as overscan reaches 266.7px, and rows are 48px: rows 0 to 5 are mounted.
    expect(await vmounted()).toEqual(keyRange(0, 5));
    expect(await ev(() => document.querySelectorAll('#fixture [data-ui-part="item"]').length)).toBe(6);
    expect(await ev(() => [document.querySelector('#fixture ui-tree').getAttribute('role'), document.querySelector('#fixture ui-tree').getAttribute('aria-rowcount'), document.querySelector('#fixture ui-tree').getAttribute('aria-colcount')])).toEqual(['treegrid', '1000', '1']);
    for (let i = 0; i <= 5; i++) expect(await rowShape(`item-${i}`)).toEqual(['row', '1', String(i + 1), '1000']);
    await vend();
});

test('TREE-011 a row recycled by scrolling keeps the level, position and text of its own key (VIRTUALIZER-110, recycling)', async () => {
    await vmount({ entries: flat(1000) });
    await vscroll(4800);
    // The roving stop (item-0, the default focused row) is retained at the top, and the window is rows 99 to 105.
    expect(await vmounted()).toEqual(['item-0', ...keyRange(99, 105)]);
    for (const key of await vmounted()) {
        const n = Number(key.slice(5));
        expect(await rowShape(key), key).toEqual(['row', '1', String(n + 1), '1000']);
        expect(await rowText(key), key).toBe(`Item ${n}`);
    }
    await vend();
});

test('TREE-011 a range across rows that are not mounted selects their keys in order (VIRTUALIZER-110, LISTBOX-112)', async () => {
    await vmount({ entries: flat(1000), selectionMode: 'multiple' });
    await clickItem('item-2');
    await press(`${await controlKey()}+Shift+End`);
    expect(await selectedKeys()).toEqual(keyRange(2, 999));
    expect(await vmounted()).not.toContain('item-500');
    expect(await active()).toBe('item-999');
    await vend();
});

test('TREE-011 End reveals the last row, which is not mounted, and focuses it with its place in the whole set (VIRTUALIZER-110)', async () => {
    await vmount({ entries: flat(1000) });
    await focusItem('item-0');
    await press('End');
    expect(await active()).toBe('item-999');
    expect(await rowShape('item-999')).toEqual(['row', '1', '1000', '1000']);
    expect(await vmounted()).toContain('item-999');
    await vend();
});

test('TREE-011 PageDown moves by layout extents to a row that is not mounted, and the focused row stays mounted (VIRTUALIZER-110, PageDown)', async () => {
    await vmount({ entries: flat(1000) });
    await focusItem('item-0');
    await vscroll(24000);
    // Row 0 is retained because it holds focus. Rows 1 to 4 are not mounted, and the target is found from their layout rectangles.
    expect(await vmounted()).toContain('item-0');
    expect(await vmounted()).not.toContain('item-4');
    expect(await active()).toBe('item-0');
    await press('PageDown');
    expect(await active()).toBe('item-4');
    expect(await scrollTop()).toBe(192);
    await vend();
});

test('TREE-011 PageUp and PageDown from a mounted row go one viewport of layout extent each way (VIRTUALIZER-110)', async () => {
    await vmount({ entries: flat(1000) });
    await vscroll(9600);
    await focusItem('item-200');
    await press('PageUp');
    expect(await active()).toBe('item-196');
    expect(await scrollTop()).toBe(9408);
    await press('PageDown');
    expect(await active()).toBe('item-200');
    expect(await scrollTop()).toBe(9448);
    await vend();
});

test('TREE-011 ArrowDown reveals each next row in turn, across rows that are not mounted (VIRTUALIZER-111, arrows)', async () => {
    await vmount({ entries: flat(1000) });
    await focusItem('item-0');
    for (let i = 0; i < 7; i++) await press('ArrowDown');
    expect(await active()).toBe('item-7');
    expect(await rowShape('item-7')).toEqual(['row', '1', '8', '1000']);
    // Each move that leaves the viewport scrolls the nearest edge into view, so the last one puts row 7's bottom edge at the viewport's bottom.
    expect(await scrollTop()).toBe(184);
    await vend();
});

test('TREE-011 the focused row stays mounted and focused while the window scrolls it out, and navigation moves on from it (VIRTUALIZER-111, retained focus)', async () => {
    await vmount({ entries: flat(1000) });
    await focusItem('item-2');
    await vscroll(9600);
    expect(await vmounted()).toContain('item-2');
    expect(await vmounted()).toContain('item-200');
    expect(await active()).toBe('item-2');
    expect(await ev(() => document.querySelector('#fixture [data-ui-key="item-2"]').getAttribute('tabindex'))).toBe('0');
    await press('ArrowDown');
    expect(await active()).toBe('item-3');
    expect(await scrollTop()).toBe(144);
    await vend();
});

test('TREE-011 expanding a branch mounts its children at the next level, and collapsing removes them (decision 37)', async () => {
    const entries = [
        { key: 'a', textValue: 'Alpha', parentKey: null, hasChildren: true },
        { key: 'a1', textValue: 'Alpha one', parentKey: 'a' },
        { key: 'a2', textValue: 'Alpha two', parentKey: 'a' },
        { key: 'b', textValue: 'Beta', parentKey: null },
    ];
    await vmount({ entries });
    expect(await vmounted()).toEqual(['a', 'b']);
    await focusItem('a');
    await press('ArrowRight');
    expect(await vmounted()).toEqual(['a', 'a1', 'a2', 'b']);
    expect(await rowShape('a1')).toEqual(['row', '2', '1', '2']);
    expect(await ev(() => document.querySelector('#fixture [data-ui-key="a"]').getAttribute('aria-expanded'))).toBe('true');
    await press('ArrowLeft');
    expect(await vmounted()).toEqual(['a', 'b']);
    await vend();
});

test('TREE-011 a repeated virtualised mount in one page returns to the resource baseline, in alternating sizes (VIRTUALIZER-016)', async () => {
    const small = { entries: flat(3), viewportHeight: 200 };
    const large = { entries: flat(30), viewportHeight: 120 };
    for (const config of [small, large, small, large]) {
        await vmount(config);
        expect(await vmounted()).toContain('item-0');
        await vend();
    }
});

test('TREE-011 a model replacement made while a measurement frame is pending keeps the focused row and its place in the set (VIRTUALIZER-010)', async () => {
    await vmount({ entries: flat(1000), estimatedRowSize: 30 });
    await focusItem('item-3');
    // The estimate differs from the rendered height, so a measurement frame is pending until the controlled clock runs it.
    expect(await pendingFrames()).toBeGreaterThan(0);
    await suite.page.evaluate(() => {
        const inserted = [{ key: 'new-0', textValue: 'New 0', parentKey: null }, { key: 'new-1', textValue: 'New 1', parentKey: null }];
        window.__vt.setEntries([...inserted, ...window.__vt.entries]);
    });
    await suite.advance(100);
    expect(await active()).toBe('item-3');
    expect(await rowShape('item-3')).toEqual(['row', '1', '6', '1002']);
    await vend();
});

test('TREE-011 a layout replacement made while a measurement frame is pending keeps the rows and their places (VIRTUALIZER-010)', async () => {
    await vmount({ entries: flat(1000), estimatedRowSize: 30 });
    await focusItem('item-3');
    expect(await pendingFrames()).toBeGreaterThan(0);
    await suite.page.evaluate(() => window.__vt.setLayout(60));
    await suite.advance(100);
    expect(await active()).toBe('item-3');
    expect(await rowShape('item-3')).toEqual(['row', '1', '4', '1000']);
    expect(await vmounted()).toContain('item-3');
    await vend();
});

test('TREE-011 rows appended to the model keep a selection made before them (VIRTUALIZER-110, loading more)', async () => {
    await vmount({ entries: flat(20), selectionMode: 'multiple' });
    await clickItem('item-1');
    await suite.page.evaluate(() => window.__vt.setEntries([...window.__vt.entries, ...Array.from({ length: 10 }, (_, i) => ({ key: `more-${i}`, textValue: `More ${i}`, parentKey: null }))]));
    expect(await selectedKeys()).toEqual(['item-1']);
    expect(await ev(() => document.querySelector('#fixture [data-ui-key="item-1"]').getAttribute('aria-selected'))).toBe('true');
    expect(await rowShape('item-1')).toEqual(['row', '1', '2', '30']);
    await vend();
});

// ---------------------------------------------------------------------------
// TREE-002 page keys in a tree that does not scroll (decision 14)
// ---------------------------------------------------------------------------
test('TREE-002 PageDown and PageUp go to the last and first visible rows of a tree that does not scroll (decision 14)', async () => {
    await mount(tree(''), { options: DND_OPTIONS });
    await focusItem('readme');
    await press('PageDown');
    expect(await active()).toBe('notes');
    await press('PageUp');
    expect(await active()).toBe('docs');
});

// ---------------------------------------------------------------------------
// TREE-005 per-branch load-more parts (decision 32, ruling D-32a)
// ---------------------------------------------------------------------------
const TWO_LAZY = '<ui-tree aria-label="Lazy"><div data-ui-part="item" data-ui-key="remote-a" data-ui-has-children>A</div><div data-ui-part="group" data-ui-owner="remote-a"><div data-ui-part="load-more"><div data-ui-part="cell">Loading more</div></div></div><div data-ui-part="item" data-ui-key="remote-b" data-ui-has-children>B</div><div data-ui-part="group" data-ui-owner="remote-b"><div data-ui-part="load-more"><div data-ui-part="cell">Loading more</div></div></div></ui-tree>';
/** The owner of the load-more part that each `ui-load-more` event came from, in the order they arrived. */
const loadMoreOwners = () => ev(() => window.__kit.box().__log.filter((entry) => entry.type === 'ui-load-more').map((entry) => entry.event.target.parentElement.closest('[data-ui-owner]').getAttribute('data-ui-owner')));

test('TREE-005 each branch has its own load-more part, and each part requests its page with its branch as the origin', async () => {
    await mount(TWO_LAZY, { options: { defaultExpandedKeys: ['remote-a', 'remote-b'] } });
    await expect.poll(() => loadMoreCount()).toBe(2);
    expect((await loadMoreOwners()).sort()).toEqual(['remote-a', 'remote-b']);
});

test('TREE-005 a load-more part in a collapsed branch waits until its branch is expanded', async () => {
    await mount(TWO_LAZY, { options: { defaultExpandedKeys: ['remote-a'] } });
    await expect.poll(() => loadMoreCount()).toBe(1);
    expect(await loadMoreOwners()).toEqual(['remote-a']);
    await focusItem('remote-b');
    await press('ArrowRight');
    await expect.poll(() => loadMoreCount()).toBe(2);
    expect(await loadMoreOwners()).toEqual(['remote-a', 'remote-b']);
});

// ---------------------------------------------------------------------------
// TREE-009 drag messages go to the status part, and no live region is created (decision 35)
// ---------------------------------------------------------------------------
test('TREE-009 a keyboard drag announces through the host status part, and the tree creates no live region of its own', async () => {
    await mount(`<ui-tree aria-label="Files">${INNER({})}<div data-ui-part="status"></div></ui-tree>`, {
        options: DND_OPTIONS,
        code: "tree.options = { ...tree.options, dragAndDrop: { getItems: (keys) => [...keys].map((k) => ({ 'text/plain': k })), routes: ['reorder'] } };",
    });
    await focusItem('notes');
    await press('Enter');
    expect(await ev(() => document.querySelector('#fixture [data-ui-part="status"]').textContent)).toBe(
        'Started dragging. Press Tab to navigate to a drop target, then press Enter to drop, or press Escape to cancel.',
    );
    expect(await ev(() => [...document.querySelectorAll('[aria-live]')].map((el) => el.getAttribute('data-ui-part')))).toEqual(['status']);
    await press('Escape');
});

// ---------------------------------------------------------------------------
// TREE-101 Additions for the navigation tree (contract decisions 38 and 39)
// ---------------------------------------------------------------------------
// Decision 39: setStop moves the roving stop without focusing the row and without emitting an event.
test('TREE-101 (a) setStop moves the tab stop, keeps focus where it was, and refuses a hidden or missing key', async () => {
    await mount(tree());
    await ev(() => document.activeElement?.blur());
    const events = () => ev(() => window.__kit.log(0).length);
    const before = await events();
    expect(await ev(() => window.__kit.box().setStop('notes'))).toBe(true);
    expect(await tabStops()).toEqual(['notes']);
    expect(await ev(() => document.activeElement?.localName ?? null)).toBe('body');
    expect(await events()).toBe(before);
    expect(await ev(() => window.__kit.box().setStop('missing'))).toBe(false);
    // `readme` is in a group whose owner is collapsed, so it has no rendered row and is not focusable.
    expect(await ev(() => window.__kit.box().setStop('readme'))).toBe(false);
    expect(await tabStops()).toEqual(['notes']);
});

// Decision 38: a row with `data-ui-arrow-navigation` keeps Up and Down (and Right and Left on the row) in tab mode when its child has focus.
test('TREE-102 (a) a row with arrow navigation moves between rows from its child in tab mode', async () => {
    await mount(tree('keyboard-navigation-behavior="tab"', { docs: ' data-ui-arrow-navigation', docsInner: BUTTON('Open') }), {
        options: { defaultExpandedKeys: ['docs'] },
    });
    await page().locator('#fixture [data-ui-key="docs"] button').focus();
    await press('ArrowDown');
    expect(await active()).toBe('readme');
    await press('ArrowUp');
    expect(await active()).toBe('docs');
});

test('TREE-102 (b) Right and Left from a child of a row with arrow navigation expand and collapse it', async () => {
    await mount(tree('keyboard-navigation-behavior="tab"', { docs: ' data-ui-arrow-navigation', docsInner: BUTTON('Open') }));
    await page().locator('#fixture [data-ui-key="docs"] button').focus();
    await press('ArrowRight');
    expect(await expansionRequests()).toEqual([{ value: ['docs'], key: 'docs', reason: 'keyboard' }]);
    expect(await attr('docs', 'aria-expanded')).toBe('true');
    await press('ArrowLeft');
    expect(await expansionRequests()).toEqual([
        { value: ['docs'], key: 'docs', reason: 'keyboard' },
        { value: [], key: 'docs', reason: 'keyboard' },
    ]);
    expect(await attr('docs', 'aria-expanded')).toBe('false');
});
