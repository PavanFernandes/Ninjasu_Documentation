---
id: ""
type: how-to
status: vision
apps: [backend, customer, web]
module: "mcp-ai-api"
anchors:
  - { repo: backend, path: "src/main/java/com/example/ninja/config/SecurityConfig.java" }
verified_against: "8fe0c41"
updated: 2026-12-09
---

# AI-readable APIs (MCP) for customers and restaurants

**Status: vision.** Not scoped to build, no code. Recorded so a later session starts from the
thinking. Control row: [engineering-controls M1 and C1](../../01-Architecture/engineering-controls.md).

## Problem

A customer, or a restaurant owner, should be able to ask an AI assistant (Claude or any other
MCP-capable client) for their own information: a customer asking what is on a restaurant's menu or
where their order is; an owner asking for today's sales or the state of their orders. MCP (Model
Context Protocol) is the open protocol AI clients use to call tools like this. The API must be
usable by an AI, not just by our three apps. Direction from Samivan, 2026-12-09.

## Scope rule (Samivan, 2026-12-09)

A typed, generated API contract (OpenAPI spec -> generated TypeScript types; see
[phase0-research-verdicts](../prelaunch-hardening/phase0-research-verdicts.md), Q2) is **mandatory
only for the endpoints exposed through MCP**. All other endpoints migrate to it when they are next
touched. The spec is the asset; the generator is replaceable.

## Endpoint statistics (counted 2026-12-09)

Method: `inventory.mjs` in this folder reads every controller's `@RequestMapping` and verb
mappings and classifies by path; raw output in `endpoint-inventory-2026-12-09.txt`. Regex-based, so
treat counts as approximate (about plus or minus 5); re-run the script to refresh. The audience
rule is the existing principle (ADR-0016): audience is read from the path prefix.

| Audience (by path) | Endpoints | GET | write | MCP v1? |
|---|---|---|---|---|
| shop staff / owner (`/api/shops/{id}/...`, menu, addons, purchases, upload) | 150 | 62 | 88 | read subset only |
| admin and ops (`/api/admin`, `/api/ops`) | 86 | 30 | 56 | **never** |
| customer (own orders, cart, wishlist, addresses, profile) | 45 | 13 | 32 | read subset only |
| rider (`/api/rider`) | 15 | 4 | 11 | no |
| guest QR (`/api/guest`) | 10 | 3 | 7 | no |
| public read (home, search, shop, menu, cuisines, schedule context, address search) | 9 | 9 | 0 | yes (6 of 9) |
| auth | 8 | 1 | 7 | no |
| webhook | 1 | 0 | 1 | no |
| **Total** | **324** | **122** | **202** | |

**Candidate MCP v1, read-only:**

| MCP | What it covers | Endpoints |
|---|---|---|
| **Customer MCP** | browse: home, search, cuisines, shop detail, shop menu, schedule context (6). Own orders: list, detail, active, pending payment (4), delivery tracking and delivery for an order (2), schedule groups list and detail (2) | **14** |
| **Restaurant MCP** (core) | my shops (2); orders: list, detail, and the four Schedule order reads (list, detail, count, live) (6); menu items and categories, list and detail (4); reports: daily bills, day summary, monthly, sales breakdown, filter options (5) | **17** |
| Restaurant MCP (optional) | POS live floor (checks, check detail, KDS, takeaway, tables, history) 6; purchases summary and food cost 2; addon groups 2 | up to 10 more |

So **31 core endpoints, up to about 41, out of 324 (about 10 to 13 percent, a quarter of all GETs)**.
Deliberately left out of v1: everything that writes or moves money; admin and ops; staff, roles,
invites and permissions; payment types and tax classes; cash collections; file exports and
presigned uploads; audit events; saved addresses, profile and cart (personal data or session
state; revisit after a security review); address search (a helper, not user data).

## Do the MCP endpoints need annotations? Yes, but only these

Only 2 of 74 controllers carry springdoc annotations today. For the MCP-exposed endpoints, and only
them, add: `@Operation(summary, description)` written for an AI that must choose a tool from the
text alone; `@Parameter` descriptions with units and examples; the actual response type through
`useReturnTypeSchema`; `@Schema` on DTO fields for money units, nullability and enum meaning; a
stable `operationId`; and a springdoc group per MCP so each audience publishes its own spec.
Everything else relies on the global defaults (required plus nullable, see the Q2 verdict).
Verify the springdoc group feature on the chosen springdoc version before relying on it.

## Design

**Two MCP servers, one per audience** (`customer` and `restaurant`), not one server with tool
filtering by role. Different tokens, different scopes, different tool lists; a filtering bug in a
single server would show restaurant data to a customer.

**How a tool reaches the data. Options:**

| Option | What it is | Verdict |
|---|---|---|
| A. Gateway as a client | a small separate service; each tool calls our existing REST endpoints with the user's own token | **Lead option.** Reuses every role and ownership guard the apps already pass; cannot see more than the user's own token allows; no database access of its own; the generated types come from the same spec |
| B. In-process | MCP tools inside the Spring backend calling services directly | Rejected as the default: ADR-0016 puts role and ownership checks in the controller, so calling services directly would bypass them and re-implement them per tool |
| C. Generated | tools generated one-per-endpoint from the OpenAPI spec | Useful as a draft only. Many generators exist (maintenance varies per repo); one tool per endpoint is usually too fine-grained for an AI (Claude's reasoning, unverified). Hand-curate the tool list and descriptions |

Candidate server stack if it lives in the backend: Spring AI MCP server starter
(`spring-ai-starter-mcp-server-webmvc`, Streamable HTTP); Boot 4 compatibility not verified.
A gateway can be any stack.

## Security conditions (to be confirmed by `/devils-advocate` before any build)

1. Read-only first; no write, money, refund or bulk-export tools.
2. Per-user tokens. A customer sees only their own orders; an owner only shops they are a member of.
3. Authentication is the open design question: the MCP spec's remote path is OAuth 2.1 (PKCE,
   protected-resource metadata) and would need an authorization server in front of our phone-OTP
   login; the simpler alternative is a scoped read-only personal token the user creates in the app
   or web and pastes into their AI client (weaker for remote use). Decide in the DA.
4. **Text is untrusted input to the AI.** Shop-authored text (item names, descriptions) reaches a
   customer's AI, and customer-authored text (delivery notes, special requests) reaches an owner's
   AI. Either can contain "ignore previous instructions". Read-only tools limit the damage;
   length limits and marking tool output as data limit the rest.
5. Own audience prefix, rate limits per token, and audit of every MCP call.
6. Which MCP first: recommend **Restaurant MCP first** (ownership is already enforced, reports are
   stable, the value is clear); the Customer MCP's best value is ordering, which needs writes and
   a harder review. Open for Samivan.

## Sequence

1. `/devils-advocate` on the design above (decides gateway vs in-process, auth model, first MCP).
2. Typed-contract pilot on the first MCP's endpoints (annotations, spec customizers, committed
   spec, generated types), per the Q2 verdict.
3. Build the first MCP read-only; device/client test with a real AI client.
4. Second MCP.
Placement relative to launch: open question for Samivan (launch scope or after launch).
