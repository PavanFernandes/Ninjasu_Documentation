---
id: ""
type: decision
status: proposed
apps: [backend, customer, web]
module: "mcp-ai-api"
anchors:
  - { repo: backend, path: "src/main/java/com/example/ninja/security/JwtAuthFilter.java" }
  - { repo: backend, path: "src/main/java/com/example/ninja/security/JwtUtil.java" }
verified_against: "48377fd"
updated: 2026-12-10
---

# MCP v1: devil's-advocate verdict (2026-12-10, run overnight on Samivan's delegation)

Scope: [README](./README.md) security conditions 1 to 8. Read before this: `JwtAuthFilter` already
**fails closed on an unknown audience**: a user token whose `aud` is not `user` is skipped and the
request stays unauthenticated (read 2026-12-10 at `JwtAuthFilter` lines 76-79). That is the hook for a
small auth model.

**Proposal 1: gateway as a separate service that calls our REST API with the user's own token (option A).**
- Failure scenario: a gateway with its own DB access or a service token shows restaurant B's sales to
  owner A after one filtering bug.
- Mitigation: the gateway holds no database credential and no service token; it forwards the user's scoped token
  and lets the backend's existing ownership and permission checks answer. Tools are hand-curated, one per question.
- Verdict: **proceed**.

**Proposal 2: a scoped read-only token, not OAuth 2.1, as the v1 auth model.**
- Design: new JWT audiences `mcp-customer` and `mcp-restaurant`, signed with their own secret
  (`app.jwt.mcp-secret`, base64 >= 32 bytes; **unset = feature off, fail closed**), subject = the user, a `jti`,
  a short TTL (default 24 h, hard max 7 days). The user mints one from an authenticated normal session
  (`POST /api/mcp/tokens {audience}`), and pastes it into the AI client.
- Failure scenario 1: the token lands in a chat log or a shared transcript. Blast radius is the user's own
  data, read only, for at most the TTL. Mitigations: GET/HEAD only enforced in `JwtAuthFilter` (not in the gateway),
  an explicit per-audience path allowlist (new endpoints are NOT exposed by default), deactivated users stop at
  once (the filter already reloads the user), an audit log line per call with the `jti`.
- Failure scenario 2: the filter change lets an MCP token reach a write or an admin route. Mitigation: the method
  and allowlist check run before the authentication is set; a route-matrix test sends the token to every
  non-allowlisted route class (guest, admin, ops, rider, auth, writes) and expects 401/403.
- Failure scenario 3: no revocation list, so a leaked token cannot be killed before it expires. Accepted for v1 because
  of the short TTL; the real fix is a per-user token epoch column (a schema change: needs `/geld` and a SQL file Samivan
  runs). **Condition C1: add the epoch before the TTL is raised above 24 h.**
- Failure scenario 4: staff with a restricted role mint a restaurant token and read more than the web UI allows.
  Mitigation: the token carries only the subject; every endpoint still calls `PermissionService`, so a role-less staff
  member gets the same 403 as in the dashboard (covered by a test).
- Failure scenario 5: the mint endpoint itself is abused. Mitigation: requires a normal `user` token (an MCP token
  cannot mint another), per-user rate limit, audit line.
- Verdict: **proceed with conditions** C1 above, plus C2: the production secret is Samivan's to set; until then the
  feature is off in production.

**Proposal 3: field projection in the gateway, not raw DTOs.**
- Failure scenario: an owner's AI receives customer phone numbers, exact coordinates and free-text notes (personal
  data, and a prompt-injection channel).
- Mitigation: per-tool allowlist of fields; no customer phone, no coordinates, customer name reduced to first name, delivery
  address reduced to area (or dropped); free text truncated to 200 characters and wrapped in a fence the tool description
  names as data; page size capped at 20; money fields passed as the API sends them with the unit named in the tool text.
- Verdict: **proceed with condition C3**: a test that feeds a fixture order containing a phone number and a
  prompt-injection string and asserts the tool output has neither the phone nor an unfenced instruction.

**Proposal 4: restaurant MCP first, customer MCP second.**
- Failure scenario: none that blocks; the customer MCP is smaller (8 endpoints) and a cheaper proof of the model.
- Mitigation: build the token model and gateway generically; ship a small tool set for BOTH audiences tonight
  (customer: orders list, order detail, active orders; restaurant: shops, orders list and detail, day summary,
  menu items) and grow the restaurant list afterwards.
- Verdict: **proceed**. Samivan can reorder.

**Left out on purpose:** OAuth 2.1 and an authorization server (large, adds nothing to launch reliability); any write tool;
file exports; staff, roles, audit and payment-type reads; Guest QR; discovery reads for customers.

**Open for Samivan (none blocks the build):** token TTL 24 h vs longer (see C1); whether the mint action lives in the
customer app, the web dashboard, or both (no UI is built overnight, only the endpoint); the production `app.jwt.mcp-secret`.

Persisted: memory `followup_mcp_v1_da`.
