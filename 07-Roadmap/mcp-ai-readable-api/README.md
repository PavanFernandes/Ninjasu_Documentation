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

**Status: planned as build-order step 10, default AFTER launch.** It lands before the live test
only if its `/devils-advocate` review finds a small authentication model (see "Sequence"). The
typed contract and smoke test it needs (step 8) are before the live test either way. No code yet.
Control row: [engineering-controls M1 and C1](../../01-Architecture/engineering-controls.md).

## Problem

A customer, or a restaurant owner, should be able to ask an AI assistant (Claude or any other
MCP-capable client) about their own information. MCP (Model Context Protocol) is the open protocol
AI clients use to call tools like this. The API must be usable by an AI, not just by our three apps.

- **Customer MCP, mostly his orders.** A customer asks about his own orders: status, what he
  ordered, where the delivery is. As a general idea for later (not to build now): he can also ask
  about restaurants he sees in his location, or new dishes.
- **Restaurant MCP, his own data, to help him decide.** An owner asks about orders from customers,
  his menus, dine-in activity, sales reports and purchases, and uses the AI to make decisions.

## Rules (Samivan, 2026-12-09)

1. **v1 is GET only.** Every MCP tool maps to a read endpoint. No POST, PUT, PATCH or DELETE.
2. **Customer MCP never gets Guest QR endpoints** (`/api/guest/**`), and never admin, ops, rider,
   auth or webhook endpoints.
3. **Public read endpoints go to the restaurant MCP only as reference data** an owner may want to
   read (see below). For the customer MCP, discovery is the later general idea above.
4. **The typed, generated API contract** (OpenAPI spec -> generated TypeScript types; see
   [phase0-research-verdicts](../prelaunch-hardening/phase0-research-verdicts.md), Q2) is
   **mandatory only for the endpoints exposed through MCP**. All other endpoints migrate to it when
   they are next touched. The spec is the asset; the generator is replaceable.

## Endpoint statistics (counted 2026-12-09)

Method: `inventory.mjs` in this folder reads every controller's `@RequestMapping` and verb mappings
and classifies by path; raw output in `endpoint-inventory-2026-12-09.txt`. Regex-based, so treat
counts as approximate (about plus or minus 5); re-run the script to refresh. Audience is read from
the path prefix (ADR-0016).

| Audience (by path) | Endpoints | GET | write | MCP v1 |
|---|---|---|---|---|
| shop staff / owner (`/api/shops/{id}/...`, menu, addons, purchases, upload) | 150 | 62 | 88 | GET subset: restaurant MCP |
| admin and ops (`/api/admin`, `/api/ops`) | 86 | 30 | 56 | never |
| customer (own orders, cart, wishlist, addresses, profile) | 45 | 13 | 32 | GET subset: customer MCP |
| rider (`/api/rider`) | 15 | 4 | 11 | no |
| guest QR (`/api/guest`) | 10 | 3 | 7 | no |
| public read (home, search, shop, menu, cuisines, schedule context, address search) | 9 | 9 | 0 | 4 to the restaurant MCP; discovery for the customer later |
| auth | 8 | 1 | 7 | no |
| webhook | 1 | 0 | 1 | no |
| **Total** | **324** | **122** | **202** | |

### Customer MCP: 8 endpoints (own orders)

| Group | Endpoints (all GET) |
|---|---|
| Orders | list, detail, active, pending payment (4) |
| Delivery tracking | location, delivery for an order (2) |
| Schedule groups | list, detail (2) |

**Later, general idea only (6, public reads):** home, search, cuisines, shop detail, shop menu,
schedule context, for questions like "restaurants near me" or "new dishes". Verify whether `home`
and `search` take a location before relying on this. Stays out: wishlist, saved addresses, profile
and cart (personal data or session state, revisit after a security review), address search (a
Google Maps proxy, not user data), everything under Guest QR.

### Restaurant MCP: 45 candidate endpoints (his own data, all GET)

