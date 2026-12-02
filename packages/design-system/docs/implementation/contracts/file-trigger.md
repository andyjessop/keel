# File trigger implementation contract

Status: **implemented by worker `file-trigger-1`, awaiting orchestrator review.** Nothing here is frozen. Every item that needs an orchestrator decision is marked **OD-n** and listed in section 8.

## 1. Identity

| Field | Value |
| --- | --- |
| Family | `file-trigger`, public name FileTrigger |
| Tag | `ui-file-trigger` (a light-DOM wrapper; the trigger and input stay native) |
| Owned parts | `FileTrigger`: `[data-ui-part="trigger"]` (one native `<button>`) and `[data-ui-part="input"]` (one `<input type="file">`) |
| Closest integrated family | `button` (press through `internal/press.ts`, the absent-only `type` default and the native-button claim through `internal/native-button.ts`, decision D-066, and the element and handle shape). Its contract and decisions were read in full; its "Orchestrator freeze" amendment A-1 applies to the trigger's `type`. |
| Dependencies | `button` (shared native-button helpers only; no `attachButton` composition) |
| Shared modules used | `controller.ts` (`lifetime`, `part`, `owned`), `machine.ts` (`defineMachine`, `createOwner`), `native-button.ts`, `press.ts`, `state.ts` (`projectTokens`), `events.ts` (`ui-files`), `elements/base.ts` |
| Capabilities | K02 (press, through `press.ts`), K23 (native file input binding), K29 (state tokens). K13 and K28 are not used: there is no value channel and no field relation. |
| Source | React Aria Components `FileTrigger.tsx` at `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`, lines 22-96 (props and component) |

## 2. Anatomy

Plain HTML, with the input hidden by the host:

```html
<ui-file-trigger id="docs">
  <button type="button" data-ui-part="trigger">Choose files</button>
  <input type="file" data-ui-part="input" name="docs" hidden>
</ui-file-trigger>
<script type="module">
  import '@keel/design-system/elements/file-trigger';
  document.getElementById('docs').options = { allowsMultiple: true };
  document.getElementById('docs').addEventListener('ui-files', (e) => upload(e.detail.files));
</script>
```

Plain JavaScript, with any wrapper element (`<span>` in the tests):

```js
import { attachFileTrigger } from '@keel/design-system/behaviours/file-trigger';
const handle = attachFileTrigger(root, { allowsMultiple: true, onSelect: (files, reason) => upload(files) });
handle.update({ allowsMultiple: false }); // complete snapshot
handle.refresh();
handle.destroy();
```

## 3. Decisions

Each line says what Keel does, then the source line it follows (`FT` = `FileTrigger.tsx`, `Input` = `Input.tsx`, both at the pinned commit), or the brief or lesson that overrides the source.

