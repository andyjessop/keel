// Table (`ui-table`), phase A: the interactive grid over a native table.
// Proved in real browsers against docs/implementation/contracts/table.md.
//
// Evidence labels used in titles and comments:
//   real          trusted Playwright input (keyboard, mouse).
//   sim           SIMULATION: a synthetic DOM event dispatched from page code.
//
// Drag and drop (TABLE-010) is covered at the end of this file (pass 2). Virtualisation (TABLE-011) is not built: it is pass 3.
// Hierarchy (TABLE-008) and load more (TABLE-009) are covered in pass 1. TABLE-016 (full rerun) is a harness-level gap.
import { expect, test } from '@playwright/test';
import { componentFile } from './support/component-file.js';
import { expectReleased } from './support/diagnostics.js';

const suite = componentFile(test, {
  entry: '/build/elements/table.js',
  tags: ['ui-table'],
  controlledClock: false,
  styleOwnership: [{ selector: '[data-ui-part="column"]', properties: ['width'] }],
  verifyReleased: expectReleased,
});

const page = () => suite.page;
const ev = (fn, arg) => page().evaluate(fn, arg);

// Fixture markup. There are no style attributes: widths are set by the component only.
function header(columns) {
  return columns
    .map((c) => {
      const attrs = [
        'scope="col"',
        'data-ui-part="column"',
        `data-ui-key="${c.key}"`,
        c.sortable ? 'data-ui-sortable' : '',
        c.min !== undefined ? `data-min-width="${c.min}"` : '',
        c.max !== undefined ? `data-max-width="${c.max}"` : '',
        c.width !== undefined ? `data-width="${c.width}"` : '',
      ].filter(Boolean).join(' ');
      const resizer = c.resizable ? '<span data-ui-part="column-resizer">&nbsp;&nbsp;&nbsp;</span>' : '';
      return `<th ${attrs}>${c.label}${resizer}</th>`;
    })
    .join('');
}
function body(rows) {
  return rows
    .map(
      (row) =>
        `<tr data-ui-part="row" data-ui-key="${row.key}">${row.cells
          .map((text, index) => {
            if (typeof text === 'object') return text.html;
            return index === 0 ? `<th scope="row" data-ui-part="cell">${text}</th>` : `<td data-ui-part="cell">${text}</td>`;
          })
          .join('')}</tr>`,
    )
    .join('');
}
const COLUMNS = [
  { key: 'name', label: 'Name', sortable: true, resizable: true, min: 40, max: 300 },
  { key: 'size', label: 'Size', sortable: true, resizable: true },
  { key: 'kind', label: 'Kind' },
];
const ROWS = [
  { key: 'alpha', cells: ['Alpha', '1 KB', 'Doc'] },
  { key: 'beta', cells: ['Beta', '2 KB', 'Image'] },
  { key: 'gamma', cells: ['Gamma', '3 KB', 'Doc'] },
];
function tableMarkup({ columns = COLUMNS, rows = ROWS, attrs = '', label = 'Files' } = {}) {
  return `<ui-table ${attrs}><table data-ui-part="table" aria-label="${label}"><thead><tr data-ui-part="header">${header(columns)}</tr></thead><tbody>${body(rows)}</tbody></table></ui-table>`;
}

/** Mount markup. `options` are set on the element before its first connection (complete snapshot). */
async function mount(html, options = null) {
  await suite.mount(html, async (fixture) => {
    await fixture.evaluate((host, opts) => {
      const root = host.querySelector('ui-table');
      if (!root) return;
      root.__log = [];
      const summarise = (value) => JSON.parse(JSON.stringify(value ?? null, (key, entry) => {
        if (key === 'originalEvent') return undefined;
        if (entry instanceof Map) return Object.fromEntries(entry);
        if (entry instanceof Set) return [...entry];
        return entry;
      }));
      for (const type of ['ui-value-request', 'ui-value-change', 'ui-sort-request', 'ui-column-resize', 'ui-value-commit']) {
        root.addEventListener(type, (event) => root.__log.push({ type, detail: summarise(event.detail), cancelled: event.defaultPrevented }));
      }
      if (opts) root.options = opts;
    }, options);
  });
}

/** Mount an element whose options include functions that only exist in the page. */
async function mountWith(html, source) {
  await suite.mount(html, async (fixture) => {
    await fixture.evaluate((host, src) => {
      const root = host.querySelector('ui-table');
      root.__log = [];
      const summarise = (value) => JSON.parse(JSON.stringify(value ?? null, (key, entry) => {
        if (key === 'originalEvent') return undefined;
        if (entry instanceof Map) return Object.fromEntries(entry);
        if (entry instanceof Set) return [...entry];
        return entry;
      }));
      for (const type of ['ui-value-request', 'ui-value-change', 'ui-sort-request', 'ui-column-resize', 'ui-value-commit']) {
        root.addEventListener(type, (event) => root.__log.push({ type, detail: summarise(event.detail), cancelled: event.defaultPrevented }));
      }
      root.options = new Function(`return (${src});`)();
    }, source);
  });
}

const log = (type) => ev((t) => document.querySelector('#fixture ui-table').__log.filter((e) => !t || e.type === t), type);
const requests = async () => (await log('ui-value-request')).map((e) => e.detail);
const changes = async () => (await log('ui-value-change')).map((e) => e.detail);
const sorts = async () => (await log('ui-sort-request')).map((e) => e.detail);
const resizes = async () => (await log('ui-column-resize')).map((e) => e.detail);

/** Describe the focused element: `key:index` for a row cell, `header:index`, or `key>resize`. */
const focusedCell = () => ev(() => {
  const a = document.activeElement;
  const box = document.querySelector('#fixture ui-table');
  if (!a || !box?.contains(a)) return null;
  if (a.matches('[data-ui-part="column-resizer"]')) return `${a.closest('[data-ui-part="column"]').getAttribute('data-ui-key')}>resize`;
  const row = a.closest('tr');
  const key = row.getAttribute('data-ui-key') ?? 'header';
  return `${key}:${Array.from(row.children).indexOf(a)}`;
});
const cellState = (key, index) => ev(([k, i]) => {
  const row = k === 'header' ? document.querySelector('#fixture thead tr') : document.querySelector(`#fixture tr[data-ui-key="${k}"]`);
  const cell = row?.children[i];
  return cell ? { tabindex: cell.getAttribute('tabindex'), role: cell.getAttribute('role'), tokens: row.getAttribute('data-ui-state') } : null;
}, [key, index]);
const rowAttr = (key, name) => ev(([k, n]) => document.querySelector(`#fixture tr[data-ui-key="${k}"]`)?.getAttribute(n) ?? null, [key, name]);
const headerAttr = (key, name) => ev(([k, n]) => document.querySelector(`#fixture th[data-ui-key="${k}"]`)?.getAttribute(n) ?? null, [key, name]);
// The owned width: the inline style the controller wrote. A table cell cannot shrink below its content, so the rendered box can differ.
const widthPx = (key) => ev((k) => parseFloat(document.querySelector(`#fixture th[data-ui-key="${k}"]`).style.width), key);
const focusCell = (key, index) => ev(([k, i]) => {
  const row = k === 'header' ? document.querySelector('#fixture thead tr') : document.querySelector(`#fixture tr[data-ui-key="${k}"]`);
  row.children[i].focus();
}, [key, index]);
const rowCell = (key, index) => page().locator(`#fixture tr[data-ui-key="${key}"] > *`).nth(index);
const press = (key) => page().keyboard.press(key);
const selectedKeys = () => ev(() => [...document.querySelectorAll('#fixture tr[aria-selected="true"]')].map((r) => r.getAttribute('data-ui-key')));

