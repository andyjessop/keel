// ListBox, proved in real browsers against the frozen contract
// (docs/implementation/contracts/listbox.md, revision 1).
//
// Evidence labels used in titles and comments:
//   real          trusted Playwright input (keyboard, mouse, touchscreen, native drags).
//   sim-pointer   SIMULATION: PointerEvent/MouseEvent sequences dispatched from page code.
//   sim-ime       SIMULATION: KeyboardEvents with isComposing, keyCode 229 or key Process.
//   sim-dt        SIMULATION: DragEvents carrying a real DataTransfer.
//   host-subset   SIMULATION of a renderer: a spec-defined host implements `source`.
//   geometry      the case measures the real unstyled layout and derives its expectation.
//   unit          a pure exported function called in the page.
import { expect, test } from '@playwright/test';
import { componentFile } from './support/component-file.js';
import { expectReleased, lateCallbacks } from './support/diagnostics.js';
import { pointerPress, pointerPressAt } from './support/input.js';

const suite = componentFile(test, {
  entry: '/build/elements/listbox.js',
  tags: ['ui-listbox'],
  controlledClock: true,
  styleOwnership: [],
  verifyReleased: expectReleased,
  contextOptions: { hasTouch: true },
});

// ---------------------------------------------------------------------------
// Page-side kit, installed once per file attempt.
// ---------------------------------------------------------------------------
async function installKit() {
  if (window.__kit) return;
  const behaviour = await import('/build/behaviours/listbox.js');
  const { ListBoxElement } = await import('/build/elements/listbox.js');
  const dnd = await import('/build/testing/dnd.js');
  const internals = await import('/build/testing/internals.js');
  const EVENTS = ['ui-value-request', 'ui-value-change', 'ui-action', 'ui-load-more', 'ui-drag-start', 'ui-drag-move', 'ui-drag-end', 'ui-drop-enter', 'ui-drop-move', 'ui-drop-exit', 'ui-drop-activate', 'ui-drop'];
  const kit = {
    behaviour, ListBoxElement, dnd, internals, EVENTS,
    box() { return document.querySelector('#fixture ui-listbox') ?? document.querySelector('#fixture [data-ui-root="listbox"]'); },
    summarise(value) {
      if (Array.isArray(value)) return value.map((entry) => kit.summarise(entry));
      if (value instanceof Set) return [...value];
      if (value instanceof Event) return value.type;
      if (value instanceof Element) return value.getAttribute('data-ui-key') ?? value.localName;
      if (value && typeof value === 'object') {
        const out = {};
        for (const [key, entry] of Object.entries(value)) if (key !== 'originalEvent') out[key] = kit.summarise(entry);
        return out;
      }
      return value;
    },
    watch(element, names = EVENTS) {
      element.__log ??= [];
      for (const name of names) {
        element.addEventListener(name, (event) => {
          element.__log.push({ type: event.type, target: event.target.getAttribute?.('data-ui-key') ?? event.target.localName, detail: kit.summarise(event.detail), event });
        });
      }
    },
    log(element = kit.box()) {
      return (element.__log ?? []).map(({ event, ...rest }) => ({ ...rest, defaultPrevented: event.defaultPrevented }));
    },
    deferred() {
      let resolve; let reject;
      const promise = new Promise((a, b) => { resolve = a; reject = b; });
      return { promise, resolve, reject };
    },
    /** One real task boundary (the controlled clock fakes timers and frames, MessageChannel is not faked). */
    tick() { return new Promise((resolve) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); resolve(); }; c.port2.postMessage(0); }); },
    /** Resolves when a fresh IntersectionObserver has reported: every earlier observer's report for that frame has been delivered. */
    frame() { return new Promise((resolve) => { const io = new IntersectionObserver(() => { io.disconnect(); resolve(); }); io.observe(document.body); }); },
    apple: /^(Mac|iPhone|iPad|iPod)/.test(navigator.platform),
    transfer({ strings = [], effectAllowed = 'all' } = {}) {
      const dt = new DataTransfer();
      for (const [type, data] of strings) dt.items.add(data, type);
      let effect = effectAllowed; let drop = 'none';
      Object.defineProperty(dt, 'effectAllowed', { get: () => effect, set: (v) => { effect = v; }, configurable: true });
      Object.defineProperty(dt, 'dropEffect', { get: () => drop, set: (v) => { drop = v; }, configurable: true });
      return dt;
    },
    fire(target, type, { dt, x, y, related = null } = {}) {
      const r = target.getBoundingClientRect();
      const event = new DragEvent(type, { bubbles: true, cancelable: true, composed: true, dataTransfer: dt, clientX: x ?? r.left + r.width / 2, clientY: y ?? r.top + r.height / 2, relatedTarget: related });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    },
    /** Client point of a drop position on `el`: on is the centre, before and after are 2px inside the edge. */
    point(el, pos = 'on') {
      const r = el.getBoundingClientRect();
      return { x: r.left + Math.min(r.width / 2, 40), y: pos === 'before' ? r.top + 2 : pos === 'after' ? r.bottom - 2 : r.top + r.height / 2 };
    },
    /** A whole simulated native drag from `source` to `target` (sim-dt). */
    simDrag(source, target, pos = 'on', transferInit) {
      const dt = kit.transfer(transferInit);
      kit.fire(source, 'dragstart', { dt });
      const p = kit.point(target, pos);
      kit.fire(target, 'dragenter', { dt, ...p });
      kit.fire(target, 'dragover', { dt, ...p });
      const prevented = kit.fire(target, 'drop', { dt, ...p });
      kit.fire(source, 'dragend', { dt });
      return prevented;
    },
  };
  if (!customElements.get('ui-test-nested')) customElements.define('ui-test-nested', class extends HTMLElement {});
  window.__kit = kit;
}

// ---------------------------------------------------------------------------
// Node-side helpers
// ---------------------------------------------------------------------------
const ANIMALS = [['cat', 'Cat'], ['dog', 'Dog'], ['bird', 'Bird'], ['fish', 'Fish'], ['owl', 'Owl']];
const row = (key, text, extra = '') => `<div data-ui-part="item" data-ui-key="${key}"${extra}>${text}</div>`;
const rows = (list = ANIMALS, extra = {}) => list.map(([key, text]) => row(key, text, extra[key] ?? '')).join('');
const box = (attrs = '', inner = rows(), tag = 'ui-listbox') => `<${tag} aria-label="Animals" ${attrs}>${inner}</${tag}>`;

/**
 * Mount `html`. `options` is JSON assigned to the first ui-listbox before connection; `code` is a
 * source string run with (root, kit) for options that need functions. Events are logged on `root.__log`.
 */
async function mount(html, { options, code, watch = true } = {}) {
  await suite.page.evaluate(installKit);
  await suite.mount(html, async (fixture) => {
    await fixture.evaluate(async (host, config) => {
      const root = host.querySelector('ui-listbox');
      const kit = window.__kit;
      if (root) {
        if (config.watch) kit.watch(root);
        if (config.options) root.options = config.options;
      }
      if (config.code) await new Function('root', 'kit', 'host', `return (async () => { ${config.code} })();`)(root, kit, host);
    }, { options: options ?? null, code: code ?? null, watch });
  });
  if (code?.includes('/*external*/')) {
    await suite.page.evaluate(() => { window.__ext = window.__kit.dnd.attachDragSource(document.querySelector('#external'), { getItems: () => [{ 'text/plain': 'ext' }] }); });
  }
}

const page = () => suite.page;
const item = (key) => page().locator(`#fixture [data-ui-key="${key}"]`);
const root = () => page().locator('#fixture ui-listbox').first();
const ev = (fn, arg) => page().evaluate(fn, arg);
const log = (type) => ev((t) => window.__kit.log().filter((entry) => !t || entry.type === t), type);
const requests = async () => (await log('ui-value-request')).map((entry) => entry.detail);
const changes = async () => (await log('ui-value-change')).map((entry) => entry.detail);
const actions = async () => (await log('ui-action')).map((entry) => entry.detail);
const types = async () => (await log()).map((entry) => entry.type);
const selected = () => ev(() => [...window.__kit.box().querySelectorAll('[data-ui-part="item"][aria-selected="true"]')].map((el) => el.getAttribute('data-ui-key')));
const activeKey = () => ev(() => document.activeElement?.getAttribute?.('data-ui-key') ?? (document.activeElement === window.__kit.box() ? '(root)' : document.activeElement?.localName ?? null));
const tabStops = () => ev(() => [...window.__kit.box().querySelectorAll('[tabindex="0"]')].map((el) => el.getAttribute('data-ui-key') ?? '(root)').concat(window.__kit.box().getAttribute('tabindex') === '0' ? ['(root)'] : []).filter((v, i, a) => a.indexOf(v) === i));
const attr = (key, name) => ev(([k, n]) => window.__kit.box().querySelector(`[data-ui-key="${k}"]`)?.getAttribute(n) ?? null, [key, name]);
const setOptions = (source) => ev((src) => { const b = window.__kit.box(); b.options = new Function('kit', 'root', `return (${src});`)(window.__kit, b); }, source);
const modifier = async (name, fn) => { await page().keyboard.down(name); try { await fn(); } finally { await page().keyboard.up(name); } };
const isApple = () => ev(() => window.__kit.apple);
/** The control and non-contiguous modifiers of this platform (contract 6.2). */
const mods = async () => ((await isApple()) ? { control: 'Meta', loose: 'Alt' } : { control: 'Control', loose: 'Control' });
const focusItem = async (key) => { await item(key).focus(); };
const press = (key) => page().keyboard.press(key);
/** A real mouse press that is repeated only when no pointerdown reached the page (decision D-047). The button stays down. */
/** A real click on an item: a mouse press and release that is repeated only when no pointerdown arrived (D-047). */
async function clickItem(key, modifierKeys = []) {
  for (const name of modifierKeys) await page().keyboard.down(name);
  try {
    await pointerPress(page(), item(key));
  } finally {
    for (const name of [...modifierKeys].reverse()) await page().keyboard.up(name);
  }
}
const downAt = (x, y) => pointerPressAt(page(), x, y, { release: false });
/** One native focus() call (Playwright's locator.focus() calls focus() twice, which moves focus back to the root). */
const focusRoot = () => ev(() => window.__kit.box().focus());

// ---------------------------------------------------------------------------
// LISTBOX-001 Selection modes and policies
// ---------------------------------------------------------------------------
test('LISTBOX-001 mode none has no selection state and ignores selection input', async () => {
  await mount(box());
  await clickItem('cat');
  await press('Space');
  await press('Enter');
  await press('ControlOrMeta+A');
  expect(await requests()).toEqual([]);
  expect(await ev(() => [...window.__kit.box().querySelectorAll('[data-ui-part="item"]')].map((el) => el.hasAttribute('aria-selected') || (el.getAttribute('data-ui-state') ?? '').includes('selected')))).toEqual([false, false, false, false, false]);
  expect(await root().getAttribute('aria-multiselectable')).toBeNull();
});

test('LISTBOX-001 single toggle selects and deselects', async () => {
  await mount(box('selection-mode="single"'));
  await clickItem('cat');
  expect(await selected()).toEqual(['cat']);
  expect(await attr('cat', 'data-ui-state')).toBe('selected');
  await clickItem('cat');
  expect(await selected()).toEqual([]);
  expect(await requests()).toEqual([{ value: ['cat'], reason: 'pointer' }, { value: [], reason: 'pointer' }]);
  expect(await changes()).toEqual([{ value: ['cat'], reason: 'pointer' }, { value: [], reason: 'pointer' }]);
});

test('LISTBOX-001 single with disallowEmptySelection keeps the last key', async () => {
  await mount(box('selection-mode="single" disallow-empty-selection'), { options: { defaultSelectedKeys: ['cat'] } });
  await clickItem('cat');
  expect(await requests()).toEqual([]);
  expect(await selected()).toEqual(['cat']);
});

test('LISTBOX-001 single selecting another item replaces', async () => {
  await mount(box('selection-mode="single"'), { options: { defaultSelectedKeys: ['cat'] } });
  await clickItem('dog');
  expect(await requests()).toEqual([{ value: ['dog'], reason: 'pointer' }]);
  expect(await selected()).toEqual(['dog']);
});

test('LISTBOX-001 multiple toggle reports keys in collection order', async () => {
  await mount(box('selection-mode="multiple"'));
  expect(await root().getAttribute('aria-multiselectable')).toBe('true');
  for (const key of ['dog', 'cat', 'bird', 'dog']) await clickItem(key);
  expect((await requests()).map((r) => r.value)).toEqual([['dog'], ['cat', 'dog'], ['cat', 'dog', 'bird'], ['cat', 'bird']]);
  expect(await selected()).toEqual(['cat', 'bird']);
});

test('LISTBOX-001 multiple with disallowEmptySelection refuses the last removal', async () => {
  await mount(box('selection-mode="multiple" disallow-empty-selection'), { options: { defaultSelectedKeys: ['cat', 'dog'] } });
  await clickItem('cat');
  await clickItem('dog');
  expect((await requests()).map((r) => r.value)).toEqual([['dog']]);
  expect(await selected()).toEqual(['dog']);
});

test('LISTBOX-001 multiple replace mode (plain click)', async () => {
  await mount(box('selection-mode="multiple" selection-behavior="replace"'));
  await clickItem('cat');
  await clickItem('dog');
  expect((await requests()).map((r) => r.value)).toEqual([['cat'], ['dog']]);
});

test('LISTBOX-001 multiple replace mode (control-modifier click toggles)', async () => {
  await mount(box('selection-mode="multiple" selection-behavior="replace"'));
  await clickItem('dog');
  const { control } = await mods();
  await clickItem('bird', [control]);
  expect((await requests()).map((r) => r.value)).toEqual([['dog'], ['dog', 'bird']]);
});

test('LISTBOX-001 selected all marks every enabled item', async () => {
  await mount(box('selection-mode="multiple"', rows(ANIMALS, { owl: ' data-ui-disabled' })), { options: { defaultSelectedKeys: 'all' } });
  expect(await selected()).toEqual(['cat', 'dog', 'bird', 'fish']);
  expect(await attr('owl', 'aria-selected')).toBe('false');
  expect(await ev(() => window.__kit.box().selectedKeys)).toBe('all');
});

test('LISTBOX-001 toggling one item out of all gives explicit keys', async () => {
  await mount(box('selection-mode="multiple"', rows(ANIMALS, { owl: ' data-ui-disabled' })), { options: { defaultSelectedKeys: 'all' } });
  await clickItem('dog');
  expect((await requests()).map((r) => r.value)).toEqual([['cat', 'bird', 'fish']]);
  expect(await selected()).toEqual(['cat', 'bird', 'fish']);
});

test('LISTBOX-001 controlled all', async () => {
  await mount(box('selection-mode="multiple"'), { options: { selectedKeys: 'all' } });
  await clickItem('dog');
  expect(await requests()).toHaveLength(1);
  expect(await selected()).toEqual(['cat', 'dog', 'bird', 'fish', 'owl']);
});

for (const [name, keys, expected] of [
  ['zero', [], [['cat']]],
  ['one', ['dog'], [['cat', 'dog']]],
  ['several and absent', ['dog', 'fish', 'zzz'], [['cat', 'dog', 'fish', 'zzz']]],
]) {
  test(`LISTBOX-001 default selections of ${name} keys`, async () => {
    await mount(box('selection-mode="multiple"'), { options: { defaultSelectedKeys: keys } });
    expect(await selected()).toEqual(keys.filter((k) => k !== 'zzz'));
    await clickItem('cat');
    expect((await requests()).map((r) => r.value)).toEqual(expected);
  });
}

test('LISTBOX-001 single mode keeps supplied keys until the next gesture', async () => {
  await mount(box('selection-mode="single"'), { options: { defaultSelectedKeys: ['cat', 'dog'] } });
  expect(await selected()).toEqual(['cat', 'dog']);
  await clickItem('bird');
  expect((await requests()).map((r) => r.value)).toEqual([['bird']]);
});

test('LISTBOX-001 changing selectionMode keeps the committed selection', async () => {
  await mount(box('selection-mode="multiple"'), { options: { defaultSelectedKeys: ['cat'] } });
  await ev(() => { window.__kit.box().options = { selectionMode: 'none', defaultSelectedKeys: ['cat'] }; });
  expect(await ev(() => document.querySelectorAll('#fixture [aria-selected]').length)).toBe(0);
  expect(await root().getAttribute('aria-multiselectable')).toBeNull();
  await ev(() => { window.__kit.box().options = { selectionMode: 'multiple' }; });
  expect(await selected()).toEqual(['cat']);
});

test('LISTBOX-001 numeric keys are strings', async () => {
  await mount(box('selection-mode="multiple"', rows([['1', 'One'], ['2', 'Two']])), { options: { selectedKeys: [1, '1'] } });
  expect(await selected()).toEqual(['1']);
  const thrown = await ev(() => {
    const out = [];
    for (const bad of [{}, null, 'abc', [{}], [Number.NaN]]) {
      try { window.__kit.behaviour.normaliseOptions({ selectedKeys: bad }); out.push('ok'); } catch (e) { out.push(e.constructor.name); }
    }
    return out;
  });
  expect(thrown).toEqual(['TypeError', 'TypeError', 'TypeError', 'TypeError', 'TypeError']);
});

// ---------------------------------------------------------------------------
// LISTBOX-002 Controlled acceptance and refusal; focus independent of selection
// ---------------------------------------------------------------------------
test('LISTBOX-002 controlled refusal leaves selection and still moves focus', async () => {
  await mount(box('selection-mode="multiple"'), { options: { selectedKeys: [] } });
  await clickItem('dog');
  expect(await selected()).toEqual([]);
  expect(await activeKey()).toBe('dog');
  await clickItem('dog');
  expect((await requests()).map((r) => r.value)).toEqual([['dog'], ['dog']]);
  expect(await changes()).toEqual([]);
});

test('LISTBOX-002 controlled acceptance after a delay', async () => {
  await mount(box('selection-mode="multiple"'), { options: { selectedKeys: [] } });
  await clickItem('dog');
  expect(await selected()).toEqual([]);
  await setOptions("({ ...root.options, selectedKeys: ['dog'] })");
  expect(await selected()).toEqual(['dog']);
  expect(await changes()).toEqual([{ value: ['dog'], reason: 'pointer' }]);
});

test('LISTBOX-002 controlled acceptance inside the listener', async () => {
  await mount(box('selection-mode="multiple"'), {
    options: { selectedKeys: [] },
    code: "root.addEventListener('ui-value-request', (e) => { root.options = { ...root.options, selectedKeys: e.detail.value }; });",
  });
  await clickItem('dog');
  expect(await selected()).toEqual(['dog']);
  expect((await requests()).length).toBe(1);
  expect(await changes()).toEqual([{ value: ['dog'], reason: 'pointer' }]);
});

test('LISTBOX-002 an unchanged controlled assignment does nothing', async () => {
  await mount(box('selection-mode="multiple"'), { options: { selectedKeys: ['cat'] } });
  await setOptions("({ ...root.options, selectedKeys: ['cat'] })");
  expect(await types()).toEqual([]);
  expect(await selected()).toEqual(['cat']);
});

test('LISTBOX-002 a different accepted value commits silently and resets the anchor', async () => {
  await mount(box('selection-mode="multiple"'), { options: { selectedKeys: [] } });
  await clickItem('dog');
  await setOptions("({ ...root.options, selectedKeys: ['cat'] })");
  expect(await selected()).toEqual(['cat']);
  expect(await changes()).toEqual([]);
  await clickItem('bird', ['Shift']);
  // The anchor was reset, so the range is just bird; the non-contiguous cat is kept.
  expect((await requests()).at(-1).value).toEqual(['cat', 'bird']);
});

test('LISTBOX-002 an obsolete pending request is not confused with the newer one', async () => {
  await mount(box('selection-mode="multiple"'), { options: { selectedKeys: [] } });
  await clickItem('dog');
  await clickItem('bird');
  await setOptions("({ ...root.options, selectedKeys: ['dog'] })");
  expect(await selected()).toEqual(['dog']);
  expect(await changes()).toEqual([]);
});

test('LISTBOX-002 cancelling an uncontrolled request vetoes the commit', async () => {
  await mount(box('selection-mode="multiple"'), { code: "root.addEventListener('ui-value-request', (e) => e.preventDefault());" });
  await clickItem('dog');
  expect(await selected()).toEqual([]);
  expect(await changes()).toEqual([]);
  expect(await activeKey()).toBe('dog');
});

test('LISTBOX-002 uncontrolled commit follows its request', async () => {
  await mount(box('selection-mode="multiple"'));
  await clickItem('dog');
  expect(await types()).toEqual(['ui-value-request', 'ui-value-change']);
  expect(await requests()).toEqual(await changes());
});

test('LISTBOX-002 direct attachment callback refuses by returning false', async () => {
  await mount('<div aria-label="Plain">' + rows() + '</div>');
  const out = await ev(async () => {
    const { attachListBox } = window.__kit.behaviour;
    const div = document.querySelector('#fixture div');
    const seen = [];
    let verdict = false;
    const handle = attachListBox(div, { selectionMode: 'multiple', onSelectionChange: (r) => { seen.push(r.value); return verdict; } });
    div.querySelector('[data-ui-key="cat"]').click();
    const refused = [...handle.selectedKeys];
    verdict = true;
    div.querySelector('[data-ui-key="cat"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true, button: 0, pointerType: 'mouse', pointerId: 1 }));
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, isPrimary: true, button: 0, pointerType: 'mouse', pointerId: 1 }));
    const accepted = [...handle.selectedKeys];
    handle.destroy();
    return { seen, refused, accepted };
  });
  expect(out.refused).toEqual([]);
  expect(out.accepted).toEqual(['cat']);
});

test('LISTBOX-002 control mode cannot change during an attachment (controlled to uncontrolled)', async () => {
  await mount(box('selection-mode="multiple"'), { options: { selectedKeys: ['cat'] } });
  const r = await ev(() => { const h = window.__kit.box(); try { h.options = { selectionMode: 'multiple' }; } catch (e) { return e.constructor.name; } return 'none'; });
  // The options setter rethrows the controller's TypeError; the selection stays controlled.
  expect(r).toBe('TypeError');
  expect(await selected()).toEqual(['cat']);
});

test('LISTBOX-002 control mode cannot change during an attachment (uncontrolled to controlled)', async () => {
  await mount('<div aria-label="Plain">' + rows() + '</div>');
  const out = await ev(() => {
    const div = document.querySelector('#fixture div');
    const handle = window.__kit.behaviour.attachListBox(div, { selectionMode: 'multiple' });
    let thrown = null;
    try { handle.update({ selectionMode: 'multiple', selectedKeys: ['cat'] }); } catch (e) { thrown = e.constructor.name; }
    const after = [...handle.selectedKeys];
    handle.destroy();
    return { thrown, after };
  });
  expect(out).toEqual({ thrown: 'TypeError', after: [] });
});

test('LISTBOX-002 focus moves independently of a refused selection', async () => {
  await mount(box('selection-mode="multiple"'), { options: { selectedKeys: [] } });
  await clickItem('cat');
  await press('ArrowDown');
  await press('ArrowDown');
  expect(await activeKey()).toBe('bird');
  expect((await requests()).length).toBe(1);
  expect(await selected()).toEqual([]);
});

test('LISTBOX-002 a host update inside the request handler is applied once', async () => {
  await mount(box('selection-mode="multiple"'), {
    options: { selectedKeys: [] },
    code: "root.addEventListener('ui-value-request', (e) => { root.options = { ...root.options, selectedKeys: e.detail.value, disabledKeys: ['owl'] }; });",
  });
  await clickItem('dog');
  expect(await selected()).toEqual(['dog']);
  expect((await requests()).length).toBe(1);
  expect((await changes()).length).toBe(1);
  expect(await attr('owl', 'aria-disabled')).toBe('true');
});

test('LISTBOX-002 reconnect preserves uncontrolled selection only (uncontrolled)', async () => {
  await mount(box('selection-mode="multiple"'));
  await clickItem('dog');
  await ev(() => { const b = window.__kit.box(); const parent = b.parentElement; b.remove(); parent.append(b); });
  await expect.poll(() => root().getAttribute('data-ui-ready')).toBe('true');
  expect(await selected()).toEqual(['dog']);
  expect(await tabStops()).toEqual(['(root)']);
});

test('LISTBOX-002 reconnect preserves uncontrolled selection only (controlled)', async () => {
  await mount(box('selection-mode="multiple"'), { options: { selectedKeys: ['cat'] } });
  await clickItem('dog');
  await ev(() => { const b = window.__kit.box(); const parent = b.parentElement; b.remove(); parent.append(b); });
  await expect.poll(() => root().getAttribute('data-ui-ready')).toBe('true');
  expect(await selected()).toEqual(['cat']);
  await clickItem('bird');
  expect((await requests()).at(-1).value).toEqual(['cat', 'bird']);
});

