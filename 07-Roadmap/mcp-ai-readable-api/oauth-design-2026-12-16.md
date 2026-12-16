---
id: ""
type: decision
status: proposed
apps: [backend, web]
module: "mcp-ai-api"
updated: 2026-12-16
---

# MCP sign-in (OAuth 2.1): design and data model review

Extends the [v1 verdict](./devils-advocate-2026-12-10.md), which left OAuth out. Built 2026-12-16 on branch
`hardening/mcp-oauth` (backend, web) and in `Ninjasu_MCP`; not merged, not deployed.

## Data model review

### Summary (read this first)
**Verdict:** the design needs one new table, `oauth_grants`, and can be approved.
**Status:** PROPOSED, awaiting decisions. geld default, 2026-12-16. Codex: not run.
**Lenses run:** 0, 1, 2, 6, 8. **Skipped:** 3 (no column added to an existing table), 4 (only expiry instants),
5 (no money), 7 (no existing table changes).

**What changes**
- One row per AI app a user allowed. It carries the one-time code first, then the rotating refresh token.
- Client registration stores nothing: the `client_id` is a signed value holding the app's name and redirect addresses.
- Access stays the existing read-only MCP token, now 1 hour long and checked against the row, so disconnect is immediate.

**What must happen before deploy** (in order)
1. Run the `oauth_grants` SQL by hand (`ddl-auto=update` would otherwise create the table without its indexes).
2. Set `APP_MCP_JWT_SECRET`.
3. Deploy backend, then web, then the gateway with DNS, certificate and nginx.

**Lens 0:** `ddl-auto=update` plus hand-run SQL fails checks 1 and 2. Known, and the Flyway work (wave 8) fixes it.
This design does not make it worse as long as step 1 runs first.

### Table
`oauth_grants`: one row = one user's permission for one AI app and one audience. Owner: auth.

| column | type | null | note |
|---|---|---|---|
| id | uuid | no | primary key; carried in the access token as `gid` |
| user_id | uuid | no | references `users(id)`, on delete cascade |
| audience | varchar(20) | no | check: `mcp-customer` or `mcp-restaurant` |
| client_id_hash | varchar(64) | no | added while building: binds the code and the refresh token to the app that asked (required for public clients) |
| client_name | varchar(100) | no | shown on the disconnect list; the app's own claim, so untrusted text |
| redirect_uri | varchar(500) | no | exact match at code exchange |
| code_hash | char(64) | no | SHA-256 of the one-time code; unique |
| code_challenge | varchar(128) | no | PKCE S256 |
| code_expires_at | timestamptz | no | 60 seconds after consent |
| code_used_at | timestamptz | yes | set once |
| refresh_token_hash | char(64) | yes | unique; null until the code is exchanged |
| expires_at | timestamptz | no | pushed forward on each refresh, never past `created_at` + the maximum |
| revoked_at | timestamptz | yes | disconnect, replay, or code reuse |
| created_at | timestamptz | no | |
| last_used_at | timestamptz | yes | written on refresh only |

Indexes: unique `code_hash`; unique `refresh_token_hash`; `user_id`.
Name check: no existing table or class named `oauth_*`, `*Grant` or `*Connection` in `src/main/java` or `db_manual`.

### Invariants
| invariant | enforced by |
|---|---|
| a code is exchanged once | conditional update `where code_used_at is null and code_expires_at > now()` |
| one of two parallel refreshes wins | conditional update `where refresh_token_hash = :old and revoked_at is null` |
| a revoked or expired grant reads nothing | filter looks up `gid` on each MCP request |
| a deactivated user reads nothing | the filter already reloads the user; refresh checks it too |
| secrets are not stored | only SHA-256 of 256-bit random values |

Size: rows grow with users times connected apps (thousands at most). `RetentionJob` deletes unexchanged codes after a
day and revoked or expired grants after 30 days.

## System design

| Piece | Where | Does |
|---|---|---|
| Gateway | `mcp.ninjasu.com` | serves the MCP URLs, answers 401 with resource metadata (built) |
| Metadata, register, token | backend | `/.well-known/oauth-authorization-server`, `POST /oauth/register`, `POST /oauth/token` |
| Sign-in and consent page | web, `/connect` | existing phone or email code or PIN login, then "Allow read access"; lists connections to disconnect |
| Consent API | backend | `POST /api/oauth/authorizations` with the signed-in user's token returns the code |

The web login currently turns away any account without the SHOP role. `/connect` must allow customers, without
creating accounts.

### Risks and answers
- **Phishing link to the consent page:** registration accepts only redirect addresses for Claude, ChatGPT and
  localhost; the page shows the host.
- **Stolen refresh token:** rotation; the token is signed and names its grant, so replaying any spent one, however old, revokes the grant.
- **Code theft:** PKCE S256, 60 seconds, single use.
- **Token forwarded by the gateway:** gateway and API are one resource; the token's audience is MCP-only, and the
  backend allows it only the listed GET paths.
- **Registration spam:** nothing is stored. Consent is limited to 10 per user per hour; add a request limit in nginx for `/oauth/`.

### Approval record
| decision | option chosen | by | date |
|---|---|---|---|
| New table `oauth_grants` | approved, build | Samivan | 2026-12-16 |
| Connection lifetime | 30 days idle, 180 days maximum | Samivan | 2026-12-16 |
| Gateway hosting | same EC2 host, `mcp.ninjasu.com` | Samivan | 2026-12-16 |

Status is now APPROVED WITH CHANGES (lens 0 environment items stay with the Flyway work).

## Review 2026-12-16 (Codex, two passes, and judge quick)

Changed after the review: `previous_refresh_token_hash` dropped (the signed refresh token replaces it; the SQL had not
been run anywhere); the role is rechecked at code exchange; `/oauth/token` refuses parameters in the address; Cancel
returns state and issuer; an expired session keeps the consent query; `/connect` cannot be framed.

**Open, decide before deploy:** an app holding a sign-in token can call the backend directly and skip the gateway's
field filtering, so it sees delivery address, coordinates and delivery OTP. Options: (a) the backend leaves those
fields out for every MCP token (recommended); (b) the backend accepts OAuth tokens only with a key the gateway holds;
(c) accept, and say so on the consent page.

**Deferred:** reconnecting adds a second entry instead of replacing the first; a disconnected app sees tool errors for
up to one hour before it is asked to sign in again (trigger for both: the first real user report). The `/oauth/`
request limit is still to be added in nginx at deploy.