/** A real mouse click at the centre of a cell (a press and release). */
async function click(locator) {
  await locator.click();
}

/** Real mouse drag from the centre of the resizer of `key` by `dx` pixels, releasing when `release` is set. */
async function dragResizer(key, dx, { release = true, steps = 6 } = {}) {
  const box = await page().locator(`#fixture th[data-ui-key="${key}"] [data-ui-part="column-resizer"]`).boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page().mouse.move(x, y);
  await page().mouse.down();
  await page().mouse.move(x + dx, y, { steps });
  if (release) await page().mouse.up();
}

// ---------------------------------------------------------------------------
// TABLE-001: accessible names and header associations.
// ---------------------------------------------------------------------------
test('TABLE-001 interactive table exposes grid, row, column and cell roles with its name', async () => {
  await mount(tableMarkup());
  const roles = await ev(() => {
    const table = document.querySelector('#fixture table');
    return {
      table: table.getAttribute('role'),
      multi: table.getAttribute('aria-multiselectable'),
      name: table.getAttribute('aria-label'),
      columnheader: document.querySelector('#fixture th[data-ui-key="name"]').getAttribute('role'),
      rowheader: document.querySelector('#fixture tr[data-ui-key="alpha"] > th').getAttribute('role'),
      gridcell: document.querySelector('#fixture tr[data-ui-key="alpha"] > td').getAttribute('role'),
    };
  });
  // The table has no selection mode, so aria-multiselectable is absent.
  expect(roles).toEqual({ table: 'grid', multi: null, name: 'Files', columnheader: 'columnheader', rowheader: 'rowheader', gridcell: 'gridcell' });
});

test('TABLE-001 a static table without the element keeps its native table semantics and writes nothing', async () => {
  await suite.mount('<table aria-label="Static"><thead><tr><th scope="col">Name</th></tr></thead><tbody><tr><th scope="row">A</th></tr></tbody></table>');
  const state = await ev(() => {
    const table = document.querySelector('#fixture table');
    return { role: table.getAttribute('role'), root: table.hasAttribute('data-ui-root'), tabindex: table.querySelector('th').getAttribute('tabindex') };
  });
  expect(state).toEqual({ role: null, root: false, tabindex: null });
});

// ---------------------------------------------------------------------------
// TABLE-002: row headers and removed columns.
// ---------------------------------------------------------------------------
test('TABLE-002 a row header cell takes focus and ArrowRight moves to the first data cell', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }));
  await focusCell('alpha', 0);
  expect(await focusedCell()).toBe('alpha:0');
  await press('ArrowRight');
  expect(await focusedCell()).toBe('alpha:1');
});

test('TABLE-002 removing a column from the host takes it out of the navigation path', async () => {
  await mount(tableMarkup());
  await focusCell('header', 0);
  await suite.page.evaluate(() => {
    // The host removes the Size column in both the header and every body row.
    document.querySelector('#fixture th[data-ui-key="size"]').remove();
    for (const row of document.querySelectorAll('#fixture tr[data-ui-key]')) row.children[1].remove();
  });
  await press('ArrowRight');
  expect(await focusedCell()).toBe('header:1');
  // The header row wraps (TableKeyboardDelegate.ts:87-123): past Kind comes Name, never the removed Size column.
  await press('ArrowRight');
  expect(await focusedCell()).toBe('header:0');
});

// ---------------------------------------------------------------------------
// TABLE-003: selection modes, disabled behaviours and embedded controls.
// ---------------------------------------------------------------------------
test('TABLE-003 mode none ignores presses, writes no selection and emits no request', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }));
  await click(rowCell('alpha', 1));
  expect(await requests()).toEqual([]);
  expect(await selectedKeys()).toEqual([]);
  expect(await rowAttr('alpha', 'aria-selected')).toBeNull();
});

test('TABLE-003 single toggle selects one row, a second press replaces it, and a repeat press clears it', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="single"' }));
  await click(rowCell('alpha', 1));
  expect(await selectedKeys()).toEqual(['alpha']);
  await click(rowCell('beta', 1));
  expect(await selectedKeys()).toEqual(['beta']);
  await click(rowCell('beta', 1));
  expect(await selectedKeys()).toEqual([]);
  expect((await requests()).map((r) => r.value)).toEqual([['alpha'], ['beta'], []]);
});

test('TABLE-003 multiple mode control-click adds to the selection and reports keys in collection order', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="multiple"' }));
  await click(rowCell('gamma', 1));
  // Control-click is a context-menu gesture on macOS, so the modifier is Meta there.
  const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
  await page().keyboard.down(modifier);
  await click(rowCell('alpha', 1));
  await page().keyboard.up(modifier);
  expect(await selectedKeys()).toEqual(['alpha', 'gamma']);
  expect((await requests()).at(-1).value).toEqual(['alpha', 'gamma']);
});

test('TABLE-003 disabledBehavior all: a disabled row refuses selection and is not in the arrow path', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="multiple"' }), { disabledKeys: ['beta'], disabledBehavior: 'all' });
  await click(rowCell('beta', 1));
  expect(await selectedKeys()).toEqual([]);
  await focusCell('alpha', 1);
  await press('ArrowDown');
  expect(await focusedCell()).toBe('gamma:1');
});

test('TABLE-003 disabledBehavior selection: a disabled row stays focusable but refuses selection', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="multiple"' }), { disabledKeys: ['beta'], disabledBehavior: 'selection' });
  await click(rowCell('beta', 1));
  expect(await selectedKeys()).toEqual([]);
  await focusCell('alpha', 1);
  await press('ArrowDown');
  expect(await focusedCell()).toBe('beta:1');
});

test('TABLE-003 an embedded button keeps its own press and does not select its row', async () => {
  const markup = tableMarkup({
    attrs: 'selection-mode="multiple"',
    rows: [
      { key: 'alpha', cells: ['Alpha', { html: '<td data-ui-part="cell"><button type="button" id="inner">Open</button></td>' }, 'Doc'] },
      { key: 'beta', cells: ['Beta', '2 KB', 'Image'] },
    ],
  });
  await mount(markup);
  await page().evaluate(() => {
    document.querySelector('#inner').addEventListener('click', () => { document.querySelector('#inner').dataset.pressed = 'yes'; });
  });
  await click(page().locator('#inner'));
  expect(await ev(() => document.querySelector('#inner').dataset.pressed)).toBe('yes');
  expect(await selectedKeys()).toEqual([]);
  expect(await requests()).toEqual([]);
});

