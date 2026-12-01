/** Server responses shared by store tests. */
export const session = { user: { id: "u1", name: "Ada" }, csrfToken: "csrf-1" };

export const notes = {
  items: [
    {
      id: "n1",
      title: "Apples",
      body: "Pick some",
      updatedAt: "2026-11-01T10:00:00Z",
    },
    {
      id: "n2",
      title: "Shopping",
      body: "Milk",
      updatedAt: "2026-11-02T10:00:00Z",
    },
  ],
};

export const problem = (status: number, code: string, detail: string) => ({
  type: "about:blank",
  title: code,
  status,
  code,
  detail,
  requestId: "req-1",
});
