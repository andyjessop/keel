# Toast contract (attempt toast-1)

Status: implemented and browser-tested in three engines. This contract records what was built, the source it follows, and where it deliberately differs. Source references are to the pinned React Aria commit `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Files cited as `RAC/...` are `packages/react-aria-components/src/...`, `RA/...` is `packages/react-aria/src/...` and `RS/...` is `packages/react-stately/src/...`.

## 1. Identity

- Tag: `ui-toast`. The element is the region (`UNSTABLE_ToastRegion`).
- Owned parts: `polite` and `urgent` (empty live regions, host-supplied), `list` (host-rendered keyed items), `toast` (an item, `UNSTABLE_Toast`), `title`, `description`, `close`, `action` (optional, host-rendered inside an item), and `content` (`UNSTABLE_ToastContent`, host markup, not bound by the controller).
- The queue is `createToastStore()` (`UNSTABLE_ToastQueue`). It has no DOM of its own.
- Closest integrated families: `dialog` (focus restoration after a removed or closed surface) and `tooltip` (timer lifecycle and pause reasons).
- Dependencies: none. Shared capabilities used: `announce.ts` (K17, persistent live regions), `modality.ts` (K04, `observeModality` to tell pointer from keyboard), `locale.ts` (K19), `state.ts` (K29, `data-ui-state` token `empty`), `controller.ts` and `scope.ts` (K07 lifetime, scopes), `machine.ts` (the flat owners), `events.ts` (`ui-toast-change`, `ui-action`), `base.ts` (`UiElement`).

## 2. Anatomy and initialisation

```html
<ui-toast label="">                      <!-- optional region name; omitted = localised count label -->
  <div data-ui-part="polite"></div>      <!-- persistent, initially empty -->
  <div data-ui-part="urgent"></div>      <!-- persistent, initially empty -->
  <ol data-ui-part="list">               <!-- host renders items here from ui-toast-change -->
    <li data-ui-part="toast" data-ui-key="toast-1">
      <div data-ui-part="content"><span data-ui-part="title">Saved</span></div>
      <button type="button" data-ui-part="action">Undo</button>  <!-- optional -->
      <button type="button" data-ui-part="close">x</button>
    </li>
  </ol>