// ---------------------------------------------------------------------------
// TABLE-004: keyboard navigation, editing keys and RTL.
// ---------------------------------------------------------------------------
test('TABLE-004 arrows move by cell and by row; header arrows wrap within the header row and ArrowUp stops at the top', async () => {
  // Source: a column header wraps to its neighbour at the row end (TableKeyboardDelegate.ts:87-123). Body rows do not wrap (see the next case).
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }));
  await focusCell('header', 0);
  await press('ArrowDown');
  expect(await focusedCell()).toBe('alpha:0');
  await press('ArrowRight');
  expect(await focusedCell()).toBe('alpha:1');
  await press('ArrowUp');
  expect(await focusedCell()).toBe('header:1');
  await press('ArrowLeft');
  expect(await focusedCell()).toBe('header:0');
  await press('ArrowLeft');
  expect(await focusedCell()).toBe('header:2');
  await press('ArrowUp');
  expect(await focusedCell()).toBe('header:2');
});

test('TABLE-004 past the last cell of a body row the focus moves onto the row, and the next arrow enters its first cell', async () => {
  // Source: GridKeyboardDelegate.getKeyRightOf returns the parent row when focusMode is row (GridKeyboardDelegate.ts:264-266).
  // The row does not wrap to the next row: ArrowDown from the row goes to the next row's row element.
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }));
  await focusCell('alpha', 2);
  await press('ArrowRight');
  expect(await focusedCell()).toBe('alpha:-1');
  expect(await ev(() => document.activeElement.tagName)).toBe('TR');
  await press('ArrowRight');
  expect(await focusedCell()).toBe('alpha:0');
  await press('ArrowLeft');
  expect(await focusedCell()).toBe('alpha:-1');
  await press('ArrowLeft');
  expect(await focusedCell()).toBe('alpha:2');
  await press('ArrowRight');
  await press('ArrowDown');
  expect(await focusedCell()).toBe('beta:-1');
});

test('TABLE-004 Home, End, Ctrl+Home and Ctrl+End move within the row and the grid', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }));
  await focusCell('beta', 1);
  await press('End');
  expect(await focusedCell()).toBe('beta:2');
  await press('Home');
  expect(await focusedCell()).toBe('beta:0');
  await press('Control+End');
  expect(await focusedCell()).toBe('gamma:2');
  await press('Control+Home');
  expect(await focusedCell()).toBe('header:0');
});

test('TABLE-004 PageDown and PageUp move ten rows and stop at the ends', async () => {
  const rows = Array.from({ length: 25 }, (_, i) => ({ key: `r${i}`, cells: [`Row ${i}`, `${i} KB`, 'Doc'] }));
  await mount(tableMarkup({ attrs: 'selection-mode="none"', rows }));
  await focusCell('r0', 1);
  await press('PageDown');
  expect(await focusedCell()).toBe('r10:1');
  await press('PageDown');
  expect(await focusedCell()).toBe('r20:1');
  await press('PageDown');
  expect(await focusedCell()).toBe('r24:1');
  await press('PageUp');
  expect(await focusedCell()).toBe('r14:1');
});

test('TABLE-004 RTL reverses horizontal arrows', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none" dir="rtl"' }));
  await focusCell('alpha', 1);
  await press('ArrowRight');
  expect(await focusedCell()).toBe('alpha:0');
  await press('ArrowLeft');
  expect(await focusedCell()).toBe('alpha:1');
});

test('TABLE-004 an input in a cell keeps its own keys: arrows edit text and do not move the grid', async () => {
  const markup = tableMarkup({
    attrs: 'selection-mode="none"',
    rows: [{ key: 'alpha', cells: ['Alpha', { html: '<td data-ui-part="cell"><input id="field" value="ab"></td>' }, 'Doc'] }],
  });
  await mount(markup);
  await page().locator('#field').focus();
  // Set the caret after the second character directly: where a programmatic focus puts the caret differs by engine.
  await ev(() => document.querySelector('#field').setSelectionRange(2, 2));
  await press('ArrowLeft');
  await page().keyboard.type('x');
  expect(await ev(() => document.querySelector('#field').value)).toBe('axb');
  expect(await ev(() => document.activeElement.id)).toBe('field');
});

test('TABLE-004 tab navigation mode leaves arrows to the browser and makes each cell a tab stop', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none" keyboard-navigation-behavior="tab"' }));
  await focusCell('alpha', 1);
  await press('ArrowDown');
  expect(await focusedCell()).toBe('alpha:1');
  expect(await cellState('beta', 1).then((s) => s.tabindex)).toBe('0');
});

// ---------------------------------------------------------------------------
// TABLE-005: sort requests and focus identity after a host reorder.
// ---------------------------------------------------------------------------
test('TABLE-005 a sortable header press requests ascending, then descending, and marks that column', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }));
  await click(page().locator('#fixture th[data-ui-key="name"]').first());
  expect((await sorts()).at(-1).value).toEqual({ column: 'name', direction: 'ascending' });
  expect(await headerAttr('name', 'aria-sort')).toBe('ascending');
  await click(page().locator('#fixture th[data-ui-key="name"]').first());
  expect((await sorts()).at(-1).value).toEqual({ column: 'name', direction: 'descending' });
  expect(await headerAttr('name', 'aria-sort')).toBe('descending');
  // A sortable column that is not the sorted one reports aria-sort none (useTableColumnHeader.ts:93-95).
  expect(await headerAttr('size', 'aria-sort')).toBe('none');
});

test('TABLE-005 a refused sort request leaves the sort and aria-sort unchanged', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }));
  await suite.page.evaluate(() => {
    document.querySelector('#fixture ui-table').addEventListener('ui-sort-request', (event) => event.preventDefault());
  });
  await click(page().locator('#fixture th[data-ui-key="name"]').first());
  expect((await sorts()).length).toBe(1);
  expect(await headerAttr('name', 'aria-sort')).toBe('none');
});

test('TABLE-005 focus stays on the same row key after the host reorders the rows', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }));
  await focusCell('gamma', 1);
  await suite.page.evaluate(() => {
    const body = document.querySelector('#fixture tbody');
    body.prepend(document.querySelector('#fixture tr[data-ui-key="gamma"]'));
  });
  expect(await focusedCell()).toBe('gamma:1');
});

