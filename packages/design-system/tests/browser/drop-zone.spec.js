// DropZone and the shared drag-and-drop module (src/internal/dnd.ts), proved in
// real browsers against the frozen contract (docs/implementation/contracts/drop-zone.md).
//
// Evidence labels used in case titles and comments:
//   real     trusted Playwright input; the browser runs its own native drag.
//   sim-dt   SIMULATION: untrusted DragEvent/ClipboardEvent built with a script-constructed
//            DataTransfer. effectAllowed and dropEffect are shadowed by writable own
//            properties because Chromium and WebKit ignore writes to a constructed transfer.
//   stub     SIMULATION: a plain Event whose dataTransfer is a hand-written object (directories,
//            the Safari file-list quirk).
//   virtual  SIMULATED ACTIVATION: element.click() with detail 0, which is what assistive
//            technology browse-mode activation looks like to the page. Not a screen reader.
//   unit     a pure exported function called in the page.
import { expect, test } from '@playwright/test';
import { componentFile } from './support/component-file.js';
import { expectReleased, lateCallbacks, readResources } from './support/diagnostics.js';

const suite = componentFile(test, {
  entry: '/build/elements/drop-zone.js',
  tags: ['ui-drop-zone'],
  controlledClock: true,
  styleOwnership: [],
  verifyReleased: expectReleased,
});

// ---------------------------------------------------------------------------
// Page-side kit. Installed once per file attempt (the registered test elements
// persist with the page, like any custom element definition).
// ---------------------------------------------------------------------------
async function installKit() {
  if (customElements.get('ui-test-drag-source')) return;
  const dnd = await import('/build/testing/dnd.js');
  const internals = await import('/build/testing/internals.js');
  const { DropZoneElement } = await import('/build/elements/drop-zone.js');
  const behaviour = await import('/build/behaviours/drop-zone.js');
  const diagnostics = await import('/build/testing/diagnostics.js');
  const UiElement = Object.getPrototypeOf(DropZoneElement);
  const { lifetime, createAnnouncer, emit, createScope } = internals;

  const kit = {
    dnd,
    behaviour,
    internals,
    diagnostics,
    UiElement,
    DropZoneElement,
    summarise(value) {
      if (Array.isArray(value)) return value.map((entry) => kit.summarise(entry));
      if (value instanceof Set) return [...value];
      if (value instanceof Event) return value.type;
      if (value && typeof value === 'object') {
        if (value.kind === 'text') return { kind: 'text', types: [...value.types] };
        if (value.kind === 'file') return { kind: 'file', name: value.name, type: value.type };
        if (value.kind === 'directory') return { kind: 'directory', name: value.name };
        const out = {};
        for (const [key, entry] of Object.entries(value)) if (key !== 'originalEvent') out[key] = kit.summarise(entry);
        return out;
      }
      return value;
    },
    watch(element, names) {
      element.__log ??= [];
      const list = names ?? ['ui-drop-enter', 'ui-drop-move', 'ui-drop-exit', 'ui-drop-activate', 'ui-drop', 'ui-drag-start', 'ui-drag-move', 'ui-drag-end'];
      for (const name of list) {
        element.addEventListener(name, (event) => {
          element.__log.push({ type: event.type, target: event.target.id || event.target.localName, detail: kit.summarise(event.detail), event });
        });
      }
    },
    log(element) {
      return (element.__log ?? []).map(({ event, ...rest }) => ({ ...rest, defaultPrevented: event.defaultPrevented, cancelable: event.cancelable }));
    },
    types(element) {
      return (element.__log ?? []).map((entry) => entry.type);
    },
    transfer({ strings = [], files = [], effectAllowed = 'all' } = {}) {
      const dt = new DataTransfer();
      for (const [type, data] of strings) dt.items.add(data, type);
      for (const file of files) dt.items.add(new File([file.content ?? ''], file.name, { type: file.type ?? '' }));
      let effect = effectAllowed;
      let drop = 'none';
      Object.defineProperty(dt, 'effectAllowed', { get: () => effect, set: (v) => { effect = v; }, configurable: true });
      Object.defineProperty(dt, 'dropEffect', { get: () => drop, set: (v) => { drop = v; }, configurable: true });
      return dt;
    },
    drag(target, type, options = {}) {
      const rect = target.getBoundingClientRect();
      const x = options.x ?? rect.left + Math.max(rect.width, 2) / 2;
      const y = options.y ?? rect.top + Math.max(rect.height, 2) / 2;
      const event = new DragEvent(type, {
        bubbles: true, cancelable: true, composed: true, dataTransfer: options.dt, clientX: x, clientY: y,
        altKey: !!options.alt, ctrlKey: !!options.ctrl, metaKey: !!options.meta, shiftKey: !!options.shift,
        relatedTarget: options.related ?? null,
      });
      target.dispatchEvent(event);
      return { prevented: event.defaultPrevented, dropEffect: options.dt?.dropEffect };
    },
    stub({ items = [], effectAllowed = 'all', types } = {}) {
      const made = items.map((item) => ({
        kind: item.kind, type: item.type ?? '',
        getAsFile: () => item.file ?? null,
        webkitGetAsEntry: () => item.entry ?? null,
      }));
      const strings = items.filter((item) => item.kind === 'string');
      return {
        items: made,
        types: types ?? [...new Set(items.map((item) => (item.kind === 'file' ? 'Files' : item.type)))],
        getData: (type) => strings.find((item) => item.type === type)?.data ?? '',
        effectAllowed, dropEffect: 'none', clearData() {},
      };
    },
    stubDrag(target, type, stub, options = {}) {
      const event = new Event(type, { bubbles: true, cancelable: true, composed: true });
      const rect = target.getBoundingClientRect();
      Object.defineProperty(event, 'dataTransfer', { value: stub });
      Object.defineProperty(event, 'clientX', { value: options.x ?? rect.left + 2 });
      Object.defineProperty(event, 'clientY', { value: options.y ?? rect.top + 2 });
      Object.defineProperty(event, 'relatedTarget', { value: options.related ?? null });
      target.dispatchEvent(event);
      return { prevented: event.defaultPrevented, dropEffect: stub.dropEffect };
    },
    dirEntry(name, children, batch = 1) {
      return {
        isDirectory: true, isFile: false, name,
        createReader() {
          let index = 0;
          return { readEntries(done) { const part = children.slice(index, index + batch); index += batch; done(part); } };
        },
      };
    },
    fileEntry(file) {
      return { isFile: true, isDirectory: false, name: file.name, file(done) { done(file); } };
    },
    deferred() {
      let resolve;
      let reject;
      const promise = new Promise((a, b) => { resolve = a; reject = b; });
      return { promise, resolve, reject };
    },
  };

  class TestSource extends UiElement {
    static attributeOptions = { disabled: { key: 'disabled', type: 'boolean' } };
    family = 'test-source';
    constructor() { super(); this.__log = []; }
    partsComplete() { return true; }
    structure() { return []; }
    eventOptions() { return {}; }
    attachController(initial) {
      let options = initial;
      const life = lifetime(this, 'test-source');
      const status = this.querySelector('[data-ui-part="status"]');
      const announcer = status ? Object.assign(createAnnouncer(life, status), { region: status }) : undefined;
      const spec = () => {
        const affordance = options.affordance ? this.querySelector('[data-ui-part="affordance"]') : undefined;
        return {
          element: this, disabled: !!options.disabled,
          getItems: () => options.items ?? [{ 'text/plain': 'item' }],
          getAllowedDropOperations: options.allowed ? () => options.allowed : undefined,
          keys: options.keys ? () => new Set(options.keys) : undefined,
          collection: options.collection ? document.querySelector(options.collection) : undefined,
          affordance, pointerSource: options.pointerSource, startKeys: options.startKeys, announcer,
          messages: options.messages,
          dragImage: options.dragImage ? () => ({ element: this, x: 3, y: 4 }) : undefined,
          onDragStart: (d) => emit(this, 'ui-drag-start', d),
          onDragMove: (d) => { emit(this, 'ui-drag-move', d); },
          onDragEnd: (d) => { emit(this, 'ui-drag-end', d); },
        };
      };
      const handle = dnd.registerDragSource(life, spec());
      this.__handle = handle;
      return {
        update: (next) => { options = next; handle.update(spec()); },
        refresh: () => handle.refresh(),
        destroy: () => { handle.destroy(); life.destroy(); },
        start: (modality) => handle.start(modality),
      };
    }
    start(modality) { return this.handle?.start(modality); }
  }

  class TestList extends UiElement {
    static attributeOptions = { disabled: { key: 'disabled', type: 'boolean' } };
    family = 'test-list';
    constructor() { super(); this.__log = []; }
    partsComplete() { return true; }
    structure() { return []; }
    eventOptions() { return {}; }
    attachController(initial) {
      let options = initial;
      const life = lifetime(this, 'test-list');
      const status = this.querySelector('[data-ui-part="status"]');
      const announcer = status ? Object.assign(createAnnouncer(life, status), { region: status }) : undefined;
      const listItems = () => [...this.querySelectorAll('li[data-ui-key]')];
      if (options.virtual && !this.__data) {
        this.__data = listItems().map((li) => ({ key: li.dataset.uiKey, text: li.textContent }));
        for (const li of listItems().slice(2)) li.remove();
      }
      const dataKeys = () => (options.virtual ? this.__data.map((d) => d.key) : listItems().map((li) => li.dataset.uiKey));
      const elementFor = (key) => {
        let li = this.querySelector(`li[data-ui-key="${key}"]`);
        if (!li && options.virtual) {
          li = document.createElement('li');
          li.dataset.uiKey = key;
          li.tabIndex = -1;
          li.textContent = this.__data.find((d) => d.key === key)?.text ?? key;
          this.querySelector('ul').append(li);
          this.__revealed = [...(this.__revealed ?? []), key];
        }
        return li;
      };
      const delegate = {
        get orientation() { return options.orientation; },
        targets: () => {
          const out = [{ type: 'root' }];
          const keys = dataKeys();
          for (const key of keys) out.push({ type: 'item', key, dropPosition: 'before' }, { type: 'item', key, dropPosition: 'on' });
          const last = keys.at(-1);
          if (last) out.push({ type: 'item', key: last, dropPosition: 'after' });
          return out;
        },
        has: (target) => target.type === 'root' || dataKeys().includes(target.key),
        reveal: (target) => (target.type === 'root' ? this : elementFor(target.key)),
        label: (target) => (target.type === 'root' ? 'Drop on list' : `${target.dropPosition} ${target.key}`),
        targetAtPoint: (x, y, isValid) => {
          for (const li of listItems()) {
            const r = li.getBoundingClientRect();
            if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
              const f = (y - r.top) / Math.max(r.height, 1);
              const position = f < 0.25 ? 'before' : f > 0.75 ? 'after' : 'on';
              for (const dropPosition of [position, 'on']) {
                const candidate = { type: 'item', key: li.dataset.uiKey, dropPosition };
                if (isValid(candidate)) return candidate;
              }
              break;
            }
          }
          const rect = this.getBoundingClientRect();
          const inside = x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
          return inside && isValid({ type: 'root' }) ? { type: 'root' } : null;
        },
      };
      const spec = () => ({
        element: this, disabled: !!options.disabled, collection: delegate,
        acceptedDragTypes: options.accepted ?? 'all',
        getDropOperation: (types, allowed) => options.operation ?? allowed[0] ?? 'cancel',
        acceptsItemDrop: options.refuseOn ? (target) => !options.refuseOn.includes(target.key) : undefined,
        announcer, messages: options.messages,
        onDropEnter: (d) => { emit(this, 'ui-drop-enter', d); },
        onDropMove: (d) => { emit(this, 'ui-drop-move', d); },
        onDropExit: (d) => { emit(this, 'ui-drop-exit', d); },
        onDropActivate: (d) => { emit(this, 'ui-drop-activate', d); },
        onDrop: (r) => emit(this, 'ui-drop', r),
      });
      const handle = dnd.registerDropTarget(life, spec());
      return {
        update: (next) => { options = next; handle.update(spec()); },
        refresh: () => handle.refresh(),
        destroy: () => { handle.destroy(); life.destroy(); },
      };
    }
  }
  customElements.define('ui-test-drag-source', TestSource);
  customElements.define('ui-test-drop-list', TestList);
  TestSource.kit = kit;
  void createScope;
}

const kitOf = () => `customElements.get('ui-test-drag-source').kit`;

/** Run `fn(kit, arg)` in the page. `fn` must be self-contained. */
async function run(fn, arg) {
  return suite.page.evaluate(
    ([source, argument]) => {
      const kit = customElements.get('ui-test-drag-source').kit;
      return new Function('kit', 'arg', `return (${source})(kit, arg)`)(kit, argument);
    },
    [fn.toString(), arg],
  );
}

const ZONE = (attributes = '', inner = '', id = 'zone') => `
  <ui-drop-zone id="${id}" ${attributes}>
    <button type="button" data-ui-part="drop-control">Drop attachments</button>
    <div id="hint">Drop files here</div>
    <div data-ui-part="status"></div>${inner}
  </ui-drop-zone>`;
const SOURCE = (attributes = '', inner = '') => `<ui-test-drag-source id="source" tabindex="0" ${attributes}>Item A<div data-ui-part="status"></div>${inner}</ui-test-drag-source>`;
const LIST = (attributes = '', keys = ['a', 'b', 'c']) => `
  <ui-test-drop-list id="list" tabindex="-1" ${attributes}><ul>${keys.map((k) => `<li data-ui-key="${k}" tabindex="-1">${k.toUpperCase()}</li>`).join('')}</ul><div id="footer">footer text</div><div data-ui-part="status"></div></ui-test-drop-list>`;

/**
 * Mount markup with the test elements defined, wait until every scripted root is ready and attach watchers.
 * `prepare(kit, fixture)` runs while the fixture is detached, so structured options are set before the first connection.
 */
async function mountPage(html, { wait = true, prepare } = {}) {
  await suite.mount(html, async (fixture, page) => {
    await page.evaluate(installKit);
    if (prepare) {
      await fixture.evaluate((root, source) => {
        const kit = customElements.get('ui-test-drag-source').kit;
        new Function('kit', 'root', `return (${source})(kit, root)`)(kit, root);
      }, prepare.toString());
    }
  });
  const page = suite.page;
  if (wait) {
    await page.waitForFunction(() => [...document.querySelectorAll('#fixture [data-ui-ready]')].every((el) => el.getAttribute('data-ui-ready') === 'true'));
  }
  await run((kit) => {
    for (const el of document.querySelectorAll('#fixture ui-drop-zone, #fixture ui-test-drag-source, #fixture ui-test-drop-list')) kit.watch(el);
  });
}

/** Apply options to an element (function bodies are written in the page). */
const configure = (selector, build, arg) => run((kit, a) => {
  const el = document.querySelector(a.selector);
  const make = new Function('kit', 'el', 'arg', `return (${a.build})(kit, el, arg)`);
  el.options = make(kit, el, a.arg);
}, { selector, build: build.toString(), arg });

/** One real task boundary, so exits that wait a task after a dragleave have happened. */
const settle = () => suite.page.evaluate(() => new Promise((resolve) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); resolve(); }; c.port2.postMessage(0); }));
const log = async (selector = '#zone') => { await settle(); return run((kit, s) => kit.log(document.querySelector(s)), selector); };
const types = async (selector = '#zone') => { await settle(); return run((kit, s) => kit.types(document.querySelector(s)), selector); };
const clearLog = (selector = '#zone') => run((kit, s) => { document.querySelector(s).__log.length = 0; }, selector);

/** A trusted native drag from one element to another, optionally passing over other elements first. */
async function nativeDrag(from, to, { via = [], release = true, offset = [0.5, 0.5] } = {}) {
  const page = suite.page;
  // Aim at the left end of the element: the unstyled fixture stacks its children at the left, so a path
  // between them never leaves the zone by crossing empty space (a wide block next to a narrow button).
  const center = async (selector, [fx, fy] = [0.5, 0.5]) => {
    const box = await page.locator(selector).first().boundingBox();
    return { x: box.x + Math.min(box.width * fx, 20), y: box.y + box.height * fy };
  };
  const sourceBox = await page.locator(from).first().boundingBox();
  const start = { x: sourceBox.x + 4, y: sourceBox.y + 4 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 8, start.y + 8, { steps: 4 });
  for (const selector of via) {
    const point = await center(selector);
    await page.mouse.move(point.x, point.y, { steps: 4 });
  }
  if (to) {
    const end = await center(to, offset);
    await page.mouse.move(end.x, end.y, { steps: 6 });
    await page.mouse.move(end.x + 1, end.y + 1, { steps: 2 });
  }
  if (release) await page.mouse.up();
}
const frame = () => suite.advance(16);
const attr = (selector, name) => suite.page.locator(selector).first().getAttribute(name);

/** Dispatch synthetic drag events at `target` using one constructed transfer. Labelled sim-dt in titles. */
const simulate = (steps, { target = '#zone button', transfer = { strings: [['text/plain', 'hello']] } } = {}) =>
  run((kit, a) => {
    const dt = kit.transfer(a.transfer);
    const fallback = document.querySelector(a.target);
    return a.steps.map((step) => {
      const element = step.target ? document.querySelector(step.target) : fallback;
      const options = { dt, ...step.options };
      if (step.related) options.related = document.querySelector(step.related);
      return { type: step.type, ...kit.drag(element, step.type, options) };
    });
  }, { steps, target, transfer });
const FLOW = [{ type: 'dragenter' }, { type: 'dragover' }, { type: 'drop' }];
const dropEvent = async (selector = '#zone') => (await log(selector)).find((entry) => entry.type === 'ui-drop');
const dropValue = async (expression, selector = '#zone') =>
  run(async (kit, a) => {
    const item = document.querySelector(a.selector).__log.find((e) => e.type === 'ui-drop').event.detail.value;
    return new Function('kit', 'value', `return (${a.expression})(kit, value)`)(kit, item);
  }, { selector, expression: expression.toString() });

// ---------------------------------------------------------------------------
// DROP-ZONE-001 Transfers preserve types and metadata
// ---------------------------------------------------------------------------
test('DROP-ZONE-001 text item keeps its types and per-type text (real native drag)', async () => {
  await mountPage(SOURCE() + ZONE());
  await configure('#source', () => ({ items: [{ 'text/plain': 'hello', 'application/x-note': '{"n":1}' }] }));
  await nativeDrag('#source', '#zone button');
  const drop = await dropEvent();
  expect(drop.detail.value).toEqual([{ kind: 'text', types: ['text/plain', 'application/x-note'] }]);
  expect(drop.detail.reason).toBe('drop');
  expect(await dropValue(async (kit, value) => [await value[0].getText('text/plain'), await value[0].getText('application/x-note')])).toEqual(['hello', '{"n":1}']);
});

test('DROP-ZONE-001 several items and representations survive the custom transfer type (real native drag)', async () => {
  await mountPage(SOURCE() + ZONE());
  await configure('#source', () => ({
    items: [{ 'text/plain': 'one', 'application/x-a': 'A1' }, { 'text/plain': 'two', 'application/x-b': 'B2' }],
  }));
  await run((kit) => {
    const zone = document.querySelector('#zone');
    zone.addEventListener('drop', (event) => { zone.__transferTypes = [...event.dataTransfer.types]; }, true);
  });
  await nativeDrag('#source', '#zone button');
  expect(await run((kit) => document.querySelector('#zone').__transferTypes)).toContain('application/vnd.keel.items+json');
  const drop = await dropEvent();
  expect(drop.detail.value).toEqual([
    { kind: 'text', types: ['text/plain', 'application/x-a'] },
    { kind: 'text', types: ['text/plain', 'application/x-b'] },
  ]);
  expect(await dropValue(async (kit, value) => [await value[0].getText('text/plain'), await value[1].getText('application/x-b')])).toEqual(['one', 'B2']);
});

test('DROP-ZONE-001 file item reports name, type, file and text (sim-dt)', async () => {
  await mountPage(ZONE());
  await simulate(FLOW, { transfer: { files: [{ name: 'a.txt', type: 'text/plain', content: 'abc' }] } });
  const drop = await dropEvent();
  expect(drop.detail.value).toEqual([{ kind: 'file', name: 'a.txt', type: 'text/plain' }]);
  expect(await dropValue(async (kit, value) => {
    const file = await value[0].getFile();
    return [file.name, file.size, file.type, await value[0].getText()];
  })).toEqual(['a.txt', 3, 'text/plain', 'abc']);
});

