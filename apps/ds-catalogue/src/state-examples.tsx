import { useEffect, useReducer } from "react";
import { Badge } from '@keel/ds/badge';
import { Button } from '@keel/ds/button';
import { Combobox } from '@keel/ds/combobox';
import { CopyButton } from '@keel/ds/copy-button';
import { Empty } from '@keel/ds/empty';
import { IconButton } from '@keel/ds/icon-button';
import { MultiSelect } from '@keel/ds/multi-select';
import { Stack } from '@keel/ds/stack';
import { TextField } from '@keel/ds/text-field';
import { DataTable } from '@keel/ds/data-table';

type Save =
  | { phase: "editing" | "failed" | "saved" }
  | { phase: "saving"; name: string };
type SaveEvent =
  | { type: "edit" | "complete" }
  | { type: "submit"; name: string };
function save(state: Save, event: SaveEvent): Save {
  switch (event.type) {
    case "edit":
      return state.phase === "saving" ? state : { phase: "editing" };
    case "submit":
      return state.phase === "saving"
        ? state
        : { phase: "saving", name: event.name };
    case "complete":
      if (state.phase !== "saving") return state;
      return {
        phase: state.name.toLowerCase() === "keel" ? "failed" : "saved",
      };
  }
}

export function SaveExample() {
  const [state, send] = useReducer(save, { phase: "editing" });
  useEffect(() => {
    if (state.phase !== "saving") return;
    const timer = setTimeout(() => send({ type: "complete" }), 650);
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        send({
          type: "submit",
          name: String(new FormData(event.currentTarget).get("name")).trim(),
        });
      }}
    >
      <Stack>
        <TextField
          name="name"
          label="Project name"
          required
          hint="Keel is already taken."
          defaultValue="Keel"
          readOnly={state.phase === "saving"}
          onChange={() => send({ type: "edit" })}
          error={state.phase === "failed" && "Choose another project name."}
          success={state.phase === "saved" && "Project saved."}
        />
        <Button type="submit" loading={state.phase === "saving"}>
          Save project
        </Button>
      </Stack>
    </form>
  );
}

export function CopyRetryExample() {
  const [phase, send] = useReducer(
    (_state: "first" | "retry" | "done", event: "failed" | "copied") =>
      event === "failed" ? ("retry" as const) : ("done" as const),
    "first",
  );
  return (
    <Stack>
      <CopyButton
        value="npm run dev"
        label="Copy command"
        copyText={async (text) => {
          if (phase === "first") throw new Error("Example clipboard rejection");
          await navigator.clipboard.writeText(text);
        }}
        onCopyError={() => send("failed")}
        onCopied={() => send("copied")}
      />
      <small role="status">
        {phase === "retry"
          ? "Copy failed. Use the copy button to retry."
          : phase === "done"
            ? "Command copied."
            : "The first attempt demonstrates a clipboard failure."}
      </small>
    </Stack>
  );
}

const teams = [
  { value: "design", label: "Design", group: "Product" },
  { value: "research", label: "Research", group: "Product" },
  { value: "platform", label: "Platform engineering", group: "Engineering" },
  {
    value: "archive",
    label: "Archived team",
    group: "Engineering",
    disabled: true,
  },
];
export function TeamSelection() {
  const [submitted, submit] = useReducer(
    (_state: string | null, values: FormDataEntryValue[]) =>
      values.length ? values.join(", ") : "None",
    null,
  );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit(new FormData(event.currentTarget).getAll("team"));
      }}
    >
      <Stack>
        <MultiSelect
          label="Teams"
          name="team"
          options={teams}
          defaultValue={["design"]}
        />
        <div className="demo-row">
          <Button type="submit">Show selected IDs</Button>
          <Button type="reset" variant="outline">
            Reset
          </Button>
        </div>
        {submitted !== null && (
          <small role="status">Submitted: {submitted}</small>
        )}
      </Stack>
    </form>
  );
}

type Lookup = "failed" | "loading" | "ready";
function lookup(state: Lookup, event: "retry" | "loaded"): Lookup {
  if (event === "retry" && state === "failed") return "loading";
  if (event === "loaded" && state === "loading") return "ready";
  return state;
}
export function LookupExample() {
  const [state, send] = useReducer(lookup, "failed");
  useEffect(() => {
    if (state !== "loading") return;
    const timer = setTimeout(() => send("loaded"), 500);
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <Combobox
      label="Team lookup"
      searchable
      clearable
      options={state === "ready" ? teams : []}
      lookupError={
        state === "failed" ? "Teams could not be loaded." : undefined
      }
      onRetry={() => send("retry")}
      loading={state === "loading"}
    />
  );
}

export function FilteredTable() {
  const [filter, change] = useReducer(
    (_filter: string, value: string) => value,
    "",
  );
  return (
    <Stack>
      <TextField
        label="Filter teams"
        value={filter}
        onChange={(event) => change(event.target.value)}
        controlSize="small"
      />
      <DataTable
        caption="Teams"
        stickyHeader
        rowKey={(row) => row.value}
        rows={teams.filter((team) =>
          team.label.toLowerCase().includes(filter.toLowerCase()),
        )}
        emptyContent={
          <Empty
            title="No matching teams"
            action={<Button onClick={() => change("")}>Clear filters</Button>}
          />
        }
        columns={[
          {
            key: "name",
            header: "Name",
            value: (row) => row.label,
            sortable: true,
          },
          {
            key: "status",
            header: "Status",
            value: (row) => (row.disabled ? "Archived" : "Active"),
            render: (row) => (
              <Badge variant="dot" tone={row.disabled ? "neutral" : "success"}>
                {row.disabled ? "Archived" : "Active"}
              </Badge>
            ),
          },
        ]}
      />
    </Stack>
  );
}

export function BusyActions() {
  return (
    <div className="demo-row">
      <Button loading>Save</Button>
      <IconButton loading aria-label="Save changes">
        <span aria-hidden="true">✓</span>
      </IconButton>
    </div>
  );
}