// ---------------------------------------------------------------------------
// TABLE-006: pointer and keyboard resizing with bounds and refusal.
// ---------------------------------------------------------------------------
test('TABLE-006 keyboard steps are ten pixels and stop at the minimum bound', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }), { defaultColumnWidths: [['name', 100]] });
  await suite.page.evaluate(() => document.querySelector('#fixture th[data-ui-key="name"] [data-ui-part="column-resizer"]').focus());
  for (let i = 0; i < 8; i++) await press('ArrowLeft');
  expect(await widthPx('name')).toBe(40);
});

test('TABLE-006 a pointer drag clamps to the maximum bound', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }), { defaultColumnWidths: [['name', 100]] });
  await dragResizer('name', 1000);
  expect(await widthPx('name')).toBe(300);
});

test('TABLE-006 controlled widths: an accepted step is not shown until the host supplies the new width', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }), { columnWidths: [['name', 100]] });
  await ev(() => {
    const resizer = document.querySelector('#fixture th[data-ui-key="name"] [data-ui-part="column-resizer"]');
    window.__requests = [];
    resizer.addEventListener('ui-value-request', (event) => window.__requests.push(event.detail.value));
    resizer.focus();
  });
  await press('ArrowRight');
  expect(await ev(() => window.__requests)).toEqual([110]);
  expect(await widthPx('name')).toBe(100);
});

// ---------------------------------------------------------------------------
// TABLE-007: resize event phases, cancellation and disconnect.
// ---------------------------------------------------------------------------
test('TABLE-007 one keyboard step emits start, resize and end once each with a keyed width map', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }), { defaultColumnWidths: [['name', 100]] });
  await suite.page.evaluate(() => document.querySelector('#fixture th[data-ui-key="name"] [data-ui-part="column-resizer"]').focus());
  await press('ArrowRight');
  const seen = await resizes();
  expect(seen.map((d) => d.phase)).toEqual(['start', 'resize', 'end']);
  expect(seen[1].widths.name).toBe(110);
  expect(Object.keys(seen[1].widths)).toEqual(['name', 'size', 'kind']);
});

test('TABLE-007 a pointer drag emits start, one resize per accepted move, and end', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }), { defaultColumnWidths: [['name', 100]] });
  // Count the pointermove events the resizer receives, to compare with the resize phases.
  await ev(() => {
    const resizer = document.querySelector('#fixture th[data-ui-key="name"] [data-ui-part="column-resizer"]');
    window.__moves = 0;
    // Only moves with the button held are drag moves; the approach move before the press is not.
    resizer.addEventListener('pointermove', (event) => { if (event.buttons) window.__moves += 1; });
  });
  await dragResizer('name', 50, { steps: 5 });
  const moves = await ev(() => window.__moves);
  const phases = (await resizes()).map((d) => d.phase);
  // Each move is 10 pixels further, so every move is an accepted change.
  expect(phases).toEqual(['start', ...Array(moves).fill('resize'), 'end']);
  expect(moves).toBe(5);
  expect(await widthPx('name')).toBe(150);
});

test('TABLE-007 cancelling a pointer drag restores the starting width and releases the capture', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }), { defaultColumnWidths: [['name', 100]] });
  await page().mouse.move(0, 0);
  const box = await page().locator('#fixture th[data-ui-key="name"] [data-ui-part="column-resizer"]').boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page().mouse.move(x, y);
  await page().mouse.down();
  await page().mouse.move(x + 40, y, { steps: 4 });
  // sim: a synthetic pointercancel for the active pointer (real cancellation needs a platform event).
  await ev(() => {
    const resizer = document.querySelector('#fixture th[data-ui-key="name"] [data-ui-part="column-resizer"]');
    resizer.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true, composed: true }));
  });
  await page().mouse.up();
  expect(await widthPx('name')).toBe(100);
  expect((await resizes()).at(-1).phase).toBe('end');
});

test('TABLE-007 removing the element during a pointer drag releases its capture', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }), { defaultColumnWidths: [['name', 100]] });
  const box = await page().locator('#fixture th[data-ui-key="name"] [data-ui-part="column-resizer"]').boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page().mouse.move(x, y);
  await page().mouse.down();
  await page().mouse.move(x + 20, y, { steps: 2 });
  // suite.unmount verifies released resources (captures, listeners) after removal.
  await suite.unmount();
  await page().mouse.up();
});

// ---------------------------------------------------------------------------
// TABLE-012: projections on each part, not only the root.
// ---------------------------------------------------------------------------
test('TABLE-012 selected projects onto the row, and the table root carries no state token', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="multiple"' }), { disabledKeys: ['gamma'], disabledBehavior: 'all' });
  await click(rowCell('alpha', 1));
  expect(await cellState('alpha', 0).then((s) => s.tokens)).toBe('selected');
  expect(await cellState('beta', 0).then((s) => s.tokens)).toBeNull();
  expect(await cellState('gamma', 0).then((s) => s.tokens)).toBe('disabled');
  expect(await ev(() => document.querySelector('#fixture ui-table').getAttribute('data-ui-state'))).toBeNull();
});

test('TABLE-012 the sorted column carries aria-sort and data-ui-resizing only while it is resizing', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }), { defaultColumnWidths: [['name', 100]] });
  await click(page().locator('#fixture th[data-ui-key="name"]').first());
  expect(await headerAttr('name', 'aria-sort')).toBe('ascending');
  expect(await headerAttr('name', 'data-ui-resizing')).toBeNull();
  const box = await page().locator('#fixture th[data-ui-key="name"] [data-ui-part="column-resizer"]').boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page().mouse.move(x, y);
  await page().mouse.down();
  await page().mouse.move(x + 10, y, { steps: 2 });
  expect(await headerAttr('name', 'data-ui-resizing')).toBe('true');
  await page().mouse.up();
  expect(await headerAttr('name', 'data-ui-resizing')).toBeNull();
});

// ---------------------------------------------------------------------------
// TABLE-013: options before upgrade and complete replacement.
// ---------------------------------------------------------------------------
test('TABLE-013 options assigned before the element is defined are applied on first connection', async () => {
  await suite.mount(tableMarkup({ attrs: '' }).replace('<ui-table ', '<ui-table-probe-013 ').replace('</ui-table>', '</ui-table-probe-013>'), async (fixture) => {
    await fixture.evaluate((host) => {
      const probe = host.querySelector('ui-table-probe-013');
      probe.options = { selectionMode: 'multiple', defaultSelectedKeys: ['beta'] };
      const { TableElement } = { TableElement: customElements.get('ui-table') };
      customElements.define('ui-table-probe-013', class extends TableElement {});
    });
  });
  const selected = await ev(() => [...document.querySelectorAll('#fixture tr[aria-selected="true"]')].map((r) => r.getAttribute('data-ui-key')));
  expect(selected).toEqual(['beta']);
});

test('TABLE-013 a complete options replacement drops omitted fields back to their defaults', async () => {
  await mount(tableMarkup(), { selectionMode: 'multiple' });
  await click(rowCell('alpha', 1));
  expect(await selectedKeys()).toEqual(['alpha']);
  await ev(() => {
    document.querySelector('#fixture ui-table').options = {};
  });
  expect(await rowAttr('alpha', 'aria-selected')).toBeNull();
  expect(await ev(() => document.querySelector('#fixture table').getAttribute('aria-multiselectable'))).toBeNull();
});

