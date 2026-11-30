/**
 * Group (`ui-group`): a semantic boundary around related controls.
 *
 * The controller owns three things. It projects the group's own disabled,
 * read-only and invalid conditions as `data-ui-state` tokens, it tracks whether
 * focus is inside the group (for the `data-ui-focus-visible` extension), and it
 * checks that a `region` has a usable name. It never disables, labels, focuses
 * or otherwise changes its children, and it writes no ARIA attribute.
 *
 * Source: react-aria-components `Group.tsx` (pinned aadf9e27). Disabled and
 * invalid fall back to the host's `aria-disabled` and `aria-invalid` (lines 108
 * and 109), and the group's hover and focus-within come from the browser
 * (`:hover`, `:focus-within`), so no hover event is dispatched.
 *
 * This module is importable without a DOM: nothing runs until `attachGroup`.
 */
import { lifetime, type LifetimeControls } from '../../internal/controller';
import { accept, createOwner, defineMachine, ignore, type MachineOwner } from '../../internal/machine';
import { observeModality, type Modality } from '../../internal/modality';
import { projectExtension, projectTokens } from '../../internal/state';

export interface GroupOptions {
    /** The group is disabled. Undefined falls back to the host's `aria-disabled`. */
    readonly disabled?: boolean;
    /** The group is read-only. Projected as the `readonly` token only. */
    readonly readOnly?: boolean;
    /** The group is invalid. Undefined falls back to the host's `aria-invalid`. */
    readonly invalid?: boolean;
}

export interface GroupHandle {
    /** Replace the complete option snapshot. Omitted fields take their defaults. */
    update: (options: GroupOptions) => void;
    /** Re-read the DOM (focus, `aria-disabled`, `aria-invalid`, role and name). */
    refresh: () => void;
    /** Release everything this attachment owns. Idempotent. */
    destroy: () => void;
}

/** A role or name the group cannot take. Thrown by direct attachment and reported by the element. */
export class GroupStructureError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'GroupStructureError';
    }
}

const ROLES: readonly string[] = ['group', 'region', 'presentation'];
const OPTION_KEYS = ['disabled', 'readOnly', 'invalid'] as const;

type State = 'outside' | 'inside' | 'stopped';

interface Context {
    readonly options: GroupOptions;
    /** Host `aria-disabled` read as a fallback. Only the observation writes it. */
    readonly ariaDisabled: boolean;
    /** Host `aria-invalid` read as a fallback. */
    readonly ariaInvalid: boolean;
    readonly focusVisible: boolean;
}

type Event =
    | { readonly type: 'OPTIONS'; readonly options: GroupOptions }
    | { readonly type: 'OBSERVE'; readonly within: boolean; readonly ariaDisabled: boolean; readonly ariaInvalid: boolean }
    | { readonly type: 'FOCUS_IN'; readonly isActive: boolean; readonly modality: Modality }
    | { readonly type: 'FOCUS_OUT'; readonly toInside: boolean }
    | { readonly type: 'MODALITY'; readonly modality: Modality }
    | { readonly type: 'DESTROY' };

/** The machine performs no effects: listeners only send events, and `destroy` tears down the lifetime. */
type Effect = never;

/** Focus rule of the source: focus-visible is true unless the last interaction was a pointer press. */
const visibleFor = (modality: Modality): boolean => modality !== 'pointer';

const groupMachine = defineMachine<State, Context, Event, Effect>({
    id: 'group',
    states: ['outside', 'inside', 'stopped'],
    any: {
        OPTIONS: (s, e) => accept(s.state, { ...s.context, options: e.options }),
        OBSERVE: (s, e) => {
            if (s.state === 'stopped') return ignore(s, 'stopped');
            const context = { ...s.context, ariaDisabled: e.ariaDisabled, ariaInvalid: e.ariaInvalid };
            // A removed focused child leaves no focusout behind, so the reconcile can only clear focus.
            if (s.state === 'inside' && !e.within) return accept('outside', { ...context, focusVisible: false });
            const unchanged =
                context.ariaDisabled === s.context.ariaDisabled && context.ariaInvalid === s.context.ariaInvalid;
            return unchanged ? ignore(s, 'nothing observed changed') : accept(s.state, context);
        },
        MODALITY: (s, e) => {
            if (s.state !== 'inside') return ignore(s, 'no focus inside the group');
            const focusVisible = visibleFor(e.modality);
            if (focusVisible === s.context.focusVisible) return ignore(s, 'focus-visible unchanged');
            return accept(s.state, { ...s.context, focusVisible });
        },
        DESTROY: (s) => accept('stopped', s.context),
    },
    on: {
        outside: {
            FOCUS_IN: (s, e) => {
                if (!e.isActive) return ignore(s, 'focus target is not the active element');
                return accept('inside', { ...s.context, focusVisible: visibleFor(e.modality) });
            },
            FOCUS_OUT: (s) => ignore(s, 'no focus inside the group'),
        },
        inside: {
            FOCUS_IN: (s) => ignore(s, 'internal move'),
            FOCUS_OUT: (s, e) =>
                e.toInside
                    ? ignore(s, 'internal move')
                    : accept('outside', { ...s.context, focusVisible: false }),
        },
        stopped: {
            FOCUS_IN: (s) => ignore(s, 'stopped'),
            FOCUS_OUT: (s) => ignore(s, 'stopped'),
            MODALITY: (s) => ignore(s, 'stopped'),
        },
    },
});