| Group | What the owner can ask | Endpoints |
|---|---|---|
| My shops | which shops he runs | 2 |
| Customer orders | online orders list and detail, delivery of an order; Schedule orders: list, detail, count, live, "can't make" tickets | 8 |
| Menu | items, categories, addon groups, Schedule menu: list and detail | 8 |
| Dine-in and POS | tables, open checks and detail, bill, kitchen display, takeaway, check history, counter sales and bill, pending guest-QR approvals | 10 |
| Reports | daily bills, day summary, monthly, sales breakdown, filter options | 5 |
| Purchases | purchases list and detail, food cost, materials, price history, summary, suppliers, units | 8 |
| Reference reads (public) | cuisines, how his shop and menu look to customers, schedule context | 4 |

Left out of the restaurant MCP for now, to revisit after a security review: staff members, invites,
roles and permissions (access-control data about other people), audit events, payment types, tax
classes, price quote, cash collections, rider lists, delivery timelines, file exports
(CSV and similar downloads), presigned uploads. Public reads left out: address search (cost and
not his data), and `home` and `search` (competitor and feed views; revisit if "how do I rank" is
wanted).

### Totals

**53 core candidates (8 customer + 45 restaurant) out of 324 endpoints, about 16 percent, and about
43 percent of the 122 GETs.** The 6 customer discovery reads would add 2 more distinct ones
(`home`, `search`; the other 4 are shared with the restaurant MCP).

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

1. Read-only (GET only) in v1; no write, money, refund or bulk-export tools.
2. Per-user tokens. A customer sees only their own orders; an owner only shops they are a member of.
3. Authentication is the open design question: the MCP spec's remote path is OAuth 2.1 (PKCE,
   protected-resource metadata) and would need an authorization server in front of our phone-OTP
   login; the simpler alternative is a scoped read-only personal token the user creates in the app
   or web and pastes into their AI client (weaker for remote use). Decide in the DA.
4. **Text is untrusted input to the AI.** Customer-authored text (delivery notes, special requests)
   reaches an owner's AI; shop-authored text (item names, descriptions) would reach a customer's AI
   in the later discovery use. Either can contain "ignore previous instructions". Read-only tools
   limit the damage; length limits and marking tool output as data limit the rest.
5. Own audience prefix, rate limits per token, and audit of every MCP call.
6. Which MCP first: recommend **Restaurant MCP first** (ownership is already enforced, reports are
   stable, and it carries the larger share of the value). Open for Samivan.
7. Restaurant data is commercially sensitive (sales, purchase prices): token scope per shop, and
   staff roles must limit what a non-owner staff token can read (the same permissions the web
   dashboard enforces).
8. **Field projection, not raw DTOs.** Restaurant order reads return customer phone numbers,
   addresses, coordinates and free-text notes; forwarding raw DTO JSON sends customer personal data
   into a third-party AI. The gateway returns only the fields a tool needs (no customer phone or
   exact coordinates by default), caps page sizes, and truncates and fences free text as data.
   The DA decides which fields an owner's AI may see, with India's DPDP Act in mind.

## Sequence (when it is picked up)

1. `/devils-advocate` on the design above (gateway vs in-process, auth model, first MCP).
2. Typed-contract pilot on the first MCP's endpoints (annotations, spec customizers, committed
   spec, generated types), per the Q2 verdict.
3. Build the first MCP read-only; test with a real AI client.
4. Second MCP.
Placement (Samivan, 2026-12-09: do it before the live test): see "MCP placement" in
[build-order](../prelaunch-hardening/build-order.md). The contract, dependency map and smoke test
(step 8) are mandatory before the live test; the MCP itself (step 10) defaults to just after
launch and moves before the live test only if the devil's advocate review finds a small auth model
(Claude, on Samivan's delegation, 2026-12-09: OAuth 2.1 in front of phone-OTP login is likely
large, and the MCP adds no reliability to the launch). Nothing here is being built right now.