test('DROP-ZONE-001 file with unknown type is octet-stream (sim-dt)', async () => {
  await mountPage(ZONE());
  await simulate(FLOW, { transfer: { files: [{ name: 'x.zzz', type: '', content: 'x' }] } });
  expect((await dropEvent()).detail.value).toEqual([{ kind: 'file', name: 'x.zzz', type: 'application/octet-stream' }]);
});

test('DROP-ZONE-001 directory item enumerates entries in batches (stub)', async () => {
  await mountPage(ZONE());
  await run(async (kit) => {
    const zone = document.querySelector('#zone');
    const file = new File(['hi'], 'inner.txt', { type: 'text/plain' });
    const directory = kit.dirEntry('docs', [kit.fileEntry(file), kit.dirEntry('sub', [])], 1);
    const stub = kit.stub({ items: [{ kind: 'file', type: '', entry: directory, file: null }] });
    const target = zone.querySelector('button');
    for (const type of ['dragenter', 'dragover', 'drop']) kit.stubDrag(target, type, stub);
  });
  const drop = await dropEvent();
  expect(drop.detail.value).toEqual([{ kind: 'directory', name: 'docs' }]);
  const entries = await dropValue(async (kit, value) => {
    const names = [];
    for await (const entry of value[0].getEntries()) names.push({ kind: entry.kind, name: entry.name, type: entry.type });
    return names;
  });
  expect(entries).toEqual([{ kind: 'file', name: 'inner.txt', type: 'text/plain' }, { kind: 'directory', name: 'sub' }]);
});

test('DROP-ZONE-001 mixed transfers keep order and kinds (stub with a directory)', async () => {
  await mountPage(ZONE());
  await run((kit) => {
    const target = document.querySelector('#zone button');
    const one = new File(['1'], 'one.png', { type: 'image/png' });
    const two = new File(['2'], 'two.txt', { type: 'text/plain' });
    const stub = kit.stub({
      items: [
        { kind: 'string', type: 'text/plain', data: 'note' },
        { kind: 'file', type: 'image/png', file: one, entry: kit.fileEntry(one) },
        { kind: 'file', type: '', file: null, entry: kit.dirEntry('folder', []) },
        { kind: 'file', type: 'text/plain', file: two, entry: kit.fileEntry(two) },
      ],
    });
    for (const type of ['dragenter', 'dragover', 'drop']) kit.stubDrag(target, type, stub);
  });
  expect((await dropEvent()).detail.value).toEqual([
    { kind: 'file', name: 'one.png', type: 'image/png' },
    { kind: 'directory', name: 'folder' },
    { kind: 'file', name: 'two.txt', type: 'text/plain' },
    { kind: 'text', types: ['text/plain'] },
  ]);
});

test('DROP-ZONE-001 mixed transfers keep order and kinds (sim-dt text and two files)', async () => {
  await mountPage(ZONE());
  await simulate(FLOW, {
    transfer: { strings: [['text/plain', 'note']], files: [{ name: 'a.png', type: 'image/png' }, { name: 'b.txt', type: 'text/plain' }] },
  });
  expect((await dropEvent()).detail.value).toEqual([
    { kind: 'file', name: 'a.png', type: 'image/png' },
    { kind: 'file', name: 'b.txt', type: 'text/plain' },
    { kind: 'text', types: ['text/plain'] },
  ]);
});

test('DROP-ZONE-001 item data stays readable after the drop event returns (real native drag)', async () => {
  await mountPage(SOURCE() + ZONE());
  await configure('#source', () => ({ items: [{ 'text/plain': 'still here' }] }));
  await nativeDrag('#source', '#zone button');
  await suite.page.evaluate(() => new Promise((resolve) => { const c = new MessageChannel(); c.port1.onmessage = resolve; c.port2.postMessage(0); }));
  expect(await dropValue(async (kit, value) => value[0].getText('text/plain'))).toBe('still here');
});

test('DROP-ZONE-001 item data stays readable after the transfer is cleared (sim-dt)', async () => {
  await mountPage(ZONE());
  await run(async (kit) => {
    const dt = kit.transfer({ strings: [['text/plain', 'kept']], files: [{ name: 'f.txt', type: 'text/plain', content: 'file body' }] });
    const target = document.querySelector('#zone button');
    for (const type of ['dragenter', 'dragover', 'drop']) kit.drag(target, type, { dt });
    dt.items.clear();
  });
  expect(await dropValue(async (kit, value) => [await value[1].getText('text/plain'), await value[0].getText()])).toEqual(['kept', 'file body']);
});

test('DROP-ZONE-001 drop item guards discriminate kinds (unit)', async () => {
  await mountPage(ZONE());
  const result = await run((kit) => {
    const { dnd } = kit;
    const text = dnd.dropItemsFromDragItems([{ 'text/plain': 'a' }])[0];
    const file = dnd.readTransfer(kit.stub({ items: [{ kind: 'file', type: 'text/plain', file: new File(['x'], 'x.txt', { type: 'text/plain' }), entry: null }] }))[0];
    const directory = dnd.readTransfer(kit.stub({ items: [{ kind: 'file', type: '', file: null, entry: kit.dirEntry('d', []) }] }))[0];
    return [text, file, directory].map((item) => [dnd.isTextDropItem(item), dnd.isFileDropItem(item), dnd.isDirectoryDropItem(item)]);
  });
  expect(result).toEqual([[true, false, false], [false, true, false], [false, false, true]]);
});

test('DROP-ZONE-001 drag types match exact, wildcard, directory and unknown queries (unit and stub)', async () => {
  await mountPage(ZONE());
  const result = await run((kit) => {
    const { dnd } = kit;
    const png = kit.stub({ items: [{ kind: 'file', type: 'image/png', file: new File([''], 'a.png', { type: 'image/png' }) }] });
    const types = dnd.dragTypesFromTransfer(png);
    const generic = dnd.dragTypesFromTransfer(kit.stub({ items: [{ kind: 'file', type: '', file: null, entry: kit.dirEntry('d', []) }] }));
    const safari = dnd.dragTypesFromTransfer(kit.stub({ items: [], types: ['Files'] }));
    return {
      exact: types.has('image/png'), wildcard: types.has('image/*'), other: types.has('text/*'), any: types.has('*/*'),
      list: types.has(['x/y', 'image/png']), none: types.has(['x/y']), directoryOnPng: types.has(dnd.DIRECTORY_DRAG_TYPE),
      directoryOnGeneric: generic.has(dnd.DIRECTORY_DRAG_TYPE), safariAny: safari.has('image/png'), safariDirectory: safari.has(dnd.DIRECTORY_DRAG_TYPE),
    };
  });
  expect(result).toEqual({ exact: true, wildcard: true, other: false, any: true, list: true, none: false, directoryOnPng: false, directoryOnGeneric: true, safariAny: true, safariDirectory: true });
});

test('DROP-ZONE-001 requesting an absent text type rejects (unit)', async () => {
  await mountPage(ZONE());
  const name = await run(async (kit) => {
    const item = kit.dnd.dropItemsFromDragItems([{ 'text/plain': 'a' }])[0];
    try { await item.getText('text/html'); return 'resolved'; } catch (error) { return error.name; }
  });
  expect(name).toBe('RangeError');
});

test('DROP-ZONE-001 null entries are skipped but constructed files are kept (stub and sim-dt)', async () => {
  await mountPage(ZONE());
  const stubbed = await run((kit) => [
    kit.dnd.readTransfer(kit.stub({ items: [{ kind: 'file', type: 'image/png', file: null, entry: null }] })).length,
    kit.dnd.readTransfer(kit.stub({ items: [{ kind: 'file', type: 'image/png', file: new File([''], 'k.png', { type: 'image/png' }), entry: null }] })).length,
  ]);
  expect(stubbed).toEqual([0, 1]);
  await simulate(FLOW, { transfer: { files: [{ name: 'c.png', type: 'image/png' }] } });
  expect((await dropEvent()).detail.value).toEqual([{ kind: 'file', name: 'c.png', type: 'image/png' }]);
});

test('DROP-ZONE-001 writeTransfer adds the custom type only when needed (unit)', async () => {
  await mountPage(ZONE());
  const result = await run((kit) => {
    const CUSTOM = kit.dnd.CUSTOM_DRAG_TYPE;
    const measure = (items) => { const dt = new DataTransfer(); kit.dnd.writeTransfer(dt, items); return { types: [...dt.types].sort(), plain: dt.getData('text/plain') }; };
    return {
      joined: measure([{ 'text/plain': 'a' }, { 'text/plain': 'b' }]),
      multi: measure([{ 'text/plain': 'a', 'application/x-n': 'n' }]),
      single: measure([{ 'text/plain': 'a' }]),
      CUSTOM,
    };
  });
  expect(result.joined).toEqual({ types: ['application/vnd.keel.items+json', 'text/plain'], plain: 'a\nb' });
  expect(result.multi.types).toEqual(['application/vnd.keel.items+json', 'application/x-n', 'text/plain']);
  expect(result.single).toEqual({ types: ['text/plain'], plain: 'a' });
});

// ---------------------------------------------------------------------------
// DROP-ZONE-002 Operations and refusal
// ---------------------------------------------------------------------------
/** A resolver that records the allowed operations it was given and answers `answer`. */
const recordingResolver = () => (kit, el, a) => ({
  getDropOperation: (types, allowed) => {
    el.__allowed ??= [];
    el.__allowed.push([...allowed]);
    return a.answer === 'first' ? (allowed[0] ?? 'cancel') : a.answer;
  },
});
const useResolver = (answer, selector = '#zone') => configure(selector, recordingResolver(), { answer });
const allowedSeen = (selector = '#zone') => run((kit, s) => document.querySelector(s).__allowed ?? [], selector);

const EFFECT_TABLE = [
  ['uninitialized', ['move', 'copy', 'link']], ['none', []], ['all', ['move', 'copy', 'link']], ['copy', ['copy']],
  ['move', ['move']], ['link', ['link']], ['copyMove', ['move', 'copy']], ['copyLink', ['copy', 'link']], ['linkMove', ['move', 'link']],
];
for (const [effect, expected] of EFFECT_TABLE) {
  test(`DROP-ZONE-002 effectAllowed ${effect} maps to allowed operations (sim-dt)`, async () => {
    await mountPage(ZONE());
    await useResolver('first');
    const steps = await simulate([{ type: 'dragenter' }], { transfer: { effectAllowed: effect } });
    expect((await allowedSeen()).at(-1)).toEqual(expected);
    expect(steps[0].dropEffect).toBe(expected.length ? expected[0] : 'none');
    expect(await types()).toEqual(expected.length ? ['ui-drop-enter'] : []);
  });
}

test('DROP-ZONE-002 default operation is the first allowed one (sim-dt)', async () => {
  await mountPage(ZONE());
  const steps = await simulate(FLOW);
  expect(steps.map((step) => step.dropEffect)).toEqual(['move', 'move', 'move']);
  expect((await dropEvent()).detail.dropOperation).toBe('move');
});

for (const operation of ['copy', 'move', 'link']) {
  test(`DROP-ZONE-002 dropEffect and request carry ${operation} (sim-dt)`, async () => {
    await mountPage(ZONE());
    await useResolver(operation);
    const steps = await simulate(FLOW);
    expect(steps[0].dropEffect).toBe(operation);
    const entries = await log();
    expect(entries.find((entry) => entry.type === 'ui-drop-enter').detail.dropOperation).toBe(operation);
    expect(entries.find((entry) => entry.type === 'ui-drop').detail.dropOperation).toBe(operation);
  });
}

test('DROP-ZONE-002 operation outside the source allowed set is refused (real native drag)', async () => {
  await mountPage(SOURCE() + ZONE());
  await configure('#source', () => ({ allowed: ['copy'] }));
  await useResolver('move');
  await nativeDrag('#source', '#zone button');
  expect(await types()).toEqual([]);
  expect(await attr('#zone', 'data-ui-drop-target')).toBeNull();
  const end = (await log('#source')).find((entry) => entry.type === 'ui-drag-end');
  expect(end.detail.dropOperation).toBe('cancel');
});

test('DROP-ZONE-002 operation outside the allowed set is refused (sim-dt twin)', async () => {
  await mountPage(ZONE());
  await useResolver('move');
  const steps = await simulate(FLOW, { transfer: { effectAllowed: 'copy' } });
  expect(steps.map((step) => step.dropEffect)).toEqual(['none', 'none', 'none']);
  expect(await types()).toEqual([]);
});

test('DROP-ZONE-002 resolver cancel refuses before enter (sim-dt)', async () => {
  await mountPage(ZONE());
  await useResolver('cancel');
  const steps = await simulate(FLOW);
  expect(steps.every((step) => step.dropEffect === 'none' && step.prevented === false)).toBe(true);
  expect(await types()).toEqual([]);
});

const MODIFIER_TABLE = {
  apple: { alt: ['copy'], ctrl: ['link'], meta: ['move'], shift: ['move', 'copy', 'link'], none: ['move', 'copy', 'link'] },
  other: { alt: ['link'], ctrl: ['copy'], meta: ['move', 'copy', 'link'], shift: ['move'], none: ['move', 'copy', 'link'] },
};
test('DROP-ZONE-002 modifier keys narrow the allowed operations (unit)', async () => {
  await mountPage(ZONE());
  const result = await run((kit) => {
    const all = ['move', 'copy', 'link'];
    const out = {};
    for (const apple of [true, false]) {
      const row = {};
      for (const key of ['alt', 'ctrl', 'meta', 'shift', 'none']) {
        const keys = { alt: false, ctrl: false, meta: false, shift: false };
        if (key !== 'none') keys[key] = true;
        row[key] = kit.dnd.narrowByModifiers(all, keys, apple);
      }
      out[apple ? 'apple' : 'other'] = row;
    }
    out.intersected = kit.dnd.narrowByModifiers(['move', 'link'], { alt: false, ctrl: true, meta: false, shift: false }, false);
    return out;
  });
  expect(result.apple).toEqual(MODIFIER_TABLE.apple);
  expect(result.other).toEqual(MODIFIER_TABLE.other);
  expect(result.intersected).toEqual([]);
});

test('DROP-ZONE-002 modifier keys on a drag change the allowed set (sim-dt)', async () => {
  await mountPage(ZONE());
  await useResolver('first');
  const apple = await run(() => /^(Mac|iPhone|iPad|iPod)/.test(navigator.platform));
  const table = MODIFIER_TABLE[apple ? 'apple' : 'other'];
  const steps = [{ type: 'dragenter' }];
  for (const key of ['alt', 'ctrl', 'meta', 'shift']) steps.push({ type: 'dragover', options: { [key]: true, x: 10 + steps.length, y: 10 } });
  await simulate(steps);
  const seen = await allowedSeen();
  expect(seen.slice(-4)).toEqual([table.alt, table.ctrl, table.meta, table.shift]);
});

test("DROP-ZONE-002 a source's real allowed set overrides the browser's report (real native drag)", async () => {
  await mountPage(SOURCE() + ZONE());
  await configure('#source', () => ({ allowed: ['link', 'copy'] }));
  await useResolver('first');
  await nativeDrag('#source', '#zone button');
  const seen = await allowedSeen();
  expect(seen.length).toBeGreaterThan(0);
  expect(seen.at(-1)).toEqual(['copy', 'link']);
});

test('DROP-ZONE-002 operation is validated again at drop (sim-dt)', async () => {
  await mountPage(ZONE());
  await configure('#zone', (kit, el) => ({ getDropOperation: () => (el.__cancelNow ? 'cancel' : 'copy') }));
  const result = await run((kit) => {
    const el = document.querySelector('#zone');
    const target = el.querySelector('button');
    const dt = kit.transfer({ strings: [['text/plain', 'x']] });
    kit.drag(target, 'dragenter', { dt });
    kit.drag(target, 'dragover', { dt });
    el.__cancelNow = true;
    return kit.drag(target, 'drop', { dt });
  });
  expect(result.prevented).toBe(true);
  const entries = await log();
  expect(entries.map((entry) => entry.type)).toEqual(['ui-drop-enter', 'ui-drop-exit']);
  expect(entries[1].detail.reason).toBe('ineligible');
});

test('DROP-ZONE-002 operation helpers round trip (unit)', async () => {
  await mountPage(ZONE());
  const result = await run((kit) => {
    const { dnd } = kit;
    const names = ['uninitialized', 'none', 'all', 'copy', 'move', 'link', 'copyMove', 'copyLink', 'linkMove'];
    return {
      round: names.map((name) => dnd.effectAllowedForOperations(dnd.operationsForEffectAllowed(name))),
      effects: ['copy', 'move', 'link', 'cancel'].map((op) => dnd.dropEffectFor(op)),
      back: ['none', 'bogus', 'copy', 'link', 'move'].map((effect) => dnd.operationForDropEffect(effect)),
      resolved: [dnd.resolveOperation(['copy'], 'copy'), dnd.resolveOperation(['copy'], 'move'), dnd.resolveOperation(['copy'], 'cancel')],
    };
  });
  expect(result.round).toEqual(['all', 'none', 'all', 'copy', 'move', 'link', 'copyMove', 'copyLink', 'linkMove']);
  expect(result.effects).toEqual(['copy', 'move', 'link', 'none']);
  expect(result.back).toEqual(['cancel', 'cancel', 'copy', 'link', 'move']);
  expect(result.resolved).toEqual(['copy', 'cancel', 'cancel']);
});

// ---------------------------------------------------------------------------
// DROP-ZONE-003 Descendants do not clear the target
// ---------------------------------------------------------------------------
const exits = async () => (await log()).filter((entry) => entry.type === 'ui-drop-exit');
const enters = async () => (await log()).filter((entry) => entry.type === 'ui-drop-enter');

test('DROP-ZONE-003 crossing children keeps one enter and one exit (real native drag)', async () => {
  await mountPage(SOURCE() + ZONE());
  const page = suite.page;
  const box = async (selector) => {
    const b = await page.locator(selector).first().boundingBox();
    return { x: b.x + Math.min(b.width / 2, 20), y: b.y + b.height / 2 };
  };
  const sourceBox = await page.locator('#source').boundingBox();
  await page.mouse.move(sourceBox.x + 4, sourceBox.y + 4);
  await page.mouse.down();
  await page.mouse.move(sourceBox.x + 12, sourceBox.y + 12, { steps: 3 });
  const samples = [];
  for (const selector of ['#hint', '#zone button', '#hint', '#zone button']) {
    const point = await box(selector);
    await page.mouse.move(point.x, point.y, { steps: 4 });
    await expect.poll(() => attr('#zone', 'data-ui-drop-target')).toBe('root');
    samples.push(await attr('#zone', 'data-ui-drop-target'));
  }
  expect(samples).toEqual(['root', 'root', 'root', 'root']);
  expect(await exits()).toHaveLength(0);
  const outside = await box('#after-fixture');
  await page.mouse.move(outside.x, outside.y, { steps: 6 });
  expect(await attr('#zone', 'data-ui-drop-target')).toBeNull();
  await page.mouse.up();
  expect(await enters()).toHaveLength(1);
  expect((await exits()).map((entry) => entry.detail.reason)).toEqual(['leave']);
  expect(await types()).not.toContain('ui-drop');
  expect((await log('#source')).find((entry) => entry.type === 'ui-drag-end').detail.dropOperation).toBe('cancel');
});

test('DROP-ZONE-003 child enters and leaves produce one enter and one exit (sim-dt)', async () => {
  await mountPage(ZONE());
  await simulate([
    { type: 'dragenter', target: '#hint' }, { type: 'dragenter', target: '#zone button' },
    { type: 'dragleave', target: '#hint' }, { type: 'dragleave', target: '#zone button' },
  ]);
  expect(await types()).toEqual(['ui-drop-enter', 'ui-drop-exit']);
  expect(await attr('#zone', 'data-ui-drop-target')).toBeNull();
});

test('DROP-ZONE-003 null relatedTarget does not clear the target (sim-dt)', async () => {
  await mountPage(ZONE());
  await simulate([{ type: 'dragenter', target: '#zone' }, { type: 'dragenter', target: '#hint' }, { type: 'dragleave', target: '#zone' }]);
  expect(await exits()).toHaveLength(0);
  expect(await attr('#zone', 'data-ui-drop-target')).toBe('root');
  await simulate([{ type: 'dragleave', target: '#hint' }]);
  expect(await exits()).toHaveLength(1);
});