/** Validate a complete snapshot. Any non-boolean, non-undefined value is a TypeError. */
function checkOptions(value: unknown): GroupOptions {
    if (typeof value !== 'object' || value === null) throw new TypeError('group options must be an object');
    const source = value as Record<string, unknown>;
    const result: { disabled?: boolean; readOnly?: boolean; invalid?: boolean } = {};
    for (const key of OPTION_KEYS) {
        const field = source[key];
        if (field === undefined) continue;
        if (typeof field !== 'boolean') throw new TypeError(`group option ${key} must be a boolean or undefined`);
        result[key] = field;
    }
    return result;
}

/** The host's ARIA fallback, as the source reads it: present, non-empty and not "false". */
function ariaFlag(root: Element, name: 'aria-disabled' | 'aria-invalid'): boolean {
    const value = root.getAttribute(name);
    return !!value && value !== 'false';
}

/** A usable name: non-empty `aria-label`, or an `aria-labelledby` target with non-empty text. */
export function hasAccessibleName(root: Element): boolean {
    const label = root.getAttribute('aria-label');
    if (label !== null && label.trim() !== '') return true;
    const ids = (root.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
    const doc = root.ownerDocument;
    return ids.some((id) => (doc.getElementById(id)?.textContent ?? '').trim() !== '');
}

/** Check the role and name the structure needs. Throws `GroupStructureError` when either is unusable. */
function checkStructure(root: Element): void {
    const role = root.getAttribute('role');
    if (role !== null && !ROLES.includes(role))
        throw new GroupStructureError(`group role must be group, region or presentation, not ${role}`);
    if (role === 'region' && !hasAccessibleName(root))
        throw new GroupStructureError('a group with role region needs an accessible name');
}

/** The DOM facts the owner needs, read in one place. */
function observe(root: Element): Omit<Extract<Event, { type: 'OBSERVE' }>, 'type'> {
    return {
        within: root.contains(root.ownerDocument.activeElement),
        ariaDisabled: ariaFlag(root, 'aria-disabled'),
        ariaInvalid: ariaFlag(root, 'aria-invalid'),
    };
}

/**
 * Attach the group controller to `root`. The root is any element; the element
 * form `ui-group` uses this same function.
 */
export function attachGroup(root: HTMLElement, initial: GroupOptions = {}): GroupHandle {
    const options = checkOptions(initial);
    checkStructure(root);
    const life = lifetime(root, 'group');
    try {
        if (!root.hasAttribute('role')) life.attr(root, 'role', 'group');
        const doc = root.ownerDocument;
        let owner: MachineOwner<State, Context, Event> | undefined;
        const read = observeModality(life, doc, (modality) => owner?.send({ type: 'MODALITY', modality }), {
            textFieldKeys: true,
        });
        const observed = observe(root);
        // Source parity: focus-within starts outside even when a child already has focus (`Group.tsx`
        // and `useFocusRing.ts`). The native `:focus-within` is still correct.
        const project = (next: { readonly state: State; readonly context: Context }): void => {
            if (next.state === 'stopped') return;
            const c = next.context;
            const disabled = c.options.disabled ?? c.ariaDisabled;
            const invalid = c.options.invalid ?? c.ariaInvalid;
            projectTokens(life, root, [disabled && 'disabled', c.options.readOnly === true && 'readonly', invalid && 'invalid']);
            projectExtension(life, root, 'data-ui-focus-visible', next.state === 'inside' && c.focusVisible ? 'true' : null);
        };
        const machine = createOwner(
            groupMachine,
            {
                state: 'outside',
                context: { options, ariaDisabled: observed.ariaDisabled, ariaInvalid: observed.ariaInvalid, focusVisible: false },
            },
            { owner: 'group', commit: project },
        );
        owner = machine;
        project(machine.snapshot);
        life.defer(() => machine.stop());
        life.listen(root, 'focusin', (event) => {
            machine.send({ type: 'FOCUS_IN', isActive: event.target === doc.activeElement, modality: read() });
        });
        life.listen(root, 'focusout', (event) => {
            const related = (event as FocusEvent).relatedTarget as Node | null;
            machine.send({ type: 'FOCUS_OUT', toInside: root.contains(related) });
        });
        const observer = new MutationObserver(() => machine.send({ type: 'OBSERVE', ...observe(root) }));
        observer.observe(root, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['aria-disabled', 'aria-invalid', 'aria-label', 'aria-labelledby'],
        });
        life.observe(observer);
        return buildHandle(life, root, machine);
    } catch (error: unknown) {
        life.destroy();
        throw error;
    }
}

function buildHandle(life: LifetimeControls, root: HTMLElement, owner: MachineOwner<State, Context, Event>): GroupHandle {
    let destroyed = false;
    return {
        update(next) {
            owner.send({ type: 'OPTIONS', options: checkOptions(next) });
        },
        refresh() {
            checkStructure(root);
            if (!root.hasAttribute('role')) life.attr(root, 'role', 'group');
            owner.send({ type: 'OBSERVE', ...observe(root) });
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;
            owner.send({ type: 'DESTROY' });
            life.destroy();
        },
    };
}