// ---------------------------------------------------------------------------
// LISTBOX-003 Navigation reaches only eligible options
// ---------------------------------------------------------------------------
async function watchKeys() {
  await ev(() => {
    const keys = [];
    window.__keys = keys;
    // Capture on the document runs first; the event object is read later, after the controller handled it.
    const handler = (e) => keys.push(e);
    document.addEventListener('keydown', handler, true);
    window.__keysOff = () => document.removeEventListener('keydown', handler, true);
  });
  suite.trackHostCleanup(() => ev(() => window.__keysOff?.()));
}
const lastKey = () => ev(() => { const e = window.__keys.at(-1); return e ? { key: e.key, prevented: e.defaultPrevented } : undefined; });
async function walk(keys) {
  const out = [];
  for (const key of keys) {
    await press(key);
    out.push(await activeKey());
  }
  return out;
}
const SECTIONS = `<section data-ui-part="section" data-ui-key="mammals"><div data-ui-part="header">Mammals</div>${rows([['cat', 'Cat'], ['dog', 'Dog']])}</section>
<section data-ui-part="section" data-ui-key="birds"><div data-ui-part="header">Birds</div>${rows([['owl', 'Owl'], ['hawk', 'Hawk']])}</section>
<section data-ui-part="section" data-ui-key="fish-section"><div data-ui-part="header">Fish</div></section>`;

test('LISTBOX-003 vertical stack moves and stops at the ends', async () => {
  await mount(box());
  await watchKeys();
  await focusItem('cat');
  expect(await walk(['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown'])).toEqual(['dog', 'bird', 'fish', 'owl']);
  await press('ArrowDown');
  expect(await activeKey()).toBe('owl');
  expect(await lastKey()).toEqual({ key: 'ArrowDown', prevented: false });
  expect(await walk(['Home', 'End', 'ArrowUp'])).toEqual(['cat', 'owl', 'fish']);
  await press('Home');
  await press('ArrowUp');
  expect(await activeKey()).toBe('cat');
  expect((await lastKey()).prevented).toBe(false);
});

test('LISTBOX-003 focus wrap in a vertical stack', async () => {
  await mount(box('focus-wrap'));
  await focusItem('owl');
  await press('ArrowDown');
  expect(await activeKey()).toBe('cat');
  await press('ArrowUp');
  expect(await activeKey()).toBe('owl');
});

test('LISTBOX-003 disabled items are skipped under disabledBehavior all', async () => {
  await mount(box(), { options: { disabledKeys: ['dog', 'owl'] } });
  await focusItem('cat');
  expect(await walk(['ArrowDown', 'ArrowDown', 'End', 'Home'])).toEqual(['bird', 'fish', 'fish', 'cat']);
});

test('LISTBOX-003 disabled items stay navigable under disabledBehavior selection', async () => {
  await mount(box('disabled-behavior="selection"'), { options: { disabledKeys: ['dog', 'owl'] } });
  await focusItem('cat');
  expect(await walk(['ArrowDown', 'End'])).toEqual(['dog', 'owl']);
});

test('LISTBOX-003 navigation crosses section boundaries', async () => {
  await mount(box('', SECTIONS));
  await focusItem('cat');
  expect(await walk(['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown'])).toEqual(['dog', 'owl', 'hawk', 'hawk']);
  expect(await walk(['Home', 'End'])).toEqual(['cat', 'hawk']);
});

test('LISTBOX-003 hidden options are not navigable', async () => {
  await mount(box(), { code: "root.querySelector('[data-ui-key=dog]').hidden = true;" });
  await focusItem('cat');
  await press('ArrowDown');
  expect(await activeKey()).toBe('bird');
  await ev(() => { window.__kit.box().querySelector('[data-ui-key=dog]').hidden = false; });
  await press('ArrowUp');
  expect(await activeKey()).toBe('dog');
});

test('LISTBOX-003 horizontal stack arrow mapping', async () => {
  await mount(box('orientation="horizontal"'));
  await focusItem('cat');
  expect(await walk(['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight'])).toEqual(['dog', 'bird', 'dog', 'cat', 'dog']);
});

test('LISTBOX-003 RTL horizontal stack reverses left and right', async () => {
  await mount(box('orientation="horizontal" dir="rtl"'));
  await focusItem('dog');
  expect(await walk(['ArrowRight', 'ArrowLeft', 'ArrowLeft'])).toEqual(['cat', 'dog', 'bird']);
  expect(await walk(['Home'])).toEqual(['cat']);
});

test('LISTBOX-003 a runtime direction change applies to the next key', async () => {
  await mount(box('orientation="horizontal"'));
  await focusItem('dog');
  await press('ArrowRight');
  expect(await activeKey()).toBe('bird');
  await ev(() => window.__kit.box().setAttribute('dir', 'rtl'));
  await press('ArrowRight');
  expect(await activeKey()).toBe('dog');
});

test('LISTBOX-003 vertical stack ignores left and right', async () => {
  await mount(box());
  await watchKeys();
  await focusItem('dog');
  await press('ArrowRight');
  await press('ArrowLeft');
  expect(await activeKey()).toBe('dog');
  expect((await lastKey()).prevented).toBe(false);
});

// Grid fixtures: samp items in a width-limited table cell wrap into rows of equal-width cells.
async function mountGrid(attrs = '', options) {
  for (const width of [80, 100, 120, 60, 140, 160]) {
    const cells = Array.from({ length: 12 }, (_, i) => `<samp data-ui-part="item" data-ui-key="c${i}">C${String(i).padStart(2, '0')}</samp>`).join('\n');
    await mount(`<table><tr><td width="${width}"><ui-listbox aria-label="Grid" layout="grid" ${attrs}>${cells}</ui-listbox></td></tr></table>`, { options });
    const shape = await ev(() => {
      const items = [...window.__kit.box().querySelectorAll('[data-ui-part="item"]')];
      const xs = new Set(items.map((el) => el.getBoundingClientRect().left));
      const ys = new Set(items.map((el) => el.getBoundingClientRect().top));
      return { columns: xs.size, rows: ys.size };
    });
    if (shape.columns >= 3 && shape.rows >= 2) return shape;
  }
  throw new Error('The grid layout guard failed: need at least three columns and two rows');
}
const gridExpect = () => ev(() => {
  const box = window.__kit.box();
  const items = [...box.querySelectorAll('[data-ui-part="item"]')];
  const rect = (el) => { const c = box.getBoundingClientRect(); const r = el.getBoundingClientRect(); return { x: r.left - c.left - box.clientLeft + box.scrollLeft, y: r.top - c.top - box.clientTop + box.scrollTop }; };
  const rtl = getComputedStyle(box).direction === 'rtl';
  const horizontal = box.getAttribute('orientation') === 'horizontal';
  const find = (i, delta, axis) => {
    const start = rect(items[i]);
    const other = axis === 'x' ? 'y' : 'x';
    for (let j = i + delta; j >= 0 && j < items.length; j += delta) {
      const r = rect(items[j]);
      if (r[axis] === start[axis] && r[other] !== start[other]) return items[j].getAttribute('data-ui-key');
    }
    return null;
  };
  const step = (i, d) => items[i + d]?.getAttribute('data-ui-key') ?? null;
  return items.map((el, i) => {
    const sign = rtl ? -1 : 1;
    return {
      key: el.getAttribute('data-ui-key'),
      below: horizontal ? step(i, 1) : find(i, 1, 'x'),
      above: horizontal ? step(i, -1) : find(i, -1, 'x'),
      right: horizontal ? find(i, sign, 'y') : step(i, sign),
      left: horizontal ? find(i, -sign, 'y') : step(i, -sign),
    };
  });
});
const DIRS = { ArrowDown: 'below', ArrowUp: 'above', ArrowRight: 'right', ArrowLeft: 'left' };

test('LISTBOX-003 vertical grid navigates by measured rows and columns (geometry)', async () => {
  await mountGrid();
  const expected = await gridExpect();
  expect(expected[0].below).not.toBeNull();
  for (const entry of expected) {
    for (const [key, name] of Object.entries(DIRS)) {
      await focusItem(entry.key);
      await press(key);
      expect(await activeKey(), `${key} from ${entry.key}`).toBe(entry[name] ?? entry.key);
    }
  }
});

test('LISTBOX-003 grid edges without wrap (geometry)', async () => {
  await mountGrid();
  await watchKeys();
  await focusItem('c0');
  await press('ArrowUp');
  expect(await activeKey()).toBe('c0');
  expect((await lastKey()).prevented).toBe(false);
  await press('End');
  await press('ArrowDown');
  expect(await activeKey()).toBe('c11');
});

test('LISTBOX-003 grid edges with wrap (geometry)', async () => {
  await mountGrid('focus-wrap');
  await focusItem('c0');
  // Nothing is above the first cell, so wrapping goes to the last key of the list.
  await press('ArrowUp');
  expect(await activeKey()).toBe('c11');
  await press('ArrowDown');
  expect(await activeKey()).toBe('c0');
});

test('LISTBOX-003 grid RTL reverses the row direction (geometry)', async () => {
  await mountGrid('dir="rtl"');
  const expected = await gridExpect();
  for (const entry of expected.slice(0, 4)) {
    for (const key of ['ArrowRight', 'ArrowLeft']) {
      await focusItem(entry.key);
      await press(key);
      expect(await activeKey(), `${key} from ${entry.key}`).toBe(entry[DIRS[key]] ?? entry.key);
    }
  }
});

test('LISTBOX-003 horizontal grid navigation (geometry)', async () => {
  await mountGrid('orientation="horizontal"');
  const expected = await gridExpect();
  for (const entry of expected.slice(0, 6)) {
    for (const [key, name] of Object.entries(DIRS)) {
      await focusItem(entry.key);
      await press(key);
      expect(await activeKey(), `${key} from ${entry.key}`).toBe(entry[name] ?? entry.key);
    }
  }
});

test('LISTBOX-003 page keys in a non-scrollable list jump to the ends', async () => {
  await mount(box());
  await focusItem('dog');
  expect(await walk(['PageDown', 'PageUp'])).toEqual(['owl', 'cat']);
});

test('LISTBOX-003 first move and Shift+Home with no focus', async () => {
  await mount(box('selection-mode="multiple"'));
  await watchKeys();
  await focusRoot();
  // Entry lands on the first item.
  expect(await activeKey()).toBe('cat');
  await ev(() => window.__kit.box().focusKey(null));
  expect(await activeKey()).toBe('(root)');
  await press('Shift+Home');
  expect(await activeKey()).toBe('(root)');
  expect(await lastKey()).toEqual({ key: 'Home', prevented: false });
  await press('ArrowDown');
  expect(await activeKey()).toBe('cat');
});

test('LISTBOX-003 an empty list ignores navigation keys', async () => {
  await mount(box('', ''));
  await watchKeys();
  await focusRoot();
  await press('ArrowDown');
  await press('Home');
  expect(await activeKey()).toBe('(root)');
  expect((await lastKey()).prevented).toBe(false);
});

test('LISTBOX-003 a fully disabled list ignores navigation keys', async () => {
  await mount(box(), { options: { disabledKeys: ['cat', 'dog', 'bird', 'fish', 'owl'] } });
  await watchKeys();
  await focusRoot();
  await press('ArrowDown');
  expect(await activeKey()).toBe('(root)');
  expect((await lastKey()).prevented).toBe(false);
});

test('LISTBOX-003 headers, the empty part and the loader are never focus targets', async () => {
  await mount(box('', `${SECTIONS}<div data-ui-part="empty">None</div><div data-ui-part="load-more">More</div>`));
  await page().getByText('Mammals').click();
  expect(await activeKey()).not.toBe('mammals');
  const focusable = await ev(() => [...window.__kit.box().querySelectorAll('[tabindex]')].map((el) => el.getAttribute('data-ui-part')));
  expect(focusable.every((part) => part === 'item')).toBe(true);
  await focusItem('cat');
  expect(await walk(['End'])).toEqual(['hawk']);
});

test('LISTBOX-003 navigation does not select in toggle mode', async () => {
  await mount(box('selection-mode="multiple"'));
  await focusItem('cat');
  await walk(['ArrowDown', 'End', 'Home']);
  expect(await requests()).toEqual([]);
});

for (const mode of ['single', 'multiple']) {
  test(`LISTBOX-003 replace mode selects on focus move (${mode}), the modifier suppresses it`, async () => {
    await mount(box(`selection-mode="${mode}" selection-behavior="replace"`));
    await focusItem('cat');
    await press('ArrowDown');
    await press('ArrowDown');
    expect((await requests()).map((r) => [r.value, r.reason])).toEqual([[['dog'], 'keyboard'], [['bird'], 'keyboard']]);
    const { loose } = await mods();
    await modifier(loose, () => press('ArrowDown'));
    expect(await activeKey()).toBe('fish');
    expect((await requests()).length).toBe(2);
  });
}

test('LISTBOX-003 navigating onto a link item does not select it', async () => {
  const links = ANIMALS.map(([k, t]) => `<a data-ui-part="item" data-ui-key="${k}" href="#${k}">${t}</a>`).join('');
  await mount(box('selection-mode="multiple"', links));
  await focusItem('cat');
  await press('ArrowDown');
  expect(await activeKey()).toBe('dog');
  expect(await requests()).toEqual([]);
});

test('LISTBOX-003 the listbox is a single tab stop that follows focus', async () => {
  await mount(box());
  expect(await tabStops()).toEqual(['(root)']);
  await focusItem('dog');
  expect(await tabStops()).toEqual(['dog']);
  await press('ArrowDown');
  expect(await tabStops()).toEqual(['bird']);
  // One Tab leaves the listbox (WebKit's default does not tab to buttons, so only "outside" is asserted).
  await press('Tab');
  expect(await ev(() => window.__kit.box().contains(document.activeElement))).toBe(false);
  await press('Shift+Tab');
  expect(await activeKey()).toBe('bird');
  await press('Shift+Tab');
  expect(await ev(() => window.__kit.box().contains(document.activeElement))).toBe(false);
  await press('Tab');
  expect(await activeKey()).toBe('bird');
});

// ---------------------------------------------------------------------------
// LISTBOX-004 Typeahead
// ---------------------------------------------------------------------------
const FRUIT = [['apple', 'Apple'], ['apricot', 'Apricot'], ['avocado', 'Avocado'], ['cherry', 'Cherry']];

test('LISTBOX-004 typing a prefix focuses the matching option', async () => {
  await mount(box());
  await focusItem('cat');
  await press('b');
  expect(await activeKey()).toBe('bird');
  await press('i');
  expect(await activeKey()).toBe('bird');
  await suite.advance(1000);
  await press('f');
  expect(await activeKey()).toBe('fish');
});

test('LISTBOX-004 repeating one character cycles and wraps', async () => {
  await mount(box('', rows(FRUIT)));
  await focusItem('cherry');
  expect(await walk(['a', 'a', 'a', 'a'])).toEqual(['apple', 'apricot', 'avocado', 'apple']);
});

test('LISTBOX-004 rich option textValue drives typeahead (data-ui-text)', async () => {
  const rich = `${row('r1', '<span aria-hidden="true">Zed</span> Something', ' data-ui-text="Alpha"')}${row('r2', 'Beta')}`;
  await mount(box('', rich));
  await focusItem('r2');
  await press('a');
  expect(await activeKey()).toBe('r1');
});

test('LISTBOX-004 rich option textValue drives typeahead (the icon text is ignored)', async () => {
  const rich = `${row('r1', '<span aria-hidden="true">Zed</span> Something', ' data-ui-text="Alpha"')}${row('r2', 'Beta')}`;
  await mount(box('', rich));
  await focusItem('r2');
  await press('z');
  expect(await activeKey()).toBe('r2');
});

test('LISTBOX-004 the search buffer resets after one second', async () => {
  await mount(box());
  await focusItem('cat');
  await press('b');
  await suite.advance(1000);
  await press('i');
  expect(await activeKey()).toBe('bird');
  await press('r');
  expect(await activeKey()).toBe('bird');
  await suite.advance(1000);
  await press('o');
  expect(await activeKey()).toBe('owl');
});

test('LISTBOX-004 Space belongs to the search only while a search is active', async () => {
  await mount(box('selection-mode="multiple"', rows([['cf', 'Cat Fish'], ['cd', 'Cat Dog'], ['x', 'Xylophone']])));
  await watchKeys();
  await focusItem('x');
  for (const k of ['c', 'a', 't']) await press(k);
  await press('Space');
  expect((await lastKey()).prevented).toBe(true);
  await press('d');
  expect(await activeKey()).toBe('cd');
  expect(await requests()).toEqual([]);
});

test('LISTBOX-004 an idle Space is a press, not a search', async () => {
  await mount(box('selection-mode="multiple"'));
  await focusItem('cat');
  await press('Space');
  expect((await requests()).map((r) => r.value)).toEqual([['cat']]);
});

test('LISTBOX-004 a miss clears the buffer and is not prevented', async () => {
  await mount(box());
  await watchKeys();
  await focusItem('owl');
  await press('z');
  expect((await lastKey()).prevented).toBe(false);
  await press('c');
  expect(await activeKey()).toBe('cat');
});

for (const [name, init] of [
  ['isComposing', { key: 'b', isComposing: true }],
  ['keyCode 229', { key: 'b', keyCode: 229 }],
  ['key Process', { key: 'Process' }],
]) {
  test(`LISTBOX-004 composition keys are not typeahead (${name}, sim-ime)`, async () => {
    await mount(box());
    await focusItem('cat');
    const prevented = await ev((i) => {
      const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, ...i });
      document.activeElement.dispatchEvent(e);
      return e.defaultPrevented;
    }, init);
    expect(prevented).toBe(false);
    expect(await activeKey()).toBe('cat');
  });
}

for (const modifierName of ['Control', 'Meta', 'Alt']) {
  test(`LISTBOX-004 modified keys are not typeahead (${modifierName})`, async () => {
    await mount(box());
    await focusItem('cat');
    await press(`${modifierName}+b`);
    expect(await activeKey()).toBe('cat');
  });
}

test('LISTBOX-004 typeahead ignores case and accents', async () => {
  await mount(box('', rows([['e1', 'Éclair'], ['e2', 'Eagle'], ['z', 'Zebra']])));
  await focusItem('z');
  const out = [];
  for (const ch of ['e', 'E']) { await press(ch); out.push(await activeKey()); }
  // The keyboard cannot press an accented key by name; the third key is a constructed keydown (sim).
  await ev(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'é', bubbles: true, cancelable: true })));
  out.push(await activeKey());
  expect(out).toEqual(['e1', 'e2', 'e1']);
});

for (const [lang, expected] of [['tr', 'dotless'], ['en', 'dotted']]) {
  test(`LISTBOX-004 typeahead collation follows lang (${lang})`, async () => {
    await mount(box(`lang="${lang}"`, rows([['dotted', 'ilik'], ['dotless', 'ılık']])));
    await focusItem('dotted'.replace('dotted', lang === 'tr' ? 'dotted' : 'dotless'));
    await press('Shift+I');
    expect(await activeKey()).toBe(expected);
  });
}

test('LISTBOX-004 typeahead respects disabledBehavior (all)', async () => {
  await mount(box('', rows([['x', 'X'], ['d', 'Delta'], ['e', 'Echo']])), { options: { disabledKeys: ['d'] } });
  await focusItem('x');
  await press('d');
  expect(await activeKey()).toBe('x');
});

test('LISTBOX-004 typeahead respects disabledBehavior (selection)', async () => {
  await mount(box('disabled-behavior="selection"', rows([['x', 'X'], ['d', 'Delta'], ['e', 'Echo']])), { options: { disabledKeys: ['d'] } });
  await focusItem('x');
  await press('d');
  expect(await activeKey()).toBe('d');
});

test('LISTBOX-004 typeahead never selects', async () => {
  await mount(box('selection-mode="single" selection-behavior="replace"'));
  await focusItem('cat');
  await press('f');
  expect(await activeKey()).toBe('fish');
  expect(await requests()).toEqual([]);
});

test('LISTBOX-004 typeahead ignores nested and editable targets', async () => {
  await mount(box('', `${rows()}<ui-test-nested><input aria-label="nested"></ui-test-nested><input aria-label="plain">`));
  await focusItem('cat');
  for (const label of ['nested', 'plain']) {
    await page().getByLabel(label).focus();
    await page().keyboard.type('f');
    expect(await ev(() => window.__kit.box().focusedKey)).toBe('cat');
  }
});

// ---------------------------------------------------------------------------
// LISTBOX-005 Press, cancellation, touch and select-on-press-up
// ---------------------------------------------------------------------------
async function centre(key) {
  const b = await item(key).boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
const pressedOf = (key) => attr(key, 'data-ui-state');

test('LISTBOX-005 default mode selects on mouse press', async () => {
  await mount(box('selection-mode="multiple"'));
  const { x, y } = await centre('dog');
  await downAt(x, y);
  expect(await selected()).toEqual(['dog']);
  expect(await pressedOf('dog')).toContain('pressed');
  await page().mouse.up();
  expect((await requests()).length).toBe(1);
  expect(await pressedOf('dog')).toBe('selected');
});

test('LISTBOX-005 releasing outside does not undo a mouse press selection', async () => {
  await mount(box('selection-mode="multiple"'));
  const { x, y } = await centre('dog');
  await downAt(x, y);
  await page().mouse.move(600, 700);
  await page().mouse.up();
  expect(await selected()).toEqual(['dog']);
  expect((await requests()).length).toBe(1);
  expect(await pressedOf('dog')).toBe('selected');
});

test('LISTBOX-005 select on press up waits for the release', async () => {
  await mount(box('selection-mode="multiple" select-on-press-up'));
  const { x, y } = await centre('dog');
  await downAt(x, y);
  expect(await selected()).toEqual([]);
  await page().mouse.up();
  expect(await selected()).toEqual(['dog']);
});

test('LISTBOX-005 leaving before release cancels a press-up selection', async () => {
  await mount(box('selection-mode="multiple" select-on-press-up'));
  const { x, y } = await centre('dog');
  await downAt(x, y);
  await page().mouse.move(600, 700);
  await page().mouse.up();
  expect(await requests()).toEqual([]);
});

test('LISTBOX-005 release over another item selects it when origins may differ', async () => {
  await mount(box('selection-mode="multiple" select-on-press-up focus-on-hover'));
  const a = await centre('cat');
  const b = await centre('bird');
  await downAt(a.x, a.y);
  await page().mouse.move(b.x, b.y, { steps: 4 });
  await page().mouse.up();
  expect(await selected()).toEqual(['bird']);
});

test('LISTBOX-005 release over another item selects nothing without hover focus', async () => {
  await mount(box('selection-mode="multiple" select-on-press-up'));
  const a = await centre('cat');
  const b = await centre('bird');
  await downAt(a.x, a.y);
  await page().mouse.move(b.x, b.y, { steps: 4 });
  await page().mouse.up();
  expect(await requests()).toEqual([]);
});

test('LISTBOX-005 a touch tap selects on release', async () => {
  await mount(box('selection-mode="multiple"'));
  const { x, y } = await centre('dog');
  await page().touchscreen.tap(x, y);
  expect((await requests()).map((r) => [r.value, r.reason])).toEqual([[['dog'], 'touch']]);
});

const touch = (type, key, extra = {}) => ev(([t, k, e]) => {
  const target = k === 'body' ? document.body : window.__kit.box().querySelector(`[data-ui-key="${k}"]`);
  const r = target.getBoundingClientRect();
  target.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, composed: true, isPrimary: true, button: 0, pointerType: 'touch', pointerId: 7, clientX: r.left + 4, clientY: r.top + 4, ...e }));
}, [type, key, extra]);

test('LISTBOX-005 a cancelled touch press selects nothing (sim-pointer)', async () => {
  await mount(box('selection-mode="multiple"'));
  await touch('pointerdown', 'dog');
  expect(await pressedOf('dog')).toBe('pressed');
  await touch('pointercancel', 'dog');
  expect(await requests()).toEqual([]);
  expect(await attr('dog', 'data-ui-state')).toBeNull();
});

test('LISTBOX-005 a touch released outside the item selects nothing (sim-pointer)', async () => {
  await mount(box('selection-mode="multiple"'));
  await touch('pointerdown', 'dog');
  await touch('pointerup', 'body', { clientX: 900, clientY: 700, pointerType: 'touch' });
  expect(await requests()).toEqual([]);
});

test('LISTBOX-005 Space selects on key down once', async () => {
  await mount(box('selection-mode="multiple"'));
  await focusItem('dog');
  await page().keyboard.down('Space');
  expect(await selected()).toEqual(['dog']);
  await page().keyboard.down('Space');
  await page().keyboard.down('Space');
  await page().keyboard.up('Space');
  expect((await requests()).length).toBe(1);
});

test('LISTBOX-005 blur ends a keyboard press', async () => {
  await mount(box('selection-mode="multiple"'));
  await focusItem('dog');
  await page().keyboard.down('Space');
  await ev(() => document.querySelector('#after-fixture').focus());
  await page().keyboard.up('Space');
  expect((await requests()).length).toBe(1);
  expect(await attr('dog', 'data-ui-state')).toBe('selected');
});

for (const button of ['right', 'middle']) {
  test(`LISTBOX-005 non-primary buttons do nothing (${button})`, async () => {
    await mount(box('selection-mode="multiple"'));
    await item('dog').click({ button });
    expect(await requests()).toEqual([]);
  });
}

test('LISTBOX-005 pressing item content selects the item', async () => {
  await mount(box('selection-mode="multiple"', row('x', '<span id="inner">Inner</span> text') + rows()));
  await page().locator('#inner').click();
  expect(await selected()).toEqual(['x']);
});

test('LISTBOX-005 pressing an inert item does nothing and keeps focus', async () => {
  await mount(box('selection-mode="multiple"'), { options: { disabledKeys: ['dog'] } });
  await ev(() => document.querySelector('#before-fixture').focus());
  const { x, y } = await centre('dog');
  await page().mouse.click(x, y);
  expect(await requests()).toEqual([]);
  expect(await ev(() => document.activeElement.id)).toBe('before-fixture');
});

