# A hold with a deadline

| Phase and event | Guard | Next durable phase | Effect |
| --- | --- | --- | --- |
| Available, reserve | Permitted; capacity exists | Held(generation, actor, expiresAt) | Record hold and schedule deadline. |
| Held, confirm | Same actor and generation; now < expiresAt | Confirmed | Commit booking and publish one confirmation. |
| Held, confirm at deadline or later | Current generation | Expired | Refuse confirmation and release capacity once. |
| Held, timeout | Same generation; now ≥ expiresAt | Expired | Release current hold. |
| Held, early wake | Same generation; before deadline | Held | Reschedule outstanding deadline. |
| Any, timeout for older generation | Generation differs | Unchanged | Acknowledge obsolete delivery. |
| Confirmed, same command | Authorised replay | Confirmed | Return original receipt. |

List other inputs as ignored or refused and name the public consequence. A renewal creates a new generation. Compare UTC deadlines on receipt. Test equality. XState expresses legal changes; the storage owner enforces the version and publishes consequences atomically. Durable scheduling and deduplication are separate responsibilities.