test('DROP-ZONE-003 leave toward a child is ignored (sim-dt)', async () => {
  await mountPage(ZONE());
  await simulate([{ type: 'dragenter', target: '#zone button' }, { type: 'dragleave', target: '#zone button', related: '#hint' }]);
  expect(await exits()).toHaveLength(0);
  await simulate([{ type: 'dragleave', target: '#hint' }]);
  expect(await exits()).toHaveLength(1);
});

test('DROP-ZONE-003 a child removed mid-drag cannot pin the target (sim-dt)', async () => {
  await mountPage(ZONE());
  await run((kit) => {
    const dt = kit.transfer({ strings: [['text/plain', 'x']] });
    const zone = document.querySelector('#zone');
    const hint = zone.querySelector('#hint');
    const button = zone.querySelector('button');
    kit.drag(hint, 'dragenter', { dt });
    hint.remove();
    kit.drag(button, 'dragenter', { dt });
    kit.drag(button, 'dragleave', { dt });
  });
  expect(await types()).toEqual(['ui-drop-enter', 'ui-drop-exit']);
});

test('DROP-ZONE-003 move events follow coordinate changes only (sim-dt)', async () => {
  await mountPage(ZONE());
  const at = (x, y) => ({ type: 'dragover', options: { x, y } });
  await simulate([{ type: 'dragenter', options: { x: 10, y: 10 } }, at(10, 10), at(10, 10), at(20, 10), at(20, 10), at(30, 12)]);
  expect(await types()).toEqual(['ui-drop-enter', 'ui-drop-move', 'ui-drop-move']);
  await mountPage(ZONE());
  await useResolver('cancel');
  await simulate([{ type: 'dragenter' }, at(5, 5), at(15, 5)]);
  expect(await types()).toEqual([]);
});

test('DROP-ZONE-003 drop exits once and a stray leave adds nothing (sim-dt)', async () => {
  await mountPage(ZONE());
  await simulate([...FLOW, { type: 'dragleave' }]);
  expect(await types()).toEqual(['ui-drop-enter', 'ui-drop', 'ui-drop-exit']);
  expect((await exits())[0].detail.reason).toBe('drop');
  expect(await attr('#zone', 'data-ui-drop-target')).toBeNull();
});

test('DROP-ZONE-003 leaving the zone exits once and the source reports cancel (real native drag)', async () => {
  await mountPage(SOURCE() + ZONE());
  await nativeDrag('#source', '#zone button', { release: false });
  expect(await attr('#zone', 'data-ui-drop-target')).toBe('root');
  const page = suite.page;
  const outside = await page.locator('#after-fixture').boundingBox();
  await page.mouse.move(outside.x + 4, outside.y + 4, { steps: 8 });
  await page.mouse.up();
  expect((await exits()).map((entry) => entry.detail.reason)).toEqual(['leave']);
  expect(await attr('#zone', 'data-ui-drop-target')).toBeNull();
  expect((await log('#source')).find((entry) => entry.type === 'ui-drag-end').detail.reason).toBe('cancel');
});

test('DROP-ZONE-003 deeply nested descendants behave like children (sim-dt)', async () => {
  await mountPage(ZONE('', '<span id="outer"><b id="deep">deep</b></span>'));
  await simulate([
    { type: 'dragenter', target: '#zone button' }, { type: 'dragenter', target: '#deep' },
    { type: 'dragleave', target: '#zone button' }, { type: 'dragenter', target: '#outer' }, { type: 'dragleave', target: '#deep', related: '#outer' },
  ]);
  expect(await exits()).toHaveLength(0);
  await simulate([{ type: 'dragleave', target: '#outer' }]);
  expect(await exits()).toHaveLength(1);
  expect(await enters()).toHaveLength(1);
});

// ---------------------------------------------------------------------------
// DROP-ZONE-004 Keyboard drop without a mouse
// ---------------------------------------------------------------------------
const START_TEXT = 'Started dragging. Press Tab to navigate to a drop target, then press Enter to drop, or press Escape to cancel.';
const statusOf = (selector) => `${selector} [data-ui-part="status"]`;
const focusSource = () => suite.page.locator('#source').focus();
const startDrag = async () => {
  await focusSource();
  await suite.page.keyboard.press('Enter');
};
const key = (name) => suite.page.keyboard.press(name);
const typesOf = async (selector) => (await types(selector));
const dragEnd = async () => (await log('#source')).find((entry) => entry.type === 'ui-drag-end');
/** Count events seen by listeners the host put on the document (removed by the case cleanup). */
async function watchDocument(names) {
  await run((kit, list) => {
    kit.docSeen = [];
    kit.docHandlers = list.map((name) => {
      const handler = (event) => kit.docSeen.push(event.type);
      document.addEventListener(name, handler);
      return [name, handler];
    });
  }, names);
  suite.trackHostCleanup(() => run((kit) => {
    for (const [name, handler] of kit.docHandlers ?? []) document.removeEventListener(name, handler);
    kit.docHandlers = [];
  }));
}
const docSeen = () => run((kit) => kit.docSeen);
const TWO_ZONES = () => SOURCE() + ZONE() + ZONE('', '', 'zone2');

test('DROP-ZONE-004 Enter starts a keyboard drag and focuses the first target', async () => {
  await mountPage(SOURCE() + ZONE());
  await watchDocument(['keydown', 'keyup']);
  await startDrag();
  const page = suite.page;
  await expect(page.locator('#zone button')).toBeFocused();
  expect((await log('#source')).map((entry) => [entry.type, entry.detail.modality])).toEqual([['ui-drag-start', 'keyboard']]);
  expect(await attr('#source', 'data-ui-dragging')).toBe('true');
  await expect(page.locator(statusOf('#source'))).toHaveText(START_TEXT);
  expect(await attr('#zone', 'data-ui-drop-target')).toBe('root');
  const entries = await log();
  expect(entries.map((entry) => [entry.type, entry.detail.modality])).toEqual([['ui-drop-enter', 'keyboard']]);
  expect(await docSeen()).toEqual([]);
  await key('Escape');
});

test('DROP-ZONE-004 Tab and Shift+Tab cycle targets and the source', async () => {
  await mountPage(TWO_ZONES());
  const page = suite.page;
  await startDrag();
  await expect(page.locator('#zone button')).toBeFocused();
  await key('Tab');
  await expect(page.locator('#zone2 button')).toBeFocused();
  await key('Tab');
  await expect(page.locator('#source')).toBeFocused();
  expect(await attr('#zone2', 'data-ui-drop-target')).toBeNull();
  await key('Shift+Tab');
  await expect(page.locator('#zone2 button')).toBeFocused();
  expect(await types('#zone')).toEqual(['ui-drop-enter', 'ui-drop-exit']);
  expect((await log('#zone'))[1].detail.reason).toBe('target-changed');
  expect(await types('#zone2')).toEqual(['ui-drop-enter', 'ui-drop-exit', 'ui-drop-enter']);
  await key('Escape');
});

test('DROP-ZONE-004 Enter drops with one request, exit, end and announcement', async () => {
  await mountPage(SOURCE() + ZONE());
  const page = suite.page;
  await startDrag();
  await key('Enter');
  const entries = await log();
  expect(entries.map((entry) => entry.type)).toEqual(['ui-drop-enter', 'ui-drop', 'ui-drop-exit']);
  const drop = entries[1];
  expect(drop.detail.reason).toBe('keyboard');
  expect(drop.detail.dropOperation).toBe('move');
  expect(drop.detail.value).toEqual([{ kind: 'text', types: ['text/plain'] }]);
  expect(entries[2].detail.reason).toBe('drop');
  const end = await dragEnd();
  expect(end.detail).toMatchObject({ dropOperation: 'move', reason: 'drop', modality: 'keyboard' });
  await expect(page.locator(statusOf('#source'))).toHaveText('Drop complete.');
  expect(await attr('#source', 'data-ui-dragging')).toBeNull();
  expect(await attr('#zone', 'data-ui-drop-target')).toBeNull();
  await expect(page.locator('#zone button')).toBeFocused();
});

test('DROP-ZONE-004 Escape cancels and restores focus to the source', async () => {
  await mountPage(SOURCE() + ZONE());
  const page = suite.page;
  await startDrag();
  await key('Escape');
  expect(await types()).toEqual(['ui-drop-enter', 'ui-drop-exit']);
  expect((await log())[1].detail.reason).toBe('cancel');
  expect((await dragEnd()).detail).toMatchObject({ dropOperation: 'cancel', reason: 'cancel' });
  await expect(page.locator('#source')).toBeFocused();
  await expect(page.locator(statusOf('#source'))).toHaveText('Drop canceled.');
});

test('DROP-ZONE-004 Alt+Enter activates without dropping', async () => {
  await mountPage(SOURCE() + ZONE());
  await startDrag();
  await key('Alt+Enter');
  const entries = await log();
  expect(entries.map((entry) => entry.type)).toEqual(['ui-drop-enter', 'ui-drop-activate']);
  expect(entries[1].detail.modality).toBe('keyboard');
  expect(await attr('#source', 'data-ui-dragging')).toBe('true');
  await key('Escape');
});

test('DROP-ZONE-004 startKeys selects the start gesture', async () => {
  await mountPage(SOURCE() + ZONE());
  await startDrag();
  await key('Escape');
  await clearLog('#source');
  await key('Alt+Enter');
  expect(await types('#source')).toEqual([]);
  await configure('#source', () => ({ startKeys: 'Alt+Enter' }));
  await key('Enter');
  expect(await types('#source')).toEqual([]);
  await key('Alt+Enter');
  expect(await types('#source')).toEqual(['ui-drag-start']);
  await key('Escape');
});

test('DROP-ZONE-004 a keyup without its keydown does not start a drag', async () => {
  await mountPage(SOURCE() + ZONE());
  const page = suite.page;
  await page.locator('#before-fixture').focus();
  await page.keyboard.down('Enter');
  await page.evaluate(() => document.querySelector('#source').focus());
  await page.keyboard.up('Enter');
  expect(await types('#source')).toEqual([]);
  expect(await attr('#source', 'data-ui-dragging')).toBeNull();
});

test('DROP-ZONE-004 a session suppresses keyboard and pointer events for the host', async () => {
  await mountPage(SOURCE() + ZONE() + '<button type="button" id="host-button">Host</button>');
  await watchDocument(['keydown', 'keyup', 'click']);
  await run((kit) => { document.querySelector('#host-button').__clicks = 0; document.querySelector('#host-button').addEventListener('click', () => { document.querySelector('#host-button').__clicks += 1; }); });
  await startDrag();
  await key('Tab');
  await suite.page.locator('#host-button').click();
  expect(await docSeen()).toEqual([]);
  expect(await run(() => document.querySelector('#host-button').__clicks)).toBe(0);
  await key('Escape');
});

const AFFORDANCE = '<button type="button" data-ui-part="affordance">Drag</button>';
test('DROP-ZONE-004 virtual click on the affordance starts a drag (virtual)', async () => {
  await mountPage(SOURCE('', AFFORDANCE) + ZONE());
  await configure('#source', () => ({ affordance: true }));
  await run(() => document.querySelector('[data-ui-part="affordance"]').click());
  expect((await log('#source')).map((entry) => [entry.type, entry.detail.modality])).toEqual([['ui-drag-start', 'virtual']]);
  expect(await attr('#source', 'data-ui-dragging')).toBe('true');
  await expect(suite.page.locator(statusOf('#source'))).toContainText('Navigate to a drop target');
  expect(await types()).toEqual([]);
  await run(() => document.querySelector('#source').click());
});

test('DROP-ZONE-004 Enter on the affordance starts a keyboard session that survives the key release', async () => {
  await mountPage(SOURCE('', AFFORDANCE) + ZONE());
  await configure('#source', () => ({ affordance: true }));
  await run(() => document.querySelector('[data-ui-part="affordance"]').focus());
  await key('Enter');
  expect((await log('#source')).map((entry) => [entry.type, entry.detail.modality])).toEqual([['ui-drag-start', 'keyboard']]);
  expect(await attr('#source', 'data-ui-dragging')).toBe('true');
  expect((await log('#source')).filter((entry) => entry.type === 'ui-drag-end')).toEqual([]);
  // A keyboard session moves to the first target by itself; Enter drops there and the reason is keyboard.
  await key('Enter');
  const entries = await log();
  expect(entries.map((entry) => entry.type)).toEqual(['ui-drop-enter', 'ui-drop', 'ui-drop-exit']);
  expect(entries[1].detail.reason).toBe('keyboard');
  expect((await dragEnd()).detail).toMatchObject({ reason: 'drop', modality: 'keyboard' });
});

test('DROP-ZONE-004 Space on the affordance starts a keyboard session', async () => {
  await mountPage(SOURCE('', AFFORDANCE) + ZONE());
  await configure('#source', () => ({ affordance: true }));
  await run(() => document.querySelector('[data-ui-part="affordance"]').focus());
  await key('Space');
  expect((await log('#source')).map((entry) => [entry.type, entry.detail.modality])).toEqual([['ui-drag-start', 'keyboard']]);
  await key('Escape');
  expect((await dragEnd()).detail).toMatchObject({ reason: 'cancel' });
});

test('DROP-ZONE-004 a click on the affordance with no key behind it is virtual even after other keys (virtual)', async () => {
  await mountPage(SOURCE('', AFFORDANCE) + ZONE());
  await configure('#source', () => ({ affordance: true }));
  await run(() => document.querySelector('[data-ui-part="affordance"]').focus());
  await key('Shift');
  await run(() => document.querySelector('[data-ui-part="affordance"]').click());
  expect((await log('#source')).map((entry) => [entry.type, entry.detail.modality])).toEqual([['ui-drag-start', 'virtual']]);
  await run(() => document.querySelector('#source').click());
});

test('DROP-ZONE-004 virtual click on a target drops (virtual)', async () => {
  await mountPage(SOURCE('', AFFORDANCE) + ZONE());
  await configure('#source', () => ({ affordance: true }));
  await run(() => document.querySelector('[data-ui-part="affordance"]').click());
  await run(() => document.querySelector('#zone button').click());
  const entries = await log();
  expect(entries.map((entry) => entry.type)).toEqual(['ui-drop-enter', 'ui-drop', 'ui-drop-exit']);
  expect(entries[1].detail.reason).toBe('virtual');
  expect((await dragEnd()).detail).toMatchObject({ reason: 'drop', modality: 'virtual' });
  await expect(suite.page.locator(statusOf('#source'))).toHaveText('Drop complete.');
});

test('DROP-ZONE-004 virtual click on the source cancels (virtual)', async () => {
  await mountPage(SOURCE('', AFFORDANCE) + ZONE());
  await configure('#source', () => ({ affordance: true }));
  await run(() => document.querySelector('[data-ui-part="affordance"]').click());
  await run(() => document.querySelector('#source').click());
  expect((await dragEnd()).detail).toMatchObject({ dropOperation: 'cancel', reason: 'cancel' });
  expect(await types()).toEqual([]);
  expect(await attr('#source', 'data-ui-dragging')).toBeNull();
});

test('DROP-ZONE-004 a pointer click during a keyboard session does nothing', async () => {
  await mountPage(SOURCE() + ZONE());
  await startDrag();
  await suite.page.locator('#zone button').click();
  expect(await types()).toEqual(['ui-drop-enter']);
  expect(await attr('#source', 'data-ui-dragging')).toBe('true');
  await key('Escape');
});

test('DROP-ZONE-004 disabled zones are not keyboard targets', async () => {
  await mountPage(SOURCE() + ZONE('disabled') + ZONE('', '', 'zone2'));
  await startDrag();
  await expect(suite.page.locator('#zone2 button')).toBeFocused();
  expect(await types('#zone')).toEqual([]);
  await key('Escape');
});

test('DROP-ZONE-004 ineligible zones are not keyboard targets', async () => {
  await mountPage(TWO_ZONES());
  await configure('#zone', () => ({ acceptedDragTypes: ['image/*'] }));
  await startDrag();
  await expect(suite.page.locator('#zone2 button')).toBeFocused();
  expect(await types('#zone')).toEqual([]);
  await key('Escape');
});

test('DROP-ZONE-004 a session with no valid target cancels on Enter', async () => {
  await mountPage(SOURCE() + ZONE());
  await configure('#zone', () => ({ acceptedDragTypes: ['image/*'] }));
  await startDrag();
  await expect(suite.page.locator(statusOf('#source'))).toHaveText(START_TEXT);
  await expect(suite.page.locator('#source')).toBeFocused();
  await key('Enter');
  expect((await dragEnd()).detail).toMatchObject({ dropOperation: 'cancel', reason: 'cancel' });
  expect(await types()).toEqual([]);
});

test('DROP-ZONE-004 focus cannot leave the session', async () => {
  await mountPage(SOURCE() + ZONE());
  await startDrag();
  await suite.page.evaluate(() => document.getElementById('after-fixture').focus());
  await expect(suite.page.locator('#zone button')).toBeFocused();
  await key('Escape');
});

test('DROP-ZONE-004 descriptions are written during the session and restored', async () => {
  await mountPage(SOURCE() + ZONE());
  const description = (selector) => attr(selector, 'aria-description');
  expect(await description('#source')).toBe('Press Enter to start dragging.');
  await startDrag();
  expect(await description('#source')).toBe('Dragging. Press Enter to cancel drag.');
  expect(await description('#zone button')).toBe('Press Enter to drop. Press Escape to cancel drag.');
  await key('Escape');
  expect(await description('#source')).toBe('Press Enter to start dragging.');
  expect(await description('#zone button')).toBeNull();
});

test('DROP-ZONE-004 disabling the current target moves the session on', async () => {
  await mountPage(TWO_ZONES());
  await startDrag();
  await expect(suite.page.locator('#zone button')).toBeFocused();
  await configure('#zone', () => ({ disabled: true }));
  await expect(suite.page.locator('#zone2 button')).toBeFocused();
  const entries = await log();
  expect(entries.map((entry) => [entry.type, entry.detail.reason])).toEqual([['ui-drop-enter', undefined], ['ui-drop-exit', 'disabled']]);
  expect(await types('#zone2')).toEqual(['ui-drop-enter']);
  await key('Escape');
});

test('DROP-ZONE-004 modified Tab does not navigate targets', async () => {
  await mountPage(TWO_ZONES());
  await startDrag();
  await key('Control+Tab');
  await expect(suite.page.locator('#zone button')).toBeFocused();
  expect(await types('#zone2')).toEqual([]);
  await key('Escape');
});

test('DROP-ZONE-004 a vetoed drag start leaves nothing behind', async () => {
  await mountPage(SOURCE() + ZONE());
  await run(() => document.querySelector('#source').addEventListener('ui-drag-start', (event) => event.preventDefault()));
  await startDrag();
  expect(await attr('#source', 'data-ui-dragging')).toBeNull();
  await expect(suite.page.locator(statusOf('#source'))).toHaveText('');
  expect(await types()).toEqual([]);
  await expect(suite.page.locator('#source')).toBeFocused();
});

test('DROP-ZONE-002 keyboard session honours allowed operations', async () => {
  await mountPage(SOURCE() + ZONE());
  await configure('#source', () => ({ allowed: ['copy'] }));
  await useResolver('move');
  await startDrag();
  expect(await types()).toEqual([]);
  await key('Escape');
  await useResolver('copy');
  await startDrag();
  await key('Enter');
  expect((await dropEvent()).detail.dropOperation).toBe('copy');
});

// ---------------------------------------------------------------------------
// DROP-ZONE-005 Paste
// ---------------------------------------------------------------------------
/** Dispatch a synthetic paste (sim-dt) with a constructed clipboard transfer. */
const paste = ({ strings = [['text/plain', 'pasted text']], files = [], target = '#zone button' } = {}) =>
  run((kit, a) => {
    const dt = new DataTransfer();
    for (const [type, data] of a.strings) dt.items.add(data, type);
    for (const file of a.files) dt.items.add(new File([file.content ?? ''], file.name, { type: file.type ?? '' }));
    // Firefox ignores the clipboardData init of ClipboardEvent, so the transfer is attached as a property.
    const event = new Event('paste', { bubbles: true, cancelable: true, composed: true });
    Object.defineProperty(event, 'clipboardData', { value: dt });
    document.querySelector(a.target).dispatchEvent(event);
    return { prevented: event.defaultPrevented };
  }, { strings, files, target });