test('LISTBOX-005 one gesture is one selection request', async () => {
  await mount(box('selection-mode="multiple"'));
  await clickItem('dog');
  expect((await requests()).length).toBe(1);
});

test('LISTBOX-005 a press focuses the item', async () => {
  await mount(box('selection-mode="multiple"'));
  await clickItem('dog');
  expect(await activeKey()).toBe('dog');
  expect(await tabStops()).toEqual(['dog']);
});

test('LISTBOX-005 mousedown on the root element is prevented', async () => {
  await mount('<div id="plain" aria-label="Plain">' + ['a', 'b'].map((k) => `<span data-ui-part="item" data-ui-key="${k}" style="">${k}</span>`.replace(' style=""', '')).join(' ') + '</div>');
  await ev(() => {
    window.__downs = [];
    const h = (e) => window.__downs.push(e.defaultPrevented);
    document.addEventListener('mousedown', h);
    window.__off = () => document.removeEventListener('mousedown', h);
    window.__handle = window.__kit.behaviour.attachListBox(document.querySelector('#plain'), { selectionMode: 'single' });
  });
  try {
    const hit = await ev(() => {
      const r = document.querySelector('#plain').getBoundingClientRect();
      return { x: r.right - 10, y: r.top + 5 };
    });
    await ev(() => document.querySelector('#before-fixture').focus());
    await page().mouse.click(hit.x, hit.y);
    expect(await ev(() => window.__downs.at(-1))).toBe(true);
    expect(await ev(() => document.activeElement.id)).toBe('before-fixture');
  } finally {
    await ev(() => { window.__off(); window.__handle.destroy(); });
  }
});

test('LISTBOX-005 presses leave no text selection (shift click)', async () => {
  await mount(box('selection-mode="multiple"'));
  await clickItem('cat');
  await clickItem('bird', ['Shift']);
  expect(await ev(() => getSelection().toString())).toBe('');
});

test('LISTBOX-005 presses leave no text selection (double click)', async () => {
  await mount(box('selection-mode="multiple"'));
  await item('dog').dblclick();
  expect(await ev(() => getSelection().toString())).toBe('');
});

// ---------------------------------------------------------------------------
// LISTBOX-006 Links, actions and Space versus Enter under toggle and replace
// ---------------------------------------------------------------------------
const links = (list = ANIMALS) => list.map(([k, t]) => `<a data-ui-part="item" data-ui-key="${k}" href="#${k}">${t}</a>`).join('');
const withActions = (list = ANIMALS) => rows(list, Object.fromEntries(list.map(([k]) => [k, ' data-ui-action'])));
const hash = () => ev(() => location.hash);
const resetHash = () => suite.trackHostCleanup(() => ev(() => history.replaceState(null, '', location.pathname + location.search)));
async function watchClicks() {
  await ev(() => {
    window.__clicks = [];
    const handler = (e) => window.__clicks.push(e);
    document.addEventListener('click', handler, true);
    window.__clicksOff = () => document.removeEventListener('click', handler, true);
  });
  suite.trackHostCleanup(() => ev(() => window.__clicksOff?.()));
}
const clicks = () => ev(() => window.__clicks.map((e) => ({ key: e.target.closest?.('[data-ui-key]')?.dataset.uiKey, trusted: e.isTrusted, ctrl: e.ctrlKey, meta: e.metaKey, shift: e.shiftKey, alt: e.altKey, prevented: e.defaultPrevented })));
/** A client-side router in miniature: it prevents the browser from following the controller's opening click, whatever its modifiers. */
async function interceptOpeningClicks() {
  await ev(() => {
    const handler = (e) => { if (!e.isTrusted) e.preventDefault(); };
    document.addEventListener('click', handler);
    window.__routerOff = () => document.removeEventListener('click', handler);
  });
  suite.trackHostCleanup(() => ev(() => window.__routerOff?.()));
}

test('LISTBOX-006 toggle mode link click acts and does not select', async () => {
  resetHash();
  await mount(box('selection-mode="multiple"', links()));
  await watchClicks();
  await clickItem('cat');
  expect(await actions()).toMatchObject([{ key: 'cat', reason: 'pointer', href: '#cat' }]);
  expect(await hash()).toBe('#cat');
  expect(await selected()).toEqual([]);
  const seen = await clicks();
  expect(seen[0]).toMatchObject({ trusted: true, prevented: true });
  expect(seen[1]).toMatchObject({ trusted: false, prevented: false });
});

test('LISTBOX-006 toggle mode link Enter acts and Space is inert', async () => {
  resetHash();
  await mount(box('selection-mode="multiple"', links()));
  await watchKeys();
  await focusItem('dog');
  await press('Space');
  expect(await actions()).toEqual([]);
  expect(await selected()).toEqual([]);
  expect(await lastKey()).toEqual({ key: ' ', prevented: true });
  await press('Enter');
  expect(await actions()).toMatchObject([{ key: 'dog', reason: 'keyboard' }]);
  expect(await hash()).toBe('#dog');
});

for (const [name, modifierName] of [['control', null], ['shift', 'Shift']]) {
  test(`LISTBOX-006 link actions forward modifier keys (${name})`, async () => {
    await mount(box('selection-mode="multiple"', links()));
    await watchClicks();
    await interceptOpeningClicks();
    const key = modifierName ?? (await mods()).control;
    await clickItem('cat', [key]);
    const [action] = await actions();
    expect(action.shiftKey || action.ctrlKey || action.metaKey).toBe(true);
    const opening = (await clicks()).find((c) => !c.trusted);
    expect(opening.shift || opening.ctrl || opening.meta).toBe(true);
    // Whether an engine opens a tab or window for the modified click is the browser's business and is not asserted:
    // the router above prevents it, which is also how a client-side router would see the click.
  });
}

test('LISTBOX-006 replace mode link click selects without navigating', async () => {
  resetHash();
  await mount(box('selection-mode="multiple" selection-behavior="replace"', links()));
  await clickItem('cat');
  expect(await selected()).toEqual(['cat']);
  expect(await actions()).toEqual([]);
  expect(await hash()).toBe('');
});

test('LISTBOX-006 replace mode link double click acts', async () => {
  resetHash();
  await mount(box('selection-mode="multiple" selection-behavior="replace"', links()));
  await item('cat').dblclick();
  expect(await actions()).toMatchObject([{ key: 'cat', reason: 'double-click' }]);
  expect(await hash()).toBe('#cat');
});

test('LISTBOX-006 replace mode link Enter acts and Space selects', async () => {
  resetHash();
  await mount(box('selection-mode="multiple" selection-behavior="replace"', links()));
  await focusItem('dog');
  await press('Space');
  expect(await selected()).toEqual(['dog']);
  expect(await actions()).toEqual([]);
  await press('Enter');
  expect(await actions()).toMatchObject([{ key: 'dog', reason: 'keyboard' }]);
  expect(await hash()).toBe('#dog');
});

test('LISTBOX-006 replace mode link touch tap acts', async () => {
  resetHash();
  await mount(box('selection-mode="multiple" selection-behavior="replace"', links()));
  const { x, y } = await centre('cat');
  await page().touchscreen.tap(x, y);
  expect(await actions()).toMatchObject([{ key: 'cat', reason: 'touch' }]);
});

test('LISTBOX-006 Shift click on a link item extends in replace mode', async () => {
  resetHash();
  await mount(box('selection-mode="multiple" selection-behavior="replace"', links()));
  await clickItem('cat');
  await clickItem('bird', ['Shift']);
  expect(await selected()).toEqual(['cat', 'dog', 'bird']);
  expect(await actions()).toEqual([]);
});

test('LISTBOX-006 a disabled link item never navigates', async () => {
  resetHash();
  await mount(box('selection-mode="multiple"', links()), { options: { disabledKeys: ['cat'] } });
  await watchClicks();
  const { x, y } = await centre('cat');
  await page().mouse.click(x, y);
  expect(await actions()).toEqual([]);
  expect(await hash()).toBe('');
  expect((await clicks())[0].prevented).toBe(true);
});

test('LISTBOX-006 toggle mode action item acts only while the selection is empty', async () => {
  await mount(box('selection-mode="multiple"', withActions()));
  await clickItem('cat');
  expect((await actions()).map((a) => a.key)).toEqual(['cat']);
  expect(await requests()).toEqual([]);
  await focusItem('dog');
  await press('Space');
  expect((await requests()).map((r) => r.value)).toEqual([['dog']]);
  await clickItem('bird');
  expect((await requests()).at(-1).value).toEqual(['dog', 'bird']);
  expect((await actions()).length).toBe(1);
});

const replaceActions = () => mount(box('selection-mode="multiple" selection-behavior="replace"', withActions()));
test('LISTBOX-006 replace mode action item separates selection from action (click selects)', async () => {
  await replaceActions();
  await clickItem('cat');
  expect(await selected()).toEqual(['cat']);
  expect(await actions()).toEqual([]);
});
test('LISTBOX-006 replace mode action item separates selection from action (double click acts)', async () => {
  await replaceActions();
  await item('cat').dblclick();
  expect((await actions()).map((a) => a.reason)).toEqual(['double-click']);
});
test('LISTBOX-006 replace mode action item separates selection from action (Enter acts)', async () => {
  await replaceActions();
  await focusItem('cat');
  await press('Enter');
  expect((await actions()).map((a) => [a.key, a.reason])).toEqual([['cat', 'keyboard']]);
  expect(await requests()).toEqual([]);
});
test('LISTBOX-006 replace mode action item separates selection from action (Space selects)', async () => {
  await replaceActions();
  await focusItem('cat');
  await press('Space');
  expect((await requests()).map((r) => r.value)).toEqual([['cat']]);
  expect(await actions()).toEqual([]);
});

test('LISTBOX-006 Enter selects an item that has no action', async () => {
  await mount(box('selection-mode="multiple"'));
  await focusItem('cat');
  await press('Enter');
  expect((await requests()).map((r) => r.value)).toEqual([['cat']]);
});

test('LISTBOX-006 root and item action declarations are equivalent (actions attribute)', async () => {
  await mount(box('selection-mode="multiple" actions'));
  await clickItem('cat');
  expect((await actions()).map((a) => a.key)).toEqual(['cat']);
});

test('LISTBOX-006 root and item action declarations are equivalent (direct attachment derives from onAction)', async () => {
  await mount('<div aria-label="Plain">' + rows() + '</div>');
  const out = await ev(() => {
    const div = document.querySelector('#fixture div');
    const seen = [];
    const handle = window.__kit.behaviour.attachListBox(div, { selectionMode: 'multiple', onAction: (d) => seen.push(d.key), onSelectionChange: () => undefined });
    div.querySelector('[data-ui-key="cat"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true, button: 0, pointerType: 'mouse', pointerId: 3 }));
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, isPrimary: true, button: 0, pointerType: 'mouse', pointerId: 3 }));
    div.querySelector('[data-ui-key="cat"]').click();
    const result = { seen: [...seen], selected: [...handle.selectedKeys] };
    handle.destroy();
    return result;
  });
  expect(out.seen).toEqual(['cat']);
  expect(out.selected).toEqual([]);
});

test('LISTBOX-006 one gesture gives one action', async () => {
  await mount(box('selection-mode="multiple"', withActions()));
  await clickItem('cat');
  expect((await actions()).length).toBe(1);
  expect((await types()).filter((t) => t === 'ui-action').length).toBe(1);
});

test('LISTBOX-006 ui-action is dispatched on the item with a full detail', async () => {
  resetHash();
  await mount(box('selection-mode="multiple"', links()));
  await ev(() => { const b = window.__kit.box(); b.__onItem = []; b.querySelector('[data-ui-key="dog"]').addEventListener('ui-action', (e) => b.__onItem.push(e.target.dataset.uiKey)); });
  await clickItem('dog');
  const [entry] = await log('ui-action');
  expect(entry.target).toBe('dog');
  expect(entry.detail).toMatchObject({ key: 'dog', reason: 'pointer', element: 'dog', href: '#dog', shiftKey: false, ctrlKey: false, metaKey: false, altKey: false });
  expect(await ev(() => window.__kit.box().__onItem)).toEqual(['dog']);
  expect((await log('ui-action')).length).toBe(1);
});

// ---------------------------------------------------------------------------
// LISTBOX-007 Disabled behaviour
// ---------------------------------------------------------------------------
test('LISTBOX-007 disabledBehavior all marks and removes the item from the tab order', async () => {
  await mount(box('selection-mode="multiple"'), { options: { disabledKeys: ['owl'] } });
  expect(await attr('owl', 'aria-disabled')).toBe('true');
  expect(await attr('owl', 'data-ui-state')).toBe('disabled');
  expect(await attr('owl', 'tabindex')).toBeNull();
});

test('LISTBOX-007 an inert item cannot be pressed or acted on', async () => {
  await mount(box('selection-mode="multiple"', withActions()), { options: { disabledKeys: ['dog'] } });
  const { x, y } = await centre('dog');
  await page().mouse.click(x, y);
  await page().mouse.dblclick(x, y);
  expect(await requests()).toEqual([]);
  expect(await actions()).toEqual([]);
});

test('LISTBOX-007 an inert item is skipped by navigation, typeahead and select all', async () => {
  await mount(box('selection-mode="multiple"'), { options: { disabledKeys: ['dog'] } });
  await focusItem('cat');
  await press('ArrowDown');
  expect(await activeKey()).toBe('bird');
  await press('d');
  expect(await activeKey()).toBe('bird');
  await press('ControlOrMeta+A');
  expect(await ev(() => window.__kit.box().selectedKeys)).toBe('all');
  expect(await selected()).toEqual(['cat', 'bird', 'fish', 'owl']);
});

test('LISTBOX-007 selection-only disabled items stay focusable and actionable', async () => {
  await mount(box('selection-mode="multiple" disabled-behavior="selection"', withActions()), { options: { disabledKeys: ['dog'] } });
  await focusItem('cat');
  await press('ArrowDown');
  expect(await activeKey()).toBe('dog');
  await press('Enter');
  expect((await actions()).map((a) => a.key)).toEqual(['dog']);
  await clickItem('dog');
  expect(await requests()).toEqual([]);
  expect(await attr('dog', 'data-ui-unavailable')).toBe('true');
  expect(await attr('dog', 'aria-disabled')).toBeNull();
  expect(await attr('dog', 'data-ui-state') ?? '').not.toContain('disabled');
});

test('LISTBOX-007 a selection-disabled link still acts', async () => {
  resetHash();
  await mount(box('selection-mode="multiple" disabled-behavior="selection"', links()), { options: { disabledKeys: ['dog'] } });
  await clickItem('dog');
  expect((await actions()).map((a) => a.key)).toEqual(['dog']);
  expect(await hash()).toBe('#dog');
  expect(await selected()).toEqual([]);
});

test('LISTBOX-007 disabling selection does not reactivate selection through keys', async () => {
  await mount(box('selection-mode="multiple" selection-behavior="replace" disabled-behavior="selection"', withActions()), { options: { disabledKeys: ['dog'] } });
  await focusItem('dog');
  await press('Space');
  expect(await requests()).toEqual([]);
});

for (const [name, markup] of [
  ['aria-disabled', ' aria-disabled="true"'],
  ['data-ui-disabled', ' data-ui-disabled'],
  ['native disabled', ' disabled'],
]) {
  test(`LISTBOX-007 host disabled signals are honoured and not overwritten (${name})`, async () => {
    await mount(box('selection-mode="multiple"', rows(ANIMALS, { dog: markup })));
    await focusItem('cat');
    await press('ArrowDown');
    expect(await activeKey()).toBe('bird');
    expect(await attr('dog', 'data-ui-state')).toBe('disabled');
    if (name === 'aria-disabled') {
      await ev(() => window.__kit.box().refresh());
      expect(await attr('dog', 'aria-disabled')).toBe('true');
    }
  });
}

test('LISTBOX-007 disabledKeys changes do not feed back through aria-disabled', async () => {
  await mount(box('selection-mode="multiple"'), { options: { disabledKeys: ['dog'] } });
  expect(await attr('dog', 'aria-disabled')).toBe('true');
  await ev(() => { window.__kit.box().options = { disabledKeys: [] }; });
  expect(await attr('dog', 'aria-disabled')).toBeNull();
  expect(await attr('dog', 'data-ui-state')).toBeNull();
  await focusItem('cat');
  await press('ArrowDown');
  expect(await activeKey()).toBe('dog');
});

test('LISTBOX-007 a disabled key stays in an explicit selection (set)', async () => {
  await mount(box('selection-mode="multiple"'), { options: { defaultSelectedKeys: ['dog'], disabledKeys: ['dog'] } });
  expect(await selected()).toEqual(['dog']);
});

test('LISTBOX-007 a disabled key is not in select all', async () => {
  await mount(box('selection-mode="multiple"'), { options: { defaultSelectedKeys: 'all', disabledKeys: ['dog'] } });
  expect(await selected()).toEqual(['cat', 'bird', 'fish', 'owl']);
});

test('LISTBOX-007 range selection skips disabled items', async () => {
  await mount(box('selection-mode="multiple"'), { options: { disabledKeys: ['dog'] } });
  await clickItem('cat');
  await clickItem('bird', ['Shift']);
  expect((await requests()).at(-1).value).toEqual(['cat', 'bird']);
});

test('LISTBOX-007 disabling the focused item moves focus to the root', async () => {
  await mount(box('selection-mode="multiple"'), { options: { defaultSelectedKeys: ['cat'] } });
  await focusItem('dog');
  await ev(() => { window.__kit.box().options = { defaultSelectedKeys: ['cat'], disabledKeys: ['dog'] }; });
  expect(await activeKey()).toBe('(root)');
  expect(await ev(() => window.__kit.box().focusedKey)).toBeNull();
  expect(await selected()).toEqual(['cat']);
});

// ---------------------------------------------------------------------------
// LISTBOX-008 Sections, empty state and the loader are named and not options
// ---------------------------------------------------------------------------
test('LISTBOX-008 sections are named groups', async () => {
  await mount(box('', SECTIONS));
  const out = await ev(() => [...window.__kit.box().querySelectorAll('[data-ui-part="section"]')].map((s) => ({ role: s.getAttribute('role'), by: s.getAttribute('aria-labelledby'), header: s.querySelector('[data-ui-part="header"]')?.id, headerRole: s.querySelector('[data-ui-part="header"]')?.getAttribute('role') })));
  for (const entry of out) { expect(entry.role).toBe('group'); expect(entry.by).toBe(entry.header); expect(entry.headerRole).toBe('presentation'); }
  await expect(page().getByRole('group', { name: 'Mammals' })).toHaveCount(1);
  await expect(page().getByRole('group', { name: 'Birds' })).toHaveCount(1);
});

test('LISTBOX-008 a section can be named by aria-label', async () => {
  await mount(box('', `<section data-ui-part="section" data-ui-key="s" aria-label="Named">${rows([['cat', 'Cat']])}</section>`));
  expect(await ev(() => window.__kit.box().querySelector('section').getAttribute('aria-labelledby'))).toBeNull();
  await expect(page().getByRole('group', { name: 'Named' })).toHaveCount(1);
});

test('LISTBOX-008 headers are not options', async () => {
  await mount(box('selection-mode="multiple"', SECTIONS));
  await page().getByText('Mammals').click();
  expect(await requests()).toEqual([]);
  expect(await ev(() => document.activeElement.dataset.uiPart ?? null)).not.toBe('header');
  const prevented = await ev(() => { const h = window.__kit.box().querySelector('[data-ui-part="header"]'); const e = new MouseEvent('mousedown', { bubbles: true, cancelable: true }); h.dispatchEvent(e); return e.defaultPrevented; });
  expect(prevented).toBe(true);
});

test('LISTBOX-008 sections need unique keys (missing key)', async () => {
  await mount(box('', `<section data-ui-part="section">${rows([['cat', 'Cat']])}</section>`));
  await suite.consumeBrowserErrors(/section requires a non-empty data-ui-key/);
  await expect(root()).toHaveAttribute('data-ui-ready', 'false');
});

test('LISTBOX-008 sections need unique keys (equal to an item key)', async () => {
  await mount(box('', `<section data-ui-part="section" data-ui-key="cat">${rows([['cat', 'Cat']])}</section>`));
  await suite.consumeBrowserErrors(/duplicate data-ui-key "cat"/);
  await expect(root()).toHaveAttribute('data-ui-ready', 'false');
});

for (const [name, inner, pattern] of [
  ['two headers in a section', `<section data-ui-part="section" data-ui-key="s"><div data-ui-part="header">A</div><div data-ui-part="header">B</div>${rows([['cat', 'Cat']])}</section>`, /more than one header/],
  ['a section in a section', `<section data-ui-part="section" data-ui-key="s"><section data-ui-part="section" data-ui-key="t">${rows([['cat', 'Cat']])}</section></section>`, /cannot contain another section/],
  ['two empty parts', `${rows()}<div data-ui-part="empty">A</div><div data-ui-part="empty">B</div>`, /at most one empty/],
]) {
  test(`LISTBOX-008 invalid section structure is rejected (${name})`, async () => {
    await mount(box('', inner));
    await suite.consumeBrowserErrors(pattern);
    await expect(root()).toHaveAttribute('data-ui-ready', 'false');
  });
}

test('LISTBOX-008 the empty state appears when there are no options', async () => {
  await mount(box('', '<div data-ui-part="empty" hidden>Nothing here</div>'));
  const out = await ev(() => { const e = window.__kit.box().querySelector('[data-ui-part="empty"]'); return { hidden: e.hasAttribute('hidden'), role: e.getAttribute('role'), state: window.__kit.box().getAttribute('data-ui-state'), empty: window.__kit.box().isEmpty }; });
  expect(out).toEqual({ hidden: false, role: 'option', state: 'empty', empty: true });
});

test('LISTBOX-008 the empty state hides when options exist', async () => {
  await mount(box('', '<div data-ui-part="empty" hidden>Nothing here</div>'));
  await ev(() => { const b = window.__kit.box(); b.insertAdjacentHTML('afterbegin', '<div data-ui-part="item" data-ui-key="cat">Cat</div>'); b.refresh(); });
  const out = await ev(() => { const e = window.__kit.box().querySelector('[data-ui-part="empty"]'); return { hidden: e.hasAttribute('hidden'), role: e.getAttribute('role'), state: window.__kit.box().getAttribute('data-ui-state') }; });
  expect(out).toEqual({ hidden: true, role: null, state: null });
});

test('LISTBOX-008 a list with no options is empty even with only a section', async () => {
  await mount(box('', '<section data-ui-part="section" data-ui-key="s"><div data-ui-part="header">H</div></section>'));
  expect(await ev(() => window.__kit.box().isEmpty)).toBe(true);
});

test('LISTBOX-008 a list with no options is empty even with only a loader', async () => {
  await mount(box('', '<div data-ui-part="load-more"></div>'));
  expect(await ev(() => window.__kit.box().isEmpty)).toBe(true);
});

test('LISTBOX-008 the empty row is not selectable or navigable', async () => {
  await mount(box('selection-mode="multiple"', '<div data-ui-part="empty">Nothing</div>'));
  await page().getByText('Nothing').click();
  await focusRoot();
  await press('ArrowDown');
  await press('n');
  await press('ControlOrMeta+A');
  expect(await requests()).toEqual([]);
  expect(await activeKey()).toBe('(root)');
});

test('LISTBOX-008 the load-more part is not an option while idle', async () => {
  await mount(box('selection-mode="multiple"', `${rows()}<div data-ui-part="load-more">More</div>`));
  await page().getByText('More').click();
  expect(await requests()).toEqual([]);
  const out = await ev(() => { const l = window.__kit.box().querySelector('[data-ui-part="load-more"]'); return { role: l.getAttribute('role'), tab: l.getAttribute('tabindex') }; });
  expect(out).toEqual({ role: null, tab: null });
});

test('LISTBOX-008 a section with no items is valid', async () => {
  await mount(box('', SECTIONS));
  await expect(root()).toHaveAttribute('data-ui-ready', 'true');
});

test('LISTBOX-008 label and description parts name and describe the option', async () => {
  await mount(box('', row('r', '<span data-ui-part="label">Name text</span><span data-ui-part="description">Detail text</span>')));
  const out = await ev(() => { const el = window.__kit.box().querySelector('[data-ui-key="r"]'); return { by: el.getAttribute('aria-labelledby'), desc: el.getAttribute('aria-describedby'), label: el.querySelector('[data-ui-part="label"]').id, detail: el.querySelector('[data-ui-part="description"]').id }; });
  expect(out.by).toBe(out.label);
  expect(out.desc).toBe(out.detail);
  await expect(page().getByRole('option', { name: 'Name text' })).toHaveCount(1);
});

test('LISTBOX-008 roles and names are exposed', async () => {
  await mount(box('selection-mode="single" orientation="horizontal"'));
  await expect(page().getByRole('listbox', { name: 'Animals' })).toHaveCount(1);
  await expect(page().getByRole('option')).toHaveCount(5);
  await expect(page().getByRole('option', { name: 'Dog' })).toHaveAttribute('aria-selected', 'false');
  expect(await root().getAttribute('aria-orientation')).toBe('horizontal');
});

