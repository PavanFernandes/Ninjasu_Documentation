---
id: ""
type: how-to
status: designing
apps: [backend, customer, admin, rider, web]
module: "api-contract"
anchors: []
verified_against: ""
updated: 2026-12-09
---

# API contract and dependency map

**Question (Samivan, 2026-12-09):** can an API carry an annotation that names what depends on it,
so an AI (or a person) checks it before touching the API and does not break a dependent?

**Short answer:** yes for a small part, and the rest should be *derived by tools*, not written by
hand. A hand-written list of dependents goes stale the first time someone forgets it, which is the
same drift problem this program is fixing, and a stale list gives false confidence.

**Already in place or planned (so this is not new ground):** ADR and control IDs in code comments at
decision seams ([maintenance guide](../../90-Meta/maintenance-guide.md)); the vault's `anchors:` and
`/sweep` for doc-to-code links; the CLAUDE.md "Dependency and Coupling Guard"; the planned OpenAPI
spec, generated types and `oasdiff` (Q2). **Not yet considered until now:** a per-API record of who
consumes it and which markers an AI must respect.

## Layers (derive first, declare only what cannot be derived)

| # | Layer | Tells you | Derived or declared | Fails how |
|---|---|---|---|---|
| 1 | OpenAPI spec diff (`oasdiff`) against the **released** contract, not just `main` | an endpoint or field was removed, renamed or made stricter | derived | backend CI red |
| 2 | Generated types in each frontend | a field the screen reads vanished or became nullable | derived | `tsc` red in that frontend |
| 3 | **Consumer map**: a generated file listing, per endpoint, which frontend files call it (found by scanning for generated operation types and path strings; both template parameters `${...}` and spec parameters `{...}` are normalized to one wildcard segment before matching, or template-literal calls are missed) | "who calls this?" before an AI edits a controller or DTO | derived | CI regenerates and diffs; stale map = red |
| 4 | Golden tests on money-bearing responses | a money field's name, type or unit changed | expectations hand-written once | test red |
| 5 | **Declared markers**, as OpenAPI `x-` fields set by annotation | facts no tool can see (below) | declared, kept tiny | spec diff shows any change |
| 6 | Internal dependencies (endpoint -> services -> tables) | cross-domain reach | derived by ArchUnit (Q1) | boundary test red |
| 7 | AI instruction in each repo's CLAUDE.md/AGENTS.md | "before changing a controller, DTO or path: read its consumer-map entry, the spec diff, run the contract tests" | process | n/a |

**Declared markers (layer 5), only these:**
- `x-mcp: customer | restaurant` the endpoint is exposed to an AI; changes need extra care.
- `x-money` (and which fields) money units and rounding live here.
- `x-frozen` shipped mobile builds in the field read this shape, so it cannot change without a new
  version (see below).
- `x-owner: ADR-NNNN` the decision this endpoint's shape comes from (same ID convention as code
  comments).
Swagger's `@Operation(extensions = @Extension(properties = @ExtensionProperty(name = "x-mcp", ...)))`
is the usual way to emit them; examples exist in swagger-annotations docs, but how springdoc 3.x
renders it was not confirmed. Verify in the pilot.

## The dependent no tool can see: old app builds

App and Rider ship through EAS builds that stay on people's phones for weeks. They are consumers of
the API that cannot be updated at once. This is why the spec is diffed against the **released**
contract, why `x-frozen` exists, and why the minimum app version (tracker P5.6) matters.

## Before the live test

Built as one step ([build-order](./build-order.md) step 8), mandatory before the full staging
round:
Decision: [ADR-0023](../../01-Architecture/decisions/ADR-0023-typed-api-contract-openapi-spec.md).

1. Spec customizers: required plus nullable by default; stable `operationId`s. In the pilot, dump
   `/v3/api-docs` with `springdoc.api-docs.version=openapi_3_1` and read how a nullable nested
   `$ref` comes out (expected `anyOf: [{$ref}, {type: null}]`; not confirmed for springdoc, open
   issues exist). Keep 3.1 only if hey-api turns it into `Foo | null`.
2. Annotations and markers on the MCP-exposed endpoints first (53 candidates), the rest as touched.
3. Committed spec, `oasdiff` gate, generated types in the three frontends (pilot
   `GET /api/orders/{id}`, then the MCP endpoints, then the `x-money` responses: checkout, schedule
   checkout, payment verify, refund summary, bill).
4. Consumer map for **all** endpoints (it is derived, so there is no per-endpoint cost).
5. **Spec-driven smoke test on staging:** call every GET in the spec with a test account and check
   each response against its schema. This is what tells us every read API works before the live
   test, with or without an MCP. A tool such as Schemathesis can do it (unverified); a small script
   is the fallback.
6. **Ratchets in the spec gate (rules API-C-12 to API-C-14):** a new endpoint must have request and
   response schemas; each route's exposure class (no auth / no shop check / guarded) is derived
   from the security config into the spec, and a new route in a risky class needs an allowlist
   entry with a reason; a deliberate break carries the `api-breaking-change` label and a matching
   frontend PR. Old uncovered routes pass; the allowlists only shrink.
7. **Access-boundary matrix (T12, step 9):** once the spec exists, every caller type is sent to every
   authenticated route it lists, replacing per-feature route-security tests as the gate.
8. **GETs are side-effect-free:** before the smoke test, check that no GET handler writes (no lazy
   create, no counter update, no `save` on the read path); the smoke test repeats each GET and
   compares row counts on staging.

## Why not annotation only

An annotation says what someone believed on the day they wrote it. The spec diff, the compiler and
the tests say what is true now. Use annotations for the four facts above and tools for everything
else.
