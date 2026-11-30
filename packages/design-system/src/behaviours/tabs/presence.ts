/**
 * Machine P: the presence owner of one panel key (contract 8.2).
 *
 *   unmounted --ELEMENT--> hidden | active | entering
 *   hidden    --SELECT on-> active | entering
 *   active    --SELECT off-> exiting
 *   entering  --DONE-----> active     entering --SELECT off--> exiting
 *   exiting   --DONE-----> hidden     exiting  --SELECT on---> entering
 *   any       --ELEMENT null--> unmounted        any --STOP--> stopped
 *
 * `entering` and `exiting` wait for the browser's finite animations on the
 * panel (K24, `waitForAnimations`). Each wait carries a generation, so a late
 * completion of an interrupted phase is ignored. The wait begins on `BEGIN`,
 * which the tabs owner sends after it has delivered `ui-value-change`, so an
 * animation the host starts in that listener is seen.
 */
import type { LifetimeControls } from '../../internal/controller';
import { accept, createOwner, defineMachine, ignore, type MachineOwner } from '../../internal/machine';
import { waitForAnimations } from '../../internal/presence';
import { projectExtension } from '../../internal/state';

export type PanelState = 'unmounted' | 'hidden' | 'entering' | 'active' | 'exiting' | 'stopped';

interface Ctx {
    readonly element: HTMLElement | null;
    readonly selected: boolean;
    /** A selection has happened since the first resolution, so the next show enters. Sticky. */
    readonly animate: boolean;
    readonly gen: number;
    readonly started: boolean;
}

export type PanelEvent =
    | { type: 'ELEMENT'; element: HTMLElement | null }
    | { type: 'SELECT'; on: boolean; animate: boolean }
    | { type: 'BEGIN' }
    | { type: 'DONE'; gen: number }
    | { type: 'STOP' };

type Mode = 'hidden' | 'visible' | 'entering' | 'exiting';
type Effect =
    | { type: 'project'; mode: Mode; element: HTMLElement }
    | { type: 'wait'; gen: number; element: HTMLElement }
    | { type: 'cancel' }
    | { type: 'restore'; element: HTMLElement }
    | { type: 'settled' }
    | { type: 'release' };

const INITIAL: Ctx = { element: null, selected: false, animate: false, gen: 0, started: false };

const project = (mode: Mode, element: HTMLElement): Effect => ({ type: 'project', mode, element });