const isChromium = () => test.info().project.name === 'chromium';
const textOf = () => dropValue(async (kit, value) => value[0].getText('text/plain'));

test('DROP-ZONE-005 paste on the focused control delivers one text request (real paste in Chromium, sim-dt elsewhere)', async () => {
  await mountPage(ZONE());
  if (isChromium()) {
    await suite.context.grantPermissions(['clipboard-read', 'clipboard-write']);
    suite.trackHostCleanup(() => suite.context.clearPermissions());
    await suite.page.evaluate(() => navigator.clipboard.writeText('pasted text'));
    await suite.page.locator('#zone button').focus();
    await suite.page.keyboard.press('ControlOrMeta+V');
    await expect.poll(async () => (await types()).includes('ui-drop')).toBe(true);
  } else {
    expect((await paste()).prevented).toBe(true);
  }
  const entries = (await log()).filter((entry) => entry.type === 'ui-drop');
  expect(entries).toHaveLength(1);
  expect(entries[0].detail).toMatchObject({ reason: 'paste', dropOperation: 'copy', value: [{ kind: 'text', types: ['text/plain'] }] });
  expect(await textOf()).toBe('pasted text');
});

test('DROP-ZONE-005 pasted files arrive as file items (sim-dt)', async () => {
  await mountPage(ZONE());
  await paste({ strings: [], files: [{ name: 'shot.png', type: 'image/png', content: 'png' }] });
  expect((await dropEvent()).detail.value).toEqual([{ kind: 'file', name: 'shot.png', type: 'image/png' }]);
});

test('DROP-ZONE-005 paste is ignored when disabled (sim-dt)', async () => {
  await mountPage(ZONE('disabled'));
  const result = await paste({ target: '#zone' });
  expect(result.prevented).toBe(false);
  expect(await types()).toEqual([]);
});

test('DROP-ZONE-005 paste into an editable descendant stays native (sim-dt, and real typing in Chromium)', async () => {
  await mountPage(ZONE('', '<input id="field" aria-label="Notes">'));
  const result = await paste({ target: '#field' });
  expect(result.prevented).toBe(false);
  expect(await types()).toEqual([]);
  if (isChromium()) {
    await suite.context.grantPermissions(['clipboard-read', 'clipboard-write']);
    suite.trackHostCleanup(() => suite.context.clearPermissions());
    await suite.page.evaluate(() => navigator.clipboard.writeText('native text'));
    await suite.page.locator('#field').focus();
    await suite.page.keyboard.press('ControlOrMeta+V');
    await expect(suite.page.locator('#field')).toHaveValue('native text');
    expect(await types()).toEqual([]);
  }
});

test('DROP-ZONE-005 paste outside the zone is not captured (sim-dt)', async () => {
  await mountPage(ZONE());
  const result = await paste({ target: '#before-fixture' });
  expect(result.prevented).toBe(false);
  expect(await types()).toEqual([]);
});

test('DROP-ZONE-005 paste respects types and the resolver (sim-dt)', async () => {
  await mountPage(ZONE());
  await configure('#zone', () => ({ acceptedDragTypes: ['image/*'] }));
  expect((await paste()).prevented).toBe(false);
  await configure('#zone', () => ({ getDropOperation: () => 'cancel' }));
  expect((await paste()).prevented).toBe(false);
  expect(await types()).toEqual([]);
  await configure('#zone', () => ({ acceptedDragTypes: ['text/*'], getDropOperation: (t, allowed) => allowed[0] }));
  expect((await paste()).prevented).toBe(true);
  expect((await types()).filter((type) => type === 'ui-drop')).toHaveLength(1);
});

test('DROP-ZONE-005 paste reports the centre of the zone (sim-dt)', async () => {
  await mountPage(ZONE());
  const expected = await run(() => { const r = document.querySelector('#zone').getBoundingClientRect(); return { x: r.width / 2, y: r.height / 2 }; });
  await paste();
  const { x, y } = (await dropEvent()).detail;
  expect({ x, y }).toEqual(expected);
});

// ---------------------------------------------------------------------------
// DROP-ZONE-006 Unsupported types and disabled targets
// ---------------------------------------------------------------------------
const OK = { strings: [['application/x-ok', 'yes']] };

test('DROP-ZONE-006 types outside acceptedDragTypes receive no delivery (sim-dt)', async () => {
  await mountPage(ZONE());
  await configure('#zone', () => ({ acceptedDragTypes: ['image/*'] }));
  const steps = await simulate(FLOW);
  expect(steps.every((step) => step.dropEffect === 'none' && !step.prevented)).toBe(true);
  expect(await types()).toEqual([]);
});

test('DROP-ZONE-006 wildcard accepted types match (sim-dt)', async () => {
  await mountPage(ZONE());
  await configure('#zone', () => ({ acceptedDragTypes: ['image/*'] }));
  await simulate(FLOW, { transfer: { files: [{ name: 'a.png', type: 'image/png' }] } });
  expect(await types()).toEqual(['ui-drop-enter', 'ui-drop', 'ui-drop-exit']);
});

test('DROP-ZONE-006 getDropOperation receives the drag types (sim-dt)', async () => {
  await mountPage(ZONE());
  await configure('#zone', () => ({ getDropOperation: (dragTypes) => (dragTypes.has('application/x-ok') ? 'copy' : 'cancel') }));
  await simulate(FLOW);
  expect(await types()).toEqual([]);
  await simulate(FLOW, { transfer: OK });
  expect(await types()).toEqual(['ui-drop-enter', 'ui-drop', 'ui-drop-exit']);
});

test('DROP-ZONE-006 a disabled zone receives nothing (sim-dt)', async () => {
  await mountPage(ZONE('disabled'));
  const steps = await simulate(FLOW);
  expect(steps.every((step) => !step.prevented && step.dropEffect === 'none')).toBe(true);
  expect(await types()).toEqual([]);
  expect(await attr('#zone button', 'disabled')).not.toBeNull();
  expect(await attr('#zone', 'data-ui-state')).toBe('disabled');
  expect(await attr('#zone', 'data-ui-drop-target')).toBeNull();
});

test('DROP-ZONE-006 disabling while targeted exits once (sim-dt)', async () => {
  await mountPage(ZONE());
  await simulate([{ type: 'dragenter' }]);
  await run(() => document.querySelector('#zone').toggleAttribute('disabled', true));
  expect(await attr('#zone', 'data-ui-drop-target')).toBeNull();
  await simulate([{ type: 'dragover', options: { x: 20, y: 20 } }, { type: 'drop' }]);
  const entries = await log();
  expect(entries.map((entry) => entry.type)).toEqual(['ui-drop-enter', 'ui-drop-exit']);
  expect(entries[1].detail.reason).toBe('disabled');
});

test('DROP-ZONE-006 a disabled zone lets an enabled ancestor receive the drag (sim-dt)', async () => {
  const inner = '<ui-drop-zone id="inner" disabled><button type="button" data-ui-part="drop-control">Inner</button></ui-drop-zone>';
  await mountPage(ZONE('', inner, 'outer'));
  await simulate(FLOW, { target: '#inner button' });
  expect(await types('#outer')).toEqual(['ui-drop-enter', 'ui-drop', 'ui-drop-exit']);
  expect((await log('#outer')).every((entry) => entry.target === 'outer')).toBe(true);
  expect(await types('#inner')).toEqual(['ui-drop-enter', 'ui-drop', 'ui-drop-exit'].filter(() => false));
});

test('DROP-ZONE-006 re-enabling restores acceptance (sim-dt)', async () => {
  await mountPage(ZONE('disabled'));
  await simulate(FLOW);
  expect(await types()).toEqual([]);
  await run(() => document.querySelector('#zone').toggleAttribute('disabled', false));
  expect(await attr('#zone button', 'disabled')).toBeNull();
  expect(await attr('#zone', 'data-ui-state')).toBeNull();
  await simulate(FLOW);
  expect(await types()).toEqual(['ui-drop-enter', 'ui-drop', 'ui-drop-exit']);
});

test('DROP-ZONE-006 a host-disabled control disables the zone (sim-dt)', async () => {
  await mountPage('<ui-drop-zone id="zone"><button type="button" data-ui-part="drop-control" disabled>Drop</button></ui-drop-zone>');
  await simulate(FLOW, { target: '#zone' });
  expect(await types()).toEqual([]);
  expect(await attr('#zone', 'data-ui-state')).toBe('disabled');
  expect(await attr('#zone button', 'disabled')).not.toBeNull();
  await run(() => { document.querySelector('#zone').options = { disabled: true }; });
  await run(() => { document.querySelector('#zone').options = {}; });
  expect(await attr('#zone button', 'disabled')).not.toBeNull();
  expect(await attr('#zone', 'data-ui-state')).toBe('disabled');
});

// ---------------------------------------------------------------------------
// DROP-ZONE-007 Asynchronous reads and both completion orders
// ---------------------------------------------------------------------------
/** `readItems` that hands each pending read to the test through `el[slot]`. */
const useReader = (slot = '__reads', selector = '#zone') =>
  configure(selector, (kit, el, a) => ({
    readItems: (items, context) =>
      new Promise((resolve, reject) => {
        el[a.slot] ??= [];
        el[a.slot].push({ items, context, resolve, reject, signal: context.signal });
      }),
  }), { slot });
const reads = () => run((kit) => document.querySelector('#zone').__reads.map((read) => ({ aborted: read.signal.aborted, reason: read.context.reason, operation: read.context.dropOperation, count: read.items.length })));
const settleRead = (index, how = 'resolve', replacement) =>
  run((kit, a) => {
    const read = document.querySelector('#zone').__reads[a.index];
    if (a.how === 'reject') read.reject(new Error('read failed'));
    else read.resolve(a.replacement ? kit.dnd.dropItemsFromDragItems([a.replacement]) : undefined);
  }, { index, how, replacement });
const A = { strings: [['application/x-a', 'A']] };
const B = { strings: [['application/x-b', 'B']] };
const activity = () => attr('#zone', 'data-ui-activity');
const result = () => attr('#zone', 'data-ui-result');

test('DROP-ZONE-007 a pending read delivers once when it completes (sim-dt)', async () => {
  await mountPage(ZONE());
  await useReader();
  await simulate(FLOW);
  expect(await activity()).toBe('loading');
  expect(await result()).toBe('none');
  expect((await types()).includes('ui-drop')).toBe(false);
  expect(await reads()).toEqual([{ aborted: false, reason: 'drop', operation: 'move', count: 1 }]);
  await settleRead(0, 'resolve', { 'application/x-replaced': 'R' });
  await expect.poll(async () => (await types()).includes('ui-drop')).toBe(true);
  expect((await dropEvent()).detail.value).toEqual([{ kind: 'text', types: ['application/x-replaced'] }]);
  expect(await activity()).toBe('idle');
  expect(await result()).toBe('success');
});

test('DROP-ZONE-007 a reader that returns nothing keeps the items (sim-dt)', async () => {
  await mountPage(ZONE());
  await useReader();
  await simulate(FLOW);
  await settleRead(0);
  await expect.poll(async () => (await types()).includes('ui-drop')).toBe(true);
  expect((await dropEvent()).detail.value).toEqual([{ kind: 'text', types: ['text/plain'] }]);
});

test('DROP-ZONE-007 the older read resolving last is ignored (sim-dt)', async () => {
  await mountPage(ZONE());
  await useReader();
  await simulate(FLOW, { transfer: A });
  await simulate(FLOW, { transfer: B });
  expect((await reads()).map((read) => read.aborted)).toEqual([true, false]);
  const before = await lateCallbacks(suite.page);
  await settleRead(1);
  await settleRead(0);
  await expect.poll(async () => (await types()).filter((type) => type === 'ui-drop').length).toBe(1);
  expect((await dropEvent()).detail.value).toEqual([{ kind: 'text', types: ['application/x-b'] }]);
  expect(await lateCallbacks(suite.page)).toBeGreaterThan(before);
  expect(await result()).toBe('success');
});

test('DROP-ZONE-007 the older read resolving first is ignored (sim-dt)', async () => {
  await mountPage(ZONE());
  await useReader();
  await simulate(FLOW, { transfer: A });
  await simulate(FLOW, { transfer: B });
  await settleRead(0);
  await settleRead(1);
  await expect.poll(async () => (await types()).filter((type) => type === 'ui-drop').length).toBe(1);
  expect((await dropEvent()).detail.value).toEqual([{ kind: 'text', types: ['application/x-b'] }]);
});

test('DROP-ZONE-007 cancelling before completion drops the result (sim-dt)', async () => {
  await mountPage(ZONE());
  await useReader();
  await simulate(FLOW);
  expect(await run(() => document.querySelector('#zone').cancel())).toBe(true);
  expect(await run(() => document.querySelector('#zone').cancel())).toBe(false);
  expect((await reads())[0].aborted).toBe(true);
  await settleRead(0);
  await settle();
  expect((await types()).includes('ui-drop')).toBe(false);
  expect(await result()).toBe('cancelled');
  expect(await activity()).toBe('idle');
});

test('DROP-ZONE-007 removing the zone first ignores the late completion (sim-dt)', async () => {
  await mountPage(ZONE());
  await useReader();
  await simulate(FLOW);
  await run((kit) => { kit.stash = document.querySelector('#zone').__reads[0]; });
  const before = await lateCallbacks(suite.page);
  await mountPage(ZONE());
  await run((kit) => { kit.stash.resolve(); });
  await settle();
  expect(await types()).toEqual([]);
  expect(await result()).toBe('none');
  expect(await lateCallbacks(suite.page)).toBeGreaterThan(before);
  expect(await run((kit) => kit.stash.signal.aborted)).toBe(true);
});

test('DROP-ZONE-007 disabling a pending read cancels it (sim-dt)', async () => {
  await mountPage(ZONE());
  await useReader();
  await simulate(FLOW);
  await run(() => document.querySelector('#zone').setAttribute('disabled', ''));
  expect(await result()).toBe('cancelled');
  expect((await reads())[0].aborted).toBe(true);
  await settleRead(0);
  await settle();
  expect((await types()).includes('ui-drop')).toBe(false);
});

test('DROP-ZONE-007 a failing read reports error without delivery (sim-dt)', async () => {
  await mountPage(ZONE());
  await useReader();
  await simulate(FLOW);
  await settleRead(0, 'reject');
  await expect.poll(result).toBe('error');
  expect((await types()).includes('ui-drop')).toBe(false);
  expect(await run(() => document.querySelector('#zone').readError?.message)).toBe('read failed');
  expect(await activity()).toBe('idle');
});

test('DROP-ZONE-007 a late rejection after cancel is swallowed (sim-dt)', async () => {
  await mountPage(ZONE());
  await useReader();
  await simulate(FLOW);
  await run(() => document.querySelector('#zone').cancel());
  await settleRead(0, 'reject');
  await settle();
  expect(await result()).toBe('cancelled');
  expect(await run(() => document.querySelector('#zone').readError)).toBeUndefined();
});

test('DROP-ZONE-007 updating options does not change a pending read (sim-dt)', async () => {
  await mountPage(ZONE());
  await useReader('__reads');
  await simulate(FLOW, { transfer: A });
  await useReader('__reads2');
  await settleRead(0, 'resolve', { 'application/x-first': '1' });
  await expect.poll(async () => (await types()).includes('ui-drop')).toBe(true);
  expect((await dropEvent()).detail.value).toEqual([{ kind: 'text', types: ['application/x-first'] }]);
  await simulate(FLOW, { transfer: B });
  expect(await run(() => document.querySelector('#zone').__reads2.length)).toBe(1);
  expect(await run(() => document.querySelector('#zone').__reads.length)).toBe(1);
  await run(() => document.querySelector('#zone').__reads2[0].resolve());
});

test('DROP-ZONE-007 an asynchronous read reports the source outcome at drop time (real native drag)', async () => {
  await mountPage(SOURCE() + ZONE());
  await useReader();
  await nativeDrag('#source', '#zone button');
  await expect.poll(async () => (await log('#source')).some((entry) => entry.type === 'ui-drag-end')).toBe(true);
  expect((await dragEnd()).detail).toMatchObject({ dropOperation: 'move', reason: 'drop' });
  expect((await types()).includes('ui-drop')).toBe(false);
  await settleRead(0);
  await expect.poll(async () => (await types()).includes('ui-drop')).toBe(true);
});

// ---------------------------------------------------------------------------
// DROP-ZONE-008 One handler per drop
// ---------------------------------------------------------------------------
test('DROP-ZONE-008 one drop yields one request (real native drag and sim-dt)', async () => {
  await mountPage(SOURCE() + ZONE());
  await nativeDrag('#source', '#zone button');
  expect((await types()).filter((type) => type === 'ui-drop')).toHaveLength(1);
  await clearLog();
  await simulate(FLOW);
  expect((await types()).filter((type) => type === 'ui-drop')).toHaveLength(1);
});

test('DROP-ZONE-008 a nested drop reaches only the inner zone (sim-dt)', async () => {
  const inner = '<ui-drop-zone id="inner"><button type="button" data-ui-part="drop-control">Inner</button></ui-drop-zone>';
  await mountPage(ZONE('', inner, 'outer'));
  await simulate(FLOW, { target: '#inner button' });
  expect(await types('#inner')).toEqual(['ui-drop-enter', 'ui-drop', 'ui-drop-exit']);
  const outer = await log('#outer');
  expect(outer.filter((entry) => entry.target === 'outer')).toEqual([]);
  expect(outer.filter((entry) => entry.type === 'ui-drop')).toHaveLength(1);
});

test('DROP-ZONE-008 a drop and a paste each deliver once (sim-dt)', async () => {
  await mountPage(ZONE());
  await simulate(FLOW);
  await paste();
  const drops = (await log()).filter((entry) => entry.type === 'ui-drop');
  expect(drops.map((entry) => entry.detail.reason)).toEqual(['drop', 'paste']);
});

test('DROP-ZONE-008 direct attachment uses callbacks, not events (sim-dt)', async () => {
  await mountPage('<div id="plain"><button type="button" data-ui-part="drop-control">Drop</button></div>');
  const outcome = await run((kit) => {
    const root = document.querySelector('#plain');
    const calls = [];
    const events = [];
    root.addEventListener('ui-drop', () => events.push('ui-drop'));
    const handle = kit.behaviour.attachDropZone(root, { onDrop: (request) => { calls.push(request.reason); } });
    try {
      const dt = kit.transfer({ strings: [['text/plain', 'x']] });
      const target = root.querySelector('button');
      for (const type of ['dragenter', 'dragover', 'drop']) kit.drag(target, type, { dt });
    } finally {
      handle.destroy();
    }
    return { calls, events };
  });
  expect(outcome).toEqual({ calls: ['drop'], events: [] });
});

test('DROP-ZONE-008 a refused drop is not retried (sim-dt)', async () => {
  await mountPage(ZONE());
  await run(() => document.querySelector('#zone').addEventListener('ui-drop', (event) => event.preventDefault()));
  const steps = await simulate(FLOW);
  expect(steps[2].prevented).toBe(true);
  expect((await types()).filter((type) => type === 'ui-drop')).toHaveLength(1);
  expect(await result()).toBe('cancelled');
});

// ---------------------------------------------------------------------------
// DROP-ZONE-009 No source change before host acceptance
// ---------------------------------------------------------------------------
const HOST_LIST = (zone = ZONE()) =>
  `<ul id="host-list"><li id="row1"><ui-test-drag-source id="source" tabindex="0">Item A<div data-ui-part="status"></div></ui-test-drag-source></li><li id="row2">Item B</li></ul>${zone}`;
const OWNED_ON_SOURCE = ['data-ui-dragging', 'draggable', 'aria-description', 'data-ui-root', 'data-ui-ready', 'role', 'aria-live', 'aria-atomic'];
/** Watch the host's list. Writes inside the source's own status part and the component's owned attributes are separated out. */
async function watchHostList() {
  await run((kit, owned) => {
    const list = document.querySelector('#host-list');
    kit.records = [];
    kit.observer = new MutationObserver((records) => {
      for (const record of records) {
        const node = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        kit.records.push({ type: record.type, name: record.attributeName, inStatus: !!node?.closest('[data-ui-part="status"]') });
      }
    });
    kit.observer.observe(list, { subtree: true, childList: true, characterData: true, attributes: true });
    kit.ownedNames = owned;
  }, OWNED_ON_SOURCE);
  suite.trackHostCleanup(() => run((kit) => kit.observer?.disconnect()));
}
const hostMutations = () => run((kit) => {
  kit.records.push(...kit.observer.takeRecords().map((record) => {
    const node = record.target.nodeType === 1 ? record.target : record.target.parentElement;
    return { type: record.type, name: record.attributeName, inStatus: !!node?.closest('[data-ui-part="status"]') };
  }));
  return kit.records.filter((record) => !record.inStatus && !(record.type === 'attributes' && kit.ownedNames.includes(record.name)));
});
const refuseDrops = () => run(() => document.querySelector('#zone').addEventListener('ui-drop', (event) => event.preventDefault()));