// ---------------------------------------------------------------------------
// TABLE-014 and TABLE-015: reconnect ownership and instance isolation.
// ---------------------------------------------------------------------------
test('TABLE-014 uncontrolled selection survives a disconnect and reconnect of the same element', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="multiple"' }));
  await click(rowCell('beta', 1));
  await ev(() => {
    const root = document.querySelector('#fixture ui-table');
    const parent = root.parentNode;
    root.remove();
    parent.append(root);
  });
  expect(await selectedKeys()).toEqual(['beta']);
});

test('TABLE-015 two instances keep separate selection, and removing one leaves the other intact', async () => {
  await suite.mount(`${tableMarkup({ attrs: 'selection-mode="multiple"' })}${tableMarkup({ attrs: 'selection-mode="multiple"' })}`);
  await click(page().locator('#fixture ui-table').nth(0).locator('tr[data-ui-key="alpha"] > td').first());
  const counts = await ev(() => {
    const [first, second] = [...document.querySelectorAll('#fixture ui-table')];
    return [first.querySelectorAll('tr[aria-selected="true"]').length, second.querySelectorAll('tr[aria-selected="true"]').length];
  });
  expect(counts).toEqual([1, 0]);
  await ev(() => document.querySelector('#fixture ui-table').remove());
  expect(await ev(() => document.querySelectorAll('#fixture ui-table').length)).toBe(1);
});

// ---------------------------------------------------------------------------
// TABLE-004 typeahead: printable keys match the first cell of a row.
// ---------------------------------------------------------------------------
test('TABLE-004 a single letter moves to the next row whose first cell starts with it', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }));
  await focusCell('header', 0);
  await press('g');
  expect(await focusedCell()).toBe('gamma:0');
});

test('TABLE-004 a run of letters within one second searches from the current row', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }));
  await focusCell('header', 0);
  await press('b');
  await press('e');
  expect(await focusedCell()).toBe('beta:0');
});

// ---------------------------------------------------------------------------
// TABLE-006 and TABLE-007: the resizer is a value part (ui-value-request, ui-value-commit).
// ---------------------------------------------------------------------------
test('TABLE-006 a ui-value-request prevented on the resizer refuses the width without writing it', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }), { defaultColumnWidths: [['name', 100]] });
  await ev(() => {
    const resizer = document.querySelector('#fixture th[data-ui-key="name"] [data-ui-part="column-resizer"]');
    window.__requests = [];
    resizer.addEventListener('ui-value-request', (event) => {
      window.__requests.push(event.detail.value);
      event.preventDefault();
    });
    resizer.focus();
  });
  await press('ArrowRight');
  expect(await ev(() => window.__requests)).toEqual([110]);
  expect(await widthPx('name')).toBe(100);
});

test('TABLE-007 a keyboard step commits the accepted width once, on the resizer, at the end', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="none"' }), { defaultColumnWidths: [['name', 100]] });
  await ev(() => document.querySelector('#fixture th[data-ui-key="name"] [data-ui-part="column-resizer"]').focus());
  await press('ArrowRight');
  const commits = (await log('ui-value-commit')).map((e) => ({ key: e.detail.key, value: e.detail.value, reason: e.detail.reason }));
  expect(commits).toEqual([{ key: 'name', value: 110, reason: 'keyboard' }]);
});

// ---------------------------------------------------------------------------
// Pass 1: spans, grouped headers, row actions and links, the disabled default, widths, hierarchy and load more.
// ---------------------------------------------------------------------------
const activeText = () => ev(() => document.activeElement?.textContent?.trim() ?? null);
const focusSelector = (selector) => ev((s) => document.querySelector(s).focus(), selector);
const recordActions = () =>
  ev(() => {
    const root = document.querySelector('#fixture ui-table');
    window.__actions = [];
    root.addEventListener('ui-action', (event) => window.__actions.push({ key: event.detail.key, reason: event.detail.reason, href: event.detail.href }));
  });
const recordExpansion = () =>
  ev(() => {
    const root = document.querySelector('#fixture ui-table');
    window.__expansion = [];
    root.addEventListener('ui-expanded-request', (event) => window.__expansion.push({ key: event.detail.key, value: event.detail.value }));
  });
const rowHidden = (key) => ev((k) => document.querySelector(`#fixture tr[data-ui-key="${k}"]`).hidden, key);
const rowIsAttr = (key, name) => ev(([k, n]) => document.querySelector(`#fixture tr[data-ui-key="${k}"]`)?.getAttribute(n) ?? null, [key, name]);

// Row 0 groups name and size under "Details" and holds "Meta" over kind. Alpha's second cell spans size and kind.
const SPAN_MARKUP = `<ui-table selection-mode="none"><table data-ui-part="table" aria-label="Spans"><thead>
<tr data-ui-part="header"><th scope="col" data-ui-part="column-group" colspan="2">Details</th><th scope="col" data-ui-part="column-group">Meta</th></tr>
<tr data-ui-part="header"><th scope="col" data-ui-part="column" data-ui-key="name">Name</th><th scope="col" data-ui-part="column" data-ui-key="size">Size</th><th scope="col" data-ui-part="column" data-ui-key="kind">Kind</th></tr>
</thead><tbody>
<tr data-ui-part="row" data-ui-key="alpha"><th scope="row" data-ui-part="cell">Alpha</th><td colspan="2" data-ui-part="cell">spanning</td></tr>
<tr data-ui-part="row" data-ui-key="beta"><th scope="row" data-ui-part="cell">Beta</th><td data-ui-part="cell">2 KB</td><td data-ui-part="cell">Image</td></tr>
</tbody></table></ui-table>`;

test('TABLE-002 ArrowDown from a column lands on the spanning cell that covers it, and ArrowLeft returns to the first cell', async () => {
  await mount(SPAN_MARKUP);
  await focusSelector('#fixture th[data-ui-key="kind"]');
  await press('ArrowDown');
  expect(await activeText()).toBe('spanning');
  await press('ArrowLeft');
  expect(await activeText()).toBe('Alpha');
});

test('TABLE-002 a grouped header moves to its group above and back down to the first column it covers', async () => {
  await mount(SPAN_MARKUP);
  await focusSelector('#fixture th[data-ui-key="size"]');
  await press('ArrowUp');
  expect(await activeText()).toBe('Details');
  await press('ArrowUp');
  expect(await activeText()).toBe('Details');
  await press('ArrowDown');
  expect(await activeText()).toBe('Name');
});