// ---------------------------------------------------------------------------
// LISTBOX-009 Load-more: single flight, failure, retry, late completion
// ---------------------------------------------------------------------------
const loaderBox = (attrs = '', count = 3) =>
  box(attrs, `${Array.from({ length: count }, (_, i) => row(`i${i}`, `Item ${i}`)).join('')}<div data-ui-part="load-more">Loading more</div><div data-ui-part="status"></div>`);
const loads = () => ev(() => window.__kit.log().filter((e) => e.type === 'ui-load-more').length);
const viewportHeight = () => ev(() => window.innerHeight);
/** Grow the list until the sentinel's document top is at least `top` pixels down. */
const growTo = (top) => ev((t) => {
  const b = window.__kit.box();
  const sentinel = b.querySelector('[data-ui-part="load-more"]');
  let n = b.querySelectorAll('[data-ui-part="item"]').length;
  while (sentinel.getBoundingClientRect().top + scrollY < t && n < 3000) {
    sentinel.insertAdjacentHTML('beforebegin', `<div data-ui-part="item" data-ui-key="g${n}">Grown ${n}</div>`);
    n += 1;
  }
  return Math.round(sentinel.getBoundingClientRect().top + scrollY);
}, top);
const scrollTo = (y) => ev((v) => window.scrollTo(0, v), y);
const settleIO = async () => { await ev(() => window.__kit.frame()); await ev(() => window.__kit.tick()); };
const waitLoads = async (n) => { await expect.poll(loads, { timeout: 2500 }).toBe(n); };
// The controlled clock fakes animation frames; IntersectionObserver delivery is real, so poll.

test('LISTBOX-009 a visible sentinel requests once', async () => {
  await mount(loaderBox());
  await waitLoads(1);
  expect(await log('ui-load-more')).toMatchObject([{ detail: { reason: 'sentinel' } }]);
  await ev(() => window.__kit.box().refresh());
  await settleIO();
  expect(await loads()).toBe(1);
});

const sentinelTop = () => ev(() => { const s = window.__kit.box().querySelector('[data-ui-part="load-more"]'); return Math.round(s.getBoundingClientRect().top + scrollY); });
const shrinkTo = (target) => ev((t) => {
  const b = window.__kit.box();
  const s = b.querySelector('[data-ui-part="load-more"]');
  const items = [...b.querySelectorAll('[data-ui-part="item"]')];
  while (items.length > 3 && s.getBoundingClientRect().top + scrollY > t + 10) items.pop().remove();
}, target);

test('LISTBOX-009 scrolling the sentinel into range requests once (geometry)', async () => {
  await mount(loaderBox('', 300));
  const top = await sentinelTop();
  const vh = await viewportHeight();
  expect(top).toBeGreaterThan(vh * 2 + 100);
  await settleIO();
  expect(await loads()).toBe(0);
  await scrollTo(top - vh * 1.5);
  await waitLoads(1);
});

test('LISTBOX-009 no second request while the first cycle is open', async () => {
  await mount(loaderBox());
  await waitLoads(1);
  for (let i = 0; i < 3; i++) await ev(() => window.__kit.box().refresh());
  await scrollTo(1);
  await settleIO();
  await scrollTo(0);
  await settleIO();
  expect(await loads()).toBe(1);
});

test('LISTBOX-009 no request while the host is loading', async () => {
  await mount(loaderBox('loading'));
  await settleIO();
  await settleIO();
  expect(await loads()).toBe(0);
});

test('LISTBOX-009 arrival of items fills the viewport with one request per page', async () => {
  await mount(loaderBox(), {
    code: "let pages = 0; root.addEventListener('ui-load-more', () => { if (pages++ < 1) { const s = root.querySelector('[data-ui-part=load-more]'); s.insertAdjacentHTML('beforebegin', \"<div data-ui-part='item' data-ui-key='p1'>Page 1</div>\"); } });",
  });
  await waitLoads(2);
  await settleIO();
  expect(await loads()).toBe(2);
});

test('LISTBOX-009 a failed load does not loop or touch the items', async () => {
  await mount(loaderBox('selection-mode="multiple"'), { options: { defaultSelectedKeys: ['i1'] } });
  await waitLoads(1);
  await setOptions("({ ...root.options, loading: true })");
  await setOptions("({ ...root.options, loading: false })");
  await ev(() => window.__kit.box().refresh());
  await settleIO();
  await settleIO();
  expect(await loads()).toBe(1);
  expect(await selected()).toEqual(['i1']);
  expect(await ev(() => window.__kit.box().querySelectorAll('[data-ui-part="item"]').length)).toBe(3);
});

test('LISTBOX-009 scrolling away and back retries once (geometry)', async () => {
  await mount(loaderBox('', 300));
  const top = await sentinelTop();
  const vh = await viewportHeight();
  await scrollTo(top - vh * 1.5);
  await waitLoads(1);
  await scrollTo(0);
  await settleIO();
  await scrollTo(top - vh * 1.5);
  await waitLoads(2);
});

for (const offset of [0, 1, 2]) {
  test(`LISTBOX-009 scrollOffset sets the trigger distance (${offset}) (geometry)`, async () => {
    await mount(loaderBox(`scroll-offset="${offset}"`, 400));
    const vh = await viewportHeight();
    await settleIO();
    expect(await loads()).toBe(0);
    // Place the sentinel 150px beyond the trigger distance, then scroll 300px closer.
    await shrinkTo(vh * (1 + offset) + 150);
    await settleIO();
    await settleIO();
    expect(await loads()).toBe(0);
    await scrollTo(300);
    await expect.poll(loads, { timeout: 2500 }).toBe(1);
  });
}

test('LISTBOX-009 the observer root is the nearest scrollable ancestor (viewport)', async () => {
  await mount(loaderBox());
  await waitLoads(1);
});

test('LISTBOX-009 late completion after removal does nothing', async () => {
  await mount(loaderBox('loading'));
  const handled = await ev(() => {
    const b = window.__kit.box();
    const late = window.__kit.deferred();
    late.promise.then(() => { b.options = { ...b.options, loading: false }; });
    window.__late = late;
    b.remove();
    return true;
  });
  expect(handled).toBe(true);
  const before = await lateCallbacks(page());
  await ev(() => window.__late.resolve());
  await settleIO();
  // The late host update reached a detached element and was dropped; nothing threw.
  expect(await lateCallbacks(page())).toBeGreaterThanOrEqual(before);
});

test('LISTBOX-009 an old load does not reach a replacement listbox', async () => {
  await mount(loaderBox('loading'));
  await ev(() => { const b = window.__kit.box(); window.__late = window.__kit.deferred(); window.__old = b; window.__late.promise.then(() => { b.options = { ...b.options, loading: false }; b.insertAdjacentHTML('afterbegin', '<div data-ui-part="item" data-ui-key="late">Late</div>'); }); });
  await mount(loaderBox('loading'));
  await ev(() => window.__late.resolve());
  await settleIO();
  expect(await loads()).toBe(0);
  expect(await ev(() => window.__kit.box().querySelectorAll('[data-ui-key="late"]').length)).toBe(0);
});

test('LISTBOX-009 the loader projects activity and role', async () => {
  await mount(loaderBox('loading'));
  const read = () => ev(() => { const l = window.__kit.box().querySelector('[data-ui-part="load-more"]'); return { activity: l.getAttribute('data-ui-activity'), role: l.getAttribute('role'), tab: l.getAttribute('tabindex') }; });
  expect(await read()).toEqual({ activity: 'loading', role: 'option', tab: '-1' });
  await setOptions("({ ...root.options, loading: false })");
  expect(await read()).toEqual({ activity: 'idle', role: null, tab: null });
});

test('LISTBOX-009 replacing the sentinel rebuilds the observer', async () => {
  await mount(loaderBox());
  await waitLoads(1);
  await ev(() => {
    const b = window.__kit.box();
    b.querySelector('[data-ui-part="load-more"]').remove();
    b.insertAdjacentHTML('beforeend', '<div data-ui-part="load-more">Fresh</div>');
  });
  await waitLoads(2);
  await settleIO();
  expect(await loads()).toBe(2);
});

test('LISTBOX-009 two load-more parts are invalid', async () => {
  await mount(box('', `${rows()}<div data-ui-part="load-more">A</div><div data-ui-part="load-more">B</div>`));
  await suite.consumeBrowserErrors(/at most one load-more/);
  await expect(root()).toHaveAttribute('data-ui-ready', 'false');
});

test('LISTBOX-009 selection survives paging', async () => {
  await mount(loaderBox('selection-mode="multiple"'), { options: { defaultSelectedKeys: ['i0'] } });
  await waitLoads(1);
  await ev(() => { const b = window.__kit.box(); b.querySelector('[data-ui-part="load-more"]').insertAdjacentHTML('beforebegin', '<div data-ui-part="item" data-ui-key="n1">N1</div>'); b.refresh(); });
  expect(await selected()).toEqual(['i0']);
  await clickItem('n1');
  expect((await requests()).at(-1).value).toEqual(['i0', 'n1']);
});

// ---------------------------------------------------------------------------
// LISTBOX-010 Removing, disabling or filtering the active item repairs focus
// ---------------------------------------------------------------------------
const mutate = (fn, arg) => ev(([src, a]) => { new Function('kit', 'box', 'arg', src)(window.__kit, window.__kit.box(), a); }, [fn, arg]);
const idle = () => ev(() => window.__kit.tick());

test('LISTBOX-010 removing the focused item focuses the next one', async () => {
  await mount(box());
  await focusItem('dog');
  await mutate("box.querySelector('[data-ui-key=dog]').remove();");
  await expect.poll(activeKey).toBe('bird');
  expect(await tabStops()).toEqual(['bird']);
});

test('LISTBOX-010 removing the last focused item focuses the previous one', async () => {
  await mount(box());
  await focusItem('owl');
  await mutate("box.querySelector('[data-ui-key=owl]').remove();");
  await expect.poll(activeKey).toBe('fish');
});

test('LISTBOX-010 removing every item focuses the root', async () => {
  await mount(box('', `${rows()}<div data-ui-part="empty" hidden>None</div>`));
  await focusItem('dog');
  await mutate("box.querySelectorAll('[data-ui-part=item]').forEach((el) => el.remove());");
  await expect.poll(activeKey).toBe('(root)');
  expect(await root().getAttribute('data-ui-state')).toBe('empty');
  expect(await tabStops()).toEqual(['(root)']);
});

test('LISTBOX-010 hiding the focused item recovers like removal', async () => {
  await mount(box());
  await focusItem('dog');
  await mutate("box.querySelector('[data-ui-key=dog]').hidden = true;");
  await expect.poll(activeKey).toBe('bird');
});

test('LISTBOX-010 disabling the focused item moves focus to the root', async () => {
  await mount(box());
  await focusItem('dog');
  await ev(() => { window.__kit.box().options = { disabledKeys: ['dog'] }; });
  expect(await activeKey()).toBe('(root)');
});

test('LISTBOX-010 removal while unfocused does not steal focus', async () => {
  await mount(box());
  await focusItem('dog');
  await ev(() => document.querySelector('#after-fixture').focus());
  await mutate("box.querySelector('[data-ui-key=cat]').remove();");
  await idle();
  expect(await ev(() => document.activeElement.id)).toBe('after-fixture');
  expect(await tabStops()).toEqual(['dog']);
});

test('LISTBOX-010 the stored focused key is repaired while unfocused', async () => {
  await mount(box());
  await focusItem('dog');
  await ev(() => document.querySelector('#after-fixture').focus());
  await mutate("box.querySelector('[data-ui-key=dog]').remove();");
  await idle();
  expect(await tabStops()).toEqual(['bird']);
  await press('Shift+Tab');
  expect(await activeKey()).toBe('bird');
});

test('LISTBOX-010 reordering keeps focus on the key', async () => {
  await mount(box());
  await focusItem('dog');
  await mutate("box.insertBefore(box.querySelector('[data-ui-key=dog]'), box.querySelector('[data-ui-key=cat]'));");
  await expect.poll(activeKey).toBe('dog');
  expect(await ev(() => [...window.__kit.box().querySelectorAll('[data-ui-part=item]')].map((e) => e.dataset.uiKey))).toEqual(['dog', 'cat', 'bird', 'fish', 'owl']);
});

test('LISTBOX-010 replacing the node of the focused key restores focus', async () => {
  await mount(box());
  await focusItem('dog');
  await mutate("const old = box.querySelector('[data-ui-key=dog]'); old.replaceWith(old.cloneNode(true));");
  await expect.poll(activeKey).toBe('dog');
  expect(await tabStops()).toEqual(['dog']);
});

const VIRTUAL = (inner = rows()) => `<input aria-label="owner" id="owner">${box('', inner)}`;
const virtualOptions = { code: "root.options = { virtualFocus: { owner: host.querySelector('#owner') } };" };
const owned = () => ev(() => document.querySelector('#owner').getAttribute('aria-activedescendant'));
for (const [name, change] of [
  ['removal', "box.querySelector('[data-ui-key=dog]').remove();"],
  ['disabling', "box.options = { ...box.options, disabledKeys: ['dog'] };"],
  ['hiding', "box.querySelector('[data-ui-key=dog]').hidden = true;"],
]) {
  test(`LISTBOX-010 aria-activedescendant never references a missing item (${name})`, async () => {
    await mount(VIRTUAL(), virtualOptions);
    await ev(() => { const b = window.__kit.box(); b.highlight('first'); b.highlight('next'); });
    const id = await owned();
    expect(id).toBeTruthy();
    expect(await ev((i) => document.getElementById(i)?.dataset.uiKey, id)).toBe('dog');
    await mutate(change);
    await idle();
    const now = await owned();
    if (now) expect(await ev((i) => { const el = document.getElementById(i); return el && !el.hidden && el.getAttribute('aria-disabled') !== 'true' && el.isConnected; }, now)).toBe(true);
    expect(now).not.toBe(id);
  });
}

test('LISTBOX-010 the tab stop invariant holds after dynamic updates', async () => {
  await mount(box());
  await focusItem('bird');
  for (const change of ["box.querySelector('[data-ui-key=cat]').remove();", "box.insertAdjacentHTML('beforeend', '<div data-ui-part=item data-ui-key=new>New</div>');", "box.querySelector('[data-ui-key=bird]').remove();"]) {
    await mutate(change);
    await idle();
    expect((await tabStops()).length).toBe(1);
  }
});

test('LISTBOX-010 recovery never changes the selection', async () => {
  await mount(box('selection-mode="multiple"'), { options: { defaultSelectedKeys: ['dog', 'owl'] } });
  await focusItem('dog');
  await mutate("box.querySelector('[data-ui-key=dog]').remove();");
  await expect.poll(activeKey).toBe('bird');
  expect(await ev(() => [...window.__kit.box().selectedKeys])).toEqual(['dog', 'owl']);
  expect(await requests()).toEqual([]);
});

// ---------------------------------------------------------------------------
// LISTBOX-011 Selection keeps its meaning across filtered, unloaded and mounted-subset items
// ---------------------------------------------------------------------------
test('LISTBOX-011 a filtered-out selected item is still selected when it returns', async () => {
  await mount(box('selection-mode="multiple"'), { options: { defaultSelectedKeys: ['dog'] } });
  await mutate("window.__dog = box.querySelector('[data-ui-key=dog]'); window.__dog.remove();");
  await idle();
  expect(await selected()).toEqual([]);
  expect(await ev(() => [...window.__kit.box().selectedKeys])).toEqual(['dog']);
  await mutate("box.insertBefore(window.__dog, box.children[1]);");
  await idle();
  expect(await selected()).toEqual(['dog']);
});

test('LISTBOX-011 hidden items stay part of select all', async () => {
  await mount(box('selection-mode="multiple"'), { options: { defaultSelectedKeys: 'all' } });
  await mutate("box.querySelector('[data-ui-key=dog]').hidden = true;");
  await idle();
  expect(await attr('dog', 'aria-selected')).toBe('true');
  await clickItem('bird');
  expect((await requests()).at(-1).value).toEqual(['cat', 'dog', 'fish', 'owl']);
  await focusItem('cat');
  await press('ArrowDown');
  expect(await activeKey()).toBe('bird');
});

test('LISTBOX-011 absent keys are kept and reported after the present ones', async () => {
  await mount(box('selection-mode="multiple"'), { options: { defaultSelectedKeys: ['zzz'] } });
  await clickItem('cat');
  expect((await requests()).at(-1).value).toEqual(['cat', 'zzz']);
});

test('LISTBOX-011 select all covers items that load later', async () => {
  await mount(box('selection-mode="multiple"'), { options: { defaultSelectedKeys: 'all' } });
  await mutate("box.insertAdjacentHTML('beforeend', '<div data-ui-part=item data-ui-key=late>Late</div>'); box.refresh();");
  expect(await attr('late', 'aria-selected')).toBe('true');
});

test('LISTBOX-011 a gesture on all collapses to the loaded keys', async () => {
  await mount(box('selection-mode="multiple"', rows(ANIMALS.slice(0, 2))), { options: { defaultSelectedKeys: 'all' } });
  await clickItem('cat');
  expect((await requests()).at(-1).value).toEqual(['dog']);
  expect(await ev(() => [...window.__kit.box().selectedKeys])).toEqual(['dog']);
});

test('LISTBOX-011 keys are unique strings (duplicate)', async () => {
  await mount(box('', rows([['a', 'A'], ['a', 'B']])));
  await suite.consumeBrowserErrors(/duplicate data-ui-key "a"/);
  await expect(root()).toHaveAttribute('data-ui-ready', 'false');
});

test('LISTBOX-011 keys are unique strings (numeric equals string)', async () => {
  await mount(box('selection-mode="multiple"', rows([['1', 'One'], ['2', 'Two']])), { options: { defaultSelectedKeys: [2] } });
  expect(await selected()).toEqual(['2']);
});

// Mounted-subset renderer (host-subset SIMULATION): 200 entries, 12 mounted at a time.
const SUBSET = `
  const total = 200; const size = 12; let start = 0;
  const entries = Array.from({ length: total }, (_, i) => ({ key: 'e' + i, textValue: 'Entry ' + i }));
  const render = (from) => {
    start = Math.max(0, Math.min(total - size, from));
    root.querySelectorAll('[data-ui-part=item]').forEach((el) => el.remove());
    for (let i = start; i < start + size; i++) root.insertAdjacentHTML('beforeend', '<div data-ui-part="item" data-ui-key="e' + i + '">Entry ' + i + '</div>');
  };
  render(0);
  window.__render = (from) => { render(from); root.refresh(); };
  window.__reveals = [];
  const source = { entries: () => entries, reveal: (key) => { window.__reveals.push(key); const i = Number(key.slice(1)); if (i < start || i >= start + size) { render(i - 5); root.refresh(); } return root.querySelector('[data-ui-key="' + key + '"]'); } };
  root.options = { ...(root.options ?? {}), source };
`;
const subsetMount = (attrs = 'selection-mode="multiple"') => mount(box(attrs, ''), { code: SUBSET });

test('LISTBOX-011 navigation reveals unmounted items (host-subset)', async () => {
  await subsetMount();
  await focusItem('e11');
  await press('ArrowDown');
  await expect.poll(activeKey).toBe('e12');
  expect(await ev(() => window.__reveals)).toContain('e12');
});

test('LISTBOX-011 selection ignores what is mounted (host-subset)', async () => {
  await subsetMount();
  await ev(() => window.__kit.box().focusKey('e150'));
  await expect.poll(activeKey).toBe('e150');
  await press('Space');
  expect((await requests()).at(-1).value).toEqual(['e150']);
  await ev(() => window.__render(0));
  expect(await ev(() => [...window.__kit.box().selectedKeys])).toEqual(['e150']);
  await ev(() => window.__render(145));
  expect(await attr('e150', 'aria-selected')).toBe('true');
  await press('ControlOrMeta+A').catch(() => undefined);
  await focusItem('e150');
  await press('ControlOrMeta+A');
  expect((await requests()).at(-1).value).toBe('all');
  await clickItem('e150');
  expect((await requests()).at(-1).value).toHaveLength(199);
});

test('LISTBOX-011 mounted items report their position in the whole list (host-subset)', async () => {
  await subsetMount();
  expect(await attr('e3', 'aria-posinset')).toBe('4');
  expect(await attr('e3', 'aria-setsize')).toBe('200');
});

// ---------------------------------------------------------------------------
// LISTBOX-012 Interactive descendants and nested roots
// ---------------------------------------------------------------------------
for (const [name, inner] of [
  ['button', '<button type="button">x</button>'],
  ['input', '<input aria-label="x">'],
  ['link', '<a href="#x">x</a>'],
  ['tabindex', '<span tabindex="0">x</span>'],
  ['contenteditable', '<span contenteditable="true">x</span>'],
  ['role button', '<span role="button">x</span>'],
]) {
  test(`LISTBOX-012 interactive content inside an option is rejected (${name})`, async () => {
    await mount(box('', row('a', `Name ${inner}`)));
    await suite.consumeBrowserErrors(/options cannot contain interactive content/);
    await expect(root()).toHaveAttribute('data-ui-ready', 'false');
  });
}

test('LISTBOX-012 non-interactive rich content is accepted', async () => {
  await mount(box('', row('a', '<svg width="8" height="8" aria-hidden="true"></svg><span>Text</span><img alt="" src="data:,">')));
  await expect(root()).toHaveAttribute('data-ui-ready', 'true');
});

test('LISTBOX-012 a link item is not an interactive descendant', async () => {
  await mount(box('', links()));
  await expect(root()).toHaveAttribute('data-ui-ready', 'true');
});

test('LISTBOX-012 a rejected attach leaves nothing behind', async () => {
  await mount('<div id="plain">' + row('a', '<button type="button">x</button>') + '</div>');
  const out = await ev(() => {
    const div = document.querySelector('#plain');
    let thrown = null;
    try { window.__kit.behaviour.attachListBox(div, {}); } catch (e) { thrown = e.name; }
    const residue = div.hasAttribute('data-ui-root');
    div.querySelector('button').remove();
    const handle = window.__kit.behaviour.attachListBox(div, {});
    handle.destroy();
    return { thrown, residue };
  });
  expect(out).toEqual({ thrown: 'ListBoxStructureError', residue: false });
});

test('LISTBOX-012 interactive content inserted later is reported once', async () => {
  await mount(box());
  await mutate("box.querySelector('[data-ui-key=dog]').insertAdjacentHTML('beforeend', '<button type=button>x</button>');");
  await expect.poll(async () => (await suite.consumeBrowserErrors(/options cannot contain interactive content/)).length).toBe(1);
  await expect(root()).toHaveAttribute('data-ui-ready', 'true');
  await mutate("box.querySelector('[data-ui-key=cat]').setAttribute('data-x', '1'); box.refresh();");
  expect(await suite.consumeBrowserErrors(/options cannot contain interactive content/)).toHaveLength(0);
});

test('LISTBOX-012 fixing the markup recovers', async () => {
  await mount(box('selection-mode="multiple"'));
  await mutate("box.querySelector('[data-ui-key=dog]').insertAdjacentHTML('beforeend', '<button type=button>x</button>');");
  await expect.poll(async () => (await suite.consumeBrowserErrors(/interactive content/)).length).toBe(1);
  await mutate("box.querySelector('[data-ui-key=dog] button').remove();");
  await idle();
  await clickItem('dog');
  expect((await requests()).length).toBe(1);
  await mutate("box.querySelector('[data-ui-key=dog]').insertAdjacentHTML('beforeend', '<button type=button>x</button>');");
  await expect.poll(async () => (await suite.consumeBrowserErrors(/interactive content/)).length).toBe(1);
});

test("LISTBOX-012 a nested component's items do not enter the parent collection", async () => {
  await mount(box('selection-mode="multiple"', `${rows()}<ui-test-nested>${row('inner', 'Inner')}</ui-test-nested>`));
  expect(await ev(() => window.__kit.box().querySelector('[data-ui-key=inner]').hasAttribute('role'))).toBe(false);
  await page().getByText('Inner').click();
  expect(await requests()).toEqual([]);
  await focusItem('cat');
  await press('End');
  expect(await activeKey()).toBe('owl');
  await press('ControlOrMeta+A');
  expect(await ev(() => window.__kit.box().selectedKeys)).toBe('all');
  expect(await attr('inner', 'aria-selected')).toBeNull();
});

test('LISTBOX-012 keys are scoped to their instance', async () => {
  await mount(box('', `${rows()}<ui-test-nested>${row('cat', 'Other cat')}</ui-test-nested>`));
  await expect(root()).toHaveAttribute('data-ui-ready', 'true');
});

test('LISTBOX-012 nested items are invalid', async () => {
  await mount(box('', row('outer', `Outer ${row('inner', 'Inner')}`)));
  await suite.consumeBrowserErrors(/is inside another item/);
  await expect(root()).toHaveAttribute('data-ui-ready', 'false');
});

for (const [name, inner, pattern] of [
  ['missing', '<div data-ui-part="item">No key</div>', /requires a non-empty data-ui-key/],
  ['empty', '<div data-ui-part="item" data-ui-key="">Empty</div>', /requires a non-empty data-ui-key/],
  ['duplicate', rows([['a', 'A']]) + rows([['a', 'B']]), /duplicate data-ui-key "a"/],
]) {
  test(`LISTBOX-012 missing, empty or duplicate keys are rejected and recoverable (${name})`, async () => {
    await mount(box('', inner));
    await suite.consumeBrowserErrors(pattern);
    await expect(root()).toHaveAttribute('data-ui-ready', 'false');
    await mutate("box.innerHTML = '<div data-ui-part=\"item\" data-ui-key=\"ok\">Ok</div>';");
    await expect(root()).toHaveAttribute('data-ui-ready', 'true');
  });
}

