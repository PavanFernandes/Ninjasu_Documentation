JUDGE quick - Ninjasu_Rider_App, hardening batch (4 commits ahead of origin/feature/hardening) - 2026-12-08
EVIDENCE: base 6dfebb61a110adab8ae76158cb6a4f3c7154ef6d head cecd89c05d244654c989f451beb071ab0041599f | scope branch | rulebook 2026-11-17 | selftest pass | lenses run: reuse, structure, conventions | forced: none | models: all claude | author: this session? yes (Claude wrote the batch; run /gcp judge full, and deep before any merge to main)
Scope hint: CHANGED 7 source files in 1 module (the repo root: 2 route files, fetchFn, useUserStore, deliveryOtp, 2 test files); FEATURE REVIEW AVAILABLE: . (50 files, 4592 lines, about 55k tokens inferred): add --feature. package.json, package-lock.json and tsconfig.json also changed for the jest-expo setup.
GRADE: C+ provisional (quick)        lowest lens: structure C+
Lens grades: reuse B+ | structure C+ | conventions B     Skipped: correctness, security, tests, ui (not part of quick)     Not run: those four lenses; this grade is not the pre-push grade
Grade arithmetic (rubric roll-up): structure = 1 High + 3 Medium = C+. reuse = 1 Medium = B+. conventions = 2 Medium (4 Low do not reach the 6 that count as a Medium) = B.

LENS structure (1 High, 3 Medium, 0 Low)
F1 [High] [structure] fetchFn grew from 57 to 127 lines and now holds three copies of the server-error path
  Issue: deadline, auth header, late-401 guard and body parse live in one function with 4 exits.
  Where: src/lib/fetchFn.ts:117-243 (file 96 -> 243 lines); the server-fault throw `ApiError(FRIENDLY_SERVER_MESSAGE, undefined, status, 'server')` plus a log line appears at :218-222 (empty body) and :224-228 (invalid JSON) and a third similar block in the !ok branch at :207-215; `const safePath = safeRoutePath(path)` is computed 4 times in added lines; raceWithAbort(..., controller?.signal) has 5 sites.
  Rule: CORE-STRUCT-02 Short functions (a function over the fail limit 100 that the diff grew) [DEFAULT, structure]; CORE-STRUCT-03 One job per file [DEFAULT]
  Why: every rider API call goes through this function; a change to the server-error shape must be made at 3 places.
  Path: entry = any rider screen calling fetchFn; a later edit to 401, timeout or parse handling is applied to one of the three server-error sites; the same 5xx or garbage body then yields a different kind or message depending on which site caught it.
  Evidence: I read src/lib/fetchFn.ts:100-243 (function starts at :117 and ends at :243 = 127 lines) and `wc -l` = 243 on HEAD, 96 on base 6dfebb61; the lens measured the base function at 57 lines with `awk '/export async function fetchFn/{s=NR} END{print NR-s+1}'` and `git diff 6dfebb61 -- src/lib/fetchFn.ts | rg -c "^\+.*safePath = safeRoutePath"` = 4.
  Fix: extract resolveBearer(), endSessionIfCurrent(), readJsonBody() and serverFault(); compute safePath once; move ApiError, ApiErrorKind and FRIENDLY_* to src/lib/apiError.ts and raceWithAbort, createAbortError and fetchWithDeadline to src/lib/deadline.ts (re-export from fetchFn); fetchFn drops to about 60 lines. The existing 14 jest cases in __tests__/lib/fetchFn.test.ts cover the behaviour during the extraction.
  Trade-off: SCHEDULE | effort M (inferred) | delay compounds | needs your decision: yes
F2 [Medium] [structure] The delivery screen grew from 437 to 458 lines and gained a fetching helper
  Issue: refreshAfterTimeout (14 lines, calls getMyDeliveries and sets screen state) was added to a route file that was already over the fail limit; DeliveryDetailScreen is 363 lines. Held at Medium: the growth is 21 lines and the failure it risks is a correctness gap (see Noticed), not a size path (rubric rule 6); the lens rated it High by the anchor.
  Where: app/(rider)/delivery/[id].tsx:148-161, called at :170 and :210.
  Rule: CORE-STRUCT-01 File size [DEFAULT, structure]; RN-STRUCT-01 Route files are thin, with no fetching or business logic [DEFAULT]; CORE-STRUCT-03
  Why: the timeout-reconcile policy lives only in a 458-line screen, so the batch screen cannot reuse it.
  Evidence: I ran `git show 6dfebb61:"app/(rider)/delivery/[id].tsx" | wc -l` = 437 and `wc -l` on HEAD = 458; smells.txt gives DeliveryDetailScreen 363 at :34 (lens).
  Fix: move it to src/features/rider/lib/useRefreshAfterTimeout.ts (a hook taking id, mountedRef, setDelivery and setLoad) and reuse it from the batch screen.
  Trade-off: SCHEDULE | effort S (inferred) | delay compounds | needs your decision: no