const ACTION_MARKUP = `<ui-table><table data-ui-part="table" aria-label="Actions"><thead><tr data-ui-part="header">${header(COLUMNS)}</tr></thead><tbody>
<tr data-ui-part="row" data-ui-key="alpha" data-ui-action><th scope="row" data-ui-part="cell">Alpha</th><td data-ui-part="cell">1 KB</td><td data-ui-part="cell"><a data-ui-part="link" href="#alpha-doc">Open</a></td></tr>
<tr data-ui-part="row" data-ui-key="beta"><th scope="row" data-ui-part="cell">Beta</th><td data-ui-part="cell">2 KB</td><td data-ui-part="cell">Image</td></tr>
</tbody></table></ui-table>`;

test('TABLE-003 Enter on a row that declares an action dispatches it with the row key and its link href', async () => {
  await mount(ACTION_MARKUP);
  await recordActions();
  await focusCell('alpha', 0);
  await press('Enter');
  expect(await ev(() => window.__actions)).toEqual([{ key: 'alpha', reason: 'keyboard', href: '#alpha-doc' }]);
});

test('TABLE-003 a press on an embedded link keeps its own press and dispatches no row action', async () => {
  await mount(ACTION_MARKUP);
  await recordActions();
  await click(page().locator('#fixture tr[data-ui-key="alpha"] a'));
  expect(await ev(() => window.__actions)).toEqual([]);
});

test('TABLE-003 a pointer press on the row (not its link) dispatches the action with pointer reason', async () => {
  await mount(ACTION_MARKUP);
  await recordActions();
  await click(rowCell('alpha', 1));
  expect(await ev(() => window.__actions)).toEqual([{ key: 'alpha', reason: 'pointer', href: '#alpha-doc' }]);
});

test('TABLE-003 an absent disabledBehavior is selection: a disabled row stays focusable and refuses selection', async () => {
  await mount(tableMarkup({ attrs: 'selection-mode="single"' }), { disabledKeys: ['beta'] });
  await focusCell('alpha', 0);
  await press('ArrowDown');
  expect(await focusedCell()).toBe('beta:0');
  await press(' ');
  expect(await selectedKeys()).toEqual([]);
});

// Widths: a fraction, a percentage, and the source's default minimum of 75 pixels.
test('TABLE-006 a percentage column takes its share of the table and two fractions split the rest two to one', async () => {
  await mount(
    tableMarkup({
      columns: [
        { key: 'name', label: 'Name', width: '2fr' },
        { key: 'size', label: 'Size', width: '1fr' },
        { key: 'kind', label: 'Kind', width: '30%' },
      ],
    }),
  );
  // The owned widths share the container, not the table box (cell padding widens the rendered table). The
  // shares are checked on the widths the controller wrote, which add up to the container width.
  const widths = await ev(() => {
    const px = (k) => parseFloat(document.querySelector(`#fixture th[data-ui-key="${k}"]`).style.width);
    return { name: px('name'), size: px('size'), kind: px('kind') };
  });
  const sum = widths.name + widths.size + widths.kind;
  expect(sum).toBeGreaterThan(300);
  expect(Math.abs(widths.kind / sum - 0.3)).toBeLessThan(0.01);
  expect(Math.abs(widths.name / widths.size - 2)).toBeLessThan(0.05);
});

test('TABLE-006 with no declared minimum a keyboard shrink stops at the source default of 75 pixels', async () => {
  await mount(
    tableMarkup({
      columns: [
        { key: 'name', label: 'Name', resizable: true },
        { key: 'size', label: 'Size' },
        { key: 'kind', label: 'Kind' },
      ],
    }),
    { defaultColumnWidths: [['name', 100]] },
  );
  await ev(() => document.querySelector('#fixture th[data-ui-key="name"] [data-ui-part="column-resizer"]').focus());
  for (let i = 0; i < 4; i++) await press('ArrowLeft');
  expect(await widthPx('name')).toBe(75);
});

// Hierarchy: a branch row with one child, and a leaf. The name column is the tree column.
const TREE_MARKUP = `<ui-table selection-mode="multiple"><table data-ui-part="table" aria-label="Tree"><thead><tr data-ui-part="header"><th scope="col" data-ui-part="column" data-ui-key="name" data-ui-tree-column>Name</th><th scope="col" data-ui-part="column" data-ui-key="size">Size</th></tr></thead><tbody>
<tr data-ui-part="row" data-ui-key="folder" data-ui-has-children><th scope="row" data-ui-part="cell">Folder</th><td data-ui-part="cell">-</td></tr>
<tr data-ui-part="row" data-ui-key="a1" data-ui-parent="folder"><th scope="row" data-ui-part="cell">Child</th><td data-ui-part="cell">1 KB</td></tr>
<tr data-ui-part="row" data-ui-key="leaf"><th scope="row" data-ui-part="cell">Leaf</th><td data-ui-part="cell">2 KB</td></tr>
</tbody></table></ui-table>`;

test('TABLE-008 a collapsed branch hides its child, ArrowRight expands it, and the child reports level 2 and its position', async () => {
  await mount(TREE_MARKUP);
  await recordExpansion();
  expect(await rowHidden('a1')).toBe(true);
  expect(await rowIsAttr('folder', 'aria-expanded')).toBe('false');
  expect(await rowIsAttr('folder', 'aria-level')).toBe('1');
  await focusSelector('#fixture tr[data-ui-key="folder"] > th');
  await press('ArrowRight');
  expect(await ev(() => window.__expansion)).toEqual([{ key: 'folder', value: true }]);
  expect(await rowHidden('a1')).toBe(false);
  expect(await rowIsAttr('folder', 'aria-expanded')).toBe('true');
  expect(await rowIsAttr('a1', 'aria-level')).toBe('2');
  expect(await rowIsAttr('a1', 'aria-posinset')).toBe('1');
  expect(await rowIsAttr('a1', 'aria-setsize')).toBe('1');
});

test('TABLE-008 ArrowLeft on a child moves focus to its parent, and ArrowLeft on the expanded parent collapses it', async () => {
  await mount(TREE_MARKUP, { defaultExpandedKeys: ['folder'] });
  await focusCell('a1', 0);
  await press('ArrowLeft');
  expect(await focusedCell()).toBe('folder:0');
  await press('ArrowLeft');
  expect(await rowHidden('a1')).toBe(true);
  expect(await rowIsAttr('folder', 'aria-expanded')).toBe('false');
});

test('TABLE-008 a collapsed branch keeps its selected descendant selected, independent of expansion', async () => {
  await mount(TREE_MARKUP, { defaultExpandedKeys: ['folder'] });
  await click(rowCell('a1', 1));
  expect(await selectedKeys()).toEqual(['a1']);
  await focusCell('folder', 0);
  await press('ArrowLeft');
  expect(await rowHidden('a1')).toBe(true);
  expect(await selectedKeys()).toEqual(['a1']);
});

