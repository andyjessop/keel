import { Select as StyledSelect } from '../../../packages/ds/src/react/select';
import { CopyButton } from "../../../packages/ds/src/react/copy-button";
import { createRef, useRef, useState } from "react";
import { render } from "vitest-browser-react";
import { userEvent } from "vitest/browser";
import { TextField } from '../../../packages/ds/src/presentation/text-field';
import { Select } from '../../../packages/ds/src/presentation/native-select';
import { Checkbox } from '../../../packages/ds/src/presentation/checkbox';
import { Rating } from '../../../packages/ds/src/presentation/rating';
import { MultiSelect } from "../../../packages/ds/src/react/multi-select";
import { Menu } from "../../../packages/ds/src/react/menu";
import { Tooltip } from "../../../packages/ds/src/react/tooltip";
import { ConfirmDialog } from "../../../packages/ds/src/react/confirm-dialog";
import { Dialog, type Visibility } from '../../../packages/ds/src/react/dialog';
import { Tabs } from "../../../packages/ds/src/react/tabs";
import { Tree } from '../../../packages/ds/src/react/tree';
import { TreeItem } from '../../../packages/ds/src/react/tree-item';
import { Combobox } from "../../../packages/ds/src/react/combobox";
import { Popover } from "../../../packages/ds/src/react/popover";
import { PasswordInput } from "../../../packages/ds/src/react/password-input";
import { TagsInput } from "../../../packages/ds/src/react/tags-input";
import { ToastViewport } from '../../../packages/ds/src/react/toast-viewport';
import { createToastStore } from '../../../packages/ds/src/react/toast-store';
import "../../../packages/ds/src/css/index.css";
const old = [{ value: "old", label: "Old result" }];
const fresh = [{ value: "new", label: "New result" }];
const data = (key: string) =>
  new FormData(document.querySelector("form")!).get(key);