F3 [Medium] [structure] The batch screen is over the warn limit
  Issue: batch/[id].tsx went from 338 to 343 lines (growth is imports only); BatchScreen is 271 lines and an anonymous function at :199 is 104 lines, both from before the diff.
  Where: app/(rider)/batch/[id].tsx.
  Rule: CORE-STRUCT-01 File size [DEFAULT, structure]
  Why: the screen carries handOver and the drop UI in one file.
  Evidence: lens: `git show 6dfebb61:"app/(rider)/batch/[id].tsx" | wc -l` = 338, now 343; not re-run by me.
  Fix: split handOver and the drop UI into src/features/rider/components/ when F2's hook lands.
  Trade-off: DEFER | effort M (inferred) | delay stable | needs your decision: no | trigger: with F2
F4 [Medium] [structure] No size, complexity or layer lint
  Issue: nothing enforces file size, function size, floating promises or layer direction.
  Where: eslint.config.js.
  Rule: CORE-STRUCT-04 Mechanical enforcement [DEFAULT, structure]
  Why: F1 and F2 both grew past limits unnoticed.
  Evidence: lens: `grep -n "max-lines\|complexity\|no-floating\|no-restricted" eslint.config.js` returns no output; not re-run by me.
  Fix: add max-lines (250 warn, 400 fail), max-lines-per-function (60, 100) and complexity 12 as warnings; no-floating-promises if type-aware lint is available.
  Trade-off: DEFER | effort S (inferred) | delay compounds | needs your decision: no | trigger: with the next eslint config change

LENS reuse (0 High, 1 Medium, 0 Low)
F5 [Medium] [reuse] fetchWithDeadline re-implements the timer block that fetchFn builds inline
  Issue: timer, AbortController, raceWithAbort and clearTimeout are written twice.
  Where: src/lib/fetchFn.ts:108-115 against :130-139, :161 and :243-245.
  Rule: CORE-REUSE-01 Search by mechanism before writing anything new [DEFAULT, reuse]
  Why: a timer fix (for example the limit of 0 meaning no deadline) must be made twice. Partly justified: fetchFn needs one controller across token lookup, fetch, body reads and 401 cleanup plus the timedOut flag.
  Evidence: lens: `rg -n "AbortController|setTimeout\(" app src` = 3 hits, all in fetchFn.ts (:108-109, :130-133); offer/[orderId].tsx:31 is a location Promise.race, a different job; not re-run by me.
  Fix: createDeadline(ms) in deadline.ts returning {signal, timedOut(), clear()}; both callers use it (about 8 lines saved), done together with F1.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

LENS conventions (0 High, 2 Medium, 0 Low)
F6 [Medium] [conventions] react-test-renderer is a caret range beside a pinned react
  Issue: package.json has "react-test-renderer": "^19.1.0" and "jest": "^29.7.0" as hand-written ranges while "react" is pinned to 19.1.0.
  Where: package.json (the lines for react-test-renderer and jest).
  Rule: RN-REL-04 Install Expo-managed packages with expo install, pinned to the SDK [DEFAULT, conventions]
  Why: the lock resolves both to 19.1.0 today (I checked package-lock.json: react 19.1.0 and react-test-renderer 19.1.0), but a regenerated lock can pull 19.2.x, which mismatches react 19.1.0 and breaks every jest-expo test. The repo uses npm, so `npx` is not a hard-line breach here.
  Evidence: `grep -nE '"react"|react-test-renderer|"react-native"' package.json` gives react 19.1.0 pinned at :28 and react-test-renderer ^19.1.0 at :48; lock versions as above.
  Fix: `expo install react-test-renderer jest @types/jest`, or pin react-test-renderer to 19.1.0.
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no
F7 [Medium] [conventions] Over-long added lines in fetchFn
  Issue: 3 added lines over 120 characters: :198 (125, a comment), :208 (129, the rawMessage ternary) and :214 (124, the report(...) template).
  Where: src/lib/fetchFn.ts.
  Rule: CORE-STRUCT-09 / readability roll-up (P3 classes, 3 or more in one file) [DEFAULT]
  Why: the dense lines sit inside the error path that F1 asks to split.
  Evidence: `awk 'length($0)>120 {print FILENAME":"FNR": "length($0)}' src/lib/fetchFn.ts` = 3 lines (lens result; the lines :208 and :214 I saw in my own read).
  Fix: the F1 extractions remove :214 (serverFault) and :208 (a messageFrom(body, kind) helper).
  Trade-off: SCHEDULE | effort S (inferred) | delay stable | needs your decision: no

