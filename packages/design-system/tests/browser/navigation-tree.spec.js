// NavigationTree, proved in real browsers against the contract
// (docs/implementation/contracts/navigation-tree.md).
//
// Evidence labels used in comments:
//   real   trusted Playwright input (keyboard, pointer through the shared pointerPress helper, D-073) on the real element.
//   unit   the behaviour module attached directly in the page (attachNavigationTree).
//
// Every case title starts with its requirement ID (NAVIGATION-TREE-001 to 013), then a space. A case that proves a
// finite variant carries the variant in its title.
import { expect, test } from '@playwright/test';
import { componentFile } from './support/component-file.js';
import { expectReleased } from './support/diagnostics.js';
import { pointerPress } from './support/input.js';

const suite = componentFile(test, {
    entry: '/build/elements/navigation-tree.js',
    tags: ['ui-navigation-tree'],
    controlledClock: true,
    styleOwnership: [
        { selector: 'ui-navigation-tree, [data-ui-root]', properties: ['display', 'overflow-y', 'height', 'max-height'] },
    ],
    verifyReleased: expectReleased,
});

// ---------------------------------------------------------------------------
// Page-side kit, installed once per file attempt.
// ---------------------------------------------------------------------------
async function installKit() {
    if (window.__navKit) return;
    await import('/build/elements/navigation-tree.js');
    const behaviour = await import('/build/behaviours/navigation-tree.js');
    const log = [];
    const summarise = (detail) => {
        const out = {};
        for (const [name, value] of Object.entries(detail ?? {})) {
            if (name === 'originalEvent') continue;
            out[name] = value;
        }
        return out;
    };
    for (const name of ['ui-expanded-request', 'ui-expanded-change', 'ui-navigate-request']) {
        document.addEventListener(name, (event) => log.push({ type: name, detail: summarise(event.detail) }), true);
    }
    window.__navKit = {
        log,
        box: () => document.querySelector('#fixture ui-navigation-tree'),
        behaviour,
    };
}

/**
 * Mount `html` in the fixture. `options` is assigned to the first navigation tree before it connects, `code` runs with
 * (tree, host) before connection. The event log is cleared for every case.
 */
async function mount(html, { options, code } = {}) {
    await suite.page.evaluate(installKit);
    await suite.mount(html, async (fixture) => {
        await fixture.evaluate(async (host, config) => {
            window.__navKit.log.length = 0;
            const first = host.querySelector('ui-navigation-tree');
            if (first && config.options) first.options = config.options;
            if (config.code) await new Function('tree', 'host', `return (async () => { ${config.code} })();`)(first, host);
        }, { options: options ?? null, code: code ?? null });
    });
}