- **FT-1 Trigger is a native `<button>`.** Source `FT` L71-79 wraps any pressable child in `PressResponder`. Keel requires the trigger to be a native button and throws `TypeError` otherwise. Reason: the native click is the single activation authority (D-006). A non-button cannot be activated from the keyboard without a synthetic click. **Difference.** Recorded below.
- **FT-2 Activation.** `attachPress` (press.ts) reports a permitted native click to `onActivate`. The machine's `open` effect clears the input when it holds a value, then calls `input.click()`. Source `FT` L72-76 (`onPress` clears `value` if truthy, then `click()`). Enter and Space activate through the native click, which fires on keydown for Enter and keyup for Space. Source activates Enter on keyup; this is D-006's recorded difference and is inherited from `button`.
- **FT-3 Input attributes.** `accept` is `acceptedFileTypes.join(',')` (`FT` L87, `toString()` of an array). `multiple` is present when `allowsMultiple` is true (`FT` L90). `capture` is `defaultCamera` (`FT` L89). `webkitdirectory` is `""` when `acceptDirectory` is true (`FT` L92). Absent options write no attribute.
- **FT-4 Hiding.** Source `FT` L86 writes `style="display:none"` on the input. Keel writes no style: the brief forbids visual styles, and the host hides the input with `hidden` or CSS. **Difference**, owned by host CSS. Measured: the chooser opens from a `hidden` input in Chromium, Firefox and WebKit.
- **FT-5 Input click does not bubble.** Source `FT` L85 stops propagation of the input's click. Ported as `stopPropagation` on the input.
- **FT-6 `ACTIVATE` while `choosing` is accepted.** The brief's table has no such row. Keel accepts it because an engine that never reports `cancel` would otherwise leave the trigger dead. A second `click()` while a chooser is open is ignored by the browser. **OD-1.**
- **FT-7 Change delivery.** Source `FT` L88 calls `onSelect` for any change of the input. Keel accepts `CHANGE` from `idle` and from `choosing`, so a direct use of the input is still delivered (`reason: input`). A change with files and an enabled trigger delivers once; the chooser is then closed.
- **FT-8 Reason label.** `reason` is `chooser` when an activation was accepted since the last delivery, otherwise `input`. A `cancel` event does not clear the flag. Measured in Playwright's Firefox: `cancel` fires as `input.click()` opens the chooser, before the files arrive, so labelling by machine state gave `input` for a chooser selection. **OD-2** (the reason vocabulary).
- **FT-9 Snapshot `FileList`.** Source `FT` L88 passes the input's own `files`. Measured: when the input is reset for the next activation, Chromium and WebKit empty the previously delivered `FileList` (length 0), and Firefox keeps it. The brief requires preserved `File` references, so Keel delivers `new DataTransfer()` items copied from the input's files. The `File` objects are the browser's. **Difference**, OD-3.
- **FT-10 Nothing on cancel and nothing for zero files.** Source `FT` L88 would call `onSelect` with an empty `FileList` for a change with no files. Keel delivers nothing: the brief's CANCEL row says cancel "preserves previous accepted host result". The `FileList` type in the source signature includes `null`, but `input.files` is never `null` for a file input, so the source never passes `null` either. **Difference.** A cancelled chooser never raises an error.
- **FT-11 Native cancel.** Source has no cancel callback. Keel listens for `cancel` on the input and moves `choosing` to `idle` with no delivery and no projection.
- **FT-12 Disabled (brief addition).** The source has no `disabled` prop; disabled comes from its child pressable. Keel's `disabled` option, when true, writes `disabled=""` on the trigger and the input. When false, both are restored with `restoreAttrs` (only if unchanged). A disabled trigger or input never opens the chooser and never delivers a change. The `disabled` state token is projected on the wrapper.
- **FT-13 Native disabled is observed.** `observeNativeDisabled` (native-button.ts) watches the trigger, and a `MutationObserver` watches the input's `disabled`. Each observation reads `matches(':disabled')` on both parts and sends `NATIVE`. A disabled fieldset ancestor is seen only at attach, `refresh()`, and the next activation or change, because no event announces it (the same limit as `button` O-8).
- **FT-14 No activity or result.** Source has no presentation-state contract (audit, FileTrigger section). The brief says not to publish `working`, `loading` or `error` for an open or cancelled chooser, and the component owns no upload. Keel therefore publishes readiness (`data-ui-ready`, from the base element) and the `disabled` token only. **OD-4** is whether this is what "maintain the activity and result axes" meant.
- **FT-15 Form participation.** The input is the form control. Its `name` is native, and it contributes exactly one entry (`FormData`). Keel adds no hidden input. `form.reset()` clears the input, which the controller does not observe; no delivery follows.
- **FT-16 Type default.** An absent `type` on the trigger becomes `button` (the source's `useButton` default; button contract amendment A-1). An explicit `type` is never written. Restored on destroy if unchanged.
- **FT-17 Duplicates and missing parts.** The element waits until one trigger and one input exist; duplicates are reported through `reportError` and the element stays `data-ui-ready="false"`. Direct attachment throws `Error` for a missing or duplicate part, `TypeError` for a wrong element type, and `Error` for a second attachment to the same root or a trigger already claimed. Matches the button contract's table.
- **FT-18 Attachment ownership.** Every write goes through `life.attr`, `life.restoreAttrs` or `projectTokens`. Destroy restores a written value only if the host has not changed it since (case `FILE-TRIGGER-011 (c)` proves it for an `accept` the host set after attach).
- **FT-19 Destroy.** `destroy()` and element disconnect stop the owner, destroy the press service, and release every listener and observer. The stopped owner ignores late events. Destroy is idempotent.
- **FT-20 No new public API beyond the source.** The source has no `focus()`, `open()` or `click()` command, so none is added. The source's `ref` to the input is replaced by the host holding the element. **Difference** (the input is host markup, so the host has the reference).

## 4. API mapping

| Source member (`FileTriggerProps`) | Keel option / attribute / event | Notes |
| --- | --- | --- |
| `acceptedFileTypes` | option `acceptedFileTypes` (array; no attribute) | Written as `accept` (FT-3). |
| `allowsMultiple` | option `allowsMultiple`, attribute `allows-multiple` | Written as `multiple`. |
| `defaultCamera` | option `defaultCamera`, attribute `default-camera` (`user`, `environment`) | Written as `capture`. |
| `acceptDirectory` | option `acceptDirectory`, attribute `accept-directory` | Written as `webkitdirectory`. |
| `onSelect(files: FileList \| null)` | option `onSelect(files, reason)`; element event `ui-files` with `{files, reason}` | Snapshot list (FT-9); no `null` (FT-10). |
| `children` (a pressable) | trigger part, a native `<button>` | FT-1. |
| `ref` (`HTMLInputElement`) | none; the host owns the input element | FT-20. |
| `GlobalDOMAttributes` (`id`, `name`, `data-*`, `aria-*`, DOM events, `dir`, `lang`, `hidden`, `inert`, `translate`) | native, on the host's own input or trigger | `filterDOMProps` spreads them onto the source input (L67); Keel never spreads options onto DOM. |
| `suppressHydrationWarning` | integration deferred (React-only) | Not applicable. |
| `className`, `style` (through `Input`'s render props) | none | FT-4; `Input.tsx` L124-128 also writes `data-focused`, `data-hovered`, `data-focus-visible`, `data-disabled` and `data-invalid` on the input. Keel writes none of them (state lives on the wrapper). |
| `disabled` (not a source prop) | option `disabled`, attribute `disabled` | FT-12, brief addition. |

## 5. State machines

One owner per attachment. States: `idle`, `choosing`, `stopped`. Context: `options`, `disabled` (latest native observation), `viaChooser` (FT-8). Events come from the press service (`ACTIVATE`), the input (`CHANGE`, `CANCEL`), native observers (`NATIVE`), the update path (`UPDATE`), and `DESTROY`. The DOM read happens in the observer or listener, and the result is passed in the event.

| State | Event | Guard | Next state | Effect |
| --- | --- | --- | --- | --- |
| idle | UPDATE | none | idle | `syncPress` (press gets the disabled flag and `onActivate`) |
| choosing | UPDATE | none | choosing | `syncPress` |
| idle, choosing | NATIVE | disabled changed | same | `syncPress`; the root's `disabled` token follows |
| idle, choosing | NATIVE | disabled unchanged | same | none (ignored) |
| idle | ACTIVATE | enabled | choosing | `viaChooser = true`; `open` (clear input if set, then `input.click()`) |
| idle | ACTIVATE | disabled | idle | rejected (no effect) |
| choosing | ACTIVATE | enabled | choosing | `viaChooser = true`; `open` (FT-6) |
| choosing | ACTIVATE | disabled | choosing | rejected |
| idle, choosing | CHANGE | files present and enabled | idle | `deliver` the snapshot once; `viaChooser = false` |
| idle, choosing | CHANGE | no files, or disabled | idle | none; `viaChooser = false` |
| choosing | CANCEL | none | idle | none (FT-11) |
| idle | CANCEL | none | idle | ignored (no chooser open) |
| any | DESTROY | none | stopped | `release`: press destroyed, lifetime destroyed, owner stopped |
| stopped | any | none | stopped | ignored |

## 6. Ownership

| Element | Attribute or property | Written when | Restored |
| --- | --- | --- | --- |
| input | `accept` | `acceptedFileTypes` set | on update (absent) or destroy, if unchanged |
| input | `multiple` | `allowsMultiple` true | same |
| input | `capture` | `defaultCamera` set | same |
| input | `webkitdirectory` | `acceptDirectory` true | same |
| input | `disabled` | `disabled` option true | on option false or destroy, if unchanged |
| trigger | `disabled` | `disabled` option true | same |
| trigger | `type` | absent only (value `button`) | on destroy, if unchanged |
| wrapper | `data-ui-root` | attach | on destroy |
| wrapper | `data-ui-state` (`disabled` token) | trigger or input disabled | on destroy (projection shared with other contributors) |
| wrapper (element) | `data-ui-ready` | base lifecycle | base |

No `style` is written. No `data-ui-activity` or `data-ui-result` is written (FT-14).

## 7. Acceptance matrix

Each row is one requirement. Each case title starts with the requirement ID. "(element)" and "(attachFileTrigger)" mean the case runs once per variant. Engines: Chromium, Firefox and WebKit, each running the full file.

| ID | Behaviour under test | Cases |
| --- | --- | --- |
| FILE-TRIGGER-001 | Pointer, Enter and Space each open the chooser once for the right input | 6 (3 × 2 variants) |
| FILE-TRIGGER-002 | Single gives one `File`; multiple gives all files in order; `isMultiple()` matches | 4 |
| FILE-TRIGGER-003 | Same file again clears the input (`valueAtClick` is `""`) and delivers again; an earlier `FileList` keeps its file | 4 |
| FILE-TRIGGER-004 | An empty chooser delivers nothing and projects no activity or result; a simulated `cancel` delivers nothing and the trigger still works | 4 |
| FILE-TRIGGER-005 | Absent options write nothing; accept, multiple and camera map; directory maps; a complete update removes; element attributes map; plain wrappers ignore attributes | 10 |
| FILE-TRIGGER-006 | Disabled option blocks both parts; a disabled input blocks the trigger; a simulated change while disabled delivers nothing; clearing restores | 8 |
| FILE-TRIGGER-007 | A selection after disconnect is not delivered; reconnecting gives one delivery, not two | 4 |
| FILE-TRIGGER-008 | A named input contributes its file once; reset clears it with no delivery; a disabled input is left out; a typeless trigger does not submit | 8 |
| FILE-TRIGGER-009 | Options before upgrade (element) and a plain wrapper ignoring properties; the element waits for its trigger and direct attachment rejects a missing one; a complete snapshot reverts; repeated updates keep one chooser and one delivery | 8 |
| FILE-TRIGGER-010 | Duplicate parts or a second attachment refused; stale handles and removed elements do nothing; destroy and removal are idempotent and release everything | 6 |
| FILE-TRIGGER-011 | Two instances stay separate; a nested element keeps its own parts; destroy restores only what it still owns | 6 |
| FILE-TRIGGER-012 | Mounts in forward then reverse order return to the released baseline; the same scene mounted twice delivers once per mount | 4 |

**Total: 72 cases per engine, 216 across three engines.** Run result: 72 passed in each engine (section 8 records the commands). Each row's cases were checked for exact assertions, not "at least zero" or "log is non-empty".

Mutation checks: removing the input reset makes `FILE-TRIGGER-003(a)` fail in both variants; removing the `FileList` snapshot makes `FILE-TRIGGER-003(b)` fail in both variants. Both mutants were reverted before the final run.

## 8. Source differences and evidence gaps

**Differences from React Aria (for the orchestrator to record):** FT-1 (native trigger required), FT-4 (no `display:none`, host hides), FT-9 (snapshot `FileList`), FT-10 (no delivery on empty or cancel; no `null`), FT-12 (`disabled` added), FT-14 (no activity or result), FT-20 (no `ref`). Each is a deliberate departure, not a runtime defect.

**Open decisions (OD):**
- **OD-1** FT-6: accept `ACTIVATE` in `choosing`. Recommendation: accept it.
- **OD-2** FT-8: the `reason` vocabulary (`chooser`, `input`) inside the registered `ui-files` detail `{files, reason}`. Recommendation: keep both values; the registry does not name them.
- **OD-3** FT-9: deliver a copied `FileList`. Recommendation: keep it. It costs one copy per selection and fixes a measured data loss in two of three engines.
- **OD-4** FT-14: no activity or result axes. Recommendation: confirm that the brief's "maintain the axes" means readiness and the `disabled` token only.

**Evidence gaps:**
- **Native cancel is not driven.** Playwright cannot dismiss an operating-system chooser. `FILE-TRIGGER-004(b)` dispatches a `cancel` event on the input, which is simulated and labelled as such. Real engine cancel behaviour is not measured.
- **Firefox fires `cancel` as the chooser opens** under Playwright (measured with event order logs). Whether a user's Firefox does the same is not known. FT-8 handles either order.
- **Disabled delivery is simulated.** `FILE-TRIGGER-006(c)` sets the input's files and dispatches `change` by script. Playwright's `setFiles` on a disabled input was not used.
- **The user-activation rule is not tested.** The browser's requirement that a chooser needs a user action is the browser's, and no case asserts it.
- **Directory and camera are attribute mappings.** The cases assert the native attributes and `isMultiple()`. Chooser UI for directories and cameras is not observed.
- **No assistive technology, touch device or mobile camera was exercised.** Touch is not separately tested. Keyboard activation is Playwright's keyboard.
- **Fieldset ancestors** (FT-13) are noticed only at attach, `refresh()` and the next activation or change. No case covers a fieldset change followed by a token check.
- **Chooser `cancel` ordering in real engines** is not known; the reason flag design (FT-8) is written for either order.

## Orchestrator review (revision 1)

- Accepted: FT-1 (the trigger is a native button; the source accepts any pressable, recorded difference), FT-4 (no `display: none`; the host hides the input), FT-9 and OD-3 (a copied FileList, because Chromium and WebKit empty the input's list on reset and Firefox keeps it), FT-10, FT-12 (brief-required `disabled`), FT-14 and OD-4 (readiness and the disabled token only), FT-8, OD-1 (ACTIVATE accepted while choosing) and OD-2 (`ui-files` reasons `chooser` and `input`).
- Simulated: native cancel (004 b) and a scripted change while disabled (006 c).