const machine = defineMachine<PanelState, Ctx, PanelEvent, Effect>({
    id: 'tabs-panel',
    states: ['unmounted', 'hidden', 'entering', 'active', 'exiting', 'stopped'],
    any: {
        STOP: (s) => accept('stopped', s.context, { type: 'cancel' }, ...(s.context.element ? [{ type: 'restore', element: s.context.element } as const] : []), { type: 'release' }),
    },
    on: {
        unmounted: {
            ELEMENT: (s, e) => {
                const c = s.context;
                if (!e.element) return ignore(s, 'already unmounted');
                if (!c.selected) return accept('hidden', { ...c, element: e.element }, project('hidden', e.element));
                if (!c.animate) return accept('active', { ...c, element: e.element }, project('visible', e.element));
                return accept('entering', { ...c, element: e.element, gen: c.gen + 1, started: false }, project('entering', e.element));
            },
            SELECT: (s, e) => accept('unmounted', { ...s.context, selected: e.on, animate: s.context.animate || e.animate }),
        },
        hidden: {
            SELECT: (s, e) => {
                const c = s.context;
                if (!e.on) return ignore(s, 'already hidden');
                const element = c.element as HTMLElement;
                const animate = c.animate || e.animate;
                if (!animate) return accept('active', { ...c, selected: true }, project('visible', element));
                return accept('entering', { ...c, selected: true, animate, gen: c.gen + 1, started: false }, project('entering', element));
            },
            ELEMENT: (s, e) => {
                const c = s.context;
                if (e.element === c.element) return ignore(s, 'same element');
                const old = c.element as HTMLElement;
                if (!e.element) return accept('unmounted', { ...c, element: null }, { type: 'restore', element: old });
                return accept('hidden', { ...c, element: e.element }, { type: 'restore', element: old }, project('hidden', e.element));
            },
        },
        entering: {
            BEGIN: (s) =>
                s.context.started
                    ? ignore(s, 'already waiting')
                    : accept('entering', { ...s.context, started: true }, { type: 'wait', gen: s.context.gen, element: s.context.element as HTMLElement }),
            DONE: (s, e) =>
                e.gen === s.context.gen ? accept('active', { ...s.context, started: false }, project('visible', s.context.element as HTMLElement)) : ignore(s, 'stale completion'),
            SELECT: (s, e) => {
                const c = s.context;
                if (e.on) return ignore(s, 'already selected');
                return accept('exiting', { ...c, selected: false, gen: c.gen + 1, started: false }, { type: 'cancel' }, project('exiting', c.element as HTMLElement));
            },
            ELEMENT: (s, e) => {
                const c = s.context;
                if (e.element === c.element) return ignore(s, 'same element');
                const old = c.element as HTMLElement;
                if (!e.element) return accept('unmounted', { ...c, element: null, started: false }, { type: 'cancel' }, { type: 'restore', element: old });
                return accept(
                    'entering',
                    { ...c, element: e.element, gen: c.gen + 1, started: false },
                    { type: 'cancel' },
                    { type: 'restore', element: old },
                    project('entering', e.element),
                );
            },
        },
        active: {
            SELECT: (s, e) => {
                const c = s.context;
                if (e.on) return ignore(s, 'already selected');
                return accept('exiting', { ...c, selected: false, gen: c.gen + 1, started: false }, project('exiting', c.element as HTMLElement));
            },
            ELEMENT: (s, e) => {
                const c = s.context;
                if (e.element === c.element) return ignore(s, 'same element');
                const old = c.element as HTMLElement;
                if (!e.element) return accept('unmounted', { ...c, element: null }, { type: 'restore', element: old });
                return accept('active', { ...c, element: e.element }, { type: 'restore', element: old }, project('visible', e.element));
            },
        },
        exiting: {
            BEGIN: (s) =>
                s.context.started
                    ? ignore(s, 'already waiting')
                    : accept('exiting', { ...s.context, started: true }, { type: 'wait', gen: s.context.gen, element: s.context.element as HTMLElement }),
            DONE: (s, e) =>
                e.gen === s.context.gen
                    ? accept('hidden', { ...s.context, started: false }, project('hidden', s.context.element as HTMLElement), { type: 'settled' })
                    : ignore(s, 'stale completion'),
            SELECT: (s, e) => {
                const c = s.context;
                if (!e.on) return ignore(s, 'already exiting');
                return accept(
                    'entering',
                    { ...c, selected: true, animate: true, gen: c.gen + 1, started: false },
                    { type: 'cancel' },
                    project('entering', c.element as HTMLElement),
                );
            },
            ELEMENT: (s, e) => {
                const c = s.context;
                if (e.element === c.element) return ignore(s, 'same element');
                const old = c.element as HTMLElement;
                if (!e.element)
                    return accept('unmounted', { ...c, element: null, started: false }, { type: 'cancel' }, { type: 'restore', element: old }, { type: 'settled' });
                return accept(
                    'hidden',
                    { ...c, element: e.element, started: false },
                    { type: 'cancel' },
                    { type: 'restore', element: old },
                    project('hidden', e.element),
                    { type: 'settled' },
                );
            },
        },
        stopped: {},
    },
});

export interface PanelOwner {
    send: MachineOwner<PanelState, Ctx, PanelEvent>['send'];
    readonly state: PanelState;
}

/**
 * Create the presence owner of one panel key. `owned` tracks the panels on
 * which this attachment wrote `inert`, so a host-authored `inert` is never
 * removed. `settled` is called when an exit ends or its panel disappears.
 */
export function createPanelOwner(life: LifetimeControls, owned: Set<Element>, settled: () => void): PanelOwner {
    let cancelWait: () => void = () => undefined;
    const setInert = (el: HTMLElement, on: boolean): void => {
        if (on) {
            if (!el.hasAttribute('inert')) {
                life.attr(el, 'inert', '');
                owned.add(el);
            }
        } else if (owned.has(el)) {
            life.restoreAttrs(el, ['inert']);
            owned.delete(el);
        }
    };
    const owner = createOwner(machine, { state: 'unmounted', context: INITIAL }, {
        owner: 'tabs',
        run(effect, self) {
            switch (effect.type) {
                case 'project': {
                    const el = effect.element;
                    life.attr(el, 'hidden', effect.mode === 'hidden' ? '' : null);
                    setInert(el, effect.mode === 'hidden' || effect.mode === 'exiting');
                    projectExtension(life, el, 'data-ui-transition', effect.mode === 'entering' || effect.mode === 'exiting' ? effect.mode : null);
                    return;
                }
                case 'wait': {
                    cancelWait();
                    const gen = effect.gen;
                    const wait = waitForAnimations(life, effect.element, () => {
                        if (self.alive) self.send({ type: 'DONE', gen });
                    });
                    cancelWait = wait.cancel;
                    return;
                }
                case 'cancel':
                    cancelWait();
                    cancelWait = () => undefined;
                    return;
                case 'restore':
                    life.restoreAttrs(effect.element, ['hidden', 'data-ui-transition']);
                    setInert(effect.element, false);
                    return;
                case 'settled':
                    settled();
                    return;
                case 'release':
                    self.stop();
                    return;
                default:
                    return;
            }
        },
    });
    return {
        send: owner.send,
        get state() {
            return owner.snapshot.state;
        },
    };
}