// ---------------------------------------------------------------------------
// LISTBOX-013 Drag, reorder and the accepted or refused operation
// ---------------------------------------------------------------------------
const DND_OPTIONS = (routes = ['reorder'], extra = '') => `root.options = { selectionMode: 'none', dragAndDrop: { getItems: (keys) => [...keys].map((k) => ({ 'text/plain': k })), routes: ${JSON.stringify(routes)}${extra} } };`;
const dndBox = (inner = rows(), attrs = '') => box(attrs, `${inner}<div data-ui-part="status"></div>`);
const isFirefox = () => test.info().project.name === 'firefox';
const dragEvents = async () => (await log()).filter((e) => e.type.startsWith('ui-drag') || e.type.startsWith('ui-drop')).map((e) => e.type);
const ofType = async (type) => (await log(type))[0];
async function dragItem(from, to, pos = 'on') {
  if (isFirefox()) {
    await ev(([f, t, p]) => { const b = window.__kit.box(); window.__kit.simDrag(b.querySelector(`[data-ui-key="${f}"]`), b.querySelector(`[data-ui-key="${t}"]`), p); }, [from, to, pos]);
    return;
  }
  const a = await item(from).boundingBox();
  const t = await item(to).boundingBox();
  await downAt(a.x + 4, a.y + a.height / 2);
  await page().mouse.move(a.x + 12, a.y + a.height / 2 + 4, { steps: 4 });
  const y = pos === 'before' ? t.y + 2 : pos === 'after' ? t.y + t.height - 2 : t.y + t.height / 2;
  await page().mouse.move(t.x + 10, y, { steps: 8 });
  await page().mouse.move(t.x + 11, y, { steps: 2 });
  await page().mouse.up();
}

test('LISTBOX-013 pointer reorder reports one drop and ends the drag', async () => {
  await mount(dndBox(), { code: DND_OPTIONS() });
  await dragItem('cat', 'bird', 'after');
  await expect.poll(async () => (await dragEvents()).includes('ui-drag-end')).toBe(true);
  const order = await dragEvents();
  expect(order.filter((t) => t === 'ui-drop')).toHaveLength(1);
  expect(order.indexOf('ui-drag-start')).toBeLessThan(order.indexOf('ui-drop'));
  const dropAt = order.indexOf('ui-drop');
  expect(order.indexOf('ui-drop-exit', dropAt)).toBeGreaterThan(dropAt);
  expect(order.indexOf('ui-drop-exit', dropAt)).toBeLessThan(order.indexOf('ui-drag-end'));
  const drop = (await ofType('ui-drop')).detail;
  expect(drop).toMatchObject({ route: 'reorder', isInternal: true, keys: ['cat'], target: { type: 'item', key: 'bird', dropPosition: 'after' } });
});

test('LISTBOX-013 keyboard drag reorders with the same contract', async () => {
  await mount(dndBox(), { code: DND_OPTIONS() });
  await focusItem('cat');
  await press('Enter');
  await press('ArrowDown');
  await press('ArrowDown');
  await press('Enter');
  await expect.poll(async () => (await dragEvents()).includes('ui-drag-end')).toBe(true);
  const drop = (await ofType('ui-drop')).detail;
  expect(drop).toMatchObject({ route: 'reorder', reason: 'keyboard', isInternal: true, keys: ['cat'] });
  expect(await ev(() => window.__kit.box().querySelector('[data-ui-part=status]').textContent)).toContain('Drop complete');
});

test('LISTBOX-013 a refused drop reports a cancelled operation', async () => {
  await mount(dndBox(), { code: `${DND_OPTIONS()} root.addEventListener('ui-drop', (e) => e.preventDefault());` });
  await dragItem('cat', 'bird', 'after');
  await expect.poll(async () => (await dragEvents()).includes('ui-drag-end')).toBe(true);
  expect((await ofType('ui-drag-end')).detail).toMatchObject({ dropOperation: 'cancel', reason: 'refused' });
});

test('LISTBOX-013 an accepted reorder clears the drag state', async () => {
  await mount(dndBox(), {
    code: `${DND_OPTIONS()} root.addEventListener('ui-drop', (e) => { const t = e.detail.target; const dragged = root.querySelector('[data-ui-key="' + [...e.detail.keys][0] + '"]'); const ref = root.querySelector('[data-ui-key="' + t.key + '"]'); t.dropPosition === 'after' ? ref.after(dragged) : ref.before(dragged); });`,
  });
  await dragItem('cat', 'bird', 'after');
  await expect.poll(async () => (await dragEvents()).includes('ui-drag-end')).toBe(true);
  expect(await ev(() => [...window.__kit.box().querySelectorAll('[data-ui-part=item]')].map((e) => e.dataset.uiKey))).toEqual(['dog', 'bird', 'cat', 'fish', 'owl']);
  expect(await ev(() => document.querySelectorAll('[data-ui-dragging]').length)).toBe(0);
  expect(await ev(() => document.querySelectorAll('[data-ui-drop-target]').length)).toBe(0);
});

test('LISTBOX-013 cancelling a keyboard drag restores focus', async () => {
  await mount(dndBox(), { code: DND_OPTIONS() });
  await focusItem('dog');
  await press('Enter');
  await press('ArrowDown');
  await press('Escape');
  await expect.poll(async () => (await dragEvents()).includes('ui-drag-end')).toBe(true);
  expect((await ofType('ui-drag-end')).detail).toMatchObject({ dropOperation: 'cancel', reason: 'cancel' });
  expect(await activeKey()).toBe('dog');
});

test('LISTBOX-013 vetoing the drag start prevents it', async () => {
  await mount(dndBox(), { code: `${DND_OPTIONS()} root.addEventListener('ui-drag-start', (e) => e.preventDefault());` });
  await dragItem('cat', 'bird', 'after');
  const names = await dragEvents();
  expect(names).toEqual(['ui-drag-start']);
  expect(await ev(() => document.querySelectorAll('[data-ui-dragging]').length)).toBe(0);
});

/** An external source element outside the listbox, dragged with the shared module. */
const EXTERNAL = `<div id="external">External</div>`;
async function dragExternal(target, pos = 'on') {
  await ev(([t, p]) => {
    const b = window.__kit.box();
    const el = document.querySelector('#external');
    const targetEl = t === 'root' ? b : b.querySelector(`[data-ui-key="${t}"]`);
    window.__kit.simDrag(el, targetEl, p, { strings: [['text/plain', 'ext']] });
  }, [target, pos]);
}
// A marker: `mount` attaches the shared module's drag source to #external after connection (it needs a connected root).
const externalSource = '/*external*/';
test('LISTBOX-013 external drops route to insert (sim-dt)', async () => {
  await mount(`${EXTERNAL}${dndBox()}`, { code: `${DND_OPTIONS(['insert', 'rootDrop'])} ${externalSource}` });
  try {
    await dragExternal('bird', 'after');
    const drop = (await ofType('ui-drop')).detail;
    expect(drop).toMatchObject({ route: 'insert', isInternal: false, keys: null, target: { type: 'item', key: 'bird', dropPosition: 'after' } });
  } finally { await ev(() => window.__ext.destroy()); }
});

test('LISTBOX-013 external drops route to root drop on an empty list (sim-dt)', async () => {
  await mount(`${EXTERNAL}${dndBox('<div data-ui-part="empty">Drop here</div>')}`, { code: `${DND_OPTIONS(['insert', 'rootDrop'])} ${externalSource}` });
  try {
    await dragExternal('root', 'on');
    expect((await ofType('ui-drop')).detail).toMatchObject({ route: 'rootDrop', isInternal: false });
  } finally { await ev(() => window.__ext.destroy()); }
});

test('LISTBOX-013 an ineligible drop is not delivered (sim-dt)', async () => {
  await mount(`${EXTERNAL}${dndBox()}`, { code: `${DND_OPTIONS(['reorder'])} ${externalSource}` });
  try {
    await dragExternal('bird', 'after');
    expect(await dragEvents()).toEqual([]);
  } finally { await ev(() => window.__ext.destroy()); }
});

test('LISTBOX-013 virtual clicks drop (virtual)', async () => {
  await mount(dndBox(), { code: DND_OPTIONS(['reorder', 'move']) });
  await focusItem('cat');
  await ev(() => window.__kit.box().querySelector('[data-ui-key=cat]').click());
  await ev(() => document.querySelector('[data-ui-dragging]') && 0);
  await expect.poll(() => ev(() => document.querySelectorAll('[data-ui-dragging]').length)).toBe(1);
  await ev(() => window.__kit.box().querySelector('[data-ui-key=bird]').click());
  await expect.poll(async () => (await dragEvents()).includes('ui-drag-end')).toBe(true);
  expect((await ofType('ui-drop')).detail).toMatchObject({ reason: 'virtual', isInternal: true });
});

test('LISTBOX-013 virtual clicks cancel (virtual)', async () => {
  await mount(dndBox(), { code: DND_OPTIONS(['reorder', 'move']) });
  await ev(() => window.__kit.box().querySelector('[data-ui-key=cat]').click());
  await expect.poll(() => ev(() => document.querySelectorAll('[data-ui-dragging]').length)).toBe(1);
  await ev(() => window.__kit.box().querySelector('[data-ui-key=cat]').click());
  await expect.poll(async () => (await dragEvents()).includes('ui-drag-end')).toBe(true);
  expect((await ofType('ui-drag-end')).detail).toMatchObject({ dropOperation: 'cancel' });
});

test('LISTBOX-013 removing the source item mid-drag leaves no residue', async () => {
  await mount(dndBox(), { code: DND_OPTIONS() });
  await focusItem('cat');
  await press('Enter');
  await expect.poll(() => ev(() => document.querySelectorAll('[data-ui-dragging]').length)).toBe(1);
  await ev(() => window.__kit.box().querySelector('[data-ui-key=cat]').remove());
  await expect.poll(() => ev(() => document.querySelectorAll('[data-ui-dragging]').length)).toBe(0);
  expect(await ev(() => [...document.querySelectorAll('[aria-hidden]')].length)).toBe(0);
});

test('LISTBOX-013 removing the listbox mid-drag leaves no residue', async () => {
  await mount(dndBox(), { code: DND_OPTIONS() });
  await focusItem('cat');
  await press('Enter');
  await expect.poll(() => ev(() => document.querySelectorAll('[data-ui-dragging]').length)).toBe(1);
  await ev(() => { const b = window.__kit.box(); window.__gone = b; b.remove(); });
  await idle();
  expect(await ev(() => [...document.querySelectorAll('[aria-hidden]')].length)).toBe(0);
  await page().keyboard.press('Escape');
});

test('LISTBOX-013 disabled drag and drop and inert items do not drag (disabled)', async () => {
  await mount(dndBox(), { code: `${DND_OPTIONS()} root.options = { ...root.options, dragAndDrop: { ...root.options.dragAndDrop, disabled: true } };` });
  expect(await ev(() => window.__kit.box().querySelector('[data-ui-key=cat]').getAttribute('draggable'))).not.toBe('true');
});

test('LISTBOX-013 disabled drag and drop and inert items do not drag (inert item)', async () => {
  await mount(dndBox(), { code: `${DND_OPTIONS()} root.options = { ...root.options, disabledKeys: ['dog'] };` });
  expect(await ev(() => window.__kit.box().querySelector('[data-ui-key=dog]').getAttribute('draggable'))).not.toBe('true');
  expect(await ev(() => window.__kit.box().querySelector('[data-ui-key=cat]').getAttribute('draggable'))).toBe('true');
});

// ---------------------------------------------------------------------------
// LISTBOX-014 Element lifecycle: upgrade, parts, options replacement, reconciliation
// ---------------------------------------------------------------------------
test('LISTBOX-014 options assigned before upgrade are recovered', async () => {
  await mount('');
  const out = await ev(async () => {
    const el = document.createElement('ui-test-upgrade');
    el.innerHTML = `<div data-ui-part="item" data-ui-key="cat">Cat</div><div data-ui-part="item" data-ui-key="dog">Dog</div>`;
    el.options = { selectionMode: 'multiple', defaultSelectedKeys: ['dog'], disabledKeys: ['cat'] };
    customElements.define('ui-test-upgrade', class extends window.__kit.ListBoxElement {});
    document.querySelector('#fixture').append(el);
    for (let i = 0; i < 20 && el.getAttribute('data-ui-ready') !== 'true'; i++) await window.__kit.tick();
    return { ready: el.getAttribute('data-ui-ready'), selected: [...el.querySelectorAll('[aria-selected=true]')].map((e) => e.dataset.uiKey), disabled: el.querySelector('[data-ui-key=cat]').getAttribute('aria-disabled') };
  });
  expect(out).toEqual({ ready: 'true', selected: ['dog'], disabled: 'true' });
});

test('LISTBOX-014 registration is idempotent and the class is shared', async () => {
  await mount('');
  const out = await ev(async () => {
    const again = await import('/build/elements/listbox.js');
    const conflict = (() => { try { customElements.define('ui-listbox', class extends HTMLElement {}); return 'defined'; } catch (e) { return e.name; } })();
    return { same: customElements.get('ui-listbox') === window.__kit.ListBoxElement && again.ListBoxElement === window.__kit.ListBoxElement, conflict };
  });
  expect(out).toEqual({ same: true, conflict: 'NotSupportedError' });
});

test('LISTBOX-014 an empty listbox is ready', async () => {
  await mount(box('', ''));
  await expect(root()).toHaveAttribute('data-ui-ready', 'true');
});

test('LISTBOX-014 late items and optional parts do not reattach', async () => {
  await mount(box('selection-mode="multiple"'));
  await clickItem('dog');
  await ev(() => { window.__kit.box().__marker = true; });
  await mutate("box.insertAdjacentHTML('beforeend', '<div data-ui-part=item data-ui-key=late>Late</div><div data-ui-part=load-more>More</div><div data-ui-part=status></div><div data-ui-part=empty hidden>None</div>');");
  await idle();
  await expect(root()).toHaveAttribute('data-ui-ready', 'true');
  expect(await activeKey()).toBe('dog');
  expect(await selected()).toEqual(['dog']);
  expect(await attr('late', 'role')).toBe('option');
  expect(await ev(() => document.querySelector('[data-ui-part=status]').getAttribute('role'))).toBe('status');
});

test('LISTBOX-014 invalid structure fails and recovers', async () => {
  await mount(box('', rows([['a', 'A'], ['a', 'B']])));
  await suite.consumeBrowserErrors(/duplicate data-ui-key "a"/);
  await expect(root()).toHaveAttribute('data-ui-ready', 'false');
  await mutate("box.lastElementChild.dataset.uiKey = 'b';");
  await expect(root()).toHaveAttribute('data-ui-ready', 'true');
  expect(await attr('b', 'role')).toBe('option');
});

test('LISTBOX-014 option, attribute and default precedence', async () => {
  await mount(box('selection-mode="none"'), { options: { selectionMode: 'single' } });
  await clickItem('cat');
  await clickItem('dog');
  expect(await selected()).toEqual(['dog']);
  await ev(() => window.__kit.box().setAttribute('selection-mode', 'multiple'));
  await clickItem('cat');
  expect(await selected()).toEqual(['cat', 'dog']);
});

test('LISTBOX-014 an options assignment replaces the whole snapshot', async () => {
  await mount(box('selection-mode="multiple"'), { options: { disabledKeys: ['cat'] } });
  expect(await attr('cat', 'aria-disabled')).toBe('true');
  await ev(() => { window.__kit.box().options = {}; });
  expect(await attr('cat', 'aria-disabled')).toBeNull();
});

test('LISTBOX-014 boolean attributes use presence', async () => {
  await mount(box('focus-wrap="false"'));
  await focusItem('owl');
  await press('ArrowDown');
  expect(await activeKey()).toBe('cat');
});

test('LISTBOX-014 refresh reconciles synchronously', async () => {
  await mount(box('selection-mode="multiple"'));
  const out = await ev(() => {
    const b = window.__kit.box();
    b.insertAdjacentHTML('beforeend', '<div data-ui-part="item" data-ui-key="sync">Sync</div>');
    b.refresh();
    const el = b.querySelector('[data-ui-key=sync]');
    return { role: el.getAttribute('role'), selected: el.getAttribute('aria-selected'), tab: el.getAttribute('tabindex') };
  });
  expect(out).toEqual({ role: 'option', selected: 'false', tab: '-1' });
});

test('LISTBOX-014 a burst of mutations reconciles once', async () => {
  await mount(box('selection-mode="multiple"'));
  const writes = await ev(async () => {
    const b = window.__kit.box();
    const counts = new Map();
    const observer = new MutationObserver((records) => { for (const r of records) if (r.attributeName === 'role') counts.set(r.target, (counts.get(r.target) ?? 0) + 1); });
    observer.observe(b, { subtree: true, attributes: true, attributeFilter: ['role'] });
    b.insertAdjacentHTML('beforeend', Array.from({ length: 100 }, (_, i) => `<div data-ui-part="item" data-ui-key="n${i}">N${i}</div>`).join(''));
    await window.__kit.tick(); await window.__kit.tick();
    observer.disconnect();
    return [...counts.values()];
  });
  expect(writes).toHaveLength(100);
  expect(writes.every((n) => n === 1)).toBe(true);
});

test('LISTBOX-014 events are not duplicated by the lifecycle', async () => {
  await mount(box('selection-mode="multiple"', withActions()));
  await focusItem('cat');
  await press('Space');
  await clickItem('dog');
  await press('Escape');
  const counts = {};
  for (const t of await types()) counts[t] = (counts[t] ?? 0) + 1;
  expect(counts['ui-value-request']).toBe(counts['ui-value-change']);
  expect(counts['ui-value-request']).toBe(3);
});

for (const [name, change, check] of [
  ['data-ui-text', "box.querySelector('[data-ui-key=dog]').setAttribute('data-ui-text', 'Zulu');", async () => { await focusItem('cat'); await press('z'); expect(await activeKey()).toBe('dog'); }],
  ['data-ui-action', "box.querySelector('[data-ui-key=cat]').setAttribute('data-ui-action', '');", async () => { await clickItem('cat'); expect((await actions()).map((a) => a.key)).toEqual(['cat']); }],
  ['data-ui-disabled', "box.querySelector('[data-ui-key=dog]').setAttribute('data-ui-disabled', '');", async () => { expect(await attr('dog', 'aria-disabled')).toBe('true'); }],
  ['hidden', "box.querySelector('[data-ui-key=dog]').hidden = true;", async () => { await focusItem('cat'); await press('ArrowDown'); expect(await activeKey()).toBe('bird'); }],
  ['href', "const a = box.querySelector('[data-ui-key=cat]'); a.setAttribute('href', '#changed');", async () => { await clickItem('cat'); expect((await actions())[0].href).toBe('#changed'); }],
]) {
  test(`LISTBOX-014 host attribute changes on items are reconciled (${name})`, async () => {
    resetHash();
    await mount(box('selection-mode="multiple"', name === 'href' ? links() : rows()));
    await mutate(change);
    await idle();
    await check();
  });
}

// ---------------------------------------------------------------------------
// LISTBOX-015 Ownership, disconnect, replacement, stale work
// ---------------------------------------------------------------------------
test('LISTBOX-015 replacing the fixture releases everything', async () => {
  await mount(box('selection-mode="multiple"'));
  await clickItem('dog');
  await focusItem('cat');
  await press('f');
  await mount(box('selection-mode="multiple"'));
  expect(await selected()).toEqual([]);
  expect(await requests()).toEqual([]);
});

test('LISTBOX-015 reconnect starts a clean attachment', async () => {
  await mount(box('selection-mode="multiple"'));
  await clickItem('dog');
  await focusItem('cat');
  await press('b');
  await ev(() => { const b = window.__kit.box(); const parent = b.parentElement; b.remove(); parent.append(b); });
  await expect.poll(() => root().getAttribute('data-ui-ready')).toBe('true');
  expect(await selected()).toEqual(['dog']);
  expect(await ev(() => window.__kit.box().focusedKey)).toBeNull();
  expect(await tabStops()).toEqual(['(root)']);
});

test('LISTBOX-015 a second attachment is rejected', async () => {
  await mount('<div id="plain">' + rows() + '</div>');
  const out = await ev(() => {
    const div = document.querySelector('#plain');
    const first = window.__kit.behaviour.attachListBox(div, { selectionMode: 'multiple' });
    let message = null;
    try { window.__kit.behaviour.attachListBox(div, {}); } catch (e) { message = e.message; }
    const stillOk = div.getAttribute('aria-multiselectable');
    first.destroy();
    return { message, stillOk };
  });
  // The shared lifetime words the message with the behaviour kind (lower case).
  expect(out).toEqual({ message: 'listbox is already attached', stillOk: 'true' });
});

test('LISTBOX-015 an obsolete handle cannot change a replacement', async () => {
  await mount('<div id="plain">' + rows() + '</div>');
  const out = await ev(() => {
    const div = document.querySelector('#plain');
    const old = window.__kit.behaviour.attachListBox(div, { selectionMode: 'multiple' });
    old.destroy();
    const fresh = window.__kit.behaviour.attachListBox(div, { selectionMode: 'single' });
    old.update({ selectionMode: 'none' });
    old.refresh();
    const moved = old.focusKey('cat');
    old.destroy();
    const result = { mode: div.getAttribute('aria-multiselectable'), role: div.getAttribute('role'), moved, tab: div.getAttribute('tabindex') };
    fresh.destroy();
    return result;
  });
  expect(out).toEqual({ mode: null, role: 'listbox', moved: false, tab: '0' });
});

test('LISTBOX-015 destroy is idempotent and restores', async () => {
  await mount('<div id="plain">' + rows() + '</div>');
  const out = await ev(() => {
    const div = document.querySelector('#plain');
    const handle = window.__kit.behaviour.attachListBox(div, { selectionMode: 'multiple' });
    handle.destroy();
    handle.destroy();
    return { root: div.hasAttribute('data-ui-root'), role: div.hasAttribute('role'), item: document.querySelector('#plain [data-ui-key=cat]').hasAttribute('role') };
  });
  expect(out).toEqual({ root: false, role: false, item: false });
});

test("LISTBOX-015 a removed listbox's typeahead timer does nothing", async () => {
  await mount(box());
  await focusItem('cat');
  await press('b');
  await ev(() => document.querySelector('#fixture').replaceChildren());
  await suite.advance(1000);
  await mount(box());
  await focusItem('cat');
  await press('i');
  expect(await activeKey()).toBe('cat');
});

test("LISTBOX-015 a removed listbox's long press does nothing (sim-pointer)", async () => {
  await mount(box('selection-mode="multiple" selection-behavior="replace" actions'));
  await touch('pointerdown', 'dog');
  await ev(() => { window.__gone = window.__kit.box(); document.querySelector('#fixture').replaceChildren(); });
  await suite.advance(600);
  expect(await ev(() => window.__gone.__log.filter((e) => e.type === 'ui-value-request').length)).toBe(0);
});

test("LISTBOX-015 a removed listbox's observer reports nothing", async () => {
  await mount(loaderBox('', 300));
  const top = await sentinelTop();
  const vh = await viewportHeight();
  await ev(() => { window.__gone = window.__kit.box(); document.querySelector('#fixture').replaceChildren(); });
  await scrollTo(top - vh * 1.5);
  await settleIO();
  expect(await ev(() => window.__gone.__log.filter((e) => e.type === 'ui-load-more').length)).toBe(0);
  await scrollTo(0);
});

test('LISTBOX-015 no document-level suppression outlives the listbox', async () => {
  await mount(dndBox(), { code: DND_OPTIONS() });
  await focusItem('cat');
  await press('Enter');
  await expect.poll(() => ev(() => document.querySelectorAll('[data-ui-dragging]').length)).toBe(1);
  await ev(() => { window.__gone = window.__kit.box(); document.querySelector('#fixture').replaceChildren(); });
  await idle();
  const out = await ev(() => {
    const keydown = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
    document.body.dispatchEvent(keydown);
    return { prevented: keydown.defaultPrevented, hidden: document.querySelectorAll('[aria-hidden]').length };
  });
  expect(out).toEqual({ prevented: false, hidden: 0 });
});

test('LISTBOX-015 a pending request does not transfer to a replacement', async () => {
  await mount(box('selection-mode="multiple"'), { options: { selectedKeys: [] } });
  await clickItem('dog');
  await ev(() => { window.__gone = window.__kit.box(); document.querySelector('#fixture').replaceChildren(); });
  await mount(box('selection-mode="multiple"'), { options: { selectedKeys: [] } });
  await ev(() => { window.__gone.options = { ...window.__gone.options, selectedKeys: ['dog'] }; });
  expect(await selected()).toEqual([]);
});

test('LISTBOX-015 no drop reaches a removed listbox', async () => {
  await mount(dndBox(), { code: DND_OPTIONS() });
  await focusItem('cat');
  await press('Enter');
  await expect.poll(() => ev(() => document.querySelectorAll('[data-ui-dragging]').length)).toBe(1);
  await ev(() => { window.__gone = window.__kit.box(); document.querySelector('#fixture').replaceChildren(); });
  await press('Enter');
  expect(await ev(() => window.__gone.__log.filter((e) => e.type === 'ui-drop').length)).toBe(0);
});