test('TABLE-008 a refused expansion request leaves the branch expanded and its child visible', async () => {
  await mount(TREE_MARKUP, { defaultExpandedKeys: ['folder'] });
  await ev(() => {
    const root = document.querySelector('#fixture ui-table');
    root.addEventListener('ui-expanded-request', (event) => event.preventDefault());
  });
  await focusCell('folder', 0);
  await press('ArrowLeft');
  expect(await rowIsAttr('folder', 'aria-expanded')).toBe('true');
  expect(await rowHidden('a1')).toBe(false);
});

// Load more: a load-more row after the body rows. Its sentinel reports when it scrolls into view.
function loadMarkup(direction = 'end') {
  return `<ui-table selection-mode="none"><table data-ui-part="table" aria-label="Loads"><thead><tr data-ui-part="header">${header(COLUMNS)}</tr></thead><tbody>${body(ROWS)}<tr data-ui-part="load-more" data-ui-direction="${direction}"><td colspan="3">Loading more</td></tr></tbody></table></ui-table>`;
}

test('TABLE-009 a visible sentinel requests one load, a report while loading is suppressed, and the load re-arms when it finishes', async () => {
  // The recorder is attached in the same step as the mount. The sentinel's first report arrives on the next frame,
  // and a listener added after it would miss the first load request.
  await suite.mount(loadMarkup(), async (fixture) => {
    await fixture.evaluate((host) => {
      window.__loads = [];
      host.querySelector('ui-table').addEventListener('ui-load-more', (event) => window.__loads.push(event.detail));
    });
  });
  await page().waitForFunction(() => window.__loads.length === 1);
  await ev(() => document.querySelector('#fixture ui-table').setAttribute('loading', ''));
  expect(await ev(() => document.querySelector('#fixture tr[data-ui-part="load-more"]').getAttribute('aria-busy'))).toBe('true');
  await ev(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(null)))));
  expect(await ev(() => window.__loads.length)).toBe(1);
  await ev(() => document.querySelector('#fixture ui-table').removeAttribute('loading'));
  await page().waitForFunction(() => window.__loads.length === 2);
  expect(await ev(() => window.__loads)).toEqual([
    { reason: 'sentinel', direction: 'end' },
    { reason: 'sentinel', direction: 'end' },
  ]);
});

test('TABLE-009 the load-more row is not a navigation target: ArrowDown from the last body row stays put', async () => {
  await mount(loadMarkup());
  await focusCell('gamma', 0);
  await press('ArrowDown');
  expect(await focusedCell()).toBe('gamma:0');
});

// ---------------------------------------------------------------------------
// TABLE-016: scenarios run twice on the same page (fresh markup each run) give identical results.
// ---------------------------------------------------------------------------
const SCENARIOS_016 = {
  sort: async () => {
    await mount(tableMarkup({ attrs: 'selection-mode="none"' }));
    await click(page().locator('#fixture th[data-ui-key="name"]').first());
    await click(page().locator('#fixture th[data-ui-key="name"]').first());
    return { aria: await headerAttr('name', 'aria-sort'), requests: (await sorts()).map((r) => r.value.direction) };
  },
  selection: async () => {
    await mount(tableMarkup({ attrs: 'selection-mode="multiple"' }));
    await click(rowCell('alpha', 1));
    await click(rowCell('gamma', 1));
    return { selected: await selectedKeys() };
  },
  resize: async () => {
    await mount(tableMarkup({ attrs: 'selection-mode="none"' }), { defaultColumnWidths: [['name', 100]] });
    await ev(() => document.querySelector('#fixture th[data-ui-key="name"] [data-ui-part="column-resizer"]').focus());
    await press('ArrowRight');
    return { width: await widthPx('name'), commits: (await log('ui-value-commit')).map((e) => e.detail.value) };
  },
  typeahead: async () => {
    await mount(tableMarkup({ attrs: 'selection-mode="none"' }));
    await focusCell('header', 0);
    await press('g');
    return { focus: await focusedCell() };
  },
};
const EXPECTED_016 = {
  sort: { aria: 'descending', requests: ['ascending', 'descending'] },
  selection: { selected: ['alpha', 'gamma'] },
  resize: { width: 110, commits: [110] },
  typeahead: { focus: 'gamma:0' },
};
for (const name of Object.keys(SCENARIOS_016)) {
  test('TABLE-016 ' + name + ' scenario gives the same result when run again on the same page', async () => {
    const first = await SCENARIOS_016[name]();
    const second = await SCENARIOS_016[name]();
    expect(second).toEqual(first);
    expect(first).toEqual(EXPECTED_016[name]);
  });
}

// ---------------------------------------------------------------------------
// Pass 2: the source's press rules for row actions (collection-model.ts interpretPress, from useSelectableItem.ts:265-364).
// ---------------------------------------------------------------------------
const ACTION_SELECTABLE = ACTION_MARKUP.replace('<ui-table>', '<ui-table selection-mode="multiple">');

test('TABLE-003 Space on a row with an action selects nothing and dispatches no action (only Enter performs it)', async () => {
  await mount(ACTION_MARKUP);
  await recordActions();
  await focusCell('alpha', 0);
  await press(' ');
  expect(await ev(() => window.__actions)).toEqual([]);
  expect(await rowAttr('alpha', 'aria-selected')).toBeNull();
});

test('TABLE-003 with nothing selected a press on an action row performs the action and does not select the row', async () => {
  await mount(ACTION_SELECTABLE);
  await recordActions();
  await click(rowCell('alpha', 1));
  expect(await ev(() => window.__actions)).toEqual([{ key: 'alpha', reason: 'pointer', href: '#alpha-doc' }]);
  expect(await selectedKeys()).toEqual([]);
});

test('TABLE-003 once a row is selected a press on an action row selects it instead of acting', async () => {
  await mount(ACTION_SELECTABLE);
  await recordActions();
  await click(rowCell('beta', 1));
  expect(await selectedKeys()).toEqual(['beta']);
  await click(rowCell('alpha', 1));
  expect(await ev(() => window.__actions)).toEqual([]);
  expect(await selectedKeys()).toEqual(['alpha', 'beta']);
});

// ---------------------------------------------------------------------------
// TABLE-010: drag and drop. Rows are drag sources and the table is one drop target, both through the shared dnd.ts module,
// as grid-list does. The controller never moves a row: an accepted drop is applied by the host, and a refused one changes nothing.
// Pointer drags are real mouse input in Chromium and WebKit, and a simulated native drag in Firefox (sim).
// ---------------------------------------------------------------------------
const DND_TABLE = `<ui-table selection-mode="none"><table data-ui-part="table" aria-label="Files"><thead><tr data-ui-part="header">${header(COLUMNS)}</tr></thead><tbody>${body(ROWS)}</tbody></table></ui-table>`;
const DND_OPTIONS = "({ dragAndDrop: { getItems: (keys) => [...keys].map((k) => ({ 'text/plain': k })), routes: ['reorder'] } })";

/**
 * The host applies accepted drops: a reorder moves the dragged row before or after the target. `window.__refuse` makes the
 * host cancel. Every request is recorded with its target and route, so a test can see what reached the host.
 */