test('DROP-ZONE-009 a refused move leaves the source untouched (real native drag)', async () => {
  await mountPage(HOST_LIST());
  await watchHostList();
  await refuseDrops();
  await nativeDrag('#source', '#zone button');
  await expect.poll(async () => (await log('#source')).some((entry) => entry.type === 'ui-drag-end')).toBe(true);
  expect((await dragEnd()).detail).toMatchObject({ dropOperation: 'cancel', reason: 'refused' });
  expect(await hostMutations()).toEqual([]);
});

test('DROP-ZONE-009 an accepted move is reported and the host does the removal (real native drag)', async () => {
  await mountPage(HOST_LIST());
  await watchHostList();
  await nativeDrag('#source', '#zone button');
  await expect.poll(async () => (await log('#source')).some((entry) => entry.type === 'ui-drag-end')).toBe(true);
  expect((await dragEnd()).detail).toMatchObject({ dropOperation: 'move', reason: 'drop' });
  expect(await hostMutations()).toEqual([]);
  await run(() => document.querySelector('#row1').remove());
  expect((await hostMutations()).map((record) => record.type)).toEqual(['childList']);
});

test('DROP-ZONE-009 copy leaves the source in place (real native drag)', async () => {
  await mountPage(HOST_LIST());
  await watchHostList();
  await useResolver('copy');
  await nativeDrag('#source', '#zone button');
  await expect.poll(async () => (await log('#source')).some((entry) => entry.type === 'ui-drag-end')).toBe(true);
  expect((await dragEnd()).detail).toMatchObject({ dropOperation: 'copy' });
  expect(await hostMutations()).toEqual([]);
});

test('DROP-ZONE-009 the component writes only its owned attributes on the source (real native drag)', async () => {
  await mountPage(HOST_LIST());
  await watchHostList();
  await nativeDrag('#source', '#zone button');
  await frame();
  const attributes = await run((kit) => {
    kit.records.push(...kit.observer.takeRecords().map((record) => ({ type: record.type, name: record.attributeName })));
    return [...new Set(kit.records.filter((record) => record.type === 'attributes').map((record) => record.name))];
  });
  expect(attributes.every((name) => OWNED_ON_SOURCE.includes(name))).toBe(true);
});

test('DROP-ZONE-009 keyboard drops report the host outcome', async () => {
  await mountPage(HOST_LIST());
  await watchHostList();
  await refuseDrops();
  await startDrag();
  await key('Enter');
  expect((await dragEnd()).detail).toMatchObject({ dropOperation: 'cancel', reason: 'refused' });
  expect((await hostMutations()).filter((record) => record.name !== 'aria-hidden')).toEqual([]);
  await mountPage(HOST_LIST());
  await watchHostList();
  await startDrag();
  await key('Enter');
  expect((await dragEnd()).detail).toMatchObject({ dropOperation: 'move', reason: 'drop' });
  // The only writes outside the source are the aria-hidden isolation of the session, which is restored at its end.
  expect((await hostMutations()).filter((record) => record.name !== 'aria-hidden')).toEqual([]);
  expect(await run(() => document.querySelectorAll('[aria-hidden]').length)).toBe(0);
});

test('DROP-ZONE-009 a drop outside any target reports cancel (real native drag)', async () => {
  await mountPage(HOST_LIST());
  await watchHostList();
  await nativeDrag('#source', '#after-fixture');
  await expect.poll(async () => (await log('#source')).some((entry) => entry.type === 'ui-drag-end')).toBe(true);
  expect((await dragEnd()).detail).toMatchObject({ dropOperation: 'cancel' });
  expect((await types()).includes('ui-drop')).toBe(false);
  expect(await hostMutations()).toEqual([]);
});

// ---------------------------------------------------------------------------
// DROP-ZONE-010 Two zones, nested zones, replacement
// ---------------------------------------------------------------------------
const NESTED = (innerAttributes = '') => `<ui-drop-zone id="inner" ${innerAttributes}><button type="button" data-ui-part="drop-control">Inner</button></ui-drop-zone>`;

test('DROP-ZONE-010 two zones choose one owner (real native drag)', async () => {
  await mountPage(TWO_ZONES());
  await nativeDrag('#source', '#zone2 button', { release: false });
  await expect.poll(() => attr('#zone2', 'data-ui-drop-target')).toBe('root');
  expect(await attr('#zone', 'data-ui-drop-target')).toBeNull();
  await suite.page.mouse.up();
  expect((await types('#zone')).includes('ui-drop')).toBe(false);
  expect((await types('#zone2')).filter((type) => type !== 'ui-drop-move')).toEqual(['ui-drop-enter', 'ui-drop', 'ui-drop-exit']);
});

test('DROP-ZONE-010 an eligible inner zone owns the drag (sim-dt)', async () => {
  await mountPage(ZONE('', NESTED(), 'outer'));
  await simulate([{ type: 'dragenter', target: '#outer > button' }, { type: 'dragenter', target: '#inner button' }, { type: 'dragleave', target: '#outer > button' }, { type: 'dragover', target: '#inner button' }, { type: 'drop', target: '#inner button' }]);
  const outer = await log('#outer');
  expect(outer.filter((entry) => entry.target === 'outer').map((entry) => entry.type)).toEqual(['ui-drop-enter', 'ui-drop-exit']);
  expect(await types('#inner')).toEqual(['ui-drop-enter', 'ui-drop', 'ui-drop-exit']);
  expect(outer.filter((entry) => entry.type === 'ui-drop' && entry.target === 'outer')).toEqual([]);
});

test('DROP-ZONE-010 an ineligible inner zone leaves the outer zone as owner (sim-dt)', async () => {
  await mountPage(ZONE('', NESTED(), 'outer'));
  await configure('#inner', () => ({ acceptedDragTypes: ['image/*'] }));
  await simulate(FLOW, { target: '#inner button' });
  expect(await types('#inner')).toEqual([]);
  expect((await log('#outer')).filter((entry) => entry.target === 'outer').map((entry) => entry.type)).toEqual(['ui-drop-enter', 'ui-drop', 'ui-drop-exit']);
});

test('DROP-ZONE-010 keyboard order starts with the zone containing the source', async () => {
  await mountPage(ZONE('', '', 'zone2') + ZONE('', SOURCE(), 'outer'));
  await startDrag();
  await expect(suite.page.locator('#outer > button')).toBeFocused();
  await key('Tab');
  await expect(suite.page.locator('#zone2 button')).toBeFocused();
  await key('Escape');
});

test('DROP-ZONE-010 keyboard order starts with the nearest zone', async () => {
  await mountPage(ZONE('', '', 'a') + SOURCE() + ZONE('', '', 'b'));
  await startDrag();
  await expect(suite.page.locator('#b button')).toBeFocused();
  await key('Tab');
  await expect(suite.page.locator('#a button')).toBeFocused();
  await key('Escape');
});

test('DROP-ZONE-010 replacing the fixture while targeted leaves no state (sim-dt)', async () => {
  await mountPage(ZONE());
  await simulate([{ type: 'dragenter' }]);
  expect(await attr('#zone', 'data-ui-drop-target')).toBe('root');
  await mountPage(ZONE());
  expect(await run(() => document.querySelectorAll('[data-ui-drop-target], [data-ui-dragging]').length)).toBe(0);
  expect(await types()).toEqual([]);
});

test('DROP-ZONE-010 replacing the fixture mid-session ends the session', async () => {
  await mountPage(SOURCE() + ZONE());
  await watchDocument(['keydown']);
  await startDrag();
  await mountPage(SOURCE() + ZONE());
  await run((kit) => { kit.docSeen.length = 0; });
  await suite.page.locator('#before-fixture').focus();
  await key('Tab');
  expect(await docSeen()).toEqual(['keydown']);
  await expect(suite.page.locator('#source')).toBeFocused();
  expect(await run(() => document.querySelectorAll('[aria-hidden="true"]').length)).toBe(0);
});

// ---------------------------------------------------------------------------
// DROP-ZONE-011 Attachment contract
// ---------------------------------------------------------------------------
const ready = (selector = '#zone') => attr(selector, 'data-ui-ready');
const CONTROL = '<button type="button" data-ui-part="drop-control">Drop</button>';
const STATUS = '<div data-ui-part="status"></div>';

test('DROP-ZONE-011 properties set before upgrade are recovered', async () => {
  await mountPage('', { wait: false });
  await run(async (kit) => {
    const element = document.createElement('ui-zone-late');
    element.id = 'late';
    element.options = { disabled: true };
    element.innerHTML = '<button type="button" data-ui-part="drop-control">Drop</button>';
    document.querySelector('#fixture').append(element);
    customElements.define('ui-zone-late', class extends kit.DropZoneElement {});
    await customElements.whenDefined('ui-zone-late');
  });
  await expect.poll(() => ready('#late')).toBe('true');
  expect(await attr('#late', 'data-ui-state')).toBe('disabled');
  expect(await attr('#late button', 'disabled')).not.toBeNull();
});

test('DROP-ZONE-011 a late control completes attachment', async () => {
  await mountPage('<ui-drop-zone id="zone"></ui-drop-zone>', { wait: false });
  expect(await ready()).toBe('false');
  expect((await readResources(suite.page)).totals.attachments).toBe(0);
  await run(() => document.querySelector('#zone').insertAdjacentHTML('beforeend', '<button type="button" data-ui-part="drop-control">Drop</button>'));
  await expect.poll(() => ready()).toBe('true');
  expect((await readResources(suite.page)).totals.attachments).toBe(1);
});

for (const [name, html, pattern] of [
  ['two controls', `<ui-drop-zone id="zone">${CONTROL}${CONTROL}</ui-drop-zone>`, /drop-control part/],
  ['a control that is not a button', '<ui-drop-zone id="zone"><div data-ui-part="drop-control" tabindex="0">Drop</div></ui-drop-zone>', /must be a <button>/],
  ['two status parts', `<ui-drop-zone id="zone">${CONTROL}${STATUS}${STATUS}</ui-drop-zone>`, /status part/],
]) {
  test(`DROP-ZONE-011 invalid structure (${name}) is reported and recoverable`, async () => {
    await mountPage(html, { wait: false });
    await expect.poll(async () => (await suite.consumeBrowserErrors(pattern)).length).toBeGreaterThan(0);
    expect(await ready()).toBe('false');
    expect((await readResources(suite.page)).totals.attachments).toBe(0);
    await run(() => {
      const zone = document.querySelector('#zone');
      zone.innerHTML = '<button type="button" data-ui-part="drop-control">Fixed</button>';
    });
    await expect.poll(() => ready()).toBe('true');
  });
}

test('DROP-ZONE-011 a new options object replaces the whole snapshot', async () => {
  await mountPage(ZONE());
  await configure('#zone', () => ({ disabled: true, acceptedDragTypes: ['a/b'] }));
  expect(await attr('#zone', 'data-ui-state')).toBe('disabled');
  await configure('#zone', () => ({}));
  expect(await attr('#zone', 'data-ui-state')).toBeNull();
  await simulate(FLOW);
  expect(await types()).toEqual(['ui-drop-enter', 'ui-drop', 'ui-drop-exit']);
});

test('DROP-ZONE-011 option, attribute and default precedence', async () => {
  await mountPage(ZONE('disabled'), { prepare: (kit, root) => { root.querySelector('ui-drop-zone').options = { disabled: false }; } });
  expect(await attr('#zone', 'data-ui-state')).toBeNull();
  await run(() => { const zone = document.querySelector('#zone'); zone.removeAttribute('disabled'); zone.setAttribute('disabled', ''); });
  await expect.poll(() => attr('#zone', 'data-ui-state')).toBe('disabled');
  await run(() => document.querySelector('#zone').removeAttribute('disabled'));
  await expect.poll(() => attr('#zone', 'data-ui-state')).toBeNull();
});

test('DROP-ZONE-011 boolean and number attributes parse as specified', async () => {
  await mountPage(ZONE('disabled="false"'));
  expect(await attr('#zone', 'data-ui-state')).toBe('disabled');
  await mountPage(ZONE('drop-activate-delay="0"'));
  await simulate([{ type: 'dragenter' }]);
  await suite.advance(1);
  expect(await types()).toEqual(['ui-drop-enter', 'ui-drop-activate']);
  await mountPage(ZONE());
  await simulate([{ type: 'dragenter' }]);
  await suite.advance(1);
  expect(await types()).toEqual(['ui-drop-enter']);
});

test('DROP-ZONE-011 updating options does not duplicate requests (sim-dt)', async () => {
  await mountPage(ZONE());
  await run((kit) => {
    const zone = document.querySelector('#zone');
    const dt = kit.transfer({ strings: [['text/plain', 'x']] });
    const target = zone.querySelector('button');
    kit.drag(target, 'dragenter', { dt });
    zone.options = { acceptedDragTypes: 'all' };
    kit.drag(target, 'dragover', { dt, x: 30, y: 4 });
    kit.drag(target, 'drop', { dt });
  });
  expect((await types()).filter((type) => type === 'ui-drop')).toHaveLength(1);
  expect((await types()).filter((type) => type === 'ui-drop-enter')).toHaveLength(1);
});

test('DROP-ZONE-011 readiness follows attachment', async () => {
  await mountPage(ZONE());
  expect(await ready()).toBe('true');
  await run(() => {
    const control = document.querySelector('#zone button');
    const replacement = document.createElement('button');
    replacement.type = 'button';
    replacement.dataset.uiPart = 'drop-control';
    replacement.textContent = 'New control';
    control.replaceWith(replacement);
  });
  await expect.poll(() => ready()).toBe('true');
  expect((await readResources(suite.page)).totals.attachments).toBe(1);
  await simulate(FLOW);
  expect((await types()).filter((type) => type === 'ui-drop')).toHaveLength(1);
});

test('DROP-ZONE-011 direct attachment obeys the handle contract', async () => {
  await mountPage('<div id="plain"><button type="button" data-ui-part="drop-control">Drop</button></div><div id="loose"></div>', { wait: false });
  const result = await run((kit) => {
    const root = document.querySelector('#plain');
    const out = {};
    try { kit.behaviour.attachDropZone(document.createElement('div'), {}); } catch (error) { out.disconnected = error.message; }
    const handle = kit.behaviour.attachDropZone(root, { disabled: false });
    try {
      try { kit.behaviour.attachDropZone(root, {}); } catch (error) { out.duplicate = error.message; }
      try { handle.update({ acceptedDragTypes: 'image/png' }); } catch (error) { out.invalid = error.name; }
      out.stateAfterInvalid = root.getAttribute('data-ui-state');
      handle.update({ disabled: true });
      out.disabled = root.getAttribute('data-ui-state');
    } finally {
      handle.destroy();
      handle.destroy();
    }
    out.after = [root.getAttribute('data-ui-root'), root.getAttribute('data-ui-state')];
    return out;
  });
  expect(result.disconnected).toMatch(/connected/);
  expect(result.duplicate).toMatch(/already attached/);
  expect(result.invalid).toBe('TypeError');
  expect(result.stateAfterInvalid).toBeNull();
  expect(result.disabled).toBe('disabled');
  expect(result.after).toEqual([null, null]);
});

test('DROP-ZONE-011 replacing the control reattaches cleanly and cancels a pending read (sim-dt)', async () => {
  await mountPage(ZONE());
  await useReader();
  await simulate(FLOW);
  await run(() => {
    const control = document.querySelector('#zone button');
    const replacement = document.createElement('button');
    replacement.type = 'button';
    replacement.dataset.uiPart = 'drop-control';
    replacement.textContent = 'Replacement';
    control.replaceWith(replacement);
  });
  await expect.poll(async () => (await reads())[0].aborted).toBe(true);
  await expect.poll(() => ready()).toBe('true');
  await settleRead(0);
  await settle();
  expect((await types()).includes('ui-drop')).toBe(false);
});

test('DROP-ZONE-011 synchronous option changes reconcile before the next event (sim-dt)', async () => {
  await mountPage(ZONE());
  const out = await run((kit) => {
    const zone = document.querySelector('#zone');
    const dt = kit.transfer({ strings: [['text/plain', 'x']] });
    const target = zone.querySelector('button');
    zone.options = { disabled: true };
    const refused = kit.drag(target, 'dragenter', { dt });
    zone.options = { disabled: false };
    zone.refresh();
    const accepted = kit.drag(target, 'dragenter', { dt });
    kit.drag(target, 'drop', { dt });
    return { refused: refused.prevented, accepted: accepted.prevented };
  });
  expect(out).toEqual({ refused: false, accepted: true });
  expect((await types()).filter((type) => type === 'ui-drop')).toHaveLength(1);
});

// ---------------------------------------------------------------------------
// DROP-ZONE-012 Lifecycle
// ---------------------------------------------------------------------------
test('DROP-ZONE-012 reconnecting yields one set of listeners (sim-dt)', async () => {
  await mountPage(ZONE('disabled'));
  await run(() => { const zone = document.querySelector('#zone'); const parent = zone.parentElement; zone.remove(); parent.append(zone); });
  await expect.poll(() => ready()).toBe('true');
  await simulate(FLOW);
  expect(await types()).toEqual([]);
  await run(() => document.querySelector('#zone').removeAttribute('disabled'));
  await simulate(FLOW);
  expect((await types()).filter((type) => type === 'ui-drop')).toHaveLength(1);
  expect(await attr('#zone', 'data-ui-drop-target')).toBeNull();
});

test('DROP-ZONE-012 destroy is idempotent and silent (sim-dt)', async () => {
  await mountPage('<div id="plain"><button type="button" data-ui-part="drop-control">Drop</button></div>', { wait: false });
  const out = await run((kit) => {
    const root = document.querySelector('#plain');
    const before = [...root.attributes].map((a) => a.name);
    const calls = [];
    const handle = kit.behaviour.attachDropZone(root, { onDrop: () => { calls.push('drop'); }, onDropEnter: () => { calls.push('enter'); } });
    handle.destroy();
    handle.destroy();
    const dt = kit.transfer({ strings: [['text/plain', 'x']] });
    for (const type of ['dragenter', 'dragover', 'drop']) kit.drag(root.querySelector('button'), type, { dt });
    return { calls, same: JSON.stringify(before) === JSON.stringify([...root.attributes].map((a) => a.name)) };
  });
  expect(out).toEqual({ calls: [], same: true });
});

test('DROP-ZONE-012 an obsolete handle cannot affect a replacement (sim-dt)', async () => {
  await mountPage('<div id="plain"><button type="button" data-ui-part="drop-control">Drop</button></div>', { wait: false });
  const out = await run((kit) => {
    const root = document.querySelector('#plain');
    const old = kit.behaviour.attachDropZone(root, {});
    old.destroy();
    const fresh = kit.behaviour.attachDropZone(root, {});
    try {
      old.update({ disabled: true });
      old.refresh();
      const cancelled = old.cancel();
      return { state: root.getAttribute('data-ui-state'), cancelled, button: root.querySelector('button').getAttribute('disabled') };
    } finally {
      fresh.destroy();
    }
  });
  expect(out).toEqual({ state: null, cancelled: false, button: null });
});

test('DROP-ZONE-012 duplicate attachment is rejected (sim-dt)', async () => {
  await mountPage('<div id="plain"><button type="button" data-ui-part="drop-control">Drop</button></div>', { wait: false });
  const out = await run((kit) => {
    const root = document.querySelector('#plain');
    const first = kit.behaviour.attachDropZone(root, {});
    try {
      let message = '';
      try { kit.behaviour.attachDropZone(root, {}); } catch (error) { message = error.message; }
      first.update({ disabled: true });
      return { message, state: root.getAttribute('data-ui-state') };
    } finally {
      first.destroy();
    }
  });
  expect(out.message).toMatch(/already attached/);
  expect(out.state).toBe('disabled');
});