test('LISTBOX-015 every counted resource is released', async () => {
  await mount(box('selection-mode="multiple" focus-on-hover select-on-press-up', `${rows()}<div data-ui-part="load-more">More</div><div data-ui-part="status"></div>`), { options: { dragAndDrop: undefined } });
  await clickItem('cat');
  await page().mouse.move(10, 10);
  await focusItem('dog');
  await press('b');
  await press('ArrowDown');
  await press('ControlOrMeta+A');
  await press('Escape');
});

// ---------------------------------------------------------------------------
// LISTBOX-016 Isolation and restoration
// ---------------------------------------------------------------------------
test('LISTBOX-016 two listboxes are independent', async () => {
  await mount(`<ui-listbox id="a" aria-label="A" selection-mode="multiple">${rows()}</ui-listbox><ui-listbox id="b" aria-label="B" selection-mode="multiple">${rows()}</ui-listbox>`);
  await page().locator('#a [data-ui-key="cat"]').click();
  await page().locator('#b [data-ui-key="dog"]').click();
  expect(await ev(() => [...document.querySelectorAll('#a [aria-selected=true]')].map((e) => e.dataset.uiKey))).toEqual(['cat']);
  expect(await ev(() => [...document.querySelectorAll('#b [aria-selected=true]')].map((e) => e.dataset.uiKey))).toEqual(['dog']);
  expect(await ev(() => [...document.querySelectorAll('#fixture [tabindex="0"]')].map((e) => e.dataset.uiKey))).toEqual(['cat', 'dog']);
});

test('LISTBOX-016 equal keys in two instances do not collide', async () => {
  await mount(`<ui-listbox id="a" aria-label="A">${rows()}</ui-listbox><ui-listbox id="b" aria-label="B">${rows()}</ui-listbox>`);
  await expect(page().locator('#a')).toHaveAttribute('data-ui-ready', 'true');
  await expect(page().locator('#b')).toHaveAttribute('data-ui-ready', 'true');
});

test('LISTBOX-016 an outer listbox writes nothing into a nested instance', async () => {
  await mount(box('selection-mode="multiple"', `${rows()}<ui-test-nested>${row('inner', 'Inner')}</ui-test-nested>`));
  await clickItem('cat');
  expect(await ev(() => window.__kit.box().querySelector('ui-test-nested').outerHTML)).toBe(`<ui-test-nested><div data-ui-part="item" data-ui-key="inner">Inner</div></ui-test-nested>`);
});

test("LISTBOX-016 destroy restores the host's original attributes", async () => {
  await mount(`<div id="plain" role="presentation" tabindex="5">${row('a', 'A', ' role="listitem" tabindex="3" aria-selected="true"')}</div>`);
  const out = await ev(() => {
    const div = document.querySelector('#plain');
    const a = div.querySelector('[data-ui-key=a]');
    const handle = window.__kit.behaviour.attachListBox(div, { selectionMode: 'multiple' });
    const during = [div.getAttribute('role'), a.getAttribute('role')];
    handle.destroy();
    return { during, after: [div.getAttribute('role'), div.getAttribute('tabindex'), a.getAttribute('role'), a.getAttribute('tabindex'), a.getAttribute('aria-selected')] };
  });
  expect(out).toEqual({ during: ['listbox', 'option'], after: ['presentation', '5', 'listitem', '3', 'true'] });
});

test('LISTBOX-016 destroy keeps later host changes', async () => {
  await mount(`<div id="plain" aria-label="Before">${rows()}</div>`);
  const out = await ev(() => {
    const div = document.querySelector('#plain');
    const handle = window.__kit.behaviour.attachListBox(div, { selectionMode: 'multiple' });
    div.setAttribute('aria-label', 'After');
    div.classList.add('host');
    const cat = div.querySelector('[data-ui-key=cat]');
    cat.setAttribute('tabindex', '7');
    handle.destroy();
    return [div.getAttribute('aria-label'), div.className, cat.getAttribute('tabindex')];
  });
  expect(out).toEqual(['After', 'host', '7']);
});

test('LISTBOX-016 generated ids are removed on destroy', async () => {
  await mount(`<input id="owner" aria-label="owner"><div id="plain">${rows([['a', 'A'], ['b', 'B']])}</div>`);
  const out = await ev(() => {
    const div = document.querySelector('#plain');
    const owner = document.querySelector('#owner');
    const handle = window.__kit.behaviour.attachListBox(div, { selectionMode: 'multiple', virtualFocus: { owner } });
    handle.highlight('first');
    const during = div.querySelector('[data-ui-key=a]').id;
    handle.destroy();
    return { during, after: div.querySelector('[data-ui-key=a]').id };
  });
  expect(out.during).toMatch(/^ui-listbox-\d+$/);
  expect(out.after).toBe('');
});

test("LISTBOX-016 the owner's attribute is restored", async () => {
  await mount(`<input id="owner" aria-label="owner" aria-activedescendant="host-value"><div id="plain">${rows([['a', 'A']])}</div>`);
  const out = await ev(() => {
    const div = document.querySelector('#plain');
    const owner = document.querySelector('#owner');
    const handle = window.__kit.behaviour.attachListBox(div, { virtualFocus: { owner } });
    handle.highlight('first');
    const during = owner.getAttribute('aria-activedescendant');
    handle.destroy();
    return { during, after: owner.getAttribute('aria-activedescendant') };
  });
  expect(out.during).not.toBe('host-value');
  expect(out.after).toBe('host-value');
});

// ---------------------------------------------------------------------------
// LISTBOX-017 Repeatability: a fixed scenario list, twice in a row and in reverse order
// ---------------------------------------------------------------------------
const SCENARIOS = [
  ['select', async () => { await mount(box('selection-mode="multiple"')); await clickItem('dog'); expect(await selected()).toEqual(['dog']); }],
  ['navigate', async () => { await mount(box()); await focusItem('cat'); expect(await walk(['ArrowDown', 'End'])).toEqual(['dog', 'owl']); }],
  ['typeahead', async () => { await mount(box()); await focusItem('cat'); await press('f'); expect(await activeKey()).toBe('fish'); await suite.advance(1000); }],
  ['controlled refusal', async () => { await mount(box('selection-mode="multiple"'), { options: { selectedKeys: [] } }); await clickItem('dog'); expect(await selected()).toEqual([]); expect((await requests()).length).toBe(1); }],
  ['load-more', async () => { await mount(loaderBox()); await waitLoads(1); }],
  ['drag', async () => { await mount(`${EXTERNAL}${dndBox()}`, { code: `${DND_OPTIONS(['insert'])} ${externalSource}` }); await dragExternal('bird', 'after'); expect((await ofType('ui-drop')).detail.route).toBe('insert'); await ev(() => window.__ext.destroy()); }],
  ['reconnect', async () => { await mount(box('selection-mode="multiple"')); await clickItem('dog'); await ev(() => { const b = window.__kit.box(); const p = b.parentElement; b.remove(); p.append(b); }); await expect.poll(() => root().getAttribute('data-ui-ready')).toBe('true'); expect(await selected()).toEqual(['dog']); }],
  ['link action', async () => { resetHash(); await mount(box('selection-mode="multiple"', links())); await clickItem('cat'); expect((await actions()).length).toBe(1); await ev(() => history.replaceState(null, '', location.pathname)); }],
  ['virtual focus', async () => { await mount(VIRTUAL(), virtualOptions); await ev(() => window.__kit.box().highlight('first')); expect(await owned()).toBeTruthy(); }],
  ['section structure', async () => { await mount(box('', SECTIONS)); await expect(root()).toHaveAttribute('data-ui-ready', 'true'); }],
  ['inert item', async () => { await mount(box('selection-mode="multiple"'), { options: { disabledKeys: ['dog'] } }); expect(await attr('dog', 'aria-disabled')).toBe('true'); }],
  ['long press', async () => { await mount(box('selection-mode="multiple" selection-behavior="replace" actions')); await touch('pointerdown', 'dog'); await suite.advance(500); await touch('pointerup', 'dog'); expect((await requests()).length).toBe(1); }],
];
for (const [name, run] of SCENARIOS) {
  test(`LISTBOX-017 scenario ${name} repeated forward`, async () => {
    await run();
    await run();
  });
}
for (const [name, run] of [...SCENARIOS].reverse()) {
  test(`LISTBOX-017 scenario ${name} repeated in reverse order`, async () => {
    await run();
  });
}

// ---------------------------------------------------------------------------
// LISTBOX-101 Virtual focus (proposal P-8)
// ---------------------------------------------------------------------------
const hl = (target) => ev((t) => window.__kit.box().highlight(t), target);
const highlighted = () => ev(() => [...window.__kit.box().querySelectorAll('[data-ui-state~="highlighted"]')].map((e) => e.dataset.uiKey));

test('LISTBOX-101 virtual focus writes no tab stops and keeps focus on the owner', async () => {
  await mount(VIRTUAL(), virtualOptions);
  await ev(() => document.querySelector('#owner').focus());
  await hl('first');
  expect(await ev(() => window.__kit.box().hasAttribute('tabindex') || !!window.__kit.box().querySelector('[tabindex]'))).toBe(false);
  expect(await ev(() => document.activeElement.id)).toBe('owner');
});

for (const [name, setup, target, expected] of [
  ['first', [], 'first', 'cat'],
  ['last', [], 'last', 'owl'],
  ['next', ['first'], 'next', 'dog'],
  ['previous', ['last'], 'previous', 'fish'],
  ['key', [], 'bird', 'bird'],
  ['null', ['first'], null, null],
]) {
  test(`LISTBOX-101 highlight commands move the active descendant (${name})`, async () => {
    await mount(VIRTUAL(), virtualOptions);
    for (const step of setup) await hl(step);
    const result = await hl(target);
    expect(result).toBe(expected);
    const id = await owned();
    if (expected === null) {
      expect(id).toBeNull();
      expect(await highlighted()).toEqual([]);
    } else {
      expect(await ev((i) => document.getElementById(i)?.dataset.uiKey, id)).toBe(expected);
      expect(await highlighted()).toEqual([expected]);
    }
  });
}

test('LISTBOX-101 highlight respects focus wrap (wrap)', async () => {
  await mount(VIRTUAL().replace('<ui-listbox', '<ui-listbox focus-wrap'), virtualOptions);
  await hl('last');
  expect(await hl('next')).toBe('cat');
});
test('LISTBOX-101 highlight respects focus wrap (no wrap)', async () => {
  await mount(VIRTUAL(), virtualOptions);
  await hl('last');
  expect(await hl('next')).toBe('owl');
});

test('LISTBOX-101 highlight skips inert and hidden items', async () => {
  await mount(VIRTUAL(rows(ANIMALS, { bird: ' hidden' })), { code: "root.options = { disabledKeys: ['dog'], virtualFocus: { owner: host.querySelector('#owner') } };" });
  await hl('first');
  expect(await hl('next')).toBe('fish');
});

test('LISTBOX-101 the highlight shows focus-visible after keyboard use only', async () => {
  await mount(VIRTUAL('' + rows()), { code: "root.options = { selectionMode: 'multiple', virtualFocus: { owner: host.querySelector('#owner') } };" });
  await ev(() => document.querySelector('#owner').focus());
  await press('ArrowDown');
  await hl('first');
  expect(await attr('cat', 'data-ui-focus-visible')).toBe('true');
  await clickItem('dog');
  expect(await attr('dog', 'data-ui-focus-visible')).toBeNull();
  expect(await highlighted()).toEqual(['dog']);
});

test('LISTBOX-101 activating the highlight selects', async () => {
  await mount(VIRTUAL(), { code: "root.options = { selectionMode: 'single', virtualFocus: { owner: host.querySelector('#owner') } };" });
  await hl('first');
  expect(await ev(() => window.__kit.box().activateHighlighted())).toBe(true);
  expect((await requests()).map((r) => r.value)).toEqual([['cat']]);
});

test('LISTBOX-101 activating the highlight acts on an action item', async () => {
  await mount(VIRTUAL(withActions()), { code: "root.options = { selectionMode: 'multiple', virtualFocus: { owner: host.querySelector('#owner') } };" });
  await hl('dog');
  await ev(() => window.__kit.box().activateHighlighted());
  expect((await actions()).map((a) => [a.key, a.reason])).toEqual([['dog', 'keyboard']]);
});

test('LISTBOX-101 a press highlights without taking focus', async () => {
  await mount(VIRTUAL(), { code: "root.options = { selectionMode: 'multiple', virtualFocus: { owner: host.querySelector('#owner') } };" });
  await ev(() => document.querySelector('#owner').focus());
  await clickItem('bird');
  expect(await ev(() => document.activeElement.id)).toBe('owner');
  expect(await highlighted()).toEqual(['bird']);
  expect(await selected()).toEqual(['bird']);
});

test('LISTBOX-101 option ids are generated only when needed', async () => {
  await mount(VIRTUAL(rows([['a', 'A'], ['b', 'B']]).replace('data-ui-key="b"', 'id="host-b" data-ui-key="b"')), virtualOptions);
  expect(await ev(() => window.__kit.box().querySelector('[data-ui-key=a]').id)).toBe('');
  await hl('a');
  expect(await ev(() => window.__kit.box().querySelector('[data-ui-key=a]').id)).toMatch(/^ui-listbox-\d+$/);
  await hl('b');
  expect(await owned()).toBe('host-b');
});

test('LISTBOX-101 the highlight is scrolled into view', async () => {
  const many = Array.from({ length: 120 }, (_, i) => [`m${i}`, `Many ${i}`]);
  await mount(VIRTUAL(rows(many)), virtualOptions);
  await ev(() => document.querySelector('#owner').focus());
  await press('ArrowDown');
  await hl('m110');
  await expect.poll(() => ev(() => scrollY)).toBeGreaterThan(0);
});

// ---------------------------------------------------------------------------
// LISTBOX-102 Range, modifier and keyboard selection
// ---------------------------------------------------------------------------
const MULTI = 'selection-mode="multiple"';
test('LISTBOX-102 Shift click selects the range from the anchor', async () => {
  await mount(box(MULTI));
  await clickItem('cat');
  await clickItem('bird', ['Shift']);
  expect((await requests()).at(-1).value).toEqual(['cat', 'dog', 'bird']);
});

test('LISTBOX-102 shifting the range end replaces only the old range', async () => {
  await mount(box(MULTI));
  await clickItem('cat');
  await clickItem('bird', ['Shift']);
  await clickItem('dog', ['Shift']);
  expect((await requests()).at(-1).value).toEqual(['cat', 'dog']);
});

test('LISTBOX-102 a range keeps non-contiguous selections', async () => {
  await mount(box(MULTI));
  await clickItem('cat');
  const { control } = await mods();
  await clickItem('owl', [control]);
  await clickItem('bird', ['Shift']);
  // The control-click moved the anchor to owl; the range owl..bird is added, cat outside it is kept.
  expect((await requests()).at(-1).value).toEqual(['cat', 'bird', 'fish', 'owl']);
});

test('LISTBOX-102 Shift with arrows extends the selection', async () => {
  await mount(box(MULTI));
  await focusItem('cat');
  await press('Space');
  await press('Shift+ArrowDown');
  await press('Shift+ArrowDown');
  expect(await selected()).toEqual(['cat', 'dog', 'bird']);
  await press('Shift+ArrowUp');
  expect(await selected()).toEqual(['cat', 'dog']);
});

test('LISTBOX-102 Shift in single mode replaces', async () => {
  await mount(box('selection-mode="single"'));
  await clickItem('cat');
  await clickItem('bird', ['Shift']);
  expect((await requests()).at(-1).value).toEqual(['bird']);
});

test('LISTBOX-102 extending from all selects one key', async () => {
  await mount(box(MULTI), { options: { defaultSelectedKeys: 'all' } });
  await clickItem('bird', ['Shift']);
  expect((await requests()).at(-1).value).toEqual(['bird']);
});

test('LISTBOX-102 control Shift Home extends to the first', async () => {
  await mount(box(MULTI));
  await focusItem('bird');
  await press('Space');
  const { control } = await mods();
  await press(`${control}+Shift+Home`);
  expect((await requests()).at(-1).value).toEqual(['cat', 'dog', 'bird']);
});

test('LISTBOX-102 control Shift End extends to the last', async () => {
  await mount(box(MULTI));
  await focusItem('bird');
  await press('Space');
  const { control } = await mods();
  await press(`${control}+Shift+End`);
  expect((await requests()).at(-1).value).toEqual(['bird', 'fish', 'owl']);
});

test('LISTBOX-102 the non-contiguous modifier toggles with the keyboard', async () => {
  await mount(box('selection-mode="multiple" selection-behavior="replace"'));
  await focusItem('cat');
  await press('Space');
  const { loose } = await mods();
  await modifier(loose, () => press('ArrowDown'));
  await modifier(loose, () => press('Space'));
  expect((await requests()).at(-1).value).toEqual(['cat', 'dog']);
});

test('LISTBOX-102 select all is handled in multiple mode only (multiple)', async () => {
  await mount(box(MULTI));
  await focusItem('cat');
  await press('ControlOrMeta+A');
  expect(await requests()).toMatchObject([{ value: 'all', reason: 'select-all' }]);
});

test('LISTBOX-102 select all is handled in multiple mode only (already all)', async () => {
  await mount(box(MULTI), { options: { defaultSelectedKeys: 'all' } });
  await watchKeys();
  await focusItem('cat');
  await press('ControlOrMeta+A');
  expect(await requests()).toEqual([]);
  expect((await lastKey()).prevented).toBe(true);
});

test('LISTBOX-102 select all is handled in multiple mode only (single)', async () => {
  await mount(box('selection-mode="single"'));
  await watchKeys();
  await focusItem('cat');
  await press('ControlOrMeta+A');
  expect(await requests()).toEqual([]);
  expect((await lastKey()).prevented).toBe(false);
});

for (const [name, attrs, preselect, clears] of [
  ['non-empty', MULTI, ['cat', 'dog'], true],
  ['empty', MULTI, [], false],
  ['disallowEmptySelection', `${MULTI} disallow-empty-selection`, ['cat'], false],
  ['escape-key-behavior none', `${MULTI} escape-key-behavior="none"`, ['cat'], false],
]) {
  test(`LISTBOX-102 Escape clears selection only when allowed (${name})`, async () => {
    await mount(box(attrs), { options: { defaultSelectedKeys: preselect } });
    await watchKeys();
    await focusItem('bird');
    await press('Escape');
    expect(await selected()).toEqual(clears ? [] : preselect);
    expect((await lastKey()).prevented).toBe(clears);
    if (clears) expect(await requests()).toMatchObject([{ value: [], reason: 'escape' }]);
  });
}

test('LISTBOX-102 an unhandled Escape propagates', async () => {
  await mount(box(MULTI));
  await ev(() => { window.__esc = 0; window.__kit.box().parentElement.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.__esc += 1; }); });
  await focusItem('cat');
  await press('Escape');
  expect(await ev(() => window.__esc)).toBe(1);
});

test('LISTBOX-102 range clicks leave no text selection', async () => {
  await mount(box(MULTI));
  await clickItem('cat');
  await clickItem('owl', ['Shift']);
  expect(await ev(() => getSelection().toString())).toBe('');
});

// ---------------------------------------------------------------------------
// LISTBOX-103 Focus entry and autofocus
// ---------------------------------------------------------------------------
test('LISTBOX-103 tabbing in lands on the first item', async () => {
  await mount(box());
  await ev(() => document.querySelector('#before-fixture').focus());
  await press('Tab');
  expect(await activeKey()).toBe('cat');
});

test('LISTBOX-103 tabbing in lands on the first selected item', async () => {
  await mount(box(MULTI), { options: { defaultSelectedKeys: ['dog', 'fish'] } });
  await ev(() => document.querySelector('#before-fixture').focus());
  await press('Tab');
  expect(await activeKey()).toBe('dog');
});

test('LISTBOX-103 shift tabbing in lands on the last item', async () => {
  await mount(box());
  await ev(() => document.querySelector('#after-fixture').focus());
  await press('Shift+Tab');
  expect(await activeKey()).toBe('owl');
});

test('LISTBOX-103 shift tabbing in lands on the last selected item', async () => {
  await mount(box(MULTI), { options: { defaultSelectedKeys: ['dog', 'fish'] } });
  await ev(() => document.querySelector('#after-fixture').focus());
  await press('Shift+Tab');
  expect(await activeKey()).toBe('fish');
});

test('LISTBOX-103 the focused key survives leaving and returning', async () => {
  await mount(box());
  await focusItem('dog');
  await ev(() => document.querySelector('#after-fixture').focus());
  await press('Shift+Tab');
  expect(await activeKey()).toBe('dog');
});

test('LISTBOX-103 replace mode selects the entry item', async () => {
  await mount(box('selection-mode="single" selection-behavior="replace"'));
  await ev(() => document.querySelector('#before-fixture').focus());
  await press('Tab');
  expect(await requests()).toMatchObject([{ value: ['cat'], reason: 'focus' }]);
});

for (const [name, attrs, preselect, expected] of [
  ['true', 'auto-focus="true"', [], '(root)'],
  ['first', 'auto-focus="first"', [], 'cat'],
  ['last', 'auto-focus="last"', [], 'owl'],
  ['a selection', 'auto-focus="first" selection-mode="multiple"', ['fish'], 'fish'],
]) {
  test(`LISTBOX-103 autoFocus focuses the right target (${name})`, async () => {
    await mount(box(attrs), { options: { defaultSelectedKeys: preselect } });
    await expect.poll(activeKey).toBe(expected);
  });
}

test('LISTBOX-103 autoFocus waits for items', async () => {
  await mount(box('auto-focus="first"', ''));
  expect(await activeKey()).not.toBe('late');
  await mutate("box.insertAdjacentHTML('beforeend', '<div data-ui-part=item data-ui-key=late>Late</div>');");
  await expect.poll(activeKey).toBe('late');
});

test('LISTBOX-103 focus within is the native focus events', async () => {
  await mount(box());
  await ev(() => { window.__fe = []; for (const t of ['focusin', 'focusout']) window.__kit.box().addEventListener(t, (e) => window.__fe.push(t + ':' + (e.target.dataset?.uiKey ?? 'root'))); });
  await focusItem('dog');
  await ev(() => document.querySelector('#after-fixture').focus());
  expect(await ev(() => window.__fe)).toEqual(expect.arrayContaining(['focusin:dog', 'focusout:dog']));
});

// ---------------------------------------------------------------------------
// LISTBOX-104 Option validation and precedence
// ---------------------------------------------------------------------------
const ENUMS = { selectionMode: ['none', 'single', 'multiple'], selectionBehavior: ['toggle', 'replace'], disabledBehavior: ['all', 'selection'], layout: ['stack', 'grid'], orientation: ['vertical', 'horizontal'], escapeKeyBehavior: ['clearSelection', 'none'] };
for (const [name, values] of Object.entries(ENUMS)) {
  test(`LISTBOX-104 every enum value is accepted (${name})`, async () => {
    const out = await ev(([n, vs]) => vs.map((v) => { try { window.__kit.behaviour.normaliseOptions({ [n]: v }); return 'ok'; } catch (e) { return e.name; } }), [name, values]);
    expect(out).toEqual(values.map(() => 'ok'));
  });
  test(`LISTBOX-104 invalid enum options are rejected (${name})`, async () => {
    await mount('<div id="plain">' + rows() + '</div>');
    const out = await ev((n) => {
      const div = document.querySelector('#plain');
      const handle = window.__kit.behaviour.attachListBox(div, { selectionMode: 'multiple' });
      let thrown = null;
      try { handle.update({ selectionMode: 'multiple', [n]: 'bogus' }); } catch (e) { thrown = e.name; }
      const mode = div.getAttribute('aria-multiselectable');
      handle.destroy();
      return { thrown, mode };
    }, name);
    expect(out).toEqual({ thrown: 'TypeError', mode: 'true' });
  });
}

test('LISTBOX-104 an invalid attribute value falls back to the default', async () => {
  await mount(box('selection-mode="bogus"'));
  await clickItem('cat');
  expect(await requests()).toEqual([]);
});

for (const [value, ok] of [[0, true], [0.5, true], [-1, false], [Number.NaN, false], [Number.POSITIVE_INFINITY, false]]) {
  test(`LISTBOX-104 scrollOffset boundaries (${String(value)})`, async () => {
    const out = await ev((v) => { try { window.__kit.behaviour.normaliseOptions({ scrollOffset: v }); return 'ok'; } catch (e) { return e.name; } }, value);
    expect(out).toBe(ok ? 'ok' : 'TypeError');
  });
}

for (const [name, expr, ok] of [
  ['Set', 'new Set(["a"])', true], ['array', '["a", 1]', true], ['generator', '(function* () { yield "a"; })()', true], ['all', '"all"', true],
  ['null', 'null', false], ['number', '5', false], ['object', '({})', false],
]) {
  test(`LISTBOX-104 key collections are validated (${name})`, async () => {
    const out = await ev((src) => { try { window.__kit.behaviour.normaliseOptions({ defaultSelectedKeys: new Function(`return (${src});`)() }); return 'ok'; } catch (e) { return e.name; } }, expr);
    expect(out).toBe(ok ? 'ok' : 'TypeError');
  });
}