</ui-toast>
```

```js
const element = document.querySelector('ui-toast');
element.addEventListener('ui-toast-change', ({ detail }) => renderInto(element, detail));
element.store.push({ message: 'Saved' });     // element.store is the owned queue
```

Plain JavaScript initialisation without the element: `import { createToastStore, attachToast } from '.../behaviours/toast'`; `const store = createToastStore({ maxVisibleToasts: 3 })`; `attachToast(root, { store, onToastChange })`.

## 3. Decisions

Each decision says what Keel does, the source it follows (or the brief line that overrides it), and any difference.

1. **Newest first, cap of three.** The queue puts a new toast at the front and shows the first `max` entries (`RS/toast/useToastState.ts:126`, `:146`). Keel's default `max` is three (decision D-020); the source's direct `ToastQueue` defaults to `Infinity` (`:98`) and `useToastState` to one (`:61`). Difference: Keel default three. Older toasts wait; newer ones are shown first. The brief's "later overflow queued" is read this way: a waiting toast is the older one.
2. **Admission starts the timer.** A toast's timer starts when it is admitted to the visible set, not when it is mounted. The source starts its timer in `useToast`'s effect (`RA/toast/useToast.ts:56-61`), which runs on render. Difference: Keel's timing does not depend on a rendering host, and the brief requires that queued toasts never time out before being shown.
3. **Default duration 5000 ms; errors and actions persist.** Keel policy D-020. The source has no default: `options.timeout ? new Timer(...) : undefined` (`RS/...:123`) means no timer. An explicit `duration` wins. `Infinity` means persistent. Zero, negative, `NaN` and non-numbers throw `TypeError` (difference: the source treats a falsy timeout as no timer).
4. **Pauses are per reason and per toast, plus group reasons.** Each toast's item owner keeps a set of reasons. The toast runs only when the set is empty, and its remaining time is stored when it pauses (`RS/...:202`, `:206`). A resume never restarts the full duration. Group reasons (`pauseAll`/`resumeAll`) apply to every toast, including toasts admitted later. Difference: the source's `pauseAll` affects only the currently visible toasts (`:156-170`), so a new toast starts running even while the region is hovered. Keel starts it paused.
5. **Region-level hover and focus pause every toast.** Following the source: the region's hover and focus-within start or end `pauseAll` (`RA/toast/useToastRegion.ts:64-81`, `:159-173`). Keel adds a document-hidden group reason (`visibilitychange`), which the brief requires and the source does not provide.
6. **Touch-pointer enter and leave do not pause.** Keel ignores `pointerenter`/`pointerleave` with `pointerType === 'touch'`. This is a Keel choice; I did not verify the source's `useHover` touch handling, so treat it as a Keel decision to confirm.
7. **Close notification exactly once.** `onClose(reason)` runs once when a toast leaves the queue, with reason `timeout`, `dismiss`, `action` or `clear`. Difference: the source's `clear()` replaces the queue without calling `onClose` (`RS/...:173-174`). The brief requires one close notification for clear, so Keel notifies. `destroy()` is silent: no `onClose` runs, because the host ended the queue.
8. **An action runs, then closes the toast.** `activate(id)` runs `action.run()` first. If it throws, the toast stays open and the error reaches the caller. If it returns, the toast closes with reason `action`. The return value is ignored (the brief: do not invent success from a callback returning). The source has no action concept; this is a Keel decision for the actionable toast.
9. **Announcements use persistent live regions, not the region or the content.** The source has no `aria-live` on the region (`RA/toast/useToastRegion.ts:46-60`, `:205-225`); its announcement is `role="alert"` on each toast's content (`RA/toast/useToast.ts:88`). The family note said the region is the live region; the source does not say that. The brief requires persistent live regions, and D-005 forbids injecting one into the body. Keel announces each toast once, when it first becomes visible, into `polite` (ordinary) or `urgent` (assertive, `urgent: true`). The item's content has no `role="alert"`, so nothing is announced twice. Difference recorded.
10. **Region label is localised and counts visible toasts.** `RA/toast/useToastRegion.ts:57` formats `notifications` with the visible count, from `intl/toast/*.json`. Keel generates `strings.ts` from all 34 pinned locale files and resolves plurals with `Intl.PluralRules`. An explicit `label` (attribute or option) wins, as `props['aria-label'] ||` does (`:56`).
11. **Close control name is localised.** `RA/toast/useToast.ts:99` names the close button `close` in the locale. Keel writes `aria-label` only when the host supplied none.
12. **Item semantics.** `role="alertdialog"`, `aria-modal="false"`, `tabindex="0"` (`RA/toast/useToast.ts:81-85`), `aria-labelledby` to the title (`:83`). Difference: `aria-describedby` is written only when a `description` part exists. The source always sets it (`:84`), which is a dangling reference when there is no description. Space-separated references use `life.tokens`.
13. **ToastListProps `aria-label` default `'Notifications'` is not applied.** The source renders `<dom.ol>` with render props only (`RAC/Toast.tsx:188`), so the annotated default is never written. Keel writes no label on the list. The region carries the localised name. Recorded as a source finding; it is not a Keel policy.
14. **Region is not portalled and is not removed when empty.** The source portals the region to `document.body` (`RAC/Toast.tsx:124`, `:157`) and renders nothing when empty (`:156-158`). Keel keeps the host's `ui-toast` where it is (D-005: no body injection) and keeps it mounted. Difference: an empty region remains as a named landmark. It carries `data-ui-state="empty"` while empty.
15. **Focus restoration ported.** When the focused toast is removed, focus moves as the source does (`RA/toast/useToastRegion.ts:88-157`): in pointer use back to where focus came from, otherwise to the prior toast or the next one. The indices follow the source's arithmetic exactly, including `Math.max(0, i - 1)` (`:130`, `:144`). When the region empties while it has focus, focus returns to where it came from (`:180-190`). Keel uses `focus({preventScroll: true})` for removal recovery and plain `focus()` for the empty case, as the source does (`:185`). Keel addition: a `focusout` with no destination (a removed item, or a click on nothing) is handled after the DOM settles, by reconciling on a microtask. In Chromium the first version of the handler cleared the focus-within state during the removal and lost the return target; the source does not guard against this. I measured it, I did not read it from the engine's specification.
16. **Focus is never moved to a new toast.** Adding a toast does not focus it. This is the brief's requirement; the source does not focus new toasts either.
17. **F6 landmark navigation.** `RA/useLandmark.ts:359` cycles React Aria landmarks. Keel registers only toast regions that have toasts (the source also unmounts empty regions). F6 moves forward (Shift+F6 backward), wraps, and returns focus to the region's last focused element or to the region itself. Only the first region in document order handles the key. Difference: other Keel landmarks are not registered, so F6 does not reach them.
18. **Pointer modality** comes from `observeModality` (K04), not React Aria's global `getInteractionModality`. The shared service reports `virtual` when nothing observes it, so the viewport subscribes for its own lifetime.
19. **Ids and keys.** Toast ids are `toast-N` per queue (the source uses random keys, `RS/...:118`). Ids are stable: a toast keeps its id while it moves between visible and queued. The host keys items by `data-ui-key`; duplicate or missing keys throw `CollectionError` during reconciliation.
20. **Explicit stores and ownership.** An element without `options.store` owns a queue and destroys it on disconnect; reconnecting starts a fresh, empty queue. An explicit store belongs to the caller and survives the element's disconnection with its timers running. The store cannot be replaced during an attachment (rejected, previous state kept). `maxVisibleToasts` is read when an owned store is created.
21. **`ui-toast-change` snapshot.** `{toasts, queued}` after every queue change and once on attach. `toasts` is `{id, message, kind, urgent, persistent, action}`. The host renders from it. `ui-action` is emitted with `{key}` after an action completes.
22. **No visual or priority semantics.** `kind` is visual intent only and never sets `data-ui-result`. The source has no queue priority, so `urgent` only changes the announcement politeness and does not reorder admission.

## 4. API mapping

| Source member | Keel | Notes |
| --- | --- | --- |
| `UNSTABLE_ToastRegion` | `ui-toast` element | Region role, label, `tabindex="-1"`. |
| `UNSTABLE_ToastList` | `data-ui-part="list"` | Native `ol`, host-rendered. |
| `UNSTABLE_Toast` | `data-ui-part="toast"` with `data-ui-key` | Item role and focus bound by the controller. |
| `UNSTABLE_ToastContent` | `data-ui-part="content"` | Host markup. |
| `UNSTABLE_ToastQueue` / `ToastQueue` | `createToastStore(options)` | `push`, `dismiss`, `activate`, `clear`, `pause`, `pauseAll`, `resumeAll`, `subscribe`, `getSnapshot`, `queued`, `destroy`. |
| `ToastQueue` constructor `maxVisibleToasts` | `maxVisibleToasts` (default 3) | Positive integer or `Infinity`. |
| `wrapUpdate` | `wrapUpdate(update, kind)` | Wraps subscriber notification. |
| `add(content, {timeout, onClose})` | `push({message, duration, onClose, kind, urgent, action})` | `timeout` becomes `duration`. |
| `close(key)` | `dismiss(id)` | Reason `dismiss`. |
| `visibleToasts` | `getSnapshot()` | Newest first. |
| `pauseAll()` / `resumeAll()` | `pauseAll(reason)` / `resumeAll(reason)` | Reason-based. |
| `ToastOptions.timeout` | `duration` | See decision 3. |
| `aria-label` on region (`notifications`) | localised label, or `label` attribute | Decision 10. |
| `close` (close slot aria-label) | `aria-label` on `[data-ui-part="close"]` | Decision 11. |
| `Toast` `role`, `aria-modal`, `tabIndex`, `aria-labelledby`, `aria-describedby` | Written on `[data-ui-part="toast"]` | Decision 13 for `aria-describedby`. |
| `ToastContent` `role="alert"` | Not written | Decision 9. |
| Region `data-hovered`, `data-focused`, `data-focus-visible` | Native `:hover`, `:focus-within`, `:focus-visible` | Native. |
| Toast `data-focused`, `data-focus-visible` | Native `:focus`, `:focus-visible` | Native. |
| Upstream `onClose` on `UNSTABLE_Toast` props | Not applicable | Per-toast notifications are the queue's `onClose`. |

## 5. State machines

Two kinds of flat owner (`src/internal/machine.ts`): one queue owner and one owner per toast. Pure transitions; effects run after commit.

**Queue owner** (states `open`, `closed`):

| State | Event | Guard | Next | Effects, in order |
| --- | --- | --- | --- | --- |
| open | PUSH | none | open | create item; demote the toast that dropped out of the first `max`; admit the new toast; notify `add` |
| open | REMOVE | id is queued | open | retire the item (close notification, then stop); admit the next toast if one became visible; notify `remove` |
| open | REMOVE | id is not queued | open (ignored) | none |
| open | CLEAR | none | open | retire every item (reason `clear`); notify `clear` |
| open | GROUP | group reason changes | open | per item: pause or resume |
| open | GROUP | reason unchanged | open (ignored) | none |
| open | DESTROY | none | closed | stop every item silently; release timers |
| closed | any | none | closed (ignored) | none |

**Item owner** (states `queued`, `visible`, `paused`, `closed`):

| State | Event | Guard | Next | Effects |
| --- | --- | --- | --- | --- |
| queued | ADMIT | has reasons | paused | none |
| queued | ADMIT | no reasons | visible | start timer for remaining time (unless persistent) |
| queued | PAUSE / RESUME | reason new / present | queued | record or remove reason |
| queued | CLOSE | none | closed | notify `onClose(reason)` |
| visible | PAUSE | reason new | paused | store remaining time; stop timer |
| visible | DEMOTE | none | queued | store remaining time; stop timer |
| visible | EXPIRE | generation current | closed | notify `onClose('timeout')`; ask the queue to remove the item |
| visible | EXPIRE | generation stale | visible (ignored) | none |
| visible | CLOSE | none | closed | stop timer; notify `onClose(reason)` |
| visible | RESUME / ADMIT | none | visible (ignored) | none |
| paused | PAUSE | reason new | paused | record reason |
| paused | RESUME | other reasons remain | paused | remove reason |
| paused | RESUME | none remain | visible | restart timer with the remaining time (new generation) |
| paused | DEMOTE | none | queued | none (remaining time kept) |
| paused | CLOSE | none | closed | notify `onClose(reason)` |
| any | DESTROY | none | closed | stop timer, silent |

## 6. Ownership

- The controller writes on the viewport root: `role="region"`, `tabindex="-1"`, `aria-label`, `data-ui-root`, and `data-ui-state="empty"` (token) while empty. Restored on destroy only if unchanged since the last write.
- On the polite and urgent parts: `role` and `aria-live` (through the shared announcer), restored on destroy.
- On each item: `role`, `aria-modal`, `tabindex`, `aria-labelledby` and `aria-describedby` (as tokens), and `id` on the title or description when it had none. On the close control: `aria-label` when absent. All restored on destroy, and on removal of the item from the list.
- No styles are written. The timers, listeners, observers, subscriptions and modality service are counted by the lifetime and released on destroy; the store's timers and listeners are released on store destroy.
- The element base projects `data-ui-ready`.

## 7. Acceptance matrix

Cases are in `tests/browser/toast.spec.js`. Each title starts with its requirement ID. Parameterised loops count one case per value. Totals: **69 cases**, each passing in Chromium, Firefox and WebKit (one run each after the final changes).

| Requirement | Cases | What they exercise |
| --- | --- | --- |
| TOAST-001 | 8 | Newest-first cap of three, overflow waits, dismissal admits the waiting toast with stable ids; configured cap one and unlimited; invalid caps (0, -1, 1.5, NaN) rejected. |
| TOAST-002 | 2 | A queued toast does not expire before admission (500 ms queued toast, 1000 ms visible toast); an admitted toast notifies its close once. |
| TOAST-003 | 9 | 5000 ms default; errors and actions persist; explicit duration beats the error default; Infinity persists; invalid durations (0, -5, NaN, string) rejected. |
| TOAST-004 | 5 | Reason composition and remaining time across resume; real pointer hover; real focus within; document hidden (stand-in document target); a toast added while paused starts paused. |
| TOAST-005 | 8 | Six order pairs of timeout, dismiss, clear and action (one close notification each); action runs once before timeout; no action after timeout. |
| TOAST-006 | 2 | Repeated dismiss and clear (second returns false, one notification each); destroy twice cancels timers silently and restores timer and subscription counts. |
| TOAST-007 | 3 | Subscribing does not replay; a viewport on an existing store does not announce existing toasts; a shown toast is not announced again when another arrives. |
| TOAST-008 | 9 | Polite and urgent announcement and live-region roles; item named by title; close control named in en, de, ja and ar; region label for 2 and 1 in en, and 1 in de. |
| TOAST-009 | 5 | Adding a toast keeps focus; keyboard dismissal of the only, newest and oldest focused toast; pointer dismissal returns focus outside. |
| TOAST-010 | 2 | Disconnect destroys the owned queue silently and reconnect starts empty; an explicit store survives disconnect and keeps its timers. |
| TOAST-011 | 3 | Upstream region, live parts and landmark role; upstream toast as a focusable alertdialog; the behaviour module's exports. The third case is shallow (see section 8). |
| TOAST-012 | 5 | Options set before upgrade are recovered (probe tag); a late required part makes the element ready; complete options replacement reverts omitted fields; a refused store change keeps the previous state; a label attribute change applies synchronously. |
| TOAST-013 | 3 | A second viewport on an attached root is refused; fixture replacement cancels the removed viewport's timers; an obsolete store handle rejects pushes. |
| TOAST-014 | 3 | Two viewports stay isolated; a nested viewport does not disturb its ancestor's parts; disconnect restores only what the viewport wrote and keeps host attributes. |
| TOAST-015 | 2 | The same scenario twice, and reversed scenario order, each return to the released baseline. |

Every case relies on the controlled clock (`suite.advance`), real pointer hover and press where the requirement is pointer behaviour, and real Tab, Enter and focus.

## 8. Source differences and evidence gaps

Differences are listed in decision 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 17, 18 and 20. Decisions 3, 8, 9, 14 and 20 are new policies the orchestrator should record.

**Engine facts.** WebKit on macOS does not move focus to buttons with Tab, so the keyboard cases focus the close button from script and then press a real Enter. In Chromium, a `focusout` with no related target arrived while the focused item was removed, and clearing state at that point lost the return target (TOAST-009 b and d failed before the fix). The viewport now reconciles on a microtask for that case. Both engine facts were measured, not assumed.

**Evidence gaps and limits.**
- Screen readers (VoiceOver, NVDA, TalkBack) were not run. The live-region and `alertdialog` behaviour is asserted in the DOM only.
- Localised strings are generated for all 34 locales, but only en, de, ja and ar are asserted, and no plural category beyond `one` and `other` is exercised (for example Polish or Slovak `few`, Slovenian `two`). The formatter supports them through `Intl.PluralRules`, but that is untested.
- Physical touch, pen and reduced-motion behaviour are not exercised. Touch pointer pausing (decision 6) is untested.
- TOAST-011 (c) checks that the behaviour module exports functions. It does not prove a mapping of the upstream queue API beyond that.
- TOAST-014 (b) proves that a nested viewport does not break its ancestor, not that the key namespaces are separate in every case.
- Document-hidden pausing is tested with a stand-in document target, not a real hidden page.
- No visual evidence: the family is unstyled by design.

## Orchestrator review (revision 1)

- Accepted: timers start on admission (default 5000 ms; errors, actions and Infinity persist; invalid durations throw), `clear()` notifies each toast once (brief TOAST-005), `activate(id)` closes with reason `action`, announcements through the host `polite` and `urgent` parts (brief anatomy; the source uses `role="alert"` on content), the unportalled region that stays mounted, F6 over regions with toasts, and the owned store per element.
- With toast migrated, the legacy `src/elements/lifecycle.ts`, `src/elements/register.ts` and `src/internal/position.ts` are removed; the legacy React combobox adapter keeps its two placement fields as a local type.