test('DROP-ZONE-012 removal while targeted releases everything (sim-dt)', async () => {
  await mountPage(ZONE());
  await simulate([{ type: 'dragenter' }]);
  await run((kit) => {
    const zone = document.querySelector('#zone');
    kit.stash = { zone, button: zone.querySelector('button'), count: zone.__log.length };
    zone.remove();
    const dt = kit.transfer({ strings: [['text/plain', 'x']] });
    for (const type of ['dragover', 'dragleave', 'drop']) kit.drag(kit.stash.button, type, { dt });
    kit.stash.after = zone.__log.length;
  });
  expect(await run((kit) => [kit.stash.count, kit.stash.after])).toEqual([1, 1]);
  expect(await run((kit) => kit.stash.zone.hasAttribute('data-ui-drop-target'))).toBe(false);
});

test('DROP-ZONE-012 removing the current keyboard target is handled', async () => {
  await mountPage(SOURCE() + ZONE());
  await startDrag();
  await run((kit) => { const zone = document.querySelector('#zone'); kit.stash = { zone, count: zone.__log.length }; zone.remove(); });
  await expect(suite.page.locator('#source')).toBeFocused();
  expect(await run((kit) => kit.stash.zone.__log.length)).toBe(await run((kit) => kit.stash.count));
  await key('Escape');
  expect((await dragEnd()).detail).toMatchObject({ dropOperation: 'cancel' });
});

test('DROP-ZONE-012 the hold timer dies with the zone (sim-dt, clock)', async () => {
  await mountPage(ZONE());
  await simulate([{ type: 'dragenter' }]);
  await suite.advance(799);
  expect((await types()).includes('ui-drop-activate')).toBe(false);
  await run((kit) => { kit.stash = document.querySelector('#zone'); kit.stash.remove(); });
  await suite.advance(100);
  expect(await run((kit) => kit.stash.__log.map((entry) => entry.type))).toEqual(['ui-drop-enter']);
  expect((await readResources(suite.page)).totals.timers).toBe(0);
});

// ---------------------------------------------------------------------------
// DROP-ZONE-013 Isolation and restoration
// ---------------------------------------------------------------------------
test('DROP-ZONE-013 two instances do not share state (sim-dt)', async () => {
  await mountPage(ZONE('disabled') + ZONE('', '', 'zone2'));
  await simulate(FLOW);
  await simulate(FLOW, { target: '#zone2 button' });
  expect(await types('#zone')).toEqual([]);
  expect(await types('#zone2')).toEqual(['ui-drop-enter', 'ui-drop', 'ui-drop-exit']);
  expect(await attr('#zone', 'data-ui-state')).toBe('disabled');
  expect(await attr('#zone2', 'data-ui-state')).toBeNull();
});

test("DROP-ZONE-013 a nested zone's parts are not the outer zone's parts", async () => {
  await mountPage(`<ui-drop-zone id="outer">${NESTED()}</ui-drop-zone>`, { wait: false });
  await expect.poll(() => ready('#inner')).toBe('true');
  expect(await ready('#outer')).toBe('false');
  await run(() => document.querySelector('#outer').insertAdjacentHTML('afterbegin', '<button type="button" data-ui-part="drop-control">Outer</button>'));
  await expect.poll(() => ready('#outer')).toBe('true');
  await run(() => document.querySelector('#outer > button').remove());
  await expect.poll(() => ready('#outer')).toBe('false');
  expect(await ready('#inner')).toBe('true');
});

test('DROP-ZONE-013 destroy restores only unchanged owned writes', async () => {
  await mountPage('<div id="plain"><button type="button" data-ui-part="drop-control"></button></div>', { wait: false });
  const out = await run((kit) => {
    const root = document.querySelector('#plain');
    const control = root.querySelector('button');
    const handle = kit.behaviour.attachDropZone(root, { disabled: true });
    const during = { name: control.getAttribute('aria-label'), state: root.getAttribute('data-ui-state'), disabled: control.getAttribute('disabled') };
    control.setAttribute('aria-label', 'Host name');
    root.setAttribute('data-ui-state', 'mine');
    handle.destroy();
    return {
      during,
      name: control.getAttribute('aria-label'),
      state: root.getAttribute('data-ui-state'),
      disabled: control.getAttribute('disabled'),
      owned: ['data-ui-root', 'data-ui-activity', 'data-ui-result'].map((name) => root.getAttribute(name)),
    };
  });
  expect(out.during).toEqual({ name: 'DropZone', state: 'disabled', disabled: '' });
  expect(out.name).toBe('Host name');
  expect(out.state).toBe('mine');
  expect(out.disabled).toBeNull();
  expect(out.owned).toEqual([null, null, null]);
});

test('DROP-ZONE-013 host-authored attributes survive attach and destroy', async () => {
  await mountPage('<div id="plain" class="host" title="Host title" aria-label="Attachments"><button type="button" data-ui-part="drop-control" aria-label="Choose" id="choose">x</button></div>', { wait: false });
  const out = await run((kit) => {
    const root = document.querySelector('#plain');
    const read = () => [root.className, root.title, root.getAttribute('aria-label'), root.querySelector('button').getAttribute('aria-label'), root.querySelector('button').id];
    const before = read();
    const handle = kit.behaviour.attachDropZone(root, {});
    const during = read();
    handle.destroy();
    return { before, during, after: read() };
  });
  expect(out.during).toEqual(out.before);
  expect(out.after).toEqual(out.before);
});

test('DROP-ZONE-013 the control disabled state is restored on destroy', async () => {
  await mountPage('<div id="plain"><button type="button" data-ui-part="drop-control">Drop</button></div><div id="plain2"><button type="button" data-ui-part="drop-control" disabled>Drop</button></div>', { wait: false });
  const out = await run((kit) => {
    const result = [];
    for (const id of ['#plain', '#plain2']) {
      const root = document.querySelector(id);
      const handle = kit.behaviour.attachDropZone(root, { disabled: true });
      handle.update({});
      handle.update({ disabled: true });
      handle.destroy();
      result.push(root.querySelector('button').getAttribute('disabled'));
    }
    return result;
  });
  expect(out).toEqual([null, '']);
});

// ---------------------------------------------------------------------------
// DROP-ZONE-014 Repeatability and order on one page
// ---------------------------------------------------------------------------
const SCENARIOS = [
  ['text drag', async () => {
    await mountPage(SOURCE() + ZONE());
    await nativeDrag('#source', '#zone button');
    expect((await types()).filter((type) => type === 'ui-drop')).toHaveLength(1);
  }],
  ['children', async () => {
    await mountPage(ZONE());
    await simulate([{ type: 'dragenter', target: '#hint' }, { type: 'dragenter', target: '#zone button' }, { type: 'dragleave', target: '#hint' }, { type: 'dragleave', target: '#zone button' }]);
    expect(await types()).toEqual(['ui-drop-enter', 'ui-drop-exit']);
  }],
  ['keyboard drop', async () => {
    await mountPage(SOURCE() + ZONE());
    await startDrag();
    await key('Enter');
    expect((await types()).filter((type) => type === 'ui-drop')).toHaveLength(1);
  }],
  ['disabled', async () => {
    await mountPage(ZONE('disabled'));
    await simulate(FLOW);
    expect(await types()).toEqual([]);
  }],
  ['pending read', async () => {
    await mountPage(ZONE());
    await useReader();
    await simulate(FLOW);
    expect(await activity()).toBe('loading');
    await run(() => document.querySelector('#zone').cancel());
    expect(await result()).toBe('cancelled');
  }],
];
const runScenarios = async (order) => {
  for (const [name, scenario] of order) {
    await scenario();
    await suite.unmount();
    expect(await run(() => document.querySelectorAll('[data-ui-drop-target], [data-ui-dragging], [aria-hidden]').length), `${name} left state`).toBe(0);
  }
};
test('DROP-ZONE-014 pass 1 forward order', async () => runScenarios(SCENARIOS));
test('DROP-ZONE-014 pass 2 forward order again on the same page', async () => runScenarios(SCENARIOS));
test('DROP-ZONE-014 pass 3 reversed order', async () => runScenarios([...SCENARIOS].reverse()));

// ---------------------------------------------------------------------------
// DROP-ZONE-101 to 110 Shared module contract
// ---------------------------------------------------------------------------
test('DROP-ZONE-101 pointer event details and order (sim-dt)', async () => {
  await mountPage(ZONE());
  await run((kit) => {
    const zone = document.querySelector('#zone');
    const target = zone.querySelector('button');
    const dt = kit.transfer({ strings: [['text/plain', 'x']] });
    const r = zone.getBoundingClientRect();
    kit.drag(target, 'dragenter', { dt, x: r.left + 10, y: r.top + 12 });
    kit.drag(target, 'dragover', { dt, x: r.left + 20, y: r.top + 12 });
    kit.drag(target, 'drop', { dt, x: r.left + 30, y: r.top + 13 });
  });
  const entries = await log();
  expect(entries.map((entry) => entry.type)).toEqual(['ui-drop-enter', 'ui-drop-move', 'ui-drop', 'ui-drop-exit']);
  // WebKit truncates client coordinates to integers, so positions relative to a fractional origin are compared within one pixel.
  const near = (detail, x, y) => {
    expect(Math.abs(detail.x - x)).toBeLessThanOrEqual(1);
    expect(Math.abs(detail.y - y)).toBeLessThanOrEqual(1);
  };
  expect(entries[0].detail).toMatchObject({ target: { type: 'root' }, dropOperation: 'move', modality: 'pointer' });
  near(entries[0].detail, 10, 12);
  expect(entries[1].detail).toMatchObject({ modality: 'pointer' });
  near(entries[1].detail, 20, 12);
  expect(entries[2].detail).toMatchObject({ isInternal: false, keys: null, target: { type: 'root' } });
  near(entries[2].detail, 30, 13);
  expect(entries[3].detail).toMatchObject({ reason: 'drop', modality: 'pointer' });
  near(entries[3].detail, 30, 13);
  expect(entries.every((entry) => entry.cancelable === (entry.type === 'ui-drop'))).toBe(true);
});

const exitReason = async () => (await log()).filter((entry) => entry.type === 'ui-drop-exit').map((entry) => entry.detail.reason);
test('DROP-ZONE-101 exit reason leave (sim-dt)', async () => {
  await mountPage(ZONE());
  await simulate([{ type: 'dragenter' }, { type: 'dragleave' }]);
  expect(await exitReason()).toEqual(['leave']);
});
test('DROP-ZONE-101 exit reason drop (sim-dt)', async () => {
  await mountPage(ZONE());
  await simulate(FLOW);
  expect(await exitReason()).toEqual(['drop']);
});
test('DROP-ZONE-101 exit reason cancel (keyboard)', async () => {
  await mountPage(SOURCE() + ZONE());
  await startDrag();
  await key('Escape');
  expect(await exitReason()).toEqual(['cancel']);
});
test('DROP-ZONE-101 exit reason ineligible (sim-dt)', async () => {
  await mountPage(ZONE());
  await configure('#zone', (kit, el) => ({ getDropOperation: () => (el.__no ? 'cancel' : 'copy') }));
  await simulate([{ type: 'dragenter' }]);
  await run(() => { document.querySelector('#zone').__no = true; });
  await simulate([{ type: 'dragover', options: { x: 40, y: 3 } }]);
  expect(await exitReason()).toEqual(['ineligible']);
});
test('DROP-ZONE-101 exit reason disabled (sim-dt)', async () => {
  await mountPage(ZONE());
  await simulate([{ type: 'dragenter' }]);
  await run(() => document.querySelector('#zone').setAttribute('disabled', ''));
  expect(await exitReason()).toEqual(['disabled']);
});
test('DROP-ZONE-101 exit reason target-changed (keyboard)', async () => {
  await mountPage(TWO_ZONES());
  await startDrag();
  await key('Tab');
  expect(await run(() => document.querySelector('#zone').__log.filter((e) => e.type === 'ui-drop-exit').map((e) => e.event.detail.reason))).toEqual(['target-changed']);
  await key('Escape');
});

test('DROP-ZONE-102 source owns draggable and restores it (unit)', async () => {
  await mountPage('<div id="d1">one</div><div id="d2" draggable="false">two</div>', { wait: false });
  const out = await run((kit) => {
    const result = {};
    for (const id of ['d1', 'd2']) {
      const el = document.querySelector(`#${id}`);
      const handle = kit.dnd.attachDragSource(el, { getItems: () => [{ 'text/plain': 'x' }] });
      try {
        const during = el.getAttribute('draggable');
        handle.update({ element: el, disabled: true, getItems: () => [] });
        result[id] = [during, el.getAttribute('draggable')];
      } finally {
        handle.destroy();
      }
      result[id].push(el.getAttribute('draggable'));
    }
    return result;
  });
  expect(out).toEqual({ d1: ['true', 'false', null], d2: ['true', 'false', 'false'] });
});

const sessionProbe = () => run((kit) => {
  const scope = kit.internals.createScope('probe');
  kit.probe = { scope, info: kit.dnd.observeDragSession(scope, document) };
});
const sessionInfo = () => run((kit) => ({ ...kit.probe.info(), source: kit.probe.info().source?.id ?? null, target: kit.probe.info().target?.target ?? null, keys: kit.probe.info().keys ? [...kit.probe.info().keys] : null }));
const endProbe = () => run((kit) => kit.probe.scope.destroy());

test('DROP-ZONE-102 a vetoed pointer drag never starts (real native drag)', async () => {
  await mountPage(SOURCE() + ZONE());
  await run(() => document.querySelector('#source').addEventListener('ui-drag-start', (event) => event.preventDefault()));
  await sessionProbe();
  await nativeDrag('#source', '#zone button');
  await frame();
  expect((await sessionInfo()).active).toBe(false);
  expect(await attr('#source', 'data-ui-dragging')).toBeNull();
  expect((await types('#source')).filter((type) => type === 'ui-drag-end')).toEqual([]);
  expect(await types()).toEqual([]);
  await endProbe();
});

test('DROP-ZONE-102 dragging is marked one frame after dragstart (real native drag)', async () => {
  await mountPage(SOURCE() + ZONE());
  await nativeDrag('#source', '#zone button', { release: false });
  expect(await attr('#source', 'data-ui-dragging')).toBeNull();
  await frame();
  await expect.poll(() => attr('#source', 'data-ui-dragging')).toBe('true');
  await suite.page.mouse.up();
  await expect.poll(() => attr('#source', 'data-ui-dragging')).toBeNull();
  // A drag that ends before the frame never writes the attribute.
  await nativeDrag('#source', '#zone button');
  await frame();
  expect(await attr('#source', 'data-ui-dragging')).toBeNull();
});

test('DROP-ZONE-102 drag move follows coordinates (real native drag, and sim-dt)', async () => {
  await mountPage(SOURCE() + ZONE());
  await nativeDrag('#source', '#zone button');
  const real = (await types('#source')).filter((type) => type === 'ui-drag-move').length;
  // Firefox driven by Playwright fires no `drag` events at all (recorded in the report), so only the other engines see moves here.
  if (test.info().project.name === 'firefox') expect(real).toBe(0);
  else expect(real).toBeGreaterThan(0);
  await clearLog('#source');
  await run((kit) => {
    const source = document.querySelector('#source');
    const dt = kit.transfer({ strings: [['text/plain', 'x']] });
    kit.drag(source, 'dragstart', { dt, x: 5, y: 5 });
    kit.drag(source, 'drag', { dt, x: 5, y: 5 });
    kit.drag(source, 'drag', { dt, x: 9, y: 7 });
    kit.drag(source, 'drag', { dt, x: 9, y: 7 });
    kit.drag(source, 'dragend', { dt, x: 9, y: 7 });
  });
  const entries = await log('#source');
  expect(entries.map((entry) => entry.type)).toEqual(['ui-drag-start', 'ui-drag-move', 'ui-drag-end']);
  expect(entries[1].detail).toMatchObject({ x: 9, y: 7, modality: 'pointer' });
});

test('DROP-ZONE-102 pointerSource selects the draggable element (real native drag)', async () => {
  await mountPage(SOURCE('', '<button type="button" data-ui-part="affordance">Handle</button>') + ZONE());
  await configure('#source', () => ({ affordance: true, pointerSource: 'affordance' }));
  expect(await attr('#source', 'draggable')).toBeNull();
  expect(await attr('[data-ui-part="affordance"]', 'draggable')).toBe('true');
  await nativeDrag('#source', '#zone button');
  expect(await types('#source')).toEqual([]);
  await nativeDrag('[data-ui-part="affordance"]', '#zone button');
  expect((await types('#source')).includes('ui-drag-start')).toBe(true);
  expect((await types()).includes('ui-drop')).toBe(true);
});

test('DROP-ZONE-102 start() begins a keyboard or virtual drag programmatically', async () => {
  await mountPage(SOURCE() + ZONE());
  expect(await run(() => document.querySelector('#source').start('virtual'))).toBe(true);
  expect((await log('#source')).map((entry) => [entry.type, entry.detail.modality])).toEqual([['ui-drag-start', 'virtual']]);
  expect(await run(() => document.querySelector('#source').start('keyboard'))).toBe(false);
  await run(() => document.querySelector('#source').click());
  expect((await dragEnd()).detail.reason).toBe('cancel');
  await configure('#source', () => ({ disabled: true }));
  expect(await run(() => document.querySelector('#source').start('keyboard'))).toBe(false);
});

test('DROP-ZONE-103 dragstart writes items, effect and image (sim-dt)', async () => {
  await mountPage(SOURCE() + ZONE());
  await configure('#source', () => ({ items: [{ 'text/plain': 'one' }], allowed: ['copy', 'link'], dragImage: true }));
  const out = await run((kit) => {
    const source = document.querySelector('#source');
    const dt = kit.transfer({ effectAllowed: 'uninitialized' });
    const images = [];
    dt.setDragImage = (element, x, y) => images.push([element.id, x, y]);
    kit.drag(source, 'dragstart', { dt });
    const result = { effect: dt.effectAllowed, text: dt.getData('text/plain'), images };
    kit.drag(source, 'dragend', { dt });
    return result;
  });
  expect(out).toEqual({ effect: 'copyLink', text: 'one', images: [['source', 3, 4]] });
});

// --- collection drop targets ---
const projected = () => run(() => [...document.querySelectorAll('[data-ui-drop-target]')].map((el) => `${el.dataset.uiKey ?? el.id}:${el.getAttribute('data-ui-drop-target')}`));
/** Sweep a synthetic drag over item b (middle, top, bottom), the footer, then outside; returns the projection after each step. */
const sweep = () => run((kit) => {
  const list = document.querySelector('#list');
  const li = list.querySelector('li[data-ui-key="b"]');
  const dt = kit.transfer({ strings: [['text/plain', 'x']] });
  const r = li.getBoundingClientRect();
  const foot = list.querySelector('#footer').getBoundingClientRect();
  const steps = [['dragenter', r.left + 5, r.top + r.height / 2], ['dragover', r.left + 6, r.top + 1], ['dragover', r.left + 7, r.bottom - 1],
    ['dragover', foot.left + 5, foot.top + foot.height / 2], ['dragover', foot.left + 5, foot.bottom + 80]];
  const snapshots = [];
  for (const [type, x, y] of steps) {
    kit.drag(li, type, { dt, x, y });
    snapshots.push([...document.querySelectorAll('[data-ui-drop-target]')].map((el) => `${el.dataset.uiKey ?? el.id}:${el.getAttribute('data-ui-drop-target')}`));
  }
  return snapshots;
});

test('DROP-ZONE-104 pointer resolves root, on, before and after (sim-dt)', async () => {
  await mountPage(LIST());
  expect(await sweep()).toEqual([['b:on'], ['b:before'], ['b:after'], ['list:root'], []]);
});

test('DROP-ZONE-104 moving between targets exits then enters (sim-dt)', async () => {
  await mountPage(LIST());
  await sweep();
  const entries = (await log('#list')).filter((entry) => entry.type === 'ui-drop-enter' || entry.type === 'ui-drop-exit');
  expect(entries.map((entry) => entry.type)).toEqual(['ui-drop-enter', 'ui-drop-exit', 'ui-drop-enter', 'ui-drop-exit', 'ui-drop-enter', 'ui-drop-exit', 'ui-drop-enter', 'ui-drop-exit']);
  expect(entries.filter((entry) => entry.type === 'ui-drop-exit').map((entry) => entry.detail.reason)).toEqual(['target-changed', 'target-changed', 'target-changed', 'ineligible']);
  expect(entries.filter((entry) => entry.type === 'ui-drop-enter').map((entry) => entry.detail.target)).toEqual([
    { type: 'item', key: 'b', dropPosition: 'on' }, { type: 'item', key: 'b', dropPosition: 'before' },
    { type: 'item', key: 'b', dropPosition: 'after' }, { type: 'root' },
  ]);
});

