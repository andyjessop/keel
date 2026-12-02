// Seeds a running local Worker with a demo account and two notes.
//   npm run seed -w @keel-notes/worker [-- http://127.0.0.1:8787]
// Safe to run again: the notes use fixed command ids, so a repeat returns the
// original receipts instead of creating duplicates.
const origin = process.argv[2] ?? "http://127.0.0.1:8787";
const account = {
  name: "Ada",
  email: "ada@example.com",
  password: "keel-demo-1",
};
const notes = [
  {
    key: "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a01",
    title: "Apples",
    body: "Pick some from the orchard.",
  },
  {
    key: "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a02",
    title: "Shopping",
    body: "Milk, bread, eggs.",
  },
];

let cookie = "";
async function call(method, path, { json, headers } = {}) {
  const response = await fetch(new URL(path, origin), {
    method,
    headers: {
      origin,
      ...(json === undefined ? {} : { "content-type": "application/json" }),
      ...(cookie ? { cookie } : {}),
      ...headers,
    },
    body: json === undefined ? undefined : JSON.stringify(json),
  });
  const set = response.headers.getSetCookie().map((c) => c.split(";")[0]);
  if (set.length > 0) {
    cookie = set.join("; ");
  }
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : undefined };
}

let session = await call("POST", "/api/session/sign-up", { json: account });
if (session.status === 409) {
  session = await call("POST", "/api/session", {
    json: { email: account.email, password: account.password },
  });
}
if (session.status >= 300) {
  throw new Error(`Could not sign in: ${JSON.stringify(session.body)}`);
}
for (const { key, ...note } of notes) {
  const created = await call("POST", "/api/notes", {
    json: note,
    headers: {
      "idempotency-key": key,
      "x-csrf-token": session.body.csrfToken,
    },
  });
  if (created.status !== 201) {
    throw new Error(
      `Could not create ${note.title}: ${JSON.stringify(created.body)}`,
    );
  }
  console.log(
    `${note.title}: ${created.body.noteId} (revision ${created.body.revision})`,
  );
}
console.log(`Signed in as ${account.email} with password ${account.password}.`);
