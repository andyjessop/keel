# Wire Worker dependencies

Start with the call the feature’s caller should make. For example, confirming a reservation takes an authenticated actor and a confirmation command. The reservation module owns the permission check, deadline and atomic write. The caller should be able to ask for confirmation without knowing their order.

- **Wire dependencies where their lifetime begins.** In a Hono handler, take the bindings the feature uses from `c.env`. If a Durable Object owns the records, build its Drizzle client from the object’s own storage. Keep the Hono context and full Worker environment at the entry point. Keep request-specific state local to the call.
- **Distinguish dependencies from inputs.** A database and a clock are dependencies. The actor and command belong to this call. Take the actor from the authenticated session or credential. Validate the incoming command with the shared Zod contract at the transport boundary. Keep dependency types on the server.
- **Use the smallest shape that works.** For one operation, an ordinary function with explicit parameters is enough. When several operations share dependencies, a plain factory can capture them. Import pure functions directly. Use an existing client type where it fits. Add an adapter when it hides a concrete detail the caller would otherwise have to understand.

For example, inside a Hono route after authentication and JSON validation, the call can look like this.

```ts
const reservations = createReservations({
  db: drizzle(c.env.DB),
  now: Date.now,
});

const outcome = await reservations.confirm(c.get("actor"), c.req.valid("json"));
```

The route maps the outcome to HTTP. An MCP handler offering confirmation calls the same operation with its own authenticated actor and validated input. Both get the same permission and expiry rules.

**Check the result.** Follow one real call from the entry point to the owner. Every dependency should be visible where it is supplied. If a caller has to fetch a row, check the deadline and then tell the module to confirm, move that decision into the module. Exercise the outcome through the running app with the normal local bindings.