test('DROP-ZONE-104 acceptsItemDrop filters on-targets (sim-dt)', async () => {
  await mountPage(LIST());
  await configure('#list', () => ({ refuseOn: ['b'] }));
  const out = await sweep();
  expect(out[0]).toEqual(['list:root']);
  expect(out[1]).toEqual(['b:before']);
});

test('DROP-ZONE-104 the request names the item target (sim-dt)', async () => {
  await mountPage(LIST());
  await run((kit) => {
    const list = document.querySelector('#list');
    const li = list.querySelector('li[data-ui-key="c"]');
    const r = li.getBoundingClientRect();
    const dt = kit.transfer({ strings: [['text/plain', 'x']] });
    for (const type of ['dragenter', 'dragover', 'drop']) kit.drag(li, type, { dt, x: r.left + 5, y: r.bottom - 1 });
  });
  expect((await log('#list')).find((entry) => entry.type === 'ui-drop').detail).toMatchObject({
    target: { type: 'item', key: 'c', dropPosition: 'after' }, isInternal: false, keys: null, reason: 'drop',
  });
});

// --- clipboard binder ---
const withClipboard = (script, arg) => run((kit, a) => {
  const host = document.createElement('div');
  host.innerHTML = '<span id="plain" tabindex="0">copy me</span><input id="field" aria-label="Field">';
  document.querySelector('#fixture').append(host);
  const life = kit.internals.lifetime(host, 'clip-test');
  const calls = [];
  const fire = (type, target, data) => {
    const dt = new DataTransfer();
    if (data) dt.items.add(data, 'text/plain');
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: dt });
    target.dispatchEvent(event);
    return { prevented: event.defaultPrevented, text: dt.getData('text/plain') };
  };
  try {
    return new Function('kit', 'host', 'life', 'calls', 'fire', 'arg', `return (${a.script})(kit, host, life, calls, fire, arg)`)(kit, host, life, calls, fire, a.arg);
  } finally {
    life.destroy();
    host.remove();
  }
}, { script: script.toString(), arg });

test('DROP-ZONE-105 copy writes items to the clipboard (sim-dt)', async () => {
  await mountPage(ZONE());
  const out = await withClipboard((kit, host, life, calls, fire) => {
    kit.dnd.registerClipboard(life, { element: host, getItems: ({ action }) => [{ 'text/plain': action }], onCopy: () => calls.push('copy') });
    return { result: fire('copy', host.querySelector('#plain')), calls };
  });
  expect(out).toEqual({ result: { prevented: true, text: 'copy' }, calls: ['copy'] });
});

test('DROP-ZONE-105 cut needs an onCut handler (sim-dt)', async () => {
  await mountPage(ZONE());
  const out = await withClipboard((kit, host, life, calls, fire) => {
    const handle = kit.dnd.registerClipboard(life, { element: host, getItems: ({ action }) => [{ 'text/plain': action }], onCut: () => calls.push('cut') });
    const withHandler = fire('cut', host.querySelector('#plain'));
    handle.update({ element: host, getItems: () => [{ 'text/plain': 'x' }] });
    return { withHandler, without: fire('cut', host.querySelector('#plain')), calls };
  });
  expect(out).toEqual({ withHandler: { prevented: true, text: 'cut' }, without: { prevented: false, text: '' }, calls: ['cut'] });
});

test('DROP-ZONE-105 clipboard ignores editable targets and disabled specs (sim-dt)', async () => {
  await mountPage(ZONE());
  const out = await withClipboard((kit, host, life, calls, fire) => {
    const spec = { element: host, getItems: () => [{ 'text/plain': 'x' }], onPaste: () => { calls.push('paste'); } };
    const handle = kit.dnd.registerClipboard(life, spec);
    const editable = fire('copy', host.querySelector('#field'));
    handle.update({ ...spec, allowEditable: true });
    const allowed = fire('copy', host.querySelector('#field'));
    handle.update({ ...spec, disabled: true });
    const disabled = [fire('copy', host.querySelector('#plain')).prevented, fire('paste', host.querySelector('#plain'), 'p').prevented];
    return { editable: editable.prevented, allowed: allowed.prevented, disabled, calls };
  });
  expect(out).toEqual({ editable: false, allowed: true, disabled: [false, false], calls: [] });
});

test('DROP-ZONE-105 onPaste returning false leaves the default (sim-dt)', async () => {
  await mountPage(ZONE());
  const out = await withClipboard((kit, host, life, calls, fire) => {
    const handle = kit.dnd.registerClipboard(life, { element: host, onPaste: (items) => { calls.push(items.length); return false; } });
    const refused = fire('paste', host.querySelector('#plain'), 'a');
    handle.update({ element: host, onPaste: (items) => { calls.push(items.length); } });
    const handled = fire('paste', host.querySelector('#plain'), 'a');
    return { refused: refused.prevented, handled: handled.prevented, calls };
  });
  expect(out).toEqual({ refused: false, handled: true, calls: [1, 1] });
});

// --- messages and announcements ---
test('DROP-ZONE-106 messages override announcements (keyboard)', async () => {
  await mountPage(SOURCE() + ZONE());
  await configure('#source', () => ({ messages: { dragStartedKeyboard: 'Custom start', dropComplete: 'All done' } }));
  await startDrag();
  await expect(suite.page.locator(statusOf('#source'))).toHaveText('Custom start');
  await key('Enter');
  await expect(suite.page.locator(statusOf('#source'))).toHaveText('All done');
});

test("DROP-ZONE-106 announcements fall back to the target's status part (keyboard)", async () => {
  await mountPage('<ui-test-drag-source id="source" tabindex="0">Item A</ui-test-drag-source>' + ZONE());
  await startDrag();
  await expect(suite.page.locator(statusOf('#zone'))).toHaveText(START_TEXT);
  await key('Escape');
  await expect(suite.page.locator(statusOf('#zone'))).toHaveText('Drop canceled.');
  await startDrag();
  await key('Enter');
  await expect(suite.page.locator(statusOf('#zone'))).toHaveText('Drop complete.');
});

test('DROP-ZONE-106 an identical announcement is written again (keyboard)', async () => {
  await mountPage(SOURCE() + ZONE());
  await configure('#source', () => ({ messages: { dragStartedKeyboard: 'Same', dropCanceled: 'Same' } }));
  await run(() => {
    const status = document.querySelector('#source [data-ui-part="status"]');
    status.__writes = 0;
    new MutationObserver((records) => { status.__writes += records.length; }).observe(status, { childList: true, characterData: true, subtree: true });
  });
  await startDrag();
  await key('Escape');
  await frame();
  await expect(suite.page.locator(statusOf('#source'))).toHaveText('Same');
  expect(await run(() => document.querySelector('#source [data-ui-part="status"]').__writes)).toBeGreaterThanOrEqual(3);
});

test('DROP-ZONE-106 sessions without a status part are silent (keyboard)', async () => {
  await mountPage('<ui-test-drag-source id="source" tabindex="0">Item A</ui-test-drag-source><ui-drop-zone id="zone"><button type="button" data-ui-part="drop-control">Drop</button></ui-drop-zone>');
  await startDrag();
  await key('Enter');
  expect((await dragEnd()).detail.reason).toBe('drop');
  expect(await run(() => document.querySelectorAll('[role="status"], [aria-live]').length)).toBe(0);
});

test('DROP-ZONE-106 formatMessage replaces named placeholders and plurals (unit)', async () => {
  await mountPage(ZONE());
  const out = await run((kit) => {
    const f = kit.dnd.formatMessage;
    return [
      f('Drop on {itemText}', { itemText: 'Inbox' }), f('Keep {unknown}', {}),
      f('Drag {count, plural, one {# selected item} other {# selected items}}', { count: 1 }),
      f('Drag {count, plural, one {# selected item} other {# selected items}}', { count: 1234 }),
      f('{count, plural, =0 {none} one {one} other {many}}', { count: 0 }),
    ];
  });
  expect(out).toEqual(['Drop on Inbox', 'Keep {unknown}', 'Drag 1 selected item', 'Drag 1,234 selected items', 'none']);
});

test('DROP-ZONE-106 announcements use the French strings under lang=fr (keyboard)', async () => {
  await mountPage(`<div lang="fr">${SOURCE() + ZONE()}</div>`);
  await startDrag();
  await expect(suite.page.locator(statusOf('#source'))).toHaveText('Déplacement commencé. Appuyez sur Tabulation pour accéder à une cible de dépôt, puis appuyez sur Entrée pour déposer, ou appuyez sur Échap pour annuler.');
  expect(await attr('#zone button', 'aria-description')).toBe('Appuyez sur Entrée pour déposer. Appuyez sur Échap pour annuler le déplacement.');
  await key('Escape');
  await expect(suite.page.locator(statusOf('#source'))).toHaveText('Dépôt annulé.');
  await startDrag();
  await key('Enter');
  await expect(suite.page.locator(statusOf('#source'))).toHaveText('Dépôt terminé.');
});

test('DROP-ZONE-106 announcements use the German strings under lang=de (keyboard)', async () => {
  await mountPage(`<div lang="de">${SOURCE() + ZONE()}</div>`);
  expect(await attr('#source', 'aria-description')).toBe('Drücken Sie die Eingabetaste, um den Ziehvorgang zu starten.');
  await startDrag();
  await expect(suite.page.locator(statusOf('#source'))).toHaveText('Ziehvorgang gestartet. Drücken Sie die Tabulatortaste, um zu einem Ablegeziel zu navigieren und drücken Sie dann die Eingabetaste, um das Objekt abzulegen, oder Escape, um den Vorgang abzubrechen.');
  await key('Escape');
  await expect(suite.page.locator(statusOf('#source'))).toHaveText('Ablegen abgebrochen.');
});

test('DROP-ZONE-106 locale resolution and message tables (unit)', async () => {
  await mountPage(ZONE());
  const out = await run((kit) => {
    const { dnd } = kit;
    const complete = (locale) => dnd.dndStringsFor(locale).dropComplete;
    const english = dnd.dndStringsFor('en-US');
    const keys = Object.keys(english).sort().join();
    const tags = ['ar-AE', 'bg-BG', 'cs-CZ', 'da-DK', 'de-DE', 'el-GR', 'en-US', 'es-ES', 'et-EE', 'fi-FI', 'fr-FR', 'he-IL', 'hr-HR', 'hu-HU', 'it-IT', 'ja-JP', 'ko-KR', 'lt-LT', 'lv-LV', 'nb-NO', 'nl-NL', 'pl-PL', 'pt-BR', 'pt-PT', 'ro-RO', 'ru-RU', 'sk-SK', 'sl-SI', 'sr-SP', 'sv-SE', 'tr-TR', 'uk-UA', 'zh-CN', 'zh-TW'];
    return {
      started: ['zh-Hant', 'zh-HK', 'zh'].map((tag) => dnd.dndStringsFor(tag).dragStartedKeyboard),
      complete: Object.fromEntries(['fr', 'fr-CA', 'pt', 'pt-PT', 'zh-Hant', 'zh-HK', 'zh', 'no', 'xx', 'en-GB', 'ja'].map((tag) => [tag, complete(tag)])),
      allKeys: tags.every((tag) => Object.keys(dnd.dndStringsFor(tag)).sort().join() === keys),
      distinct: new Set(tags.map(complete)).size > 30,
      paste: [dnd.dndMessagesFor('en').pasteComplete, dnd.dndMessagesFor('fr-FR').pasteComplete === dnd.dndStringsFor('fr-FR').dropComplete],
      override: dnd.dndMessagesFor('fr-FR', { dropComplete: 'Fini' }).dropComplete,
      defaults: dnd.DEFAULT_DND_MESSAGES.dragStartedKeyboard.startsWith('Started dragging'),
    };
  });
  expect(out.complete).toEqual({
    fr: 'Dépôt terminé.', 'fr-CA': 'Dépôt terminé.', pt: expect.any(String), 'pt-PT': expect.any(String), 'zh-Hant': expect.any(String), 'zh-HK': expect.any(String),
    zh: expect.any(String), no: expect.any(String), xx: 'Drop complete.', 'en-GB': 'Drop complete.', ja: 'ドロップが完了しました。',
  });
  expect(out.complete['zh-Hant']).toBe(out.complete['zh-HK']);
  expect(out.started[0]).toBe(out.started[1]);
  expect(out.started[0]).not.toBe(out.started[2]);
  expect(out.allKeys).toBe(true);
  expect(out.distinct).toBe(true);
  expect(out.paste).toEqual(['Paste complete.', true]);
  expect(out.override).toBe('Fini');
  expect(out.defaults).toBe(true);
});

// --- keyboard navigation inside a collection ---
const focusedKey = () => run(() => document.activeElement?.dataset?.uiKey ?? document.activeElement?.id);
const listTargets = () => run(() => {
  const list = document.querySelector('#list');
  const found = [...document.querySelectorAll('[data-ui-drop-target]')].map((el) => `${el.dataset.uiKey ?? el.id}:${el.getAttribute('data-ui-drop-target')}`);
  return { found, enters: list.__log.filter((e) => e.type === 'ui-drop-enter').length };
});

test('DROP-ZONE-107 arrow keys move through collection targets (keyboard)', async () => {
  await mountPage(SOURCE() + LIST());
  await startDrag();
  expect((await listTargets()).found).toEqual(['list:root']);
  const walk = [];
  for (const name of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp']) {
    await key(name);
    walk.push((await listTargets()).found[0]);
  }
  expect(walk).toEqual(['a:before', 'a:on', 'b:before', 'a:on']);
  expect(await focusedKey()).toBe('a');
  await key('End');
  expect((await listTargets()).found).toEqual(['c:after']);
  await key('ArrowDown');
  expect((await listTargets()).found).toEqual(['c:after']);
  await key('Home');
  expect((await listTargets()).found).toEqual(['list:root']);
  await key('Escape');
  expect((await listTargets()).found).toEqual([]);
});

test('DROP-ZONE-107 collection navigation is logical in RTL (keyboard)', async () => {
  await mountPage(SOURCE() + LIST('dir="rtl"'));
  await configure('#list', () => ({ orientation: 'horizontal' }));
  await startDrag();
  await key('ArrowLeft');
  expect((await listTargets()).found).toEqual(['a:before']);
  await key('ArrowDown');
  expect((await listTargets()).found).toEqual(['a:before']);
  await key('ArrowRight');
  expect((await listTargets()).found).toEqual(['list:root']);
  await key('Escape');
});

test('DROP-ZONE-107 virtualised targets are revealed before focus (keyboard)', async () => {
  await mountPage(SOURCE() + LIST('', ['a', 'b', 'c', 'd', 'e']), { prepare: (kit, root) => { root.querySelector('#list').options = { virtual: true }; } });
  expect(await run(() => document.querySelectorAll('#list li').length)).toBe(2);
  await startDrag();
  await key('End');
  expect(await focusedKey()).toBe('e');
  expect((await listTargets()).found).toEqual(['e:after']);
  expect(await run(() => document.querySelector('#list').__revealed)).toEqual(['e']);
  await key('Escape');
});

test('DROP-ZONE-107 a keyboard drop names the collection target (keyboard)', async () => {
  await mountPage(SOURCE() + LIST());
  await startDrag();
  await key('ArrowDown');
  await key('ArrowDown');
  await key('Enter');
  expect((await log('#list')).find((entry) => entry.type === 'ui-drop').detail).toMatchObject({
    reason: 'keyboard', target: { type: 'item', key: 'a', dropPosition: 'on' }, dropOperation: 'move',
  });
  expect((await listTargets()).found).toEqual([]);
});

// --- routing ---
const ROUTES = [
  ['onDrop overrides everything', { handlers: ['onDrop', 'onReorder', 'onRootDrop'], target: { type: 'root' }, internal: true }, 'drop'],
  ['no handler receives the drop', { handlers: [], target: { type: 'root' }, internal: false }, null],
  ['external root drop', { handlers: ['onRootDrop', 'onInsert'], target: { type: 'root' }, internal: false }, 'rootDrop'],
  ['external root drop without onRootDrop', { handlers: ['onInsert', 'onItemDrop'], target: { type: 'root' }, internal: false }, null],
  ['external drop on an item', { handlers: ['onItemDrop', 'onInsert'], target: { type: 'item', key: 'a', dropPosition: 'on' }, internal: false }, 'itemDrop'],
  ['external drop before an item', { handlers: ['onInsert', 'onItemDrop'], target: { type: 'item', key: 'a', dropPosition: 'before' }, internal: false }, 'insert'],
  ['external drop after an item', { handlers: ['onInsert'], target: { type: 'item', key: 'a', dropPosition: 'after' }, internal: false }, 'insert'],
  ['internal move between items reorders', { handlers: ['onReorder', 'onMove', 'onInsert'], target: { type: 'item', key: 'a', dropPosition: 'before' }, internal: true }, 'reorder'],
  ['internal move to another parent moves', { handlers: ['onReorder', 'onMove'], target: { type: 'item', key: 'a', dropPosition: 'before' }, internal: true, sameParent: false }, 'move'],
  ['internal move onto an item moves', { handlers: ['onReorder', 'onMove'], target: { type: 'item', key: 'a', dropPosition: 'on' }, internal: true }, 'move'],
  ['internal drop without internal handlers falls through', { handlers: ['onItemDrop'], target: { type: 'item', key: 'a', dropPosition: 'on' }, internal: true }, 'itemDrop'],
  ['internal drop on the root moves', { handlers: ['onMove', 'onRootDrop'], target: { type: 'root' }, internal: true }, 'move'],
  ['an internal copy is an insert', { handlers: ['onReorder', 'onInsert'], target: { type: 'item', key: 'a', dropPosition: 'before' }, internal: true, operation: 'copy' }, 'insert'],
  ['an internal reorder needs onReorder', { handlers: ['onMove', 'onInsert'], target: { type: 'item', key: 'a', dropPosition: 'after' }, internal: true }, 'move'],
];
for (const [name, scenario, expected] of ROUTES) {
  test(`DROP-ZONE-108 drop routing: ${name} (unit)`, async () => {
    await mountPage(ZONE());
    const out = await run((kit, a) => {
      const called = [];
      const handlers = Object.fromEntries(a.handlers.map((name) => [name, () => called.push(name)]));
      const request = { value: [], reason: 'drop', dropOperation: a.operation ?? 'move', target: a.target, x: 0, y: 0, isInternal: a.internal, keys: a.internal ? new Set(['k']) : null };
      const sameParent = a.sameParent ?? true;
      return { route: kit.dnd.routeDrop(request, handlers, sameParent), dispatched: kit.dnd.dispatchDrop(request, handlers, sameParent), called };
    }, scenario);
    expect(out.route).toBe(expected);
    expect(out.dispatched).toBe(expected);
    expect(out.called).toHaveLength(expected ? 1 : 0);
  });
}

// --- internal and external drops ---
test('DROP-ZONE-109 a drop in the source collection is internal (real native drag)', async () => {
  await mountPage(SOURCE() + LIST());
  await configure('#source', () => ({ collection: '#list', keys: ['x'] }));
  await nativeDrag('#source', '#list li');
  await expect.poll(async () => (await log('#source')).some((entry) => entry.type === 'ui-drag-end')).toBe(true);
  expect((await log('#list')).find((entry) => entry.type === 'ui-drop').detail).toMatchObject({ isInternal: true, keys: ['x'] });
  expect((await dragEnd()).detail).toMatchObject({ isInternal: true, keys: ['x'], dropOperation: 'move' });
});

test('DROP-ZONE-109 an external drop has no keys (sim-dt)', async () => {
  await mountPage(LIST());
  await run((kit) => {
    const list = document.querySelector('#list');
    const li = list.querySelector('li[data-ui-key="a"]');
    const r = li.getBoundingClientRect();
    const dt = kit.transfer({ strings: [['text/plain', 'x']] });
    for (const type of ['dragenter', 'dragover', 'drop']) kit.drag(li, type, { dt, x: r.left + 5, y: r.top + r.height / 2 });
  });
  expect((await log('#list')).find((entry) => entry.type === 'ui-drop').detail).toMatchObject({ isInternal: false, keys: null });
});