it("changing loading keeps the same edited input and its focus", async () => {
  const view = (loading: boolean) => (
    <form>
      <TextField
        label="Name"
        name="name"
        defaultValue="initial"
        loading={loading}
      />
    </form>
  );
  const s = await render(view(false));
  const input = s.getByRole("textbox");
  await input.fill("draft");
  const before = input.element();
  await s.rerender(view(true));
  expect(input.element()).toBe(before);
  expect(data("name")).toBe("draft");
  await s.rerender(view(false));
  expect(input.element()).toBe(before);
  expect(data("name")).toBe("draft");
  expect(document.activeElement).toBe(input.element());
});
it("HTML Select posts a fallback when a controlled ID is missing", async () => {
  const view = (items: typeof old) => (
    <form>
      <Select value="old" name="choice" onChange={() => {}}>
        {items.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </form>
  );
  const s = await render(view(old));
  expect(data("choice")).toBe("old");
  await s.rerender(view(fresh));
  expect(data("choice")).toBe("new");
});
it("old options cannot commit during a new lookup", async () => {
  const view = (loading: boolean) => (
    <form>
      <Combobox name="id" label="City" options={old} loading={loading} />
    </form>
  );
  const s = await render(view(false));
  const input = s.getByRole("combobox");
  await input.fill("new query");
  await s.rerender(view(true));
  await userEvent.keyboard("{ArrowDown}{Enter}");
  expect(data("id")).toBe("");
});
it("the lookup owner keeps newer results when an old request finishes", async () => {
  const pending = new Map<string, (items: typeof old) => void>();
  function LookupHost() {
    const [options, publish] = useState<typeof old>([]);
    const current = useRef(0);
    return (
      <form>
        <Combobox
          name="id"
          label="City"
          options={options}
          onInputValueChange={(e) => {
            if (e.reason === "input") {
              const attempt = ++current.current;
              const results = new Promise<typeof old>((resolve) =>
                pending.set(e.value, resolve),
              );
              void results.then(items => { if (attempt === current.current) publish(items); });
            }
          }}
        />
      </form>
    );
  }
  const s = await render(<LookupHost />);
  const input = s.getByRole("combobox");
  await input.fill("first");
  await input.fill("second");
  pending.get("second")!(fresh);
  await expect
    .element(s.getByRole("option", { name: "New result" }))
    .toBeVisible();
  pending.get("first")!(old);
  await expect
    .element(s.getByRole("option", { name: "Old result" }))
    .not.toBeInTheDocument();
  await expect.element(input).toHaveValue("second");
  await userEvent.keyboard("{ArrowDown}{Enter}");
  expect(data("id")).toBe("new");
});
it("vetoing a keyboard selection does not submit the form", async () => {
  const submit = vi.fn(),
    veto = vi.fn(() => false);
  const s = await render(
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Combobox name="id" label="Fruit" options={old} onValueChange={veto} />
      <button type="submit">Save</button>
    </form>,
  );
  await s.getByRole("combobox").click();
  await userEvent.keyboard("{ArrowDown}{Enter}");
  expect(veto).toHaveBeenCalledTimes(1);
  expect(submit).not.toHaveBeenCalled();
  expect(data("id")).toBe("");
});
it("a deferred controlled selection retains its known label", async () => {
  const change = vi.fn();
  const view = (value: string | null, options: typeof old) => (
    <form>
      <Combobox
        name="id"
        label="City"
        value={value}
        options={options}
        onValueChange={change}
      />
    </form>
  );
  const s = await render(view(null, old));
  const input = s.getByRole("combobox");
  await input.click();
  await userEvent.keyboard("{ArrowDown}{Enter}");
  expect(change).toHaveBeenCalledWith(
    expect.objectContaining({ label: "Old result" }),
  );
  await s.rerender(view("old", fresh));
  expect(data("id")).toBe("old");
  expect((input.element() as HTMLInputElement).value).toBe("Old result");
});
it("one outside click issues one close request in a controlled combobox", async () => {
  const change = vi.fn();
  const s = await render(
    <>
      <Combobox label="City" open options={old} onOpenChange={change} />
      <button style={{ position: "fixed", right: 20, bottom: 20 }}>
        Outside
      </button>
    </>,
  );
  await s.getByRole("combobox").click();
  change.mockClear();
  await s.getByRole("button", { name: "Outside" }).click();
  expect(change.mock.calls).toEqual([[false]]);
});
it("controlled dialog requests opening and waits for its owner", async () => {
  const ref = createRef<Visibility>();
  const change = vi.fn();
  const s = await render(
    <Dialog open={false} ref={ref} title="Editor" onOpenChange={change} />,
  );
  ref.current!.show();
  expect(document.querySelector("dialog")!.open).toBe(false);
  expect(change.mock.calls).toEqual([[true]]);
  await s.rerender(<Dialog open ref={ref} title="Editor" onOpenChange={change}/>);
  ref.current!.hide();
  expect(document.querySelector("dialog")!.open).toBe(true);
  expect(change.mock.calls).toEqual([[true], [false]]);
});
it("changing dialog modality reconfigures the open native dialog", async () => {
  const s = await render(<Dialog open modal={false} title="Editor" />);
  await s.rerender(<Dialog open modal title="Editor" />);
  expect(document.querySelector("dialog")!.open).toBe(true);
  expect(document.querySelector(":modal")).toBe(document.querySelector("dialog"));
});
it("Escape goes to the last opened controlled popover", async () => {
  const a = vi.fn(),
    b = vi.fn();
  const view = (open: boolean) => (
    <>
      <Popover label="A" trigger="A" open onOpenChange={a}>
        first
      </Popover>
      <Popover label="B" trigger="B" open={open} onOpenChange={b}>
        second
      </Popover>
    </>
  );
  const s = await render(view(false));
  await s.rerender(view(true));
  expect(document.querySelectorAll(":popover-open")).toHaveLength(2);
  await userEvent.keyboard("{Escape}");
  expect(a).not.toHaveBeenCalled();
  expect(b.mock.calls).toEqual([[false]]);
  await s.rerender(view(false));
  await userEvent.keyboard("{Escape}");
  expect(a.mock.calls).toEqual([[false]]);
});
it("removing a focused tab focuses its replacement", async () => {
  const view = (values: string[]) => (
    <Tabs
      label="Tabs"
      items={values.map((value) => ({ value, label: value, content: value }))}
    />
  );
  const s = await render(view(["A", "B"]));
  s.getByRole("tab", { name: "B" }).element().focus();
  await s.rerender(view(["A"]));
  await expect.element(s.getByRole("tab", { name: "A" })).toHaveFocus();
  expect(s.getByRole("tab").element().tabIndex).toBe(0);
});
it("removing a focused tree item focuses its replacement", async () => {
  const view = (values: string[]) => (
    <Tree label="Tree">
      {values.map((id) => (
        <TreeItem key={id} id={id} label={id} />
      ))}
    </Tree>
  );
  const s = await render(view(["A", "B"]));
  s.getByRole("treeitem", { name: "B" }).element().focus();
  await s.rerender(view(["A"]));
  await expect
    .element(s.getByRole("treeitem"))
    .toHaveAttribute("tabindex", "0");
  await expect.element(s.getByRole("treeitem", { name: "A" })).toHaveFocus();
});
it("a mixed checkbox retains the accepted mixed state", async () => {
  const s = await render(
    <Checkbox checked={false} indeterminate onChange={() => {}} />,
  );
  const input = s.getByRole("checkbox");
  await input.click();
  expect((input.element() as HTMLInputElement).checked).toBe(false);
  expect((input.element() as HTMLInputElement).indeterminate).toBe(true);
});
it("a newer reveal request supersedes a deferred reset", async () => {
  const visible = vi.fn();
  const s = await render(
    <form>
      <PasswordInput label="Password" onVisibleChange={visible} />
    </form>,
  );
  document.querySelector("form")!.reset();
  (s.getByRole("button").element() as HTMLButtonElement).click();
  await new Promise(resolve => setTimeout(resolve, 30));
  expect(visible.mock.calls).toEqual([[true]]);
  await expect
    .poll(() => document.querySelector("input")!.type)
    .toBe("text");
});
it("a paused toast resumes after its viewport is unmounted", async () => {
  const store = createToastStore();
  store.push({ message: "hello", duration: 350 });
  try {
    const s = await render(<ToastViewport store={store} />);
    await s.getByRole("button").element().focus();
    await s.rerender(<span />);
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(store.getSnapshot()).toHaveLength(0);
  } finally {
    store.destroy();
  }
});
it("destroying a mounted toast store clears its viewport", async () => {
  const store = createToastStore();
  store.push({ message: "hello" });
  const s = await render(<ToastViewport store={store} />);
  store.destroy();
  expect(store.getSnapshot()).toHaveLength(0);
  await expect.element(s.getByText("hello", { exact: true })).not.toBeInTheDocument();
});
it("the tag draft clears before the controlled owner supplies new tags", async () => {
  const change = vi.fn();
  const s = await render(
    <form>
      <TagsInput name="tag" label="Tag" value={[]} onValueChange={change} />
    </form>,
  );
  const input = s.getByRole("textbox");
  await input.fill("Draft");
  await userEvent.keyboard("{Enter}");
  expect(change.mock.calls).toEqual([[["Draft"]]]);
  expect(data("tag")).toBeNull();
  expect((input.element() as HTMLInputElement).value).toBe("");
});
it("an out-of-range rating is neither filled nor submitted", async () => {
  const view = (max: number) => (
    <form>
      <Rating label="Rate" name="rate" value={5} max={max} />
    </form>
  );
  const s = await render(view(5));
  expect(data("rate")).toBe("5");
  await s.rerender(view(3));
  expect(data("rate")).toBeNull();
  expect(document.querySelectorAll('[data-filled="true"]')).toHaveLength(0);
});
it("the idle label follows the accepted selection after a query veto", async () => {
  const s = await render(
    <form>
      <Combobox
        name="id"
        label="City"
        options={[...old, ...fresh]}
        defaultValue="old"
        onInputValueChange={(e) => e.reason !== "select"}
      />
    </form>,
  );
  const input = s.getByRole("combobox");
  await input.click();
  await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");
  expect(data("id")).toBe("new");
  expect((input.element() as HTMLInputElement).value).toBe("New result");
  expect(input.element().getAttribute("aria-expanded")).toBe("false");
});
it("two pill additions before the parent acknowledges either request share the same starting value", async () => {
  const change = vi.fn();
  const view = (value: string[]) => (
    <form>
      <MultiSelect
        value={value}
        name="id"
        options={[...old, ...fresh]}
        label="City"
        onValueChange={change}
      />
    </form>
  );
  const s = await render(view([]));
  const input = s.getByRole("combobox");
  await input.click();
  await s.getByRole("option", { name: "Old result" }).click();
  await input.click();
  await s.getByRole("option", { name: "New result" }).click();
  expect(change.mock.calls.map(([r]) => r.value)).toEqual([["old"], ["new"]]);
  await s.rerender(view(change.mock.calls[1][0].value));
  expect(new FormData(document.querySelector("form")!).getAll("id")).toEqual([
    "new",
  ]);
});
it("loading takes precedence over a previous error and retry", async () => {
  const s = await render(
    <Combobox
      label="City"
      options={old}
      lookupError="Failed"
      onRetry={() => {}}
      loading
      open
    />,
  );
  expect(s.getByRole("button", { name: "Retry lookup" }).elements()).toHaveLength(0);
  expect(s.getByRole("listbox").element().getAttribute("aria-busy")).toBe(
    "true",
  );
  expect(s.getByRole("option").elements()).toHaveLength(0);
});
it("a pending promise blocks repeat confirmation and its late rejection cannot affect a reopened dialog", async () => {
  let reject!: (error: Error) => void;
  const operation = new Promise((_, fail) => { reject = fail; });
  const change = vi.fn(() => operation);
  const onError = vi.fn();
  const view = (open: boolean) => (
    <ConfirmDialog
      open={open}
      title="Confirm"
      confirmLabel="Proceed"
      onConfirm={change}
      onConfirmError={onError}
    />
  );
  const s = await render(view(true));
  const button = s.getByRole("button", { name: "Proceed" });
  await button.click();
  const pending = s.getByRole("button", {name: "Pending"});
  await expect.element(pending).toBeDisabled();
  (pending.element() as HTMLButtonElement).click();
  expect(change).toHaveBeenCalledTimes(1);
  await s.rerender(view(false));
  await s.rerender(view(true));
  reject(new Error("superseded"));
  await expect.element(button).toBeEnabled();
  expect(onError).not.toHaveBeenCalled();
});
it("only the last opened tooltip receives Escape", async () => {
  const a = vi.fn(),
    b = vi.fn();
  await render(
    <>
      <Tooltip label="A" open onOpenChange={a}>
        a
      </Tooltip>
      <Tooltip label="B" open onOpenChange={b}>
        b
      </Tooltip>
    </>,
  );
  await userEvent.keyboard("{Escape}");
  expect(a).not.toHaveBeenCalled();
  expect(b.mock.calls).toEqual([[false]]);
});
it("a busy native file input keeps its chosen file", async () => {
  const view = (loading: boolean) => (
    <form>
      <TextField name="upload" type="file" loading={loading} label="Upload" />
    </form>
  );
  const s = await render(view(false));
  const input = s.getByLabelText("Upload");
  await input.upload(new File(["hello"], "draft.txt", { type: "text/plain" }));
  expect((data("upload") as File).name).toBe("draft.txt");
  await s.rerender(view(true));
  expect((data("upload") as File).name).toBe("draft.txt");
});
it("a controlled combobox preserves its highlight when its owner declines Escape", async () => {
  const change = vi.fn();
  const s = await render(
    <Combobox label="City" options={old} open onOpenChange={change} />,
  );
  const input = s.getByRole("combobox");
  await input.click();
  await userEvent.keyboard("{ArrowDown}");
  await expect.element(input).toHaveAttribute("aria-activedescendant");
  await userEvent.keyboard("{Escape}");
  expect(change.mock.calls).toEqual([[false]]);
  await expect.element(input).toHaveAttribute("aria-expanded", "true");
  await expect.element(input).toHaveAttribute("aria-activedescendant");
});
it("Enter cannot submit the previous ID while the popup is awaiting results", async () => {
  const submitted = vi.fn();
  const s = await render(
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submitted(data("id"));
      }}
    >
      <Combobox
        label="City"
        options={[]}
        defaultValue="old"
        name="id"
        loading
      />
      <button type="submit">Save</button>
    </form>,
  );
  await s.getByRole("combobox").fill("new search");
  await userEvent.keyboard("{Enter}");
  expect(submitted).not.toHaveBeenCalled();
  expect(data("id")).toBe("old");
});
it("a menu regroup restores focus to the replacement with the same ID", async () => {
  const view = (group: string) => (
    <Menu
      label="Actions"
      open
      items={[
        { id: "one", label: "One", group },
        { id: "two", label: "Two", group: "Other" },
      ]}
    />
  );
  const s = await render(view("First"));
  const item = s.getByRole("menuitem", { name: "One" });
  await expect.element(item).toHaveFocus();
  const original = item.element();
  await s.rerender(view(""));
  expect(item.element()).not.toBe(original);
  await expect.element(item).toHaveFocus();
});
it("a replacement value waits for the issued copy before it can start a second write", async () => {
  let destination = "";
  const pending = new Map<string, () => void>();
  const copied = vi.fn();
  const write = async (text: string) => {
    await new Promise<void>((resolve) => pending.set(text, resolve));
    destination = text;
  };
  const view = (value: string) => (
    <CopyButton value={value} label="Copy" copyText={write} onCopied={copied} />
  );
  const s = await render(view("first"));
  await s.getByRole("button").click();
  await s.rerender(view("second"));
  await expect.element(s.getByRole("button")).toBeDisabled();
  expect(pending.has("second")).toBe(false);
  pending.get("first")!();
  await expect.element(s.getByRole("button")).toBeEnabled();
  expect(copied).not.toHaveBeenCalled();
  await s.getByRole("button").click();
  pending.get("second")!();
  await expect.element(s.getByRole("button")).toHaveAttribute("data-copied");
  expect(destination).toBe("second");

  expect(copied).toHaveBeenCalledTimes(1);
  expect(s.getByRole("button").element()).toHaveAttribute("data-copied");
});
it("MultiSelect can display authoritative remote matches", async () => {
  const s = await render(<MultiSelect label="Airports" options={[]} filterOptions={false} />);
  const input = s.getByRole("combobox");
  await input.fill("LHR");
  await s.rerender(
    <MultiSelect
      label="Airports"
      filterOptions={false}
      options={[{ value: "LHR", label: "Heathrow" }]}
    />,
  );
  await expect.element(s.getByRole("option", {name: "Heathrow"})).toBeVisible();
});
it("resetting resolves a default ID against current options", async () => {
  const changed = vi.fn();
  const view = (options: typeof old) => (
    <form>
      <Combobox
        label="City"
        name="id"
        defaultValue="old"
        options={options}
        onValueChange={changed}
      />
    </form>
  );
  const s = await render(view([]));
  await s.rerender(view(old));
  await expect.element(s.getByRole("combobox")).toHaveValue("Old result");
  document.querySelector("form")!.reset();
  await expect
    .poll(() => changed.mock.calls.map(([r]) => [r.reason, r.value, r.label]))
    .toEqual([["reset", "old", "Old result"]]);
  await expect.element(s.getByRole("combobox")).toHaveValue("Old result");
  expect(data("id")).toBe("old");
});
it("Tab cannot accept a stale highlight in the public single Select", async () => {
  const view = (loading: boolean) => (
    <form>
      <StyledSelect name="id" label="City" options={old} loading={loading} />
      <button type="button">Next</button>
    </form>
  );
  const s = await render(view(false));
  const input = s.getByRole("combobox");
  input.element().focus();
  await userEvent.keyboard("{ArrowDown}");
  await expect.element(input).toHaveAttribute("aria-activedescendant");
  await s.rerender(view(true));
  await userEvent.keyboard("{Tab}");
  expect(data("id")).toBe("");
});

it("replacing items after focus leaves a composite preserves external focus", async () => {
  const view = (values: string[]) => (
    <>
      <Tabs label="Tabs" items={values.map(value => ({ value, label: value, content: value }))} />
      <Tree label="Tree">
        {values.map(id => <TreeItem key={id} id={id} label={id} />)}
      </Tree>
      <button>Outside</button>
    </>
  );
  const screen = await render(view(["A", "B"]));
  const outside = screen.getByRole("button", { name: "Outside" });
  screen.getByRole("tab", { name: "B" }).element().focus();
  screen.getByRole("treeitem", { name: "B" }).element().focus();
  outside.element().focus();
  await screen.rerender(view(["A"]));
  await expect.element(outside).toHaveFocus();
});