Coverage table: changed file -> lenses that read it
  src/lib/fetchFn.ts (lines 1-30 and 120-182 whole, the rest through the full diff) -> reuse, structure, conventions
  src/store/useUserStore.ts, src/utils/auth.ts, src/features/rider/lib/deliveryOtp.ts -> structure, conventions
  app/(rider)/delivery/[id].tsx and app/(rider)/batch/[id].tsx (diff hunks, line counts, long-line scan; not whole) -> structure, conventions
  __tests__/lib/fetchFn.test.ts, __tests__/rider/deliveryOtp.test.ts -> conventions
  package.json, tsconfig.json diffs -> conventions
Files no lens read: package-lock.json (generated, 2487 lines added); the two route files were not read whole. The tests lens did not run, so test quality is not graded here.
Coverage gaps: none (react-native-expo pack exists)     Could not run: `tsc --noEmit` EXIT=0 at head today (re-run for this judge); Rider jest 14 of 14 ran earlier today and was not re-run for this report; no device run (the F10 and F3 Rider build needs phones before the Backend deploy).
Exempted (not graded): none; no `gcp-ignore` lines. Justified, not counted: the direct fetch() in app code is the local photo URI and the presigned PUT through fetchWithDeadline (different host, no auth); the OTP length in app/(auth)/verify.tsx:89 comes from provider.codeLength (login OTP, a different source); the Ninjasu_App copy of fetchFn shares ApiErrorKind, three FRIENDLY_* strings and the 30-second defaults, which is the blueprint-copy model between separate repos (CORE-REUSE-04 is for monorepos).
Suggestions (CONSIDER, never graded): GET_TIMEOUT_MS and WRITE_TIMEOUT_MS are both 30_000 (fetchFn.ts:25-26), so two knobs may diverge; `timeoutMs` 0 means no deadline (`limit > 0` at :130) and the parameter comment at :123 does not say so; the tracker IDs F18, F20 and F48 in comments (fetchFn.ts:164-165, __tests__/lib/fetchFn.test.ts:2, :3, :79, :164, __tests__/rider/deliveryOtp.test.ts:7) can point to the vault note instead.
To reach B+: fix F1 (then structure is B with F2 to F4 left as 3 Medium); with F5 to F7 fixed the overall grade is B.
Noticed but not changed: (1) stale docs: Rider CLAUDE.md "Cross-cutting rule" and useUserStore.ts:7-12 still say clearUserData() calls clearAuthData() then clears state and that 401 and 403 in fetchFn end the session; the code clears the store first, takes expectedToken, and 403 does not end the session; CLAUDE.md also calls fetchFn "Verbatim from rn-api-client", which is no longer true. (2) For the correctness lens in /gcp judge full, read in code but not traced to a failure: (a) fetchFn sends the store token else getToken() from storage (fetchFn.ts:141) but the 401 guard compares only against the store token (:173), so a rejected token that came from storage while the store has not hydrated never ends the session; (b) after a 401 clear, `if (timedOut || controller?.signal.aborted) throw createAbortError()` (:176-178) turns a real rejection into a timeout error; (c) useUserStore.clearUserData sets the store to null before `await clearAuthData()` (useUserStore.ts:38-39), so a failed or aborted storage clear leaves the old token on disk for the next request's fallback; (d) refreshAfterTimeout exists only on the delivery screen; the batch hand-over write path has no equivalent reconcile; (e) fetchFn.test.ts mocks the whole useUserStore, so the real clearUserData(expectedToken) guard has no test. (3) Dead exports (1 Low): ACCEPTED_DELIVERY_OTP_LENGTHS, LEGACY_DELIVERY_OTP_LENGTH, FRIENDLY_OFFLINE_MESSAGE, FRIENDLY_SERVER_MESSAGE and ApiErrorKind are used only in their own file. (4) Dropped from the lens report after checking: none beyond softening F2 from High to Medium.
Decisions for you: one finding is marked "needs your decision: yes".
  F1 - options: (a) extract the helpers now and update the Rider CLAUDE.md lines (Verbatim, clearUserData order, 401 and 403), (b) defer the extraction to the post-merge list but still update the CLAUDE.md lines now; recommended: (b), the 14 jest cases pin behaviour but the file is on every rider request path and the extraction is not needed for correctness. Separate question (blueprint drift, never fused silently): after the extraction, run `/fuse rn-api-client` so the great-sage blueprint takes the deadline, token-guarded 401 and fetchWithDeadline? Recommended: yes, after the extraction.
Trade-off summary: DO NOW 0 | SCHEDULE 4 | DEFER 2 | SKIP 0
Low not triaged: 7 (reuse 2, structure 1, conventions 4)
