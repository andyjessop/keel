/**
 * Machine I: the selection indicator's measured geometry (contract 6.10, 8.3).
 *
 * When an `indicator` part exists, four custom properties on it equal the
 * selected tab's border box in the list's coordinate space, so a host can
 * position and transition one indicator element with CSS. The machine never
 * reads or writes selection. Measurement is behaviour; look is host CSS.
 */
import type { LifetimeControls } from '../../internal/controller';
import { accept, createOwner, defineMachine, ignore, type MachineOwner } from '../../internal/machine';

type IState = 'off' | 'on' | 'stopped';

export interface Target {
    readonly tab: HTMLElement | null;
    readonly list: HTMLElement;
    /** Every tab, for the resize observer. */
    readonly tabs: readonly HTMLElement[];
}

interface Ctx {
    readonly element: HTMLElement | null;
    readonly target: Target | null;
}

type IEvent =
    | { type: 'PART'; element: HTMLElement | null }
    | { type: 'TARGET'; target: Target }
    | { type: 'RESIZE' }
    | { type: 'STOP' };

type Effect = { type: 'observe' } | { type: 'write'; clear: boolean } | { type: 'unobserve' } | { type: 'drop'; element: HTMLElement };

export const INDICATOR_PROPERTIES = [
    '--ui-tabs-indicator-left',
    '--ui-tabs-indicator-top',
    '--ui-tabs-indicator-width',
    '--ui-tabs-indicator-height',
] as const;

const machine = defineMachine<IState, Ctx, IEvent, Effect>({
    id: 'tabs-indicator',
    states: ['off', 'on', 'stopped'],
    any: {
        STOP: (s) => accept('stopped', s.context, { type: 'unobserve' }),
    },
    on: {
        off: {
            PART: (s, e) =>
                e.element
                    ? accept('on', { ...s.context, element: e.element }, { type: 'observe' }, { type: 'write', clear: false })
                    : ignore(s, 'no indicator part'),
            TARGET: (s, e) => accept('off', { ...s.context, target: e.target }),
            RESIZE: (s) => ignore(s, 'no indicator part'),
        },
        on: {
            PART: (s, e) => {
                const old = s.context.element as HTMLElement;
                if (e.element === old) return ignore(s, 'same part');
                if (!e.element) return accept('off', { ...s.context, element: null }, { type: 'drop', element: old }, { type: 'unobserve' });
                return accept('on', { ...s.context, element: e.element }, { type: 'drop', element: old }, { type: 'write', clear: false });
            },
            TARGET: (s, e) => {
                const old = s.context.target;
                const same = !!old && old.list === e.target.list && old.tabs.length === e.target.tabs.length && old.tabs.every((tab, i) => tab === e.target.tabs[i]);
                return same
                    ? accept('on', { ...s.context, target: e.target }, { type: 'write', clear: false })
                    : accept('on', { ...s.context, target: e.target }, { type: 'observe' }, { type: 'write', clear: false });
            },
            RESIZE: (s) => accept('on', s.context, { type: 'write', clear: false }),
        },
        stopped: {},
    },
});

const round = (n: number): string => `${Math.round(n * 100) / 100}px`;

export interface Indicator {
    part: (element: HTMLElement | null) => void;
    target: (target: Target) => void;
    stop: () => void;
}

export function createIndicator(life: LifetimeControls): Indicator {
    let cancelObserve: () => void = () => undefined;
    const owner: MachineOwner<IState, Ctx, IEvent> = createOwner(
        machine,
        { state: 'off', context: { element: null, target: null } },
        {
            owner: 'tabs',
            run(effect, self) {
                const { element, target } = self.snapshot.context;
                switch (effect.type) {
                    case 'observe': {
                        cancelObserve();
                        cancelObserve = () => undefined;
                        const view = target?.list.ownerDocument.defaultView;
                        if (!target || !view?.ResizeObserver) return;
                        const observer = new view.ResizeObserver(() => {
                            if (self.alive) self.send({ type: 'RESIZE' });
                        });
                        observer.observe(target.list);
                        for (const tab of target.tabs) observer.observe(tab);
                        cancelObserve = life.observe(observer);
                        return;
                    }
                    case 'write': {
                        if (!element) return;
                        const tab = target?.tab ?? null;
                        if (!tab || !target) {
                            for (const name of INDICATOR_PROPERTIES) life.style(element, name, null);
                            return;
                        }
                        const list = target.list;
                        const l = list.getBoundingClientRect();
                        const t = tab.getBoundingClientRect();
                        life.style(element, INDICATOR_PROPERTIES[0], round(t.left - l.left - list.clientLeft + list.scrollLeft));
                        life.style(element, INDICATOR_PROPERTIES[1], round(t.top - l.top - list.clientTop + list.scrollTop));
                        life.style(element, INDICATOR_PROPERTIES[2], round(t.width));
                        life.style(element, INDICATOR_PROPERTIES[3], round(t.height));
                        return;
                    }
                    case 'drop':
                        life.restoreStyles(effect.element, [...INDICATOR_PROPERTIES]);
                        return;
                    case 'unobserve':
                        cancelObserve();
                        cancelObserve = () => undefined;
                        return;
                    default:
                        return;
                }
            },
        },
    );
    return {
        part: (element) => {
            owner.send({ type: 'PART', element });
        },
        target: (target) => {
            owner.send({ type: 'TARGET', target });
        },
        stop: () => {
            owner.send({ type: 'STOP' });
            owner.stop();
        },
    };
}