async function installDnd() {
  await ev(() => {
    const root = document.querySelector('#fixture ui-table');
    window.__drops = [];
    window.__starts = [];
    window.__refuse = false;
    root.addEventListener('ui-drag-start', (e) => window.__starts.push(e.detail.key));
    root.addEventListener('ui-drop', (e) => {
      const t = e.detail.target;
      if (t.type !== 'item') return;
      window.__drops.push({ key: t.key, position: t.dropPosition, route: e.detail.route, keys: [...e.detail.keys] });
      if (window.__refuse) {
        e.preventDefault();
        return;
      }
      const dragged = root.querySelector(`tr[data-ui-key="${[...e.detail.keys][0]}"]`);
      const ref = root.querySelector(`tr[data-ui-key="${t.key}"]`);
      if (t.dropPosition === 'after') ref.after(dragged);
      else ref.before(dragged);
    });
    // Simulated native drag for Firefox (sim): the same events a browser fires, with a constructed DataTransfer.
    window.__kit = {
      fire(target, type, { dt, x, y } = {}) {
        const r = target.getBoundingClientRect();
        const event = new DragEvent(type, { bubbles: true, cancelable: true, composed: true, dataTransfer: dt, clientX: x ?? r.left + r.width / 2, clientY: y ?? r.top + r.height / 2 });
        target.dispatchEvent(event);
        return event.defaultPrevented;
      },
      point(el, pos) {
        const r = el.getBoundingClientRect();
        return { x: r.left + Math.min(r.width / 2, 40), y: pos === 'before' ? r.top + 2 : pos === 'after' ? r.bottom - 2 : r.top + r.height / 2 };
      },
      simDrag(source, target, pos) {
        const dt = new DataTransfer();
        dt.items.add('alpha', 'text/plain');
        this.fire(source, 'dragstart', { dt });
        const p = this.point(target, pos);
        this.fire(target, 'dragenter', { dt, ...p });
        this.fire(target, 'dragover', { dt, ...p });
        this.fire(target, 'drop', { dt, ...p });
        this.fire(source, 'dragend', { dt });
      },
    };
  });
}
const dropLog = () => ev(() => window.__drops);
const rowOrder = () => ev(() => [...document.querySelectorAll('#fixture tr[data-ui-key]')].map((r) => r.getAttribute('data-ui-key')));

test('TABLE-010 a pointer drag of gamma onto the top of alpha reorders it through ui-drop, and the host applies the move', async () => {
  await mountWith(DND_TABLE, DND_OPTIONS);
  await installDnd();
  if (test.info().project.name === 'firefox') {
    await ev(() => window.__kit.simDrag(document.querySelector('#fixture tr[data-ui-key="gamma"]'), document.querySelector('#fixture tr[data-ui-key="alpha"]'), 'before'));
  } else {
    const source = await page().locator('#fixture tr[data-ui-key="gamma"]').boundingBox();
    const target = await page().locator('#fixture tr[data-ui-key="alpha"]').boundingBox();
    await page().mouse.move(source.x + 12, source.y + source.height / 2);
    await page().mouse.down();
    await page().mouse.move(source.x + 12, source.y + source.height / 2 - 4, { steps: 4 });
    await page().mouse.move(target.x + 10, target.y + 2, { steps: 8 });
    await page().mouse.move(target.x + 11, target.y + 2, { steps: 2 });
    await page().mouse.up();
  }
  expect(await dropLog()).toEqual([{ key: 'alpha', position: 'before', route: 'reorder', keys: ['gamma'] }]);
  expect(await rowOrder()).toEqual(['gamma', 'alpha', 'beta']);
});

test('TABLE-010 keyboard drag: Enter starts it, ArrowUp moves the target, Enter drops, and the host reorders', async () => {
  await mountWith(DND_TABLE, DND_OPTIONS);
  await installDnd();
  await focusCell('gamma', 0);
  await press('Enter');
  // The session starts on the row after the focused one. Each ArrowUp moves to the previous valid target (between rows only).
  await press('ArrowUp');
  await press('ArrowUp');
  await press('Enter');
  expect(await ev(() => window.__starts)).toEqual(['gamma']);
  expect(await dropLog()).toEqual([{ key: 'alpha', position: 'after', route: 'reorder', keys: ['gamma'] }]);
  expect(await rowOrder()).toEqual(['alpha', 'gamma', 'beta']);
});

test('TABLE-010 a refused drop reaches the host but changes no DOM: the rows keep their order', async () => {
  await mountWith(DND_TABLE, DND_OPTIONS);
  await installDnd();
  await ev(() => {
    window.__refuse = true;
  });
  await focusCell('gamma', 0);
  await press('Enter');
  await press('ArrowUp');
  await press('ArrowUp');
  await press('Enter');
  expect(await dropLog()).toEqual([{ key: 'alpha', position: 'after', route: 'reorder', keys: ['gamma'] }]);
  expect(await rowOrder()).toEqual(['alpha', 'beta', 'gamma']);
});

test('TABLE-010 a stale target is never delivered: a row removed during the drag is not the drop target', async () => {
  await mountWith(DND_TABLE, DND_OPTIONS);
  await installDnd();
  await focusCell('gamma', 0);
  await press('Enter');
  await press('ArrowUp');
  await press('ArrowUp');
  // The target is alpha, after it. The host removes alpha before the drop lands.
  await ev(() => document.querySelector('#fixture tr[data-ui-key="alpha"]').remove());
  await press('Enter');
  expect((await dropLog()).some((drop) => drop.key === 'alpha')).toBe(false);
  expect(await rowOrder()).toEqual(['beta', 'gamma']);
});

test('TABLE-010 Escape cancels a keyboard drag: no ui-drop reaches the host and the rows do not move', async () => {
  await mountWith(DND_TABLE, DND_OPTIONS);
  await installDnd();
  await focusCell('gamma', 0);
  await press('Enter');
  await press('ArrowUp');
  await press('Escape');
  expect(await ev(() => window.__starts)).toEqual(['gamma']);
  expect(await dropLog()).toEqual([]);
  expect(await rowOrder()).toEqual(['alpha', 'beta', 'gamma']);
});

test('TABLE-010 a row with an action starts a keyboard drag only with Alt+Enter; plain Enter performs the action', async () => {
  await mountWith(ACTION_MARKUP, DND_OPTIONS);
  await installDnd();
  await recordActions();
  await focusCell('alpha', 0);
  await press('Enter');
  expect(await ev(() => window.__actions)).toEqual([{ key: 'alpha', reason: 'keyboard', href: '#alpha-doc' }]);
  expect(await ev(() => window.__starts)).toEqual([]);
  await press('Alt+Enter');
  expect(await ev(() => window.__starts)).toEqual(['alpha']);
  expect(await ev(() => window.__actions)).toHaveLength(1);
  await press('Escape');
  expect(await dropLog()).toEqual([]);
});