// --- hold to activate ---
test('DROP-ZONE-110 holding over the zone activates once after the delay (sim-dt, clock)', async () => {
  await mountPage(ZONE());
  await simulate([{ type: 'dragenter' }]);
  await suite.advance(799);
  expect(await types()).toEqual(['ui-drop-enter']);
  await suite.advance(1);
  expect(await types()).toEqual(['ui-drop-enter', 'ui-drop-activate']);
  await suite.advance(2000);
  expect((await types()).filter((type) => type === 'ui-drop-activate')).toHaveLength(1);
});

test('DROP-ZONE-110 a custom delay, moving and leaving (sim-dt, clock)', async () => {
  await mountPage(ZONE('drop-activate-delay="50"'));
  await simulate([{ type: 'dragenter', options: { x: 10, y: 10 } }]);
  await suite.advance(49);
  expect((await types()).includes('ui-drop-activate')).toBe(false);
  await suite.advance(1);
  expect(await types()).toEqual(['ui-drop-enter', 'ui-drop-activate']);
  await mountPage(ZONE());
  await simulate([{ type: 'dragenter', options: { x: 10, y: 10 } }]);
  await suite.advance(500);
  await simulate([{ type: 'dragover', options: { x: 30, y: 10 } }]);
  await suite.advance(500);
  expect((await types()).includes('ui-drop-activate')).toBe(false);
  await suite.advance(300);
  expect((await types()).includes('ui-drop-activate')).toBe(true);
  await mountPage(ZONE());
  await simulate([{ type: 'dragenter' }, { type: 'dragleave' }]);
  await suite.advance(2000);
  expect((await types()).includes('ui-drop-activate')).toBe(false);
});

test('DROP-ZONE-110 an invalid delay falls back to the default (sim-dt, clock)', async () => {
  for (const delay of [-1, Number.NaN]) {
    await mountPage(ZONE());
    await configure('#zone', (kit, el, a) => ({ dropActivateDelay: a.delay }), { delay });
    await simulate([{ type: 'dragenter' }]);
    await suite.advance(799);
    expect((await types()).includes('ui-drop-activate')).toBe(false);
    await suite.advance(1);
    expect((await types()).includes('ui-drop-activate')).toBe(true);
  }
});

// ---------------------------------------------------------------------------
// DROP-ZONE-111 to 123 Stale targets, projections, lifecycle regressions
// ---------------------------------------------------------------------------
test('DROP-ZONE-111 a removed item cannot be the drop target (sim-dt)', async () => {
  await mountPage(LIST());
  await run((kit) => {
    const list = document.querySelector('#list');
    const b = list.querySelector('li[data-ui-key="b"]');
    const r = b.getBoundingClientRect();
    const dt = kit.transfer({ strings: [['text/plain', 'x']] });
    const point = { dt, x: r.left + 5, y: r.top + r.height / 2 };
    kit.drag(b, 'dragenter', point);
    b.remove();
    kit.drag(list, 'dragover', point);
    kit.drag(list, 'drop', point);
  });
  const entries = await log('#list');
  expect(entries.filter((entry) => entry.type === 'ui-drop-enter').map((entry) => entry.detail.target.key)).toEqual(['b', 'c']);
  expect(entries.find((entry) => entry.type === 'ui-drop').detail.target).toMatchObject({ key: 'c' });
  expect(await projected()).toEqual([]);
});

test('DROP-ZONE-111 a removed item leaves the keyboard session (keyboard)', async () => {
  await mountPage(SOURCE() + LIST());
  await startDrag();
  for (let i = 0; i < 4; i += 1) await key('ArrowDown');
  expect((await listTargets()).found).toEqual(['b:on']);
  await run(() => document.querySelector('#list li[data-ui-key="b"]').remove());
  await expect.poll(async () => (await listTargets()).found).toEqual(['list:root']);
  const exitsSeen = (await log('#list')).filter((entry) => entry.type === 'ui-drop-exit').map((entry) => entry.detail.reason);
  expect(exitsSeen).toEqual(['target-changed', 'target-changed', 'target-changed', 'target-changed', 'ineligible']);
  await key('Escape');
});

test('DROP-ZONE-112 projections and absent aliases (sim-dt)', async () => {
  await mountPage(ZONE());
  const ALIASES = ['data-hovered', 'data-focused', 'data-focus-visible', 'data-drop-target', 'data-disabled'];
  const snapshot = () => run((kit, aliases) => {
    const zone = document.querySelector('#zone');
    const control = zone.querySelector('button');
    return {
      ready: zone.getAttribute('data-ui-ready'), activity: zone.getAttribute('data-ui-activity'), result: zone.getAttribute('data-ui-result'),
      state: zone.getAttribute('data-ui-state'), target: zone.getAttribute('data-ui-drop-target'),
      aliases: [zone, control].flatMap((el) => aliases.filter((name) => el.hasAttribute(name))),
    };
  }, ALIASES);
  expect(await snapshot()).toEqual({ ready: 'true', activity: 'idle', result: 'none', state: null, target: null, aliases: [] });
  await simulate([{ type: 'dragenter' }]);
  expect(await snapshot()).toMatchObject({ target: 'root', aliases: [] });
  await useReader();
  await simulate([{ type: 'drop' }]);
  expect(await snapshot()).toMatchObject({ activity: 'loading', result: 'none', target: null });
  await settleRead(0);
  await expect.poll(async () => (await snapshot()).result).toBe('success');
  await run(() => document.querySelector('#zone').setAttribute('disabled', ''));
  expect(await snapshot()).toMatchObject({ state: 'disabled', aliases: [] });
  await run(() => document.querySelector('#zone').removeAttribute('disabled'));
  await suite.page.locator('#zone button').hover();
  expect(await run(() => document.querySelector('#zone button').matches(':hover'))).toBe(true);
  await suite.page.keyboard.press('Tab');
  await suite.page.locator('#zone button').focus();
  expect(await run(() => document.querySelector('#zone button').matches(':focus-visible'))).toBe(true);
});

test('DROP-ZONE-113 observeDragSession reports the session (keyboard)', async () => {
  await mountPage(SOURCE() + ZONE());
  await run((kit) => {
    const scope = kit.internals.createScope('probe');
    const events = [];
    const info = kit.dnd.observeDragSession(scope, document, (value) => events.push({ active: value.active, mode: value.mode, modality: value.modality, source: value.source?.id ?? null, target: value.target?.target ?? null }));
    kit.probe = { scope, events, info };
  });
  expect((await run((kit) => kit.probe.info())).active).toBe(false);
  await startDrag();
  const during = await run((kit) => ({ active: kit.probe.info().active, source: kit.probe.info().source.id, target: kit.probe.info().target.target, mode: kit.probe.info().mode }));
  expect(during).toEqual({ active: true, source: 'source', target: { type: 'root' }, mode: 'keyboard' });
  await key('Escape');
  const events = await run((kit) => kit.probe.events);
  expect(events[0]).toMatchObject({ active: true, mode: 'keyboard', modality: 'keyboard', source: 'source' });
  expect(events.some((event) => event.target?.type === 'root')).toBe(true);
  expect(events.at(-1)).toMatchObject({ active: false });
  expect((await run((kit) => kit.probe.info())).active).toBe(false);
  await endProbe();
});

test('DROP-ZONE-114 clicking the zone focuses the control', async () => {
  await mountPage(ZONE('', '<input id="field" aria-label="Notes">'));
  await suite.page.locator('#hint').click();
  await expect(suite.page.locator('#zone button')).toBeFocused();
  await suite.page.locator('#field').click();
  await expect(suite.page.locator('#field')).toBeFocused();
  await mountPage(ZONE('disabled'));
  await suite.page.locator('#hint').click();
  expect(await run(() => document.activeElement === document.querySelector('#zone button'))).toBe(false);
});

test('DROP-ZONE-115 an unnamed control gets the fallback name', async () => {
  await mountPage('<ui-drop-zone id="zone"><button type="button" data-ui-part="drop-control"></button></ui-drop-zone>');
  expect(await attr('#zone button', 'aria-label')).toBe('DropZone');
  await run(() => { document.querySelector('#zone button').textContent = 'Now named'; });
  await expect.poll(() => attr('#zone button', 'aria-label')).toBeNull();
  await mountPage(ZONE());
  expect(await attr('#zone button', 'aria-label')).toBeNull();
  await mountPage('<ui-drop-zone id="zone"><button type="button" data-ui-part="drop-control" aria-label="Choose"></button></ui-drop-zone>');
  expect(await attr('#zone button', 'aria-label')).toBe('Choose');
  await mountPage('<span id="name">Attach</span><ui-drop-zone id="zone"><button type="button" data-ui-part="drop-control" aria-labelledby="name"></button></ui-drop-zone>');
  expect(await attr('#zone button', 'aria-label')).toBeNull();
  await mountPage('<div lang="fr"><ui-drop-zone id="zone"><button type="button" data-ui-part="drop-control"></button></ui-drop-zone></div>');
  expect(await attr('#zone button', 'aria-label')).toBe('DropZone');
});

test('DROP-ZONE-116 the zone announces only non-session drops and pastes', async () => {
  await mountPage(SOURCE() + ZONE());
  await simulate(FLOW);
  await expect(suite.page.locator(statusOf('#zone'))).toHaveText('Drop complete.');
  await paste();
  await frame();
  await expect(suite.page.locator(statusOf('#zone'))).toHaveText('Paste complete.');
  await mountPage(SOURCE() + ZONE());
  await startDrag();
  await key('Enter');
  await expect(suite.page.locator(statusOf('#source'))).toHaveText('Drop complete.');
  await expect(suite.page.locator(statusOf('#zone'))).toHaveText('');
});

test('DROP-ZONE-117 invalid options are rejected or defaulted as specified', async () => {
  await mountPage('<div id="plain"><button type="button" data-ui-part="drop-control">Drop</button></div>', { wait: false });
  const out = await run((kit) => {
    const root = document.querySelector('#plain');
    let error = '';
    try { kit.behaviour.attachDropZone(root, { acceptedDragTypes: 'image/png' }); } catch (caught) { error = caught.name; }
    const leftover = root.getAttribute('data-ui-root');
    const handle = kit.behaviour.attachDropZone(root, { dropActivateDelay: -5, acceptedDragTypes: [] });
    handle.destroy();
    return { error, leftover };
  });
  expect(out).toEqual({ error: 'TypeError', leftover: null });
});

// --- leak and stale-work regressions ---
const HOST = '<button type="button" id="host-button">Host</button>';
const END_ROUTES = [
  ['a drop', () => key('Enter')],
  ['Escape', () => key('Escape')],
  ['a virtual click on the source', () => run(() => document.querySelector('#source').click())],
  ['removing the source', () => run(() => document.querySelector('#source').remove())],
  ['removing the target and pressing Escape', async () => { await run(() => document.querySelector('#zone').remove()); await key('Escape'); }],
  ['replacing the fixture', () => mountPage(SOURCE() + ZONE() + HOST)],
];
for (const [name, route] of END_ROUTES) {
  test(`DROP-ZONE-118 no session listener survives ending by ${name}`, async () => {
    await mountPage(SOURCE() + ZONE() + HOST);
    await watchDocument(['keydown', 'click']);
    await startDrag();
    const during = (await readResources(suite.page)).detail;
    expect(Object.keys(during).some((entry) => entry.startsWith('dnd/keyboard:listeners'))).toBe(true);
    await route();
    await run((kit) => { kit.docSeen.length = 0; });
    await suite.page.locator('#before-fixture').focus();
    await key('Tab');
    await suite.page.locator('#host-button').click();
    expect(await docSeen()).toEqual(['keydown', 'click']);
    const after = (await readResources(suite.page)).detail;
    expect(Object.keys(after).filter((entry) => entry.startsWith('dnd/'))).toEqual(expect.not.arrayContaining(['dnd/keyboard:listeners']));
    expect(await run(() => document.querySelectorAll('[aria-hidden]').length)).toBe(0);
  });
}

test('DROP-ZONE-119 events after removal change nothing (sim-dt)', async () => {
  await mountPage(SOURCE() + ZONE());
  await run((kit) => {
    const zone = document.querySelector('#zone');
    const source = document.querySelector('#source');
    kit.stash = { zone, source, button: zone.querySelector('button') };
    zone.remove();
    source.remove();
  });
  const before = await run((kit) => [kit.stash.zone.__log.length, kit.stash.source.__log.length]);
  await run((kit) => {
    const dt = kit.transfer({ strings: [['text/plain', 'x']] });
    for (const type of ['dragenter', 'dragover', 'drop']) kit.drag(kit.stash.button, type, { dt });
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: dt });
    kit.stash.button.dispatchEvent(event);
    for (const type of ['keydown', 'keyup']) kit.stash.source.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', bubbles: true }));
    kit.stash.source.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await suite.advance(2000);
  expect(await run((kit) => [kit.stash.zone.__log.length, kit.stash.source.__log.length])).toEqual(before);
});

test('DROP-ZONE-120 an old read cannot reach a replacement with the same id (sim-dt)', async () => {
  await mountPage(ZONE());
  await useReader();
  await simulate(FLOW);
  await run((kit) => { kit.stash = document.querySelector('#zone').__reads[0]; });
  await mountPage(ZONE());
  await useReader();
  await run((kit) => { kit.stash.resolve(kit.dnd.dropItemsFromDragItems([{ 'text/plain': 'late' }])); });
  await settle();
  expect(await types()).toEqual([]);
  expect(await run(() => document.querySelector('#zone').__reads ?? [])).toEqual([]);
  expect(await result()).toBe('none');
  expect(await run((kit) => kit.stash.signal.aborted)).toBe(true);
});

test('DROP-ZONE-121 the document service lives only while registrations do', async () => {
  await mountPage(SOURCE() + ZONE());
  const totals = async () => (await readResources(suite.page));
  let snapshot = await totals();
  expect(snapshot.totals.services).toBe(1);
  expect(Object.keys(snapshot.detail).filter((entry) => entry.startsWith('dnd:listeners'))).toEqual([]);
  await run(() => document.querySelector('#zone').remove());
  expect((await totals()).totals.services).toBe(1);
  await run(() => document.querySelector('#source').remove());
  await expect.poll(async () => (await totals()).totals.services).toBe(0);
  snapshot = await totals();
  expect(snapshot.totals.machines).toBe(0);
});

test('DROP-ZONE-122 removing the source mid native drag ends the session cleanly (real native drag)', async () => {
  await mountPage(SOURCE() + '<ui-test-drag-source id="source2" tabindex="0">Item B<div data-ui-part="status"></div></ui-test-drag-source>' + ZONE());
  await sessionProbe();
  await nativeDrag('#source', '#zone button', { release: false });
  await expect.poll(() => attr('#zone', 'data-ui-drop-target')).toBe('root');
  await run((kit) => { kit.stash = document.querySelector('#source'); kit.stash.remove(); });
  expect(await run((kit) => kit.stash.__log.filter((e) => e.type === 'ui-drag-end').map((e) => [e.event.detail.dropOperation, e.event.detail.reason]))).toEqual([['cancel', 'source-removed']]);
  expect((await sessionInfo()).active).toBe(false);
  await suite.page.mouse.up();
  await expect.poll(() => attr('#zone', 'data-ui-drop-target')).toBeNull();
  await clearLog();
  await nativeDrag('#source2', '#zone button');
  expect((await types()).filter((type) => type === 'ui-drop')).toHaveLength(1);
  await endProbe();
});

test('DROP-ZONE-122 removing the source mid keyboard session ends the session cleanly (keyboard)', async () => {
  await mountPage(SOURCE() + ZONE());
  await watchDocument(['keydown']);
  await startDrag();
  await run((kit) => { kit.stash = document.querySelector('#source'); kit.stash.remove(); });
  expect((await log('#zone')).map((entry) => [entry.type, entry.detail.reason])).toEqual([['ui-drop-enter', undefined], ['ui-drop-exit', 'cancel']]);
  expect(await run((kit) => kit.stash.__log.map((e) => e.type))).toEqual(['ui-drag-start']);
  await run((kit) => { kit.docSeen.length = 0; });
  await key('Tab');
  expect(await docSeen()).toEqual(['keydown']);
  expect(await attr('#zone', 'data-ui-drop-target')).toBeNull();
});

test('DROP-ZONE-123 removing the current target mid native drag ends its state cleanly (real native drag)', async () => {
  await mountPage(SOURCE() + ZONE());
  await nativeDrag('#source', '#zone button', { release: false });
  await expect.poll(() => attr('#zone', 'data-ui-drop-target')).toBe('root');
  const count = await run((kit) => { const zone = document.querySelector('#zone'); kit.stash = zone; const n = zone.__log.length; zone.remove(); return n; });
  await suite.page.mouse.move(5, 5, { steps: 3 });
  await suite.page.mouse.up();
  await expect.poll(async () => (await log('#source')).some((entry) => entry.type === 'ui-drag-end')).toBe(true);
  expect(await run((kit) => kit.stash.__log.length)).toBe(count);
  expect((await dragEnd()).detail.dropOperation).toBe('cancel');
});

test('DROP-ZONE-123 removing the current target mid keyboard session moves to the next (keyboard)', async () => {
  await mountPage(TWO_ZONES());
  await startDrag();
  await expect(suite.page.locator('#zone button')).toBeFocused();
  await run((kit) => { kit.stash = document.querySelector('#zone'); kit.stash.remove(); });
  await expect(suite.page.locator('#zone2 button')).toBeFocused();
  expect(await types('#zone2')).toEqual(['ui-drop-enter']);
  expect(await run((kit) => kit.stash.__log.map((e) => e.type))).toEqual(['ui-drop-enter']);
  await key('Escape');
});

// ---------------------------------------------------------------------------
// DROP-ZONE-124 Content outside the targets is hidden during a session (amendment A-4)
// ---------------------------------------------------------------------------
const OUTSIDE = '<div id="other">other content</div><section id="sibling" aria-hidden="false"><p id="inner">inside sibling</p></section>';
const hiddenIds = () => run(() => [...document.querySelectorAll('[aria-hidden]')].map((el) => `${el.id}=${el.getAttribute('aria-hidden')}`).sort());

test('DROP-ZONE-124 non-targets are hidden during a session and restored when it is cancelled (keyboard)', async () => {
  await mountPage(SOURCE() + ZONE() + OUTSIDE);
  expect(await hiddenIds()).toEqual(['sibling=false']);
  await startDrag();
  expect(await hiddenIds()).toEqual(['after-fixture=true', 'before-fixture=true', 'other=true', 'sibling=true']);
  expect(await run(() => ['source', 'zone', 'fixture'].map((id) => document.getElementById(id).hasAttribute('aria-hidden')))).toEqual([false, false, false]);
  await key('Escape');
  expect(await hiddenIds()).toEqual(['sibling=false']);
});

test('DROP-ZONE-124 a drop also restores the hidden content (keyboard)', async () => {
  await mountPage(SOURCE() + ZONE() + OUTSIDE);
  await startDrag();
  expect(await hiddenIds()).toContain('other=true');
  await key('Enter');
  expect(await hiddenIds()).toEqual(['sibling=false']);
});

test('DROP-ZONE-124 a host write during the session survives and an element inserted during it is hidden (keyboard)', async () => {
  await mountPage(SOURCE() + ZONE() + OUTSIDE);
  await startDrag();
  await run(() => {
    document.getElementById('other').setAttribute('aria-hidden', 'false');
    document.querySelector('#fixture').insertAdjacentHTML('beforeend', '<div id="late">late content</div>');
  });
  await expect.poll(hiddenIds).toContain('late=true');
  await key('Escape');
  expect(await hiddenIds()).toEqual(['other=false', 'sibling=false']);
  expect(await run(() => document.getElementById('late').hasAttribute('aria-hidden'))).toBe(false);
});

test('DROP-ZONE-124 the isolation ends with the fixture (keyboard)', async () => {
  await mountPage(SOURCE() + ZONE() + OUTSIDE);
  await startDrag();
  expect(await hiddenIds()).toContain('other=true');
  await mountPage(SOURCE() + ZONE());
  expect(await hiddenIds()).toEqual([]);
});
