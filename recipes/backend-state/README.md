# A timed hold: machine, table and guarded write

A small lifecycle that a Worker owner has to get right: a person takes a hold on something for a while, can renew it or confirm it before the deadline, and loses it if the deadline passes first. It has nothing to do with Notes (which has no timed lifecycle) or with any product. It was distilled from a booking app's place hold, which was built from these skills and then reported what was missing, and it holds the pieces that app had to work out for itself.

| File | What it is |
| --- | --- |
| `machine.ts` | The pure XState 5 machine and `decide(stored, event)`. It rebuilds the machine from the stored record with `resolveState`, takes the event (which carries `now`), runs `transition` and returns a verdict and the next record. It reads no clock and writes nothing. Also `holdRecord`, the Zod shape of what is stored. |
| `table.ts` | The transition table as data: 23 rows, each one stored record, one event, the verdict and the record that must follow. It is the table in the `keel-backend-state` skill's `transition-table.md` (`skill://global/keel-backend-state/transition-table.md`) in a form a program can run. |
| `store.ts` | The same table enforced in SQL on `node:sqlite`: the schema with its check constraints, one guarded write per event, `execute` (read, decide, write), `timerFor` (what to schedule after a commit) and `sweep` (the repair path). |
| `check.ts` | Drives every row through the machine, then through SQL alone, then through read-decide-write. Then tells the stories that tables can't: restarts between steps, a stale timer, a lost timer, two writers racing. |

## Run it

From the Keel repository root, with the normal install:

```sh
npm run check:examples        # every recipe, this one included
node --experimental-strip-types --disable-warning=ExperimentalWarning recipes/backend-state/check.ts
```

`npm run check` runs the first as one of its steps, so a change to the machine, the table or the SQL that breaks any row fails the repository's check. The example's imports resolve `xstate` and `zod` from the root `node_modules`. To run it outside the repository, copy this folder, `npm install xstate@5.33.4 zod@4.6.5 typescript @types/node` there, and use Node 22.13 or later (for `node:sqlite` without a flag) with the command above. `tsc -p tsconfig.json` type-checks it.

## What each part proves

- **The machine decides.** Each row's verdict and next record come out of `decide`. The check also calls `decide` twice and compares, and confirms it did not change the record it was given, because a decision that depends on anything but its inputs can't be repeated after a restart.
- **SQL enforces.** For each row the check seeds the table with the row's record and gives `guardedWrite` only the event and the generation it supposedly read, without the machine. The write must happen exactly when the table grants the event, and the stored row must then equal the row's next record. So the two descriptions of the lifecycle, the machine and the SQL, cannot drift apart without a row failing. In a Worker the second half of this check runs against real D1 (`getPlatformProxy`; see the `keel-add-tests` skill) with the same rows.
- **A restart loses nothing.** The stories close the database and reopen it between every step. Each call rebuilds the machine from the stored record, so there is nothing to lose.
- **A stale timer is ignored.** A timer names the generation it was scheduled for. After a renewal the first period's timer finds a different generation and changes nothing.

## Break it to see it fail

Two edits, each of which the check must catch. Restore them afterwards. Both were tried when this example was written.

- In `machine.ts`, delete the `context.generation !== event.generation ||` line from the `obsoleteExpiry` guard. The machine then lets a late timer for an older hold release the current one. Five checks fail: the machine rows "held, expiry for an older generation, late" and "held, expiry for a newer generation", the same two rows through read-decide-write, and the restart story. The "SQL alone" rows still pass, because the SQL has its own generation guard, which is the reason for having both layers.
- In `store.ts`, change the expiry's `.run({ id, generation: event.generation, ... })` to use `readGeneration`. The SQL then trusts whatever generation the caller read a moment ago instead of the one its timer names. The two "SQL alone" rows for an older and a newer generation fail even though the machine is right.