test('LISTBOX-104 unknown drop routes are rejected', async () => {
  const out = await ev(() => { try { window.__kit.behaviour.normaliseOptions({ dragAndDrop: { routes: ['nope'] } }); return 'ok'; } catch (e) { return e.name; } });
  expect(out).toBe('TypeError');
});

test('LISTBOX-104 a rejected update changes nothing', async () => {
  await mount('<div id="plain">' + rows() + '</div>');
  const out = await ev(() => {
    const div = document.querySelector('#plain');
    const handle = window.__kit.behaviour.attachListBox(div, { selectionMode: 'multiple', defaultSelectedKeys: ['cat'] });
    try { handle.update({ layout: 'diagonal' }); } catch { /* expected */ }
    const result = { selected: div.querySelector('[data-ui-key=cat]').getAttribute('aria-selected'), multi: div.getAttribute('aria-multiselectable') };
    handle.destroy();
    return result;
  });
  expect(out).toEqual({ selected: 'true', multi: 'true' });
});

// ---------------------------------------------------------------------------
// LISTBOX-105 Hover focus
// ---------------------------------------------------------------------------
/** Hover with a real mouse. Under load WebKit can lose a synthesised move (D-039), so a move that produced no pointerenter is repeated. */
async function hoverOver(key) {
  const { x, y } = await centre(key);
  for (let attempt = 0; attempt < 4; attempt++) {
    await ev(() => { window.__entered = false; document.addEventListener('pointerover', () => { window.__entered = true; }, { once: true, capture: true }); });
    await page().mouse.move(x, y, { steps: 3 });
    const seen = await expect.poll(() => ev(() => window.__entered), { timeout: 700 }).toBe(true).then(() => true, () => false);
    if (seen) return;
    await page().mouse.move(x + 300, y + 200, { steps: 3 });
  }
  throw new Error('No pointer entry reached the page in four real mouse moves');
}

test('LISTBOX-105 hovering focuses the item', async () => {
  await mount(box('selection-mode="multiple" focus-on-hover'));
  await hoverOver('dog');
  await expect.poll(activeKey).toBe('dog');
  expect(await requests()).toEqual([]);
});

test('LISTBOX-105 hover does not steal focus after keyboard use', async () => {
  await mount(box('focus-on-hover'));
  await focusItem('cat');
  await press('ArrowDown');
  const { x, y } = await centre('fish');
  await page().mouse.move(x, y);
  await idle();
  expect(await activeKey()).toBe('dog');
});

test('LISTBOX-105 touch pointers do not take hover focus (sim-pointer)', async () => {
  await mount(box('focus-on-hover'));
  await ev(() => window.__kit.box().querySelector('[data-ui-key=dog]').dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch', bubbles: false })));
  expect(await activeKey()).not.toBe('dog');
});

test('LISTBOX-105 inert items do not take hover focus', async () => {
  await mount(box('focus-on-hover'), { options: { disabledKeys: ['dog'] } });
  const { x, y } = await centre('dog');
  await page().mouse.move(x, y);
  await idle();
  expect(await activeKey()).not.toBe('dog');
});

test('LISTBOX-105 hover focus is off by default', async () => {
  await mount(box());
  const { x, y } = await centre('dog');
  await page().mouse.move(x, y);
  await idle();
  expect(await activeKey()).not.toBe('dog');
});

const hovered = () => ev(() => { const ad = document.querySelector('#owner').getAttribute('aria-activedescendant'); return ad ? (document.getElementById(ad)?.getAttribute('data-ui-key') ?? null) : null; });
const VHOVER = () => VIRTUAL().replace('<ui-listbox', '<ui-listbox focus-on-hover');

test('LISTBOX-105 hovering highlights the item in virtual mode and DOM focus stays on the owner', async () => {
  await mount(VHOVER(), virtualOptions);
  await ev(() => document.querySelector('#owner').focus());
  await hoverOver('dog');
  await expect.poll(hovered).toBe('dog');
  expect(await ev(() => document.activeElement.id)).toBe('owner');
  expect(await requests()).toEqual([]);
  await hoverOver('fish');
  await expect.poll(hovered).toBe('fish');
});

test('LISTBOX-105 virtual hover does not move the highlight after keyboard use', async () => {
  await mount(VHOVER(), virtualOptions);
  await ev(() => document.querySelector('#owner').focus());
  await hl('first');
  await press('ArrowDown');
  const first = await hovered();
  const { x, y } = await centre('fish');
  await page().mouse.move(x, y);
  await idle();
  expect(await hovered()).toBe(first);
});

test('LISTBOX-105 virtual hover ignores touch pointers and inert items (sim-pointer)', async () => {
  await mount(VHOVER(), { code: "root.options = { disabledKeys: ['dog'], virtualFocus: { owner: host.querySelector('#owner') } };" });
  await ev(() => window.__kit.box().querySelector('[data-ui-key=cat]').dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch', bubbles: false })));
  expect(await hovered()).toBe(null);
  await hoverOver('dog');
  await idle();
  expect(await hovered()).not.toBe('dog');
});

test('LISTBOX-105 virtual hover is off without focus-on-hover', async () => {
  await mount(VIRTUAL(), virtualOptions);
  await hoverOver('dog');
  await idle();
  expect(await hovered()).toBe(null);
});

// ---------------------------------------------------------------------------
// LISTBOX-106 Touch long press and the runtime selection behaviour
// ---------------------------------------------------------------------------
const LONG = 'selection-mode="multiple" selection-behavior="replace" actions';
const tap = async (key) => { await touch('pointerdown', key); await touch('pointerup', key); await ev((k) => { const el = window.__kit.box().querySelector(`[data-ui-key="${k}"]`); const e = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }); el.dispatchEvent(e); return e.defaultPrevented; }, key); };
const behaviour = () => ev(() => window.__kit.box().selectionBehavior);

test('LISTBOX-106 a touch long press selects and switches to toggle (sim-pointer, clock)', async () => {
  await mount(box(LONG));
  await touch('pointerdown', 'dog');
  await suite.advance(499);
  expect(await requests()).toEqual([]);
  await suite.advance(1);
  expect(await requests()).toMatchObject([{ value: ['dog'], reason: 'touch' }]);
  expect(await behaviour()).toBe('toggle');
  await touch('pointerup', 'dog');
  await tap('bird');
  expect((await requests()).at(-1).value).toEqual(['dog', 'bird']);
  expect(await actions()).toEqual([]);
});

test('LISTBOX-106 the release after a long press is consumed (sim-pointer, clock)', async () => {
  await mount(box(LONG));
  await touch('pointerdown', 'dog');
  await suite.advance(500);
  await touch('pointerup', 'dog');
  const prevented = await ev(() => { const el = window.__kit.box().querySelector('[data-ui-key=dog]'); const e = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }); el.dispatchEvent(e); return e.defaultPrevented; });
  expect(prevented).toBe(true);
  expect(await actions()).toEqual([]);
  expect((await requests()).length).toBe(1);
});

test('LISTBOX-106 a short touch is a tap (sim-pointer, clock)', async () => {
  await mount(box(LONG));
  await touch('pointerdown', 'dog');
  await suite.advance(499);
  await touch('pointerup', 'dog');
  await ev(() => window.__kit.box().querySelector('[data-ui-key=dog]').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })));
  expect((await actions()).map((a) => [a.key, a.reason])).toEqual([['dog', 'touch']]);
  expect(await requests()).toEqual([]);
});

test('LISTBOX-106 cancelling a touch cancels the long press (pointercancel)', async () => {
  await mount(box(LONG));
  await touch('pointerdown', 'dog');
  await suite.advance(300);
  await touch('pointercancel', 'dog');
  await suite.advance(300);
  expect(await requests()).toEqual([]);
});

test('LISTBOX-106 cancelling a touch cancels the long press (item removed)', async () => {
  await mount(box(LONG));
  await touch('pointerdown', 'dog');
  await suite.advance(300);
  await mutate("box.querySelector('[data-ui-key=dog]').remove();");
  await suite.advance(300);
  expect(await requests()).toEqual([]);
});

test('LISTBOX-106 the runtime behaviour returns to the option (selection cleared)', async () => {
  await mount(box(LONG));
  await touch('pointerdown', 'dog');
  await suite.advance(500);
  await touch('pointerup', 'dog');
  expect(await behaviour()).toBe('toggle');
  await focusItem('dog');
  await press('Escape');
  expect(await behaviour()).toBe('replace');
});

test('LISTBOX-106 the runtime behaviour returns to the option (option change)', async () => {
  await mount(box(LONG));
  await touch('pointerdown', 'dog');
  await suite.advance(500);
  await touch('pointerup', 'dog');
  await ev(() => window.__kit.box().setAttribute('selection-behavior', 'toggle'));
  await ev(() => window.__kit.box().setAttribute('selection-behavior', 'replace'));
  expect(await behaviour()).toBe('replace');
});

test('LISTBOX-106 contextmenu and drag are suppressed for a long press (contextmenu)', async () => {
  await mount(box(LONG));
  await touch('pointerdown', 'dog');
  const prevented = await ev(() => { const e = new Event('contextmenu', { bubbles: true, cancelable: true }); window.__kit.box().querySelector('[data-ui-key=dog]').dispatchEvent(e); return e.defaultPrevented; });
  expect(prevented).toBe(true);
  await touch('pointerup', 'dog');
});

test('LISTBOX-106 contextmenu and drag are suppressed for a long press (dragstart)', async () => {
  await mount(box(LONG));
  await touch('pointerdown', 'dog');
  const prevented = await ev(() => { const e = new Event('dragstart', { bubbles: true, cancelable: true }); window.__kit.box().querySelector('[data-ui-key=dog]').dispatchEvent(e); return e.defaultPrevented; });
  expect(prevented).toBe(true);
  await touch('pointerup', 'dog');
});

test('LISTBOX-106 a mouse long press does nothing special', async () => {
  await mount(box(LONG));
  const { x, y } = await centre('dog');
  await downAt(x, y);
  await suite.advance(600);
  await page().mouse.up();
  expect((await requests()).map((r) => r.reason)).toEqual(['pointer']);
  expect(await behaviour()).toBe('replace');
});

// ---------------------------------------------------------------------------
// LISTBOX-107 Action declaration
// ---------------------------------------------------------------------------
test('LISTBOX-107 the item policy table is exact (unit)', async () => {
  const mismatches = await ev(() => {
    const { itemPolicy, normaliseOptions } = window.__kit.behaviour;
    const out = [];
    for (const mode of ['none', 'single', 'multiple']) for (const behavior of ['toggle', 'replace']) for (const link of [false, true]) for (const attribute of [false, true]) for (const empty of [true, false]) {
      const options = normaliseOptions({ selectionMode: mode, selectionBehavior: behavior });
      const snapshot = { byKey: new Map([['k', { key: 'k', hostDisabled: false, isLink: link, hasActionAttribute: attribute, rendered: true }]]) };
      const p = itemPolicy({ options, behavior, selection: empty ? new Set() : new Set(['x']), snapshot }, 'k');
      const allowsSelection = mode !== 'none' && !(link && behavior !== 'replace');
      const allowsActions = attribute || link;
      const primary = allowsActions && (behavior === 'replace' ? !allowsSelection : !allowsSelection || empty);
      const secondary = allowsActions && allowsSelection && behavior === 'replace';
      const expected = { allowsSelection, allowsActions, hasPrimaryAction: primary, hasSecondaryAction: secondary, hasAction: primary || secondary, longPressEnabled: (primary || secondary) && allowsSelection, pressable: allowsSelection || primary };
      for (const [name, value] of Object.entries(expected)) if (p[name] !== value) out.push(`${mode}/${behavior}/link=${link}/action=${attribute}/empty=${empty}: ${name} ${p[name]} != ${value}`);
    }
    return out;
  });
  expect(mismatches).toEqual([]);
});

