# Identity by surface

| Surface | Trusted identity and enforcement |
| --- | --- |
| Browser HTTP | Validate a same-origin session. Apply origin and CSRF checks on unsafe methods. Keel supplies the public CSRF token: Notes derives it from the session with an HMAC under a Worker secret (`keel:apps/notes/apps/worker/src/modules/session/csrf.ts`), returns it in the public session, and the client sends it as `x-csrf-token`; `sameOriginGuard` refuses a foreign or missing `Origin` on every unsafe request. Use an actor-scoped resource lookup. Where disclosure is sensitive, return the same public 404 for inaccessible and missing resources. |
| WebSocket | Authenticate the upgrade, validate Origin for cookie sessions and negotiate the protocol. Bind the connection to the actor. Check subscription, resume and every mutation. Stop delivery on revocation and refuse reconnection. Account for queued delivery and work resumed after hibernation. In Notes the Worker answers a refusal by accepting the socket and closing it with 4001 or 4003, the object stores only the person's id and the notebook id on the socket, and it decides who may receive each frame from the member set of the D1 read that built it, never from what it remembered. |
| MCP or service HTTP | Validate the credential and intended resource/audience, expiry and scopes. A tool annotation describes behaviour and conveys no authority. The operation checks access to the actual object. |
| Delivery | Establish trusted binding/producer and validate the event. Define whether the effect runs with service authority or needs the user's current permission. An earlier event grants no permission to read today. |

Specify ordering between revocation and committing or broadcasting where the promise depends on it. Protect credentials and private content in logs. Separate a local test identity from a deployed sign-in through an actual external provider.

Notes implements the browser HTTP and WebSocket rows. The MCP or service HTTP and delivery rows say what to do when Notes gains those entries and aren't built or tested here yet.
