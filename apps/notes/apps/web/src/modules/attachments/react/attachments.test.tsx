// @vitest-environment happy-dom

import { createFakeLiveClient } from "@keel/live/client";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, expect, it } from "vitest";

import { createTestRouter } from "../../../router.ts";
import { createAppStore } from "../../../store.ts";
import { AttachmentsSection } from "../react.tsx";

afterEach(cleanup);

const ready = (id: string, fileName: string, size: number) => ({
  id,
  noteId: "n1",
  fileName,
  contentType: "text/plain",
  size,
  status: "ready",
});

interface Call {
  method: string;
  path: string;
  body: string | null;
}

/** A real store whose fetch answers by path, and remembers what it was asked. */
function setup(answers: Record<string, () => Response>) {
  const calls: Call[] = [];
  const fetch = (async (input: URL, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const path = new URL(input).pathname;
    calls.push({
      method,
      path,
      body: typeof init?.body === "string" ? init.body : null,
    });
    const answer = answers[`${method} ${path}`];
    return answer ? answer() : new Response("{}", { status: 599 });
  }) as unknown as typeof globalThis.fetch;
  const store = createAppStore({
    router: createTestRouter(),
    origin: "http://keel.test",
    fetch,
    live: createFakeLiveClient(),
  });
  // A session, so there is a CSRF token to send: what the session query's success looks like to the store.
  store.dispatch({
    type: "api/executeQuery/fulfilled",
    payload: { user: { id: "u1", name: "Ada" }, csrfToken: "csrf-1" },
    meta: {
      requestId: "session-1",
      requestStatus: "fulfilled",
      arg: { type: "query", endpointName: "session", originalArgs: undefined },
    },
  });
  return { store, calls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

it("lists each attachment with its size and a Download link named after it", async () => {
  const { store } = setup({
    "GET /api/notes/n1/attachments": () =>
      json({
        items: [
          ready("a1", "plan.pdf", 300 * 1024),
          ready("a2", "tiny.txt", 12),
        ],
      }),
  });
  render(
    <Provider store={store}>
      <AttachmentsSection noteId="n1" />
    </Provider>,
  );

  const list = await screen.findByRole("list", { name: "Attachments" });
  const rows = within(list).getAllByRole("listitem");
  expect(rows).toHaveLength(2);
  expect(within(rows[0] as HTMLElement).getByText("plan.pdf")).toBeTruthy();
  expect(within(rows[0] as HTMLElement).getByText("300 KiB")).toBeTruthy();
  expect(within(rows[1] as HTMLElement).getByText("12 B")).toBeTruthy();
  const link = screen.getByRole("link", { name: "Download plan.pdf" });
  expect(link.getAttribute("href")).toBe("/api/attachments/a1/content");
  expect(screen.getByLabelText("Attach a file")).toBeTruthy();
});

it("leaves the app for the attachment's address when Download is pressed", async () => {
  const { store } = setup({
    "GET /api/notes/n1/attachments": () =>
      json({ items: [ready("a1", "plan.pdf", 10)] }),
  });
  render(
    <Provider store={store}>
      <AttachmentsSection noteId="n1" />
    </Provider>,
  );
  fireEvent.click(
    await screen.findByRole("link", { name: "Download plan.pdf" }),
  );
  expect(store.getState().router.departure?.url).toBe(
    "/api/attachments/a1/content",
  );
});

it("says nothing is attached, and says when the list could not be loaded, with a way to try again", async () => {
  const empty = setup({
    "GET /api/notes/n1/attachments": () => json({ items: [] }),
  });
  render(
    <Provider store={empty.store}>
      <AttachmentsSection noteId="n1" />
    </Provider>,
  );
  expect(
    await screen.findByText("Nothing is attached to this note."),
  ).toBeTruthy();
  cleanup();

  let answers = 0;
  const broken = setup({
    "GET /api/notes/n1/attachments": () =>
      answers++ === 0 ? json({ nope: true }, 500) : json({ items: [] }),
  });
  render(
    <Provider store={broken.store}>
      <AttachmentsSection noteId="n1" />
    </Provider>,
  );
  const alert = await screen.findByRole("alert");
  expect(
    within(alert).getByText("The attachments could not be loaded"),
  ).toBeTruthy();
  fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
  expect(
    await screen.findByText("Nothing is attached to this note."),
  ).toBeTruthy();
});

it("starts an upload when a file is chosen, shows why it failed, and lets the person dismiss it", async () => {
  const { store, calls } = setup({
    "GET /api/notes/n1/attachments": () => json({ items: [] }),
    "POST /api/notes/n1/attachments": () =>
      new Response(
        JSON.stringify({
          type: "about:blank",
          title: "Content Too Large",
          status: 413,
          code: "too_large",
          detail:
            "That file is larger than 10 MiB, the most an attachment can be.",
          requestId: "req-9",
        }),
        {
          status: 413,
          headers: { "content-type": "application/problem+json" },
        },
      ),
  });
  render(
    <Provider store={store}>
      <AttachmentsSection noteId="n1" />
    </Provider>,
  );
  await screen.findByText("Nothing is attached to this note.");

  const input = screen.getByLabelText("Attach a file") as HTMLInputElement;
  const file = new File(["hello"], "hello.txt", { type: "text/plain" });
  fireEvent.change(input, { target: { files: [file] } });

  const alert = await screen.findByRole("alert");
  expect(within(alert).getByText("hello.txt")).toBeTruthy();
  expect(alert.textContent).toContain(
    "That file is larger than 10 MiB, the most an attachment can be.",
  );
  expect(alert.textContent).toContain("Reference: req-9");
  // The reservation named the file the browser hashed.
  const reserve = calls.find((call) => call.method === "POST");
  expect(JSON.parse(reserve?.body ?? "{}")).toEqual({
    fileName: "hello.txt",
    contentType: "text/plain",
    size: 5,
    sha256: "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
  });
  expect(within(alert).getByRole("button", { name: "Try again" })).toBeTruthy();

  fireEvent.click(within(alert).getByRole("button", { name: "Dismiss" }));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
});

it("keeps focus on the attach control after a file is chosen, so a keyboard user can attach another", async () => {
  const { store } = setup({
    "GET /api/notes/n1/attachments": () => json({ items: [] }),
    "POST /api/notes/n1/attachments": () => json({ nope: true }, 500),
  });
  render(
    <Provider store={store}>
      <AttachmentsSection noteId="n1" />
    </Provider>,
  );
  await screen.findByText("Nothing is attached to this note.");

  const first = screen.getByLabelText("Attach a file") as HTMLInputElement;
  first.focus();
  expect(document.activeElement).toBe(first);
  fireEvent.change(first, {
    target: {
      files: [new File(["hello"], "hello.txt", { type: "text/plain" })],
    },
  });

  // The input is replaced so the same file can be chosen again, and the new one
  // has the focus the old one had.
  await waitFor(() => {
    const next = screen.getByLabelText("Attach a file");
    expect(next).not.toBe(first);
    expect(document.activeElement).toBe(next);
  });
  // It is a fresh, empty control, ready for another choice.
  expect(
    (screen.getByLabelText("Attach a file") as HTMLInputElement).files,
  ).toHaveLength(0);
});