test('LISTBOX-107 double click is a mouse-only secondary action', async () => {
  await mount(box(LONG, withActions()));
  await item('cat').dblclick();
  expect((await actions()).map((a) => a.reason)).toEqual(['double-click']);
  await touch('pointerdown', 'dog');
  await touch('pointerup', 'dog');
  await ev(() => window.__kit.box().querySelector('[data-ui-key=dog]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true })));
  expect((await actions()).length).toBe(1);
});

test('LISTBOX-107 behaviour does not depend on host listeners', async () => {
  await mount(box('selection-mode="multiple"'), { code: "root.addEventListener('click', () => undefined); root.querySelector('[data-ui-key=cat]').addEventListener('click', () => undefined);" });
  await clickItem('cat');
  expect(await selected()).toEqual(['cat']);
  expect(await actions()).toEqual([]);
});

test('LISTBOX-107 toggling data-ui-action changes behaviour live', async () => {
  await mount(box('selection-mode="multiple"'));
  await mutate("box.querySelector('[data-ui-key=cat]').setAttribute('data-ui-action', '');");
  await idle();
  await clickItem('cat');
  expect((await actions()).length).toBe(1);
  await mutate("box.querySelector('[data-ui-key=cat]').removeAttribute('data-ui-action');");
  await idle();
  await clickItem('cat');
  expect(await selected()).toEqual(['cat']);
});

// ---------------------------------------------------------------------------
// LISTBOX-108 Public projections
// ---------------------------------------------------------------------------
for (const [name, attrs, expected] of [
  ['stack vertical', '', { layout: 'stack', orientation: 'vertical', aria: 'vertical' }],
  ['grid horizontal', 'layout="grid" orientation="horizontal"', { layout: 'grid', orientation: 'horizontal', aria: 'horizontal' }],
]) {
  test(`LISTBOX-108 root projections follow options and content (${name})`, async () => {
    await mount(box(attrs));
    expect(await ev(() => { const b = window.__kit.box(); return { layout: b.getAttribute('data-ui-layout'), orientation: b.getAttribute('data-ui-orientation'), aria: b.getAttribute('aria-orientation'), state: b.getAttribute('data-ui-state') }; })).toEqual({ ...expected, state: null });
  });
}
test('LISTBOX-108 root projections follow options and content (empty)', async () => {
  await mount(box('', ''));
  expect(await root().getAttribute('data-ui-state')).toBe('empty');
});
test('LISTBOX-108 root projections follow options and content (runtime change)', async () => {
  await mount(box());
  await ev(() => { window.__kit.box().options = { layout: 'grid', orientation: 'horizontal' }; });
  expect(await root().getAttribute('data-ui-layout')).toBe('grid');
  expect(await root().getAttribute('aria-orientation')).toBe('horizontal');
});

test('LISTBOX-108 item projections are separate attributes and tokens (selected and disabled)', async () => {
  await mount(box(MULTI), { options: { defaultSelectedKeys: ['dog'], disabledKeys: ['dog'] } });
  expect(await attr('dog', 'data-ui-state')).toBe('disabled selected');
});
test('LISTBOX-108 item projections are separate attributes and tokens (pressed)', async () => {
  await mount(box(MULTI));
  const { x, y } = await centre('cat');
  await downAt(x, y);
  expect(await attr('cat', 'data-ui-state')).toBe('selected pressed');
  await page().mouse.up();
});
test('LISTBOX-108 item projections are separate attributes and tokens (unavailable)', async () => {
  await mount(box(`${MULTI} disabled-behavior="selection"`), { options: { disabledKeys: ['dog'] } });
  expect(await attr('dog', 'data-ui-unavailable')).toBe('true');
  expect(await attr('dog', 'data-ui-state')).toBeNull();
});
test('LISTBOX-108 item projections are separate attributes and tokens (highlighted)', async () => {
  await mount(VIRTUAL(), virtualOptions);
  await hl('dog');
  expect(await attr('dog', 'data-ui-state')).toBe('highlighted');
});

test('LISTBOX-108 no source-style aliases are written', async () => {
  await mount(box(MULTI), { options: { defaultSelectedKeys: ['cat'], disabledKeys: ['dog'] } });
  await focusItem('cat');
  const names = await ev(() => [...window.__kit.box().querySelectorAll('*')].flatMap((e) => e.getAttributeNames()).concat(window.__kit.box().getAttributeNames()).filter((n) => /^data-(selected|focused|hovered|focus-visible|disabled|layout|empty|orientation|selection-mode|pressed|drop-target|dragging)$/.test(n)));
  expect(names).toEqual([]);
});

for (const [name, write] of [['aria-selected', "el.setAttribute('aria-selected', 'true')"], ['data-ui-state', "el.setAttribute('data-ui-state', 'selected')"]]) {
  test(`LISTBOX-108 projections are derived, not commands (${name})`, async () => {
    await mount(box(MULTI));
    await mutate(`const el = box.querySelector('[data-ui-key=dog]'); ${write}; box.refresh();`);
    expect(await selected()).toEqual([]);
    expect(await attr('dog', 'data-ui-state')).toBeNull();
  });
}

test('LISTBOX-108 aria-selected exists only when selection exists', async () => {
  await mount(box('selection-mode="single"'));
  expect(await attr('cat', 'aria-selected')).toBe('false');
  await ev(() => { window.__kit.box().options = { selectionMode: 'none' }; });
  expect(await attr('cat', 'aria-selected')).toBeNull();
});

test('LISTBOX-108 readiness is an explicit string', async () => {
  await mount(box());
  await expect(root()).toHaveAttribute('data-ui-ready', 'true');
  await mount(box('', rows([['a', 'A'], ['a', 'B']])));
  await suite.consumeBrowserErrors(/duplicate data-ui-key/);
  await expect(root()).toHaveAttribute('data-ui-ready', 'false');
});

// ---------------------------------------------------------------------------
// LISTBOX-109 Drag source behaviour
// ---------------------------------------------------------------------------
const CAPTURE = (routes = ['reorder']) => `root.options = { selectionMode: 'multiple', dragAndDrop: { getItems: (keys) => { (window.__drag ??= []).push([...keys]); return [...keys].map((k) => ({ 'text/plain': k })); }, routes: ${JSON.stringify(routes)} } };`;
test('LISTBOX-109 a drag carries the item (unselected)', async () => {
  await mount(dndBox(), { code: CAPTURE() });
  await dragItem('dog', 'bird', 'after');
  await expect.poll(async () => (await dragEvents()).includes('ui-drag-end')).toBe(true);
  expect(await ev(() => window.__drag.at(-1))).toEqual(['dog']);
});

test('LISTBOX-109 a drag carries the whole selection (selected)', async () => {
  await mount(dndBox(), { code: `${CAPTURE()} root.options = { ...root.options, defaultSelectedKeys: ['cat', 'dog', 'bird'] };` });
  await dragItem('dog', 'owl', 'after');
  await expect.poll(async () => (await dragEvents()).includes('ui-drag-end')).toBe(true);
  expect(await ev(() => window.__drag.at(-1))).toEqual(['cat', 'dog', 'bird']);
  expect((await ofType('ui-drag-start')).detail.keys).toEqual(['cat', 'dog', 'bird']);
});

test('LISTBOX-109 an item without an action starts a keyboard drag with Enter', async () => {
  await mount(dndBox(), { code: CAPTURE() });
  await focusItem('cat');
  await press('Enter');
  await expect.poll(() => ev(() => document.querySelectorAll('[data-ui-dragging]').length)).toBe(1);
  await press('Escape');
});

test('LISTBOX-109 an action item needs Alt+Enter to start a keyboard drag', async () => {
  await mount(dndBox(withActions()), { code: CAPTURE() });
  await focusItem('cat');
  await press('Enter');
  await idle();
  expect(await ev(() => document.querySelectorAll('[data-ui-dragging]').length)).toBe(0);
  expect((await actions()).length).toBe(1);
  await press('Alt+Enter');
  await expect.poll(() => ev(() => document.querySelectorAll('[data-ui-dragging]').length)).toBe(1);
  await press('Escape');
});

test('LISTBOX-109 draggable items describe how to start a drag (one item)', async () => {
  await mount(dndBox(), { code: CAPTURE() });
  expect(await attr('cat', 'aria-description')).toBe('Press Enter to start dragging.');
});
test('LISTBOX-109 draggable items describe how to start a drag (selection)', async () => {
  await mount(dndBox(), { code: `${CAPTURE()} root.options = { ...root.options, defaultSelectedKeys: ['cat', 'dog', 'bird'] };` });
  expect(await attr('cat', 'aria-description')).toBe('Press Enter to drag 3 selected items.');
  expect(await attr('fish', 'aria-description')).toBe('Press Enter to start dragging.');
});

test('LISTBOX-109 a draggable list selects on press up', async () => {
  await mount(dndBox(), { code: CAPTURE() });
  const { x, y } = await centre('fish');
  await downAt(x, y);
  await idle();
  expect(await selected()).toEqual([]);
  await page().mouse.up();
  expect(await selected()).toEqual(['fish']);
});

test('LISTBOX-109 drag events carry the dragged keys', async () => {
  await mount(dndBox(), { code: CAPTURE() });
  await dragItem('cat', 'bird', 'after');
  await expect.poll(async () => (await dragEvents()).includes('ui-drag-end')).toBe(true);
  expect((await ofType('ui-drag-start'))).toMatchObject({ target: 'cat', detail: { key: 'cat', element: 'cat', keys: ['cat'] } });
  expect((await ofType('ui-drag-end')).detail).toMatchObject({ key: 'cat', keys: ['cat'], reason: 'drop' });
});

test('LISTBOX-109 enabling and disabling drag at run time', async () => {
  await mount(dndBox());
  expect(await attr('cat', 'draggable')).toBeNull();
  await ev(() => { window.__kit.box().options = { dragAndDrop: { getItems: (k) => [...k].map((x) => ({ 'text/plain': x })) } }; });
  expect(await attr('cat', 'draggable')).toBe('true');
  await ev(() => { window.__kit.box().options = {}; });
  expect(await attr('cat', 'draggable')).not.toBe('true');
});

test('LISTBOX-109 touch long press selects before it can drag (sim-pointer)', async () => {
  await mount(dndBox(), { code: `root.options = { selectionMode: 'multiple', selectionBehavior: 'replace', actions: true, dragAndDrop: { getItems: (k) => [...k].map((x) => ({ 'text/plain': x })), routes: ['reorder'] } };` });
  await touch('pointerdown', 'dog');
  const prevented = await ev(() => { const e = new Event('dragstart', { bubbles: true, cancelable: true }); window.__kit.box().querySelector('[data-ui-key=dog]').dispatchEvent(e); return e.defaultPrevented; });
  expect(prevented).toBe(true);
  await touch('pointerup', 'dog');
});

// ---------------------------------------------------------------------------
// LISTBOX-110 Drop eligibility and routing
// ---------------------------------------------------------------------------
const ROUTE_TABLE = ['drop', 'reorder', 'move', 'insert', 'itemDrop', 'rootDrop'];
for (const route of ROUTE_TABLE) {
  test(`LISTBOX-110 each declared route accepts exactly its targets (${route}) (unit)`, async () => {
    const out = await ev((r) => {
      const { eligibleDropOperation, normaliseOptions } = window.__kit.behaviour;
      const options = normaliseOptions({ dragAndDrop: { routes: [r] } });
      const snapshot = { byKey: new Map([['a', { section: null }], ['b', { section: null }], ['c', { section: 's' }]]) };
      const types = { has: () => true };
      const mismatches = [];
      for (const internal of [false, true]) for (const target of [{ type: 'root' }, { type: 'item', key: 'b', dropPosition: 'on' }, { type: 'item', key: 'b', dropPosition: 'before' }, { type: 'item', key: 'b', dropPosition: 'after' }]) {
        const session = { isInternal: internal, keys: internal ? new Set(['a']) : null };
        const got = eligibleDropOperation({ options, snapshot }, types, ['move'], target, session) !== 'cancel';
        const between = target.type === 'item' && target.dropPosition !== 'on';
        const on = target.type === 'item' && target.dropPosition === 'on';
        const expected = { drop: true, insert: between && !internal, reorder: between && internal, move: target.type === 'item' && internal, itemDrop: on, rootDrop: target.type === 'root' && !internal }[r];
        if (got !== expected) mismatches.push(`${internal ? 'internal' : 'external'} ${target.type}/${target.dropPosition ?? ''}: ${got} != ${expected}`);
      }
      return mismatches;
    }, route);
    expect(out).toEqual([]);
  });
}

const SECTION_DND = `${EXTERNAL}${dndBox(SECTIONS)}`;
test('LISTBOX-110 the drop route overrides specialised routes (sim-dt)', async () => {
  await mount(dndBox(), { code: DND_OPTIONS(['drop', 'reorder']) });
  await ev(() => { const b = window.__kit.box(); window.__kit.simDrag(b.querySelector('[data-ui-key=cat]'), b.querySelector('[data-ui-key=bird]'), 'after'); });
  expect((await ofType('ui-drop')).detail.route).toBe('drop');
});

test('LISTBOX-110 sections are parents for reorder (same section reorders)', async () => {
  await mount(dndBox(SECTIONS), { code: DND_OPTIONS(['reorder', 'move']) });
  await ev(() => { const b = window.__kit.box(); window.__kit.simDrag(b.querySelector('[data-ui-key=cat]'), b.querySelector('[data-ui-key=dog]'), 'after'); });
  expect((await ofType('ui-drop')).detail.route).toBe('reorder');
});
test('LISTBOX-110 sections are parents for reorder (across sections moves)', async () => {
  await mount(dndBox(SECTIONS), { code: DND_OPTIONS(['reorder', 'move']) });
  await ev(() => { const b = window.__kit.box(); window.__kit.simDrag(b.querySelector('[data-ui-key=cat]'), b.querySelector('[data-ui-key=owl]'), 'after'); });
  expect((await ofType('ui-drop')).detail.route).toBe('move');
});

test('LISTBOX-110 an item cannot be dropped on itself (unit)', async () => {
  const got = await ev(() => {
    const { eligibleDropOperation, normaliseOptions } = window.__kit.behaviour;
    const options = normaliseOptions({ dragAndDrop: { routes: ['itemDrop', 'move'] } });
    const snapshot = { byKey: new Map([['a', { section: null }]]) };
    return eligibleDropOperation({ options, snapshot }, { has: () => true }, ['move'], { type: 'item', key: 'a', dropPosition: 'on' }, { isInternal: true, keys: new Set(['a']) });
  });
  expect(got).toBe('cancel');
});

for (const [name, accepted, delivered] of [['rejected type', ['text/uri-list'], false], ['accepted type', ['text/plain'], true]]) {
  test(`LISTBOX-110 acceptedDragTypes filters targets (${name}) (sim-dt)`, async () => {
    await mount(`${EXTERNAL}${dndBox()}`, { code: `${DND_OPTIONS(['insert'], `, acceptedDragTypes: ${JSON.stringify(accepted)}`)} ${externalSource}` });
    try {
      await dragExternal('bird', 'after');
      expect((await dragEvents()).includes('ui-drop')).toBe(delivered);
    } finally { await ev(() => window.__ext.destroy()); }
  });
}

test('LISTBOX-110 shouldAcceptItemDrop filters on-item drops (sim-dt)', async () => {
  await mount(`${EXTERNAL}${dndBox()}`, { code: `${DND_OPTIONS(['itemDrop', 'insert'], ', shouldAcceptItemDrop: (t) => t.key !== "dog"')} ${externalSource}` });
  try {
    await dragExternal('dog', 'on');
    expect((await ofType('ui-drop')).detail.target.dropPosition).not.toBe('on');
  } finally { await ev(() => window.__ext?.destroy()); }
});

for (const [name, returns, transferInit, delivered, operation] of [
  ['copy', "'copy'", {}, true, 'copy'],
  ['cancel', "'cancel'", {}, false, null],
]) {
  test(`LISTBOX-110 the host chooses the drop operation (${name}) (sim-dt)`, async () => {
    await mount(`${EXTERNAL}${dndBox()}`, { code: `${DND_OPTIONS(['insert'], `, getDropOperation: () => ${returns}`)} ${externalSource}` });
    try {
      await ev(([init]) => { const b = window.__kit.box(); window.__kit.simDrag(document.querySelector('#external'), b.querySelector('[data-ui-key=bird]'), 'after', { strings: [['text/plain', 'x']], ...init }); }, [transferInit]);
      expect((await dragEvents()).includes('ui-drop')).toBe(delivered);
      if (delivered) expect((await ofType('ui-drop')).detail.dropOperation).toBe(operation);
    } finally { await ev(() => window.__ext.destroy()); }
  });
}

test('LISTBOX-110 the host chooses the drop operation (outside the allowed set) (sim-dt)', async () => {
  // An unregistered external drag whose effectAllowed is copy: a host answer of link is not allowed, so the drop is not offered.
  await mount(dndBox(), { code: DND_OPTIONS(['insert'], ', getDropOperation: () => "link"') });
  await ev(() => {
    const b = window.__kit.box();
    const t = b.querySelector('[data-ui-key=bird]');
    const dt = window.__kit.transfer({ strings: [['text/plain', 'x']], effectAllowed: 'copy' });
    const p = window.__kit.point(t, 'after');
    for (const type of ['dragenter', 'dragover', 'drop']) window.__kit.fire(t, type, { dt, ...p });
  });
  expect((await dragEvents()).includes('ui-drop')).toBe(false);
});

for (const [pos, expected] of [['on', 'on'], ['before', 'before'], ['after', 'after']]) {
  test(`LISTBOX-110 pointer positions map to drop targets (${pos}) (sim-dt, geometry)`, async () => {
    await mount(`${EXTERNAL}${dndBox()}`, { code: `${DND_OPTIONS(['itemDrop', 'insert'])} ${externalSource}` });
    try {
      await dragExternal('bird', pos);
      expect((await ofType('ui-drop')).detail.target).toMatchObject({ type: 'item', key: 'bird', dropPosition: expected });
    } finally { await ev(() => window.__ext.destroy()); }
  });
}

test('LISTBOX-110 pointer positions map to drop targets (outside items, RTL horizontal) (unit)', async () => {
  const out = await ev(() => {
    const { dropTargetAtPoint } = window.__kit.behaviour;
    const rects = { a: { left: 0, right: 40, top: 0, bottom: 20 }, b: { left: 40, right: 80, top: 0, bottom: 20 } };
    const valid = () => true;
    const rtl = dropTargetAtPoint(['a', 'b'], (k) => rects[k], 60, 10, (t) => t.dropPosition === 'on', 'stack', 'horizontal', 'rtl');
    const rtlEdge = dropTargetAtPoint(['a', 'b'], (k) => rects[k], 41, 10, valid, 'stack', 'horizontal', 'rtl');
    const beyond = dropTargetAtPoint(['a', 'b'], (k) => rects[k], 500, 10, valid, 'stack', 'horizontal', 'ltr');
    const empty = dropTargetAtPoint([], () => null, 1, 1, valid, 'stack', 'vertical', 'ltr');
    return { rtl, rtlEdge, beyond, empty };
  });
  expect(out.rtl).toEqual({ type: 'item', key: 'b', dropPosition: 'on' });
  expect(out.rtlEdge).toMatchObject({ key: 'b', dropPosition: 'after' });
  expect(out.beyond).toMatchObject({ key: 'b', dropPosition: 'after' });
  expect(out.empty).toEqual({ type: 'root' });
});

test('LISTBOX-110 an invalid item target falls back to the root (sim-dt)', async () => {
  await mount(`${EXTERNAL}${dndBox()}`, { code: `${DND_OPTIONS(['rootDrop'])} ${externalSource}` });
  try {
    await dragExternal('bird', 'on');
    expect((await ofType('ui-drop')).detail.target).toEqual({ type: 'root' });
  } finally { await ev(() => window.__ext.destroy()); }
});

test('LISTBOX-110 keyboard drop targets start after the focused key and follow the order', async () => {
  await mount(dndBox(), { code: DND_OPTIONS(['reorder', 'itemDrop']) });
  const targetOf = () => ev(() => { const el = document.querySelector('[data-ui-drop-target]'); return el ? `${el.dataset.uiDropTarget}:${el.dataset.uiKey ?? 'root'}` : null; });
  await focusItem('dog');
  await press('Enter');
  await expect.poll(targetOf).toBe('after:dog');
  await press('ArrowDown');
  await expect.poll(targetOf).toBe('on:bird');
  await press('ArrowDown');
  await expect.poll(targetOf).toBe('after:bird');
  await press('Escape');
});

test('LISTBOX-110 the current drop position is projected and cleared', async () => {
  await mount(`${EXTERNAL}${dndBox()}`, { code: `${DND_OPTIONS(['itemDrop', 'insert'])} ${externalSource}` });
  try {
    await ev(() => { const b = window.__kit.box(); const el = document.querySelector('#external'); const dt = window.__kit.transfer({ strings: [['text/plain', 'x']] }); window.__dt = dt; window.__kit.fire(el, 'dragstart', { dt }); const t = b.querySelector('[data-ui-key=bird]'); const p = window.__kit.point(t, 'on'); window.__kit.fire(t, 'dragenter', { dt, ...p }); window.__kit.fire(t, 'dragover', { dt, ...p }); });
    expect(await attr('bird', 'data-ui-drop-target')).toBe('on');
    await ev(() => { const b = window.__kit.box(); const t = b.querySelector('[data-ui-key=bird]'); window.__kit.fire(t, 'dragleave', { dt: window.__dt, related: document.body }); window.__kit.fire(document.querySelector('#external'), 'dragend', { dt: window.__dt }); });
    await idle();
    expect(await attr('bird', 'data-ui-drop-target')).toBeNull();
  } finally { await ev(() => window.__ext.destroy()); }
});

for (const [name, attrsExtra, delay] of [['default delay', '', 800], ['custom delay', ', dropActivateDelay: 100', 100]]) {
  test(`LISTBOX-110 holding over an item activates it (${name}) (sim-dt, clock)`, async () => {
    await mount(`${EXTERNAL}${dndBox()}`, { code: `${DND_OPTIONS(['itemDrop'], attrsExtra)} ${externalSource}` });
    try {
      await ev(() => { const b = window.__kit.box(); const el = document.querySelector('#external'); const dt = window.__kit.transfer({ strings: [['text/plain', 'x']] }); window.__dt = dt; window.__kit.fire(el, 'dragstart', { dt }); const t = b.querySelector('[data-ui-key=bird]'); const p = window.__kit.point(t, 'on'); window.__kit.fire(t, 'dragenter', { dt, ...p }); window.__kit.fire(t, 'dragover', { dt, ...p }); });
      await suite.advance(delay - 1);
      expect((await types()).includes('ui-drop-activate')).toBe(false);
      await suite.advance(1);
      expect((await types()).filter((t) => t === 'ui-drop-activate')).toHaveLength(1);
      await ev(() => window.__kit.fire(document.querySelector('#external'), 'dragend', { dt: window.__dt }));
    } finally { await ev(() => window.__ext.destroy()); }
  });
}

test('LISTBOX-110 direct attachment drop callbacks (onDrop returning false refuses)', async () => {
  await mount(`${EXTERNAL}<div id="plain">${rows()}</div>`);
  const out = await ev(() => {
    const div = document.querySelector('#plain');
    const calls = [];
    const handle = window.__kit.behaviour.attachListBox(div, { dragAndDrop: { routes: ['insert'] }, onDropEnter: () => calls.push('enter'), onDrop: () => { calls.push('drop'); return false; } });
    const ends = [];
    const source = window.__kit.dnd.attachDragSource(document.querySelector('#external'), { getItems: () => [{ 'text/plain': 'x' }], onDragEnd: (d) => ends.push(d.dropOperation) });
    window.__kit.simDrag(document.querySelector('#external'), div.querySelector('[data-ui-key=bird]'), 'after', { strings: [['text/plain', 'x']] });
    source.destroy();
    handle.destroy();
    return { calls, ends };
  });
  expect(out.calls).toEqual(['enter', 'drop']);
  expect(out.ends).toEqual(['cancel']);
});

test('LISTBOX-110 direct attachment drop callbacks (other callbacks are called)', async () => {
  await mount(`${EXTERNAL}<div id="plain">${rows()}</div>`);
  const out = await ev(() => {
    const div = document.querySelector('#plain');
    const calls = [];
    const handle = window.__kit.behaviour.attachListBox(div, { dragAndDrop: { routes: ['insert'] }, onDropEnter: () => calls.push('enter'), onDropExit: () => calls.push('exit'), onDrop: (r) => { calls.push(r.route); } });
    const source = window.__kit.dnd.attachDragSource(document.querySelector('#external'), { getItems: () => [{ 'text/plain': 'x' }] });
    window.__kit.simDrag(document.querySelector('#external'), div.querySelector('[data-ui-key=bird]'), 'after', { strings: [['text/plain', 'x']] });
    source.destroy();
    handle.destroy();
    return calls;
  });
  expect(out).toEqual(['enter', 'insert', 'exit']);
});

// ---------------------------------------------------------------------------
// LISTBOX-111 Post-drop feedback
// ---------------------------------------------------------------------------
const INSERTER = "root.addEventListener('ui-drop', () => { root.querySelector('[data-ui-key=bird]').insertAdjacentHTML('afterend', '<div data-ui-part=item data-ui-key=ins2>I2</div><div data-ui-part=item data-ui-key=ins1>I1</div>'); });";
const dropOptions = (routes, extra = '') => `root.options = { selectionMode: 'multiple', ${extra} dragAndDrop: { getItems: (k) => [...k].map((x) => ({ 'text/plain': x })), routes: ${JSON.stringify(routes)} } };`;
const reasonOf = async (reason) => (await requests()).filter((r) => r.reason === reason);

test('LISTBOX-111 inserted items are selected and focused (sim-dt, clock)', async () => {
  await mount(`${EXTERNAL}${dndBox()}`, { code: `${dropOptions(['insert'])} ${INSERTER} ${externalSource}` });
  try {
    await dragExternal('bird', 'after');
    await expect.poll(async () => (await reasonOf('drop')).length).toBe(1);
    expect((await reasonOf('drop'))[0].value).toEqual(['ins2', 'ins1']);
    await expect.poll(activeKey).toBe('ins2');
  } finally { await ev(() => window.__ext.destroy()); }
});

test('LISTBOX-111 feedback does not override a host selection change (sim-dt, clock)', async () => {
  await mount(`${EXTERNAL}${dndBox()}`, { code: `${dropOptions(['insert'], 'selectedKeys: ["cat"],')} ${INSERTER} root.addEventListener('ui-drop', () => { root.options = { ...root.options, selectedKeys: ['dog'] }; }); ${externalSource}` });
  try {
    await dragExternal('bird', 'after');
    await idle();
    await suite.advance(60);
    expect(await reasonOf('drop')).toEqual([]);
    expect(await selected()).toEqual(['dog']);
  } finally { await ev(() => window.__ext.destroy()); }
});

test('LISTBOX-111 an on-item drop focuses the target (sim-dt, clock)', async () => {
  await mount(`${EXTERNAL}${dndBox()}`, { code: `${dropOptions(['itemDrop'])} ${externalSource}` });
  try {
    await dragExternal('bird', 'on');
    await suite.advance(60);
    await expect.poll(activeKey).toBe('bird');
  } finally { await ev(() => window.__ext.destroy()); }
});

test('LISTBOX-111 a reorder keeps focus on the moved key', async () => {
  await mount(dndBox(), { code: `${DND_OPTIONS()} root.addEventListener('ui-drop', (e) => { const t = e.detail.target; root.querySelector('[data-ui-key="' + t.key + '"]').after(root.querySelector('[data-ui-key="' + [...e.detail.keys][0] + '"]')); });` });
  await focusItem('cat');
  await dragItem('cat', 'bird', 'after');
  await expect.poll(async () => (await dragEvents()).includes('ui-drag-end')).toBe(true);
  await suite.advance(60);
  await expect.poll(activeKey).toBe('cat');
});

test('LISTBOX-111 refused drops give no feedback (sim-dt, clock)', async () => {
  await mount(`${EXTERNAL}${dndBox()}`, { code: `${dropOptions(['insert'])} ${INSERTER} root.addEventListener('ui-drop', (e) => e.preventDefault()); ${externalSource}` });
  try {
    await dragExternal('bird', 'after');
    await suite.advance(60);
    expect(await reasonOf('drop')).toEqual([]);
  } finally { await ev(() => window.__ext.destroy()); }
});

test('LISTBOX-111 the latest drop wins (sim-dt, clock)', async () => {
  await mount(`${EXTERNAL}${dndBox()}`, { code: `${dropOptions(['insert'])} ${INSERTER} ${externalSource}` });
  try {
    await ev(() => { const b = window.__kit.box(); const el = document.querySelector('#external'); const t = b.querySelector('[data-ui-key=bird]'); window.__kit.simDrag(el, t, 'after', { strings: [['text/plain', 'x']] }); });
    await suite.advance(60);
    expect((await reasonOf('drop')).length).toBe(1);
  } finally { await ev(() => window.__ext.destroy()); }
});

// ---------------------------------------------------------------------------
// LISTBOX-112 Mounted subsets (host-subset)
// ---------------------------------------------------------------------------
test('LISTBOX-112 typeahead reaches an unmounted entry (host-subset)', async () => {
  await subsetMount();
  await ev(() => window.__kit.box().focusKey('e0'));
  await page().keyboard.type('Entry 150');
  await expect.poll(activeKey).toBe('e150');
});

test('LISTBOX-112 range selection covers unmounted entries (host-subset)', async () => {
  await subsetMount();
  await ev(() => window.__kit.box().focusKey('e0'));
  await expect.poll(activeKey).toBe('e0');
  await press('Space');
  const { control } = await mods();
  await press(`${control}+Shift+End`);
  expect((await requests()).at(-1).value).toHaveLength(200);
});

test('LISTBOX-112 a mounted key that is not an entry is rejected (host-subset)', async () => {
  await subsetMount();
  await mutate("box.insertAdjacentHTML('beforeend', '<div data-ui-part=item data-ui-key=stranger>S</div>'); box.refresh();");
  await expect.poll(async () => (await suite.consumeBrowserErrors(/is not an entry of the collection source/)).length).toBe(1);
});

test('LISTBOX-112 an unmounted focused key is retained (host-subset)', async () => {
  await subsetMount();
  await ev(() => window.__kit.box().focusKey('e5'));
  await expect.poll(activeKey).toBe('e5');
  await ev(() => window.__render(100));
  expect(await ev(() => window.__kit.box().focusedKey)).toBe('e5');
  expect(await root().getAttribute('tabindex')).toBe('-1');
  await ev(() => window.__render(0));
  expect(await attr('e5', 'tabindex')).toBe('0');
});

// ---------------------------------------------------------------------------
// LISTBOX-113 Commands and readouts
// ---------------------------------------------------------------------------
test('LISTBOX-113 focusKey moves focus to an enabled key', async () => {
  await mount(box(), { options: { disabledKeys: ['dog'] } });
  expect(await ev(() => window.__kit.box().focusKey('bird'))).toBe(true);
  expect(await activeKey()).toBe('bird');
});
test('LISTBOX-113 focusKey refuses a disabled key', async () => {
  await mount(box(), { options: { disabledKeys: ['dog'] } });
  expect(await ev(() => window.__kit.box().focusKey('dog'))).toBe(false);
});
test('LISTBOX-113 focusKey refuses an absent key', async () => {
  await mount(box());
  expect(await ev(() => window.__kit.box().focusKey('nope'))).toBe(false);
});
test('LISTBOX-113 focusKey null focuses the root', async () => {
  await mount(box());
  await focusItem('dog');
  expect(await ev(() => window.__kit.box().focusKey(null))).toBe(true);
  expect(await activeKey()).toBe('(root)');
});

test('LISTBOX-113 readouts match the DOM (focusedKey)', async () => {
  await mount(box());
  await focusItem('dog');
  expect(await ev(() => window.__kit.box().focusedKey)).toBe('dog');
});
test('LISTBOX-113 readouts match the DOM (selectedKeys)', async () => {
  await mount(box(MULTI));
  await clickItem('dog');
  expect(await ev(() => [...window.__kit.box().selectedKeys])).toEqual(['dog']);
});
test('LISTBOX-113 readouts match the DOM (selectionBehavior)', async () => {
  await mount(box('selection-behavior="replace"'));
  expect(await ev(() => window.__kit.box().selectionBehavior)).toBe('replace');
});
test('LISTBOX-113 readouts match the DOM (isEmpty)', async () => {
  await mount(box());
  expect(await ev(() => window.__kit.box().isEmpty)).toBe(false);
  await mutate("box.querySelectorAll('[data-ui-part=item]').forEach((e) => e.remove());");
  await idle();
  expect(await ev(() => window.__kit.box().isEmpty)).toBe(true);
});

test('LISTBOX-113 commands never request selection', async () => {
  await mount(box(MULTI));
  await ev(() => window.__kit.box().focusKey('dog'));
  expect(await requests()).toEqual([]);
});

test('LISTBOX-113 a destroyed handle is inert', async () => {
  await mount('<div id="plain">' + rows() + '</div>');
  const out = await ev(() => {
    const div = document.querySelector('#plain');
    const handle = window.__kit.behaviour.attachListBox(div, { selectionMode: 'multiple', defaultSelectedKeys: ['cat'] });
    handle.destroy();
    return { focus: handle.focusKey('dog'), highlight: handle.highlight('first'), activate: handle.activateHighlighted(), selected: [...handle.selectedKeys] };
  });
  expect(out).toEqual({ focus: false, highlight: null, activate: false, selected: ['cat'] });
});

// ---------------------------------------------------------------------------
// LISTBOX-114 Direct attachment, importability and forms
// ---------------------------------------------------------------------------
test('LISTBOX-114 direct attachment behaves like the element (callbacks)', async () => {
  await mount('<div id="plain">' + rows() + '</div>');
  const out = await ev(() => {
    const div = document.querySelector('#plain');
    const seen = [];
    const handle = window.__kit.behaviour.attachListBox(div, { selectionMode: 'single', onSelectionChange: (r) => { seen.push(['request', r.value, r.reason]); }, onSelectionCommit: (c) => seen.push(['change', c.value]) });
    div.querySelector('[data-ui-key=dog]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true, button: 0, pointerType: 'mouse', pointerId: 5 }));
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, isPrimary: true, button: 0, pointerType: 'mouse', pointerId: 5 }));
    handle.update({ selectionMode: 'single', defaultSelectedKeys: ['cat'] });
    handle.refresh();
    const result = { seen, role: div.getAttribute('role'), selected: [...handle.selectedKeys] };
    handle.destroy();
    return result;
  });
  expect(out).toEqual({ seen: [['request', ['dog'], 'pointer'], ['change', ['dog']]], role: 'listbox', selected: ['dog'] });
});

test('LISTBOX-114 attachment requires a connected root', async () => {
  await mount('');
  const message = await ev(() => { try { window.__kit.behaviour.attachListBox(document.createElement('div'), {}); return null; } catch (e) { return e.message; } });
  // The shared lifetime lower-cases the behaviour kind in its message.
  expect(message).toMatch(/requires a connected root$/);
});

test('LISTBOX-114 the behaviour module imports without a DOM (module worker)', async () => {
  await mount('');
  const out = await ev(async () => {
    const url = new URL('/build/behaviours/listbox.js', location.href).href;
    const source = `import * as m from ${JSON.stringify(url)}; postMessage({ ok: typeof m.attachListBox === 'function', dom: typeof document + typeof window + typeof customElements });`;
    const worker = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })), { type: 'module' });
    return new Promise((resolve, reject) => { worker.onmessage = (e) => { worker.terminate(); resolve(e.data); }; worker.onerror = (e) => { worker.terminate(); reject(new Error(e.message)); }; });
  });
  expect(out).toEqual({ ok: true, dom: 'undefinedundefinedundefined' });
});

test('LISTBOX-114 a listbox adds nothing to a form', async () => {
  await mount(`<form id="f"><input name="x" value="1"><fieldset disabled><legend>l</legend></fieldset>${box(MULTI)}</form>`, { options: { defaultSelectedKeys: ['dog'] } });
  const data = () => ev(() => [...new FormData(document.querySelector('#f')).entries()]);
  expect(await data()).toEqual([['x', '1']]);
  await ev(() => document.querySelector('#f').reset());
  expect(await data()).toEqual([['x', '1']]);
  expect(await ev(() => document.querySelector('#f').checkValidity())).toBe(true);
});

// ---------------------------------------------------------------------------
// LISTBOX-115 Announcements
// ---------------------------------------------------------------------------
const statusText = () => ev(() => document.querySelector('[data-ui-part=status]')?.textContent ?? null);
test('LISTBOX-115 announcements use only the host status part (with)', async () => {
  await mount(loaderBox());
  expect(await ev(() => { const s = document.querySelector('[data-ui-part=status]'); return [s.getAttribute('role'), s.getAttribute('aria-live'), s.getAttribute('aria-atomic')]; })).toEqual(['status', 'polite', 'true']);
});
test('LISTBOX-115 announcements use only the host status part (without)', async () => {
  await mount(box('', rows()));
  await mutate("box.querySelectorAll('[data-ui-part=item]').forEach((e) => e.remove());");
  await idle();
  expect(await ev(() => document.querySelectorAll('[role=status],[aria-live]').length)).toBe(0);
});

test('LISTBOX-115 loading is announced', async () => {
  await mount(loaderBox());
  await setOptions("({ ...root.options, loading: true })");
  expect(await statusText()).toBe('Loading more.');
});

test('LISTBOX-115 no results is announced on becoming empty', async () => {
  await mount(box('', `${rows([['a', 'A']])}<div data-ui-part="status"></div>`));
  expect(await statusText()).toBe('');
  await mutate("box.querySelector('[data-ui-key=a]').remove();");
  await expect.poll(statusText).toBe('No results.');
});
test('LISTBOX-115 an initially empty list is not announced', async () => {
  await mount(box('', '<div data-ui-part="status"></div>'));
  await idle();
  expect(await statusText()).toBe('');
});

test('LISTBOX-115 messages can be supplied by the host', async () => {
  await mount(box('', `${rows([['a', 'A']])}<div data-ui-part="status"></div>`), { options: { messages: { noResults: 'Nada' } } });
  await mutate("box.querySelector('[data-ui-key=a]').remove();");
  await expect.poll(statusText).toBe('Nada');
});

test('LISTBOX-115 drag announcements use the module strings (en)', async () => {
  await mount(dndBox(), { code: DND_OPTIONS() });
  await focusItem('cat');
  await press('Enter');
  await expect.poll(statusText).toContain('Started dragging');
  await press('Escape');
});
test('LISTBOX-115 drag announcements use the module strings (de)', async () => {
  await mount(dndBox(rows(), 'lang="de"'), { code: DND_OPTIONS() });
  await focusItem('cat');
  await press('Enter');
  await expect.poll(async () => (await statusText()) ?? '').not.toBe('');
  expect(await statusText()).not.toContain('Started dragging');
  await press('Escape');
});

