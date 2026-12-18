# Step 8 plan: springdoc 3.x, customizers, committed spec-dump test

**Status:** plan only (2026-12-10), written by an Opus planning pass, nothing built. Branch from `feature/hardening` AFTER Backend PR #139 (ArchUnit) merges; both steps edit `pom.xml`, so strictly one after the other. Controls: engineering-controls rows C1 to C5. Decisions below are Samivan's; recommendations are the planner's. [V] = the planner saw it in source or output, [I] = inferred.

## 1. Dependency
- [V] `pom.xml` has springdoc-openapi-starter-webmvc-ui **2.8.6** on Spring Boot 4.0.3. springdoc 2.x is built for Boot 3.x; 3.x is built for Boot 4 (3.0.2 on exactly 4.0.3; 3.0.3 on 4.0.5; 3.1.x on 4.1; 3.2.x on 4.1/4.2 and swagger-core 3.0.0).
- **Change:** 2.8.6 -> **3.0.3** (fallback 3.0.2). Avoid 3.1/3.2.
- Not verified: whether 2.8.6 fails today on Boot 4 (the app must not be booted: local dev points at production), springdoc 3.x on the real codebase.

## 2. Spec-dump test (no database)
- `src/test/java/com/example/ninja/contract/OpenApiSpecTest.java`: `@WebMvcTest` over all controllers + `GlobalExceptionHandler`, `@AutoConfigureMockMvc(addFilters=false)`, springdoc config classes named in `@ImportAutoConfiguration` (3.0.3 ships no `AutoConfigureWebMvc` imports file), a small test-only post-processor that mocks any missing constructor or `@Autowired` type, `GET /v3/api-docs` through MockMvc. Fallback if the slice fights back: the `@SpringJUnitWebConfig` + `@EnableWebMvc` pattern of the existing route tests.
- Committed file `openapi/openapi.json` (ADR-0023 names it), `.gitattributes` `openapi/openapi.json text eol=lf`. Deterministic: sorted keys, `servers` pinned to `/`, fixed `info.version`.
- Drift fails with the first 20 differing JSON paths and the refresh command `./mvnw test -Dtest=OpenApiSpecTest -Dopenapi.write=true`.
- OpenAPI 3.1 caveat (ADR-0023): nullable `$ref` must come out as `anyOf:[{$ref},{type:"null"}]`; assert it on `OrderResponse.deliveryAddress`; keep 3.1 only if hey-api turns it into `Foo | null` (checked in the App pilot).

## 3. Customizers (one `config/OpenApiConfig.java`, only what ADR-0023 and C5 require)
- Required and nullable by default for response schemas; request DTOs skipped.
- Pinned `operationId` = `<Controller>_<method>` (test fails on duplicates; springdoc's `_1` suffixes depend on scan order).
- Markers `x-mcp`, `x-money`, `x-frozen`, `x-owner` via one small own annotation `@ApiContract`, whitelist test (only these four `x-` keys).
- Pilot: `GET /api/orders/{id}` = `OrderController#getOrder` (`x-mcp: customer`, `x-frozen`); tighten `OrderResponse` with `@NotNull`.
- **Not in this PR:** per-field money marks, annotating all 74 controllers, exposure-class ratchet (API-C-13), oasdiff, consumer map, the 53 MCP endpoints.

## 4. Security
- [V] `SecurityConfig` lines 50-51 let anyone open `/swagger-ui/**` and `/v3/api-docs/**`; no prod properties file exists, so the live spec is public in production today (if 2.8.6 serves it). It would hand an attacker the admin, ops and webhook route map.
- **Recommendation:** `springdoc.api-docs.enabled=false` and `springdoc.swagger-ui.enabled=false` in `application.properties`, `true` in `application-dev.properties` and the test; a test that `/v3/api-docs` is 404 when off. The committed file replaces every use of the live endpoint.

## 5. Order and proofs
1. Spike: bump `pom.xml`, `test-compile`, existing route tests and `AuditEndpointDeclarationTest`.
2. Spec test + config + properties + `.gitattributes` + `OrderController` marker + `OrderResponse` `@NotNull`; generate and commit `openapi/openapi.json`.
3. Assertions: `openapi` starts with 3.1; unique operationIds; pilot markers and `required`; only four `x-` keys.
4. "api-docs off unless dev" test.
5. Docs: rows C1 and C5 to partial.
- Mutation proofs (each red, then green): add a field to `OrderResponse` (drift); remove the required customizer; add an overloaded `getOrder` (duplicate id); rename `x-mcp` to `x-ai`; set `api-docs.enabled=true` in `application.properties`.
- Only CI can verify the file is byte-identical on Linux; only staging can verify wire JSON matches the spec (`JacksonConfig` has its own Jackson 2 `ObjectMapper`).
- Risks: the slice may not start (field-injected beans); 3.1 `$ref` nullability; request/response shared schemas; a large first diff.

## 6. Decisions for Samivan
| # | Decision | Recommendation |
|---|---|---|
| D1 | springdoc version | 3.0.3, 3.0.2 fallback, not 3.2.x |
| D2 | spec test runs without a database; amend ADR-0023 / API-C-02 "embedded Postgres" wording | yes (faster, cannot touch a database, spec does not depend on it) |
| D3 | OpenAPI 3.1 now, 3.0 if the hey-api pilot fails | 3.1 |
| D4 | markers via own `@ApiContract` or swagger `@Operation(extensions)` | own annotation |
| D5 | spec and Swagger UI off in production, on in dev | off in prod, keep the matcher, staging decided with C4 |
| D6 | drift check in the fast stage or S4 | fast stage (no database needed) |
| D7 | operationId format `Controller_method` | yes (a method rename becomes a visible breaking change) |