const page = () => suite.page;
const ev = (fn, arg) => page().evaluate(fn, arg);
const log = (type) => ev((t) => window.__navKit.log.filter((entry) => !t || entry.type === t).map((entry) => entry.detail), type);
const expansionRequests = () => ev(() => window.__navKit.log.filter((entry) => entry.type === 'ui-expanded-request').map((entry) => entry.detail));
const linkOf = (key) => page().locator(`#fixture [data-ui-key="${key}"] [data-ui-part="link"]`).first();
const toggleOf = (key) => page().locator(`#fixture [data-ui-key="${key}"] [data-ui-part="toggle"]`).first();
const rowOf = (key) => page().locator(`#fixture [data-ui-key="${key}"]`).first();
const attr = (key, name) => ev(([k, n]) => document.querySelector(`#fixture [data-ui-key="${k}"]`)?.getAttribute(n) ?? null, [key, name]);
const linkAttr = (key, name) => ev(([k, n]) => document.querySelector(`#fixture [data-ui-key="${k}"] [data-ui-part="link"]`)?.getAttribute(n) ?? null, [key, name]);
const currentKeys = () => ev(() => [...document.querySelectorAll('#fixture [data-ui-part="link"][aria-current="page"]')].map((el) => el.closest('[data-ui-key]').getAttribute('data-ui-key')));
const ancestorKeys = () => ev(() => [...document.querySelectorAll('#fixture [data-ui-current-ancestor="true"]')].map((el) => el.getAttribute('data-ui-key')));
const renderedKeys = () => ev(() => [...document.querySelectorAll('#fixture [data-ui-part="item"]')].filter((el) => el.getClientRects().length > 0).map((el) => el.getAttribute('data-ui-key')));
const expandedKeys = () => ev(() => window.__navKit.box().expandedKeys);
const activeKey = () => ev(() => {
    const focused = document.activeElement;
    if (!focused) return null;
    if (focused.matches?.('[data-ui-part="item"]')) return focused.getAttribute('data-ui-key');
    return focused.closest?.('[data-ui-key]')?.getAttribute('data-ui-key') ?? focused.localName;
});
const setRoute = (route) => ev((r) => {
    const el = document.querySelector('#fixture ui-navigation-tree');
    if (r === null) el.removeAttribute('selected-route');
    else el.setAttribute('selected-route', r);
}, route);
const isApple = () => ev(() => /mac|iphone|ipad|ipod/i.test(navigator.userAgentData?.platform ?? navigator.platform ?? ''));
const press = (key) => page().keyboard.press(key);
/** Let queued microtasks (mutation observers and the owners they feed) run. The controlled clock stops timers, so no timer is awaited. */
const flush = () => ev(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
const focusLink = (key) => ev((k) => document.querySelector(`#fixture [data-ui-key="${k}"] [data-ui-part="link"]`).focus(), key);
const focusRow = (key) => ev((k) => document.querySelector(`#fixture [data-ui-key="${k}"]`).focus(), key);
/** Keep a click from leaving the harness page: the native action of an anchor runs after dispatch, so a bubble listener on window can cancel it. */
const keepPage = () => ev(() => {
    if (window.__keepPage) return;
    window.__keepPage = (event) => event.preventDefault();
    window.addEventListener('click', window.__keepPage);
});

// ---------------------------------------------------------------------------
// Fixtures. Rows: intro (link); guides (branch, no link, toggle); setup (link); api (branch with a link and a toggle);
// reference (link, under api); about (link).
// ---------------------------------------------------------------------------
const TOGGLE_BUTTON = '<button type="button" data-ui-part="toggle">+</button>';
const NAV = (o = {}) => `
  <div data-ui-part="item" data-ui-key="intro"${o.intro ?? ''}><a data-ui-part="link" href="/intro">Introduction</a></div>
  <div data-ui-part="item" data-ui-key="guides">Guides ${TOGGLE_BUTTON}</div>
  <div data-ui-part="group" data-ui-owner="guides">
    <div data-ui-part="item" data-ui-key="setup"><a data-ui-part="link" href="/setup">Setup</a></div>
    <div data-ui-part="item" data-ui-key="api"><a data-ui-part="link" href="/api">API</a> ${TOGGLE_BUTTON}</div>
    <div data-ui-part="group" data-ui-owner="api">
      <div data-ui-part="item" data-ui-key="reference"><a data-ui-part="link" href="/api/reference">Reference</a></div>
    </div>
  </div>
  <div data-ui-part="item" data-ui-key="about"><a data-ui-part="link" href="/about">About</a></div>`;
const nav = (attrs = '', o = {}) => `<ui-navigation-tree aria-label="Documentation" ${attrs}>${NAV(o)}</ui-navigation-tree>`;

// ---------------------------------------------------------------------------
// NAVIGATION-TREE-001 Current and ancestor markers
// ---------------------------------------------------------------------------
test('NAVIGATION-TREE-001 (a) an exact route marks its one link current with aria-current and the current token', async () => {
    await mount(nav(''), { options: { selectedRoute: '/intro' } });
    expect(await currentKeys()).toEqual(['intro']);
    expect(await linkAttr('intro', 'aria-current')).toBe('page');
    expect(await ev(() => document.querySelector('#fixture [data-ui-key="intro"] [data-ui-part="link"]').getAttribute('data-ui-state'))).toBe('current');
    expect(await ancestorKeys()).toEqual([]);
});

// The routes that match nothing: null, the empty string (an empty href is no route) and a route no row has.
for (const [label, route] of [
    ['null', null],
    ['the empty string', ''],
    ['a missing route', '/missing'],
]) {
    test(`NAVIGATION-TREE-001 (b) ${label} marks no row current and no ancestor`, async () => {
        await mount(nav(''), { options: { selectedRoute: route } });
        expect(await currentKeys()).toEqual([]);
        expect(await ancestorKeys()).toEqual([]);
    });
}

test('NAVIGATION-TREE-001 (c) duplicate routes mark every match current, and ancestors of the first match only', async () => {
    const html = `<ui-navigation-tree aria-label="Dupes">
      <div data-ui-part="item" data-ui-key="one"><a data-ui-part="link" href="/same">One</a></div>
      <div data-ui-part="item" data-ui-key="branch">Branch ${TOGGLE_BUTTON}</div>
      <div data-ui-part="group" data-ui-owner="branch">
        <div data-ui-part="item" data-ui-key="two"><a data-ui-part="link" href="/same">Two</a></div>
      </div>
    </ui-navigation-tree>`;
    await mount(html, { options: { selectedRoute: '/same', defaultExpandedKeys: ['branch'] } });
    expect(await currentKeys()).toEqual(['one', 'two']);
    // The first match is `one`, a top-level row, so it has no ancestors. The second match is inside `branch` and does not mark it.
    expect(await ancestorKeys()).toEqual([]);
});

test('NAVIGATION-TREE-001 (d) a row with an empty href or no link is never current', async () => {
    const html = `<ui-navigation-tree aria-label="Empty">
      <div data-ui-part="item" data-ui-key="blank"><a data-ui-part="link" href="">Blank</a></div>
      <div data-ui-part="item" data-ui-key="bare">Bare text</div>
    </ui-navigation-tree>`;
    await mount(html, { options: { selectedRoute: '' } });
    expect(await currentKeys()).toEqual([]);
    expect(await ancestorKeys()).toEqual([]);
});

test('NAVIGATION-TREE-001 (e) every ancestor of a deep current row is marked, and an unrelated expanded sibling is not', async () => {
    await mount(nav(''), { options: { selectedRoute: '/api/reference', defaultExpandedKeys: ['guides', 'api'] } });
    expect(await currentKeys()).toEqual(['reference']);
    expect(await ancestorKeys()).toEqual(['guides', 'api']);
    expect(await attr('setup', 'data-ui-current-ancestor')).toBeNull();
});

// ---------------------------------------------------------------------------
// NAVIGATION-TREE-002 Route changes do not move focus
// ---------------------------------------------------------------------------
test('NAVIGATION-TREE-002 (a) a route change while focus is on an outside button leaves focus there', async () => {
    await mount(`<button type="button" id="outside">Outside</button>${nav('')}`, { options: { selectedRoute: '/intro' } });
    await page().locator('#outside').focus();
    await setRoute('/setup');
    await suite.advance(50);
    expect(await ev(() => document.activeElement?.id ?? null)).toBe('outside');
    expect(await currentKeys()).toEqual(['setup']);
});

test('NAVIGATION-TREE-002 (b) three route changes in a row never move focus from an outside button', async () => {
    await mount(`<button type="button" id="outside">Outside</button>${nav('')}`);
    await page().locator('#outside').focus();
    for (const route of ['/intro', '/about', '/setup']) {
        await setRoute(route);
        expect(await ev(() => document.activeElement?.id ?? null)).toBe('outside');
    }
    expect(await currentKeys()).toEqual(['setup']);
});

// ---------------------------------------------------------------------------
// NAVIGATION-TREE-003 A current row in a collapsed branch keeps its identity; the reveal policy is explicit
// ---------------------------------------------------------------------------
test('NAVIGATION-TREE-003 (a) a current row inside a collapsed branch keeps its current link and marks its ancestors, without expanding', async () => {
    await mount(nav(''), { options: { selectedRoute: '/api/reference' } });
    expect(await currentKeys()).toEqual(['reference']);
    expect(await expandedKeys()).toEqual([]);
    expect(await renderedKeys()).not.toContain('reference');
    expect(await ancestorKeys()).toEqual(['guides', 'api']);
});

test('NAVIGATION-TREE-003 (b) expanding the branch reveals the current row, which keeps its current token', async () => {
    await mount(nav(''), { options: { selectedRoute: '/api/reference' } });
    await pointerPress(page(), toggleOf('guides'));
    await pointerPress(page(), toggleOf('api'));
    expect(await renderedKeys()).toContain('reference');
    expect(await currentKeys()).toEqual(['reference']);
});

// ---------------------------------------------------------------------------
// NAVIGATION-TREE-004 Expansion is independent of the route
// ---------------------------------------------------------------------------
test('NAVIGATION-TREE-004 (a) a controlled expansion is unchanged by a route change', async () => {
    await mount(nav(''), { options: { selectedRoute: '/intro', expandedKeys: ['guides'] } });
    await setRoute('/api/reference');
    expect(await expandedKeys()).toEqual(['guides']);
    expect(await attr('guides', 'aria-expanded')).toBe('true');
});

test('NAVIGATION-TREE-004 (b) a refused expansion request changes neither the expansion nor the route', async () => {
    await mount(nav(''), { options: { selectedRoute: '/intro' } });
    await ev(() => document.querySelector('#fixture ui-navigation-tree').addEventListener('ui-expanded-request', (event) => event.preventDefault()));
    await pointerPress(page(), toggleOf('guides'));
    expect(await expansionRequests()).toHaveLength(1);
    expect(await attr('guides', 'aria-expanded')).toBe('false');
    expect(await currentKeys()).toEqual(['intro']);
});

test('NAVIGATION-TREE-004 (c) default expansion applies at attach and does not follow the route', async () => {
    await mount(nav(''), { options: { defaultExpandedKeys: ['guides'], selectedRoute: '/about' } });
    expect(await attr('guides', 'aria-expanded')).toBe('true');
    expect(await currentKeys()).toEqual(['about']);
    expect(await ancestorKeys()).toEqual([]);
});

test('NAVIGATION-TREE-004 (d) an uncontrolled toggle commits without changing the route', async () => {
    await mount(nav(''), { options: { selectedRoute: '/intro' } });
    await pointerPress(page(), toggleOf('guides'));
    expect(await attr('guides', 'aria-expanded')).toBe('true');
    expect(await expandedKeys()).toEqual(['guides']);
    expect(await currentKeys()).toEqual(['intro']);
});

// ---------------------------------------------------------------------------
// NAVIGATION-TREE-005 Link activation keeps native target and modifier semantics
// ---------------------------------------------------------------------------
test('NAVIGATION-TREE-005 (a) a plain press raises one cancelable ui-navigate-request, and a cancel stops the native navigation', async () => {
    await mount(nav(''), { options: {} });
    await ev(() => document.querySelector('#fixture ui-navigation-tree').addEventListener('ui-navigate-request', (event) => event.preventDefault()));
    await keepPage();
    await pointerPress(page(), linkOf('intro'));
    const requests = await log('ui-navigate-request');
    expect(requests).toEqual([{ href: '/intro', target: null, reason: 'press' }]);
    expect(await ev(() => location.pathname)).not.toBe('/intro');
});

for (const modifier of ['Control', 'Meta', 'Shift', 'Alt']) {
    test(`NAVIGATION-TREE-005 (b) a ${modifier} press raises no navigation request`, async () => {
        await mount(nav(''), { options: {} });
        await keepPage();
        const name = modifier === 'Meta' || modifier === 'Control' ? ((await isApple()) ? 'Meta' : 'Control') : modifier;
        await page().keyboard.down(name);
        try {
            await pointerPress(page(), linkOf('intro'));
        } finally {
            await page().keyboard.up(name);
        }
        expect(await log('ui-navigate-request')).toEqual([]);
    });
}

test('NAVIGATION-TREE-005 (c) a link with target _blank raises no navigation request', async () => {
    await mount(nav('').replace('href="/intro"', 'href="/intro" target="_blank"'), { options: {} });
    await keepPage();
    await pointerPress(page(), linkOf('intro'));
    expect(await log('ui-navigate-request')).toEqual([]);
});

test('NAVIGATION-TREE-005 (d) a link with a download attribute raises no navigation request', async () => {
    await mount(nav('').replace('href="/intro"', 'href="/intro" download'), { options: {} });
    await keepPage();
    await pointerPress(page(), linkOf('intro'));
    expect(await log('ui-navigate-request')).toEqual([]);
});

test('NAVIGATION-TREE-005 (e) an empty href navigates natively and raises no request', async () => {
    await mount(nav('').replace('href="/intro"', 'href=""'), { options: {} });
    await keepPage();
    await pointerPress(page(), linkOf('intro'));
    expect(await log('ui-navigate-request')).toEqual([]);
});

// ---------------------------------------------------------------------------
// NAVIGATION-TREE-006 Tab-oriented child navigation, branch keys, RTL and collapse focus recovery
// ---------------------------------------------------------------------------
test('NAVIGATION-TREE-006 (a) Tab from outside enters the first row link', async () => {
    await mount(`<button type="button" id="before">Before</button>${nav('')}`, { options: {} });
    await page().locator('#before').focus();
    await press('Tab');
    if (test.info().project.name === 'webkit') {
        // Engine fact, measured in WebKit: by default on macOS, Tab does not stop on an anchor with an href (Full Keyboard Access
        // off). The rows are not tab stops (tab index -1), so the page body takes focus. The link is still reached by focus and by
        // arrow keys; the other two engines cover the Tab stop itself.
        expect(await activeKey()).toBe('body');
        return;
    }
    expect(await activeKey()).toBe('intro');
});

test('NAVIGATION-TREE-006 (b) Left and Right inside a leaf link leave the focus on the link', async () => {
    await mount(nav(''), { options: {} });
    await focusLink('intro');
    await press('ArrowRight');
    expect(await activeKey()).toBe('intro');
    await press('ArrowLeft');
    expect(await activeKey()).toBe('intro');
});

test('NAVIGATION-TREE-006 (c) Left in a child link moves focus to its parent row when the child is a leaf', async () => {
    await mount(nav(''), { options: { defaultExpandedKeys: ['guides'] } });
    await focusLink('setup');
    await press('ArrowLeft');
    expect(await activeKey()).toBe('guides');
});

test('NAVIGATION-TREE-006 (d) right-to-left text swaps the expand and collapse keys on a row', async () => {
    await mount(nav('dir="rtl"'), { options: {} });
    await focusRow('guides');
    await press('ArrowLeft');
    expect(await expansionRequests()).toEqual([{ key: 'guides', value: ['guides'], reason: 'keyboard' }]);
    await press('ArrowRight');
    expect(await expansionRequests()).toEqual([
        { key: 'guides', value: ['guides'], reason: 'keyboard' },
        { key: 'guides', value: [], reason: 'keyboard' },
    ]);
});

// A branch with no link of its own. Its children are in the group that its row owns.
const LINKLESS = (rowContent) => `<ui-navigation-tree aria-label="Lazy">
  <div data-ui-part="item" data-ui-key="docs">${rowContent}</div>
  <div data-ui-part="group" data-ui-owner="docs">
    <div data-ui-part="item" data-ui-key="readme">Readme</div>
  </div>
</ui-navigation-tree>`;

// NavigationTree.tsx 444: a link without an href inside a branch toggles the branch when pressed.
test('NAVIGATION-TREE-006 (e) a press on a link-less link inside a branch toggles the branch once', async () => {
    await mount(LINKLESS('<span data-ui-part="link">Docs</span>'), { options: {} });
    await pointerPress(page(), page().locator('#fixture [data-ui-key="docs"] [data-ui-part="link"]').first());
    // This row has no toggle part, so the controller expands it with the tree's arrow key and the reason is keyboard. The gap is
    // recorded in the contract (section 8): a tree toggleKey(reason) would report pointer.
    expect(await expansionRequests()).toEqual([{ key: 'docs', value: ['docs'], reason: 'keyboard' }]);
    expect(await attr('docs', 'aria-expanded')).toBe('true');
});

// NavigationTree.tsx 164: a press on the body of a branch row without a link toggles it (the source's onAction when none is set).
test('NAVIGATION-TREE-006 (f) a press on the body of a link-less branch row toggles it once', async () => {
    await mount(LINKLESS('Docs'), { options: {} });
    await pointerPress(page(), rowOf('docs'));
    expect(await expansionRequests()).toEqual([{ key: 'docs', value: ['docs'], reason: 'pointer' }]);
    expect(await attr('docs', 'aria-expanded')).toBe('true');
});

test('NAVIGATION-TREE-006 (g) Enter on the focused link-less branch row toggles it once', async () => {
    await mount(LINKLESS('Docs'), { options: {} });
    await focusRow('docs');
    await press('Enter');
    expect(await expansionRequests()).toEqual([{ key: 'docs', value: ['docs'], reason: 'keyboard' }]);
    expect(await attr('docs', 'aria-expanded')).toBe('true');
});

// ---------------------------------------------------------------------------
// NAVIGATION-TREE-007 Dynamic rows keep their key and route identity
// ---------------------------------------------------------------------------
test('NAVIGATION-TREE-007 (a) removing the branch of the current row leaves no current marker and no error', async () => {
    await mount(nav(''), { options: { selectedRoute: '/api/reference', defaultExpandedKeys: ['guides', 'api'] } });
    await ev(() => {
        const group = document.querySelector('#fixture [data-ui-owner="guides"]');
        window.__savedGroup = group;
        group.remove();
    });
    await flush();
    expect(await currentKeys()).toEqual([]);
    expect(await ev(() => document.querySelectorAll('#fixture [data-ui-key="reference"]').length)).toBe(0);
    // The route is still the host's value, so putting the branch back marks the same row again.
    await ev(() => document.querySelector('#fixture [data-ui-key="guides"]').after(window.__savedGroup));
    await flush();
    expect(await currentKeys()).toEqual(['reference']);
    expect(await ancestorKeys()).toEqual(['guides', 'api']);
});

test('NAVIGATION-TREE-007 (b) reordering rows keeps the current marker on the same row', async () => {
    await mount(nav(''), { options: { selectedRoute: '/about' } });
    await ev(() => {
        const about = document.querySelector('#fixture [data-ui-key="about"]');
        about.parentElement.insertBefore(about, document.querySelector('#fixture [data-ui-key="intro"]'));
    });
    await flush();
    expect(await currentKeys()).toEqual(['about']);
    expect(await ev(() => [...document.querySelectorAll('#fixture [data-ui-part="item"]')].slice(0, 2).map((el) => el.getAttribute('data-ui-key')))).toEqual(['about', 'intro']);
});

test('NAVIGATION-TREE-007 (c) inserting a new row keeps the keys and markers of the rows already there', async () => {
    await mount(nav(''), { options: { selectedRoute: '/setup' } });
    await ev(() => {
        const row = document.createElement('div');
        row.setAttribute('data-ui-part', 'item');
        row.setAttribute('data-ui-key', 'fresh');
        row.innerHTML = '<a data-ui-part="link" href="/fresh">Fresh</a>';
        document.querySelector('#fixture [data-ui-key="about"]').after(row);
    });
    await flush();
    expect(await currentKeys()).toEqual(['setup']);
    expect(await attr('intro', 'data-ui-key')).toBe('intro');
});

// ---------------------------------------------------------------------------
// NAVIGATION-TREE-008 Reveal scrolls only the tree's own container, and respects a user's scroll position
// ---------------------------------------------------------------------------
const LONG = (count) => Array.from({ length: count }, (_, i) => `<div data-ui-part="item" data-ui-key="filler-${i}"><a data-ui-part="link" href="/filler-${i}">Filler ${i}</a></div>`).join('');
const SCROLLER = (count, route) => `<ui-navigation-tree aria-label="Long" selected-route="${route}">${NAV({})}${LONG(count)}</ui-navigation-tree>`;

test('NAVIGATION-TREE-008 (a) a route change to an off-screen row scrolls only the tree container', async () => {
    await mount(SCROLLER(40, '/intro'), {
        code: `tree.style.display = 'block'; tree.style.height = '120px'; tree.style.overflowY = 'auto';`,
    });
    await setRoute('/filler-39');
    await suite.advance(50);
    expect(await ev(() => document.querySelector('#fixture ui-navigation-tree').scrollTop)).toBeGreaterThan(0);
    expect(await ev(() => window.scrollY)).toBe(0);
});

test('NAVIGATION-TREE-008 (b) an unrelated update after a user scroll does not scroll the tree back', async () => {
    await mount(SCROLLER(40, '/filler-39'), {
        code: `tree.style.display = 'block'; tree.style.height = '120px'; tree.style.overflowY = 'auto';`,
    });
    await suite.advance(50);
    await ev(() => { document.querySelector('#fixture ui-navigation-tree').scrollTop = 0; });
    // An unrelated update: the same route, sent again as a complete options snapshot.
    await ev(() => { document.querySelector('#fixture ui-navigation-tree').options = { selectedRoute: '/filler-39' }; });
    await suite.advance(50);
    expect(await ev(() => document.querySelector('#fixture ui-navigation-tree').scrollTop)).toBe(0);
});

test('NAVIGATION-TREE-008 (c) a current row in a tree without its own scroll container does not scroll anything', async () => {
    await mount(nav(''), { options: { selectedRoute: '/about' } });
    expect(await ev(() => document.querySelector('#fixture ui-navigation-tree').scrollTop)).toBe(0);
    expect(await ev(() => window.scrollY)).toBe(0);
});

// ---------------------------------------------------------------------------
// NAVIGATION-TREE-009 Selection and drag are not inherited onto the narrower public element
// ---------------------------------------------------------------------------
test('NAVIGATION-TREE-009 (a) rows report no selection state', async () => {
    await mount(nav(''), { options: { selectedRoute: '/intro' } });
    expect(await ev(() => [...document.querySelectorAll('#fixture [data-ui-part="item"]')].filter((el) => el.hasAttribute('aria-selected')).length)).toBe(0);
});

test('NAVIGATION-TREE-009 (b) rows are not draggable and raise no drag events', async () => {
    await mount(nav(''), { options: {} });
    expect(await ev(() => [...document.querySelectorAll('#fixture [data-ui-part="item"]')].filter((el) => el.hasAttribute('draggable')).length)).toBe(0);
    await pointerPress(page(), rowOf('about'));
    expect(await ev(() => window.__navKit.log.filter((entry) => entry.type.startsWith('ui-drag')).length)).toBe(0);
});

test('NAVIGATION-TREE-009 (c) a selection mode passed as an option is ignored', async () => {
    await mount(nav(''), { options: { selectedRoute: '/about', selectionMode: 'multiple', selectedKeys: ['about'] } });
    expect(await ev(() => document.querySelectorAll('#fixture [aria-selected="true"]').length)).toBe(0);
    expect(await ev(() => window.__navKit.box().expandedKeys)).toEqual([]);
});

// ---------------------------------------------------------------------------
// NAVIGATION-TREE-010 Attachment: property before connection, late rows, complete replacement, synchronous reconciliation
// ---------------------------------------------------------------------------
test('NAVIGATION-TREE-010 (a) an options property set before connection applies on connect', async () => {
    await mount(nav(''), { options: { selectedRoute: '/setup' } });
    expect(await currentKeys()).toEqual(['setup']);
});

test('NAVIGATION-TREE-010 (b) a row added after attachment is marked when its route matches', async () => {
    await mount(nav(''), { options: { selectedRoute: '/late' } });
    await ev(() => {
        const row = document.createElement('div');
        row.setAttribute('data-ui-part', 'item');
        row.setAttribute('data-ui-key', 'late');
        row.innerHTML = '<a data-ui-part="link" href="/late">Late</a>';
        document.querySelector('#fixture [data-ui-key="about"]').after(row);
    });
    await flush();
    expect(await currentKeys()).toEqual(['late']);
});

test('NAVIGATION-TREE-010 (c) a complete options replacement without a route clears the current row', async () => {
    await mount(nav(''), { options: { selectedRoute: '/about' } });
    await ev(() => { document.querySelector('#fixture ui-navigation-tree').options = {}; });
    expect(await currentKeys()).toEqual([]);
    expect(await linkAttr('about', 'aria-current')).toBeNull();
});

test('NAVIGATION-TREE-010 (d) a route attribute change is reconciled synchronously, before any task runs', async () => {
    await mount(nav(''), { options: {} });
    const seen = await ev(() => {
        document.querySelector('#fixture ui-navigation-tree').setAttribute('selected-route', '/intro');
        return document.querySelector('#fixture [data-ui-key="intro"] [data-ui-part="link"]').getAttribute('aria-current');
    });
    expect(seen).toBe('page');
});

// ---------------------------------------------------------------------------
// NAVIGATION-TREE-011 Replacement, disconnect and reconnect, duplicate attachment and an obsolete handle
// ---------------------------------------------------------------------------
test('NAVIGATION-TREE-011 (a) replacing the fixture leaves no listener or marker from the removed tree', async () => {
    await mount(nav(''), { options: { selectedRoute: '/intro' } });
    await mount(nav(''), { options: {} });
    expect(await currentKeys()).toEqual([]);
    expect(await ancestorKeys()).toEqual([]);
    await pointerPress(page(), toggleOf('guides'));
    expect(await expansionRequests()).toHaveLength(1);
});

test('NAVIGATION-TREE-011 (b) disconnect and reconnect keep the route and the uncontrolled expansion', async () => {
    await mount(nav(''), { options: { selectedRoute: '/setup' } });
    await pointerPress(page(), toggleOf('guides'));
    await ev(() => {
        const el = document.querySelector('#fixture ui-navigation-tree');
        const holder = el.parentElement;
        const next = el.nextSibling;
        window.__navParked = { holder, next, el };
        el.remove();
    });
    await ev(() => { const p = window.__navParked; p.holder.insertBefore(p.el, p.next); });
    await flush();
    expect(await expandedKeys()).toEqual(['guides']);
    expect(await currentKeys()).toEqual(['setup']);
});

test('NAVIGATION-TREE-011 (c) attaching the controller twice to one root is refused', async () => {
    await mount(nav(''), { options: {} });
    const message = await ev(() => {
        try {
            window.__navKit.behaviour.attachNavigationTree(document.querySelector('#fixture ui-navigation-tree'));
            return null;
        } catch (error) {
            return String(error.message);
        }
    });
    expect(message).toMatch(/already attached/);
});

test('NAVIGATION-TREE-011 (d) an obsolete handle after destroy changes nothing', async () => {
    await mount(`<div id="direct">${NAV({})}</div>`, {});
    const after = await ev(() => {
        const root = document.querySelector('#direct');
        const handle = window.__navKit.behaviour.attachNavigationTree(root, { selectedRoute: '/intro' });
        handle.destroy();
        handle.update({ selectedRoute: '/about' });
        handle.refresh();
        return {
            current: root.querySelectorAll('[aria-current="page"]').length,
            focusMode: root.querySelector('[data-ui-key="intro"]').getAttribute('data-ui-focus-mode'),
        };
    });
    expect(after).toEqual({ current: 0, focusMode: null });
});

// ---------------------------------------------------------------------------
// NAVIGATION-TREE-012 Two instances stay isolated, and destroy restores only what the controller wrote
// ---------------------------------------------------------------------------
test('NAVIGATION-TREE-012 (a) two navigation trees hold independent routes', async () => {
    await mount(`${nav('').replace('aria-label="Documentation"', 'aria-label="One"')}${nav('').replace('aria-label="Documentation"', 'aria-label="Two"')}`, {
        code: `const [one, two] = host.querySelectorAll('ui-navigation-tree'); one.setAttribute('selected-route', '/intro'); two.setAttribute('selected-route', '/about');`,
    });
    expect(await ev(() => [...document.querySelectorAll('#fixture ui-navigation-tree')].map((el) => [...el.querySelectorAll('[aria-current="page"]')].map((a) => a.closest('[data-ui-key]').getAttribute('data-ui-key')))))
        .toEqual([['intro'], ['about']]);
});

// A nested navigation tree inside a row is its own instance: the outer tree neither owns its rows nor its keys. Source: the
// row's children are handled by the row (useGridListItem 299-311 re-dispatch from any focusable child), so the source lets the
// outer keys move between rows from a nested control. Keel's nested rule (boundaryOf / isInstanceRoot) stops that. This case
// records that difference and does not change the rule.
test('NAVIGATION-TREE-012 (b) a nested navigation tree inside a row keeps its own route, and the outer tree does not move past it', async () => {
    const html = `<ui-navigation-tree aria-label="Outer">
      <div data-ui-part="item" data-ui-key="intro"><a data-ui-part="link" href="/intro">Introduction</a>
        <ui-navigation-tree aria-label="Inner"><div data-ui-part="item" data-ui-key="inner-a"><a data-ui-part="link" href="/inner-a">Inner A</a></div></ui-navigation-tree>
      </div>
      <div data-ui-part="item" data-ui-key="guides">Guides ${TOGGLE_BUTTON}</div>
      <div data-ui-part="group" data-ui-owner="guides"><div data-ui-part="item" data-ui-key="setup"><a data-ui-part="link" href="/setup">Setup</a></div></div>
    </ui-navigation-tree>`;
    await mount(html, { options: { selectedRoute: '/intro' } });
    await ev(() => document.querySelector('#fixture ui-navigation-tree ui-navigation-tree').setAttribute('selected-route', '/inner-a'));
    await flush();
    expect(await ev(() => document.querySelector('#fixture [data-ui-key="inner-a"] [data-ui-part="link"]').getAttribute('aria-current'))).toBe('page');
    expect(await linkAttr('intro', 'aria-current')).toBe('page');
    // The outer tree does not count the nested rows as its own: only its `intro` row is in its structure.
    expect(await ev(() => window.__navKit.box().querySelectorAll(':scope > [data-ui-part="item"]').length)).toBe(2);
    // Keel difference: Down from the nested link is kept by the nested tree (one row, so it stays), and the outer tree does not
    // move focus to `guides`. The source would move to the next row here.
    await ev(() => document.querySelector('#fixture [data-ui-key="inner-a"] [data-ui-part="link"]').focus());
    await press('ArrowDown');
    expect(await activeKey()).toBe('inner-a');
});

test('NAVIGATION-TREE-012 (c) destroy removes only the attributes the controller wrote and keeps the host ones', async () => {
    await mount(`<div id="direct"><div data-ui-part="item" data-ui-key="intro" data-host="kept"><a data-ui-part="link" href="/intro">Intro</a></div></div>`, {});
    const result = await ev(() => {
        const root = document.querySelector('#direct');
        const handle = window.__navKit.behaviour.attachNavigationTree(root, { selectedRoute: '/intro' });
        const row = root.querySelector('[data-ui-key="intro"]');
        const link = row.querySelector('[data-ui-part="link"]');
        handle.destroy();
        return {
            ariaCurrent: link.getAttribute('aria-current'),
            focusMode: row.getAttribute('data-ui-focus-mode'),
            arrow: row.getAttribute('data-ui-arrow-navigation'),
            host: row.getAttribute('data-host'),
        };
    });
    expect(result).toEqual({ ariaCurrent: null, focusMode: null, arrow: null, host: 'kept' });
});

// ---------------------------------------------------------------------------
// NAVIGATION-TREE-013 Independent cases run again on the same page, and the shared baseline holds
// ---------------------------------------------------------------------------
// NAVIGATION-TREE-013: two independent sequences, run on one page in a fixed order and in the reverse order (DATE-PICKER-015).
const SEQUENCE_013 = {
    // A: a route is set on a fresh tree, and its markers are right.
    A: async () => {
        await mount(nav(''), { options: { selectedRoute: '/api/reference', defaultExpandedKeys: ['guides', 'api'] } });
        expect(await currentKeys()).toEqual(['reference']);
        expect(await ancestorKeys()).toEqual(['guides', 'api']);
    },
    // B: a plain tree with no route has no markers, and a pointer toggle still works.
    B: async () => {
        await mount(nav(''), { options: {} });
        expect(await currentKeys()).toEqual([]);
        expect(await ancestorKeys()).toEqual([]);
        expect(await ev(() => document.querySelectorAll('#fixture [aria-current]').length)).toBe(0);
        await pointerPress(page(), toggleOf('guides'));
        expect(await attr('guides', 'aria-expanded')).toBe('true');
    },
};
for (const [name, order] of [
    ['fixed order A, B, A, B', ['A', 'B', 'A', 'B']],
    ['reverse order B, A, B, A', ['B', 'A', 'B', 'A']],
]) {
    test(`NAVIGATION-TREE-013 (${name === 'fixed order A, B, A, B' ? 'a' : 'b'}) ${name} on one page leaves no state from one sequence in the next`, async () => {
        for (const step of order) {
            await SEQUENCE_013[step]();
        }
    });
}

test('NAVIGATION-TREE-013 (c) the same markup mounted twice gives the same markers', async () => {
    await mount(nav(''), { options: { selectedRoute: '/api/reference', defaultExpandedKeys: ['guides', 'api'] } });
    const first = [await currentKeys(), await ancestorKeys()];
    await mount(nav(''), { options: { selectedRoute: '/api/reference', defaultExpandedKeys: ['guides', 'api'] } });
    expect([await currentKeys(), await ancestorKeys()]).toEqual(first);
    expect(first).toEqual([['reference'], ['guides', 'api']]);
});
