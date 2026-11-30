# OVRANTO — Mobile Architecture Strategy v1.0

**Decision date:** 2026-11-30 (Kyiv). **Status:** MA01–MA10 OWNER APPROVED; canonical publication requires owner-reviewed merge and verification in main. Strategy approval is not implementation, native acceptance, a purchase, build, deployment, store submission or Beta GO.

**Scope:** Athlete Mobile (Android/iOS, auxiliary Expo Web). Preserve [Architecture Governance](architecture-governance-strategy-v1.md), [Frontend Standardization](frontend-standardization-v1.md), [Shared Packages](shared-packages-strategy-v1.md), [API Design](api-design-contract-management-strategy-v1.md), [Database Architecture](database-architecture-strategy-v1.md), [QA](testing-quality-assurance-strategy-v1.md), [Security Engineering](application-security-engineering-strategy-v1.md), [Data Governance](data-governance-standard-v1.md), [Observability](observability-monitoring-strategy-v1.md), [Release & Feature Management](release-feature-management-v1.md), S01–S12 and N10. Existing [#353](https://github.com/sauron9521/gym-platform/issues/353) and [#380](https://github.com/sauron9521/gym-platform/issues/380) retain delivery/governance ownership; no parallel backlog.

## Evidence baseline and limitations

Publication base: [main a28fc6a7](https://github.com/sauron9521/gym-platform/commit/a28fc6a7e171c35e5aa7c1dd473295864081030c). Prior static inspections of [Mobile README](../../apps/mobile/README.md), [offline design](../../apps/mobile/docs/offline-first-design.md), [push design](../../apps/mobile/docs/push-notification-design.md), [release channels](../../apps/mobile/docs/release-channels.md), app.json/eas.json/package.json and [native staging smoke](../../apps/mobile/docs/native-staging-smoke.md) documented existing Expo Router/typed routes, TanStack Query, Zustand, secure refresh rotation, SQLCipher adapter, versioned reviewed workout creation reservations/receipts, read-only set reconciliation, local reminder code and EAS profiles. They are not fresh native execution evidence. Full active-workout offline sync, revision/CAS, retained logout drafts and device proof require reconciliation against current main before implementation. Remote push/background remote config disabled; OTA not enabled in inspected baseline. EAS cloud ownership, signing, store accounts, device tests and live staging not independently verified. No claim of achieved security/performance or readiness.

## MA01 — Architecture & Application Foundation

[Owner approval](https://github.com/sauron9521/gym-platform/issues/380#issuecomment-7284249772).

**Rules:** MF01 React Native + Expo; MF02 Continuous Native Generation; MF03 Android/iOS primary; MF04 Expo Router + FSD; MF05 narrow native adapters; MF06 shared packages; MF07 Library-first; MF08 New Architecture; MF09 development builds/native evidence; MF10 incremental migration; MF11 existing Issues/Milestones; MF12 foundation acceptance..

Retain the current Expo SDK 58 / React Native stack, Expo Router, TypeScript, app-local native UI and shared packages. Prefer CNG/config plugins and development builds; Expo Go is convenience only and Expo Web auxiliary, not a replacement for Athlete Web or signed native acceptance. No mandatory directory relocation, bare rewrite, app-to-app imports or SDK upgrade. Follow FSD and N10, with thin route composition and justified native adapters; Android/iOS primary, watch apps deferred.

## MA02 — Navigation, Routing & Deep Links

[Owner approval](https://github.com/sauron9521/gym-platform/issues/380#issuecomment-7284417079).

**Rules:** MN01 Expo Router; MN02 file-based routing; MN03 typed routes; MN04 thin route components; MN05 authentication guards; MN06 capability-based navigation; MN07 backend resource authorization; MN08 Universal Links/App Links; MN09 validated link resolver; MN10 secure pending destination; MN11 environment isolation; MN12 navigation state protection; MN13 active workout protection; MN14 notification navigation; MN15 navigation registry; MN16 native navigation acceptance..

Keep existing route URLs unless justified. Validate external inputs, allowlist semantic destinations, recheck current session/capability and server resource authorization. Verified HTTPS Universal Links/App Links preferred; controlled custom scheme and safe HTTPS fallback; isolate associations per environment. Pending destination short-lived and sanitized, cleared on account change and reauthorized after login; separate one-time auth links, no long-lived tokens or automatic business commands. Preserve unsynced drafts, avoid automatic push interruption, and handle back/tab/resume/logout/update safely. Navigation Registry documents routes/owners/scope/parameters/offline behavior/tests, not a new runtime router. Example paths and scheme names are not deployed contracts.

## MA03 — State Management & Data Fetching

[Owner approval](https://github.com/sauron9521/gym-platform/issues/380#issuecomment-7284535592).

**Rules:** MS01 one state/one owner; MS02 TanStack Query; MS03 feature-owned keys; MS04 account-scoped cache; MS05 resource freshness; MS06 feature-scoped Zustand; MS07 narrow selectors; MS08 lifecycle/reset; MS09 form isolation; MS10 persistence boundaries; MS11 secure credentials; MS12 risk-based optimistic updates; MS13 reconciliation; MS14 network awareness; MS15 AppState; MS16 cross-account isolation; MS17 tests; MS18 acceptance..

Retain ADR-009 and F03/F04: TanStack Query server state, scoped Zustand transient state, React local UI, RHF/Zod forms, Expo Router navigation, existing settings repositories, SQLCipher durable drafts, SecureStore credentials/keys. No global mega-store, private query-cache persistence or Zustand sync engine. Account/filters/resource/audience in keys as applicable; cancel or ignore obsolete reads, targeted invalidation, bounded reads, foreground/refocus and reconnect read-only reconciliation. Use existing expo-network (not a mandated NetInfo migration). Critical writes server-confirmed; reversible low-risk optimistic changes only with reconciliation. Absolute-deadline rest timer remains ephemeral, existing settings acknowledgment preserved. Freshness examples (catalog 5–15m, profile/programs/history 1–5m, progress 2–5m, active workout 0–15s, inbox 15–30s) are benchmark candidates only; permissions require fresh server checks, not cache TTL.

## MA04 — Local Storage & Database

[Owner approval](https://github.com/sauron9521/gym-platform/issues/380#issuecomment-7284746488).

**Rules:** ML01 SQLite-first; ML02 SQLCipher; ML03 SecureStore keys; ML04 repository boundaries; ML05 classification; ML06 minimization; ML07 account isolation; ML08 DB migrations; ML09 payload versions; ML10 transactions; ML11 crash safety; ML12 corruption/key loss; ML13 cleanup; ML14 backup/restore; ML15 resource limits; ML16 library-first; ML17 tests; ML18 native acceptance..

Retain Expo SQLite/SQLCipher, OS-backed SecureStore and narrow repositories, no UI direct SQL or plaintext fallback. Current one active owner/file with random 256-bit key and provisioning/ready/purging markers; verify cipher, owner/generation, version and bounded schema; fail closed on corruption/key loss/orphan/unknown schema; no automatic destructive recreation. Parameterized statements, serialized transactional writes, versioned schema/payload migrations, compatibility across updates, interrupted cleanup recovery, database/journal/WAL/SHM and backup/reinstall checks. No forensic erasure guarantee. Proposed workout_drafts, workout_draft_sets, pending_operations and sync_receipts are conceptual only; schema depends on MA05 and existing reservations. Drizzle/MMKV or multi-owner databases conditional; never persist private cache/credentials in general storage.

## MA05 — Offline-first & Synchronization

[Owner approval](https://github.com/sauron9521/gym-platform/issues/380#issuecomment-7285196723).

**Rules:** MO01 selective offline-first; MO02 workout lifecycle; MO03 durable persistence; MO04 server authority; MO05 durable queue; MO06 dependencies; MO07 idempotency; MO08 optimistic concurrency; MO09 conflict detection; MO10 explicit resolution; MO11 read-only reconciliation; MO12 scoped offline access; MO13 unsynced protection; MO14 controlled retry; MO15 observability; MO16 library-first; MO17 failure tests; MO18 native acceptance..

Target prepared workouts/programs and allowed exercise data, local start/sets/edits/comments/timer/local completion and recovery; selective history/progress only. No offline login, unrestricted private access, permissions, billing or trainer assignment writes offline. Distinguish local completion, pending, syncing, uncertain, conflict, rejected, acknowledged and blocked; persist operation ID/owner/type/resource/base revision/frozen validated payload/idempotency/dependencies/status before submission as applicable. Backend/PostgreSQL authoritative; reuse reservations and receipts, explicit reviewed sync first. Read-only reconciliation after ambiguous writes, same-key retries only with proven contract, no blind PATCH replay, no universal last-write-wins; revision/CAS before conflicting set edits, explicit authorized conflict resolution. S03 requires warning and isolated retention for same owner at logout; current adapter purges, so reconcile before changing it. Lock revoked access, reauthorize same owner, prevent cross-account leakage and erasure resurrection. Offline grant mechanism/duration, final schema and retained-owner design require separate technical review. Full local-first/CRDT, PowerSync/ElectricSQL/RxDB and automatic/background sync not adopted.

## MA06 — Native APIs, Permissions & Background Tasks

[Owner approval](https://github.com/sauron9521/gym-platform/issues/380#issuecomment-7285388933).

**Rules:** MNA01 Expo-first; MNA02 narrow adapters; MNA03 capability registry; MNA04 least privilege; MNA05 just-in-time permissions; MNA06 consent; MNA07 graceful degradation; MNA08 unified notifications; MNA09 secure push payload; MNA10 token lifecycle; MNA11 scheduler safety; MNA12 background limits; MNA13 controlled sync; MNA14 deadline timer; MNA15 configurable feedback; MNA16 battery; MNA17 Health boundaries; MNA18 environment isolation; MNA19 testing; MNA20 acceptance..

Retain installed Expo modules and narrow ports; registry records platform, permission, plugin, build, fallback, cleanup, battery and evidence. Request permissions only for explicit feature intent; separate product consent and OS grant, denial does not block core. Unified Notifications #563, generic notificationId UUID payload, fresh authorized inbox lookup, scoped device token registration/rotation/revocation. Existing local reminder #342 scheduler uses quiet hours and pending/presented cleanup; OS delivery/cancellation best effort, not a security boundary. Remote/background remote notifications disabled in app config; no live activation without evidence. Foreground/resume first; OS tasks/silent push/foreground service/exact alarms conditional, no automatic write replay. Absolute deadline timer starts after authoritative set success under ADR-009; offline timer separate review. Optional audio/haptics/keep-awake, no background audio/mic. S10 limited HealthKit/Health Connect read/import after Beta and separate GO; wearables later. expo-background-task/task-manager, biometrics, camera/photo and alternative native libraries conditional, not installed by this strategy.

## MA07 — Mobile Security & Privacy

[Owner approval](https://github.com/sauron9521/gym-platform/issues/380#issuecomment-7285587593).

**Rules:** MSP01 defense in depth; MSP02 backend authority; MSP03 session lifecycle; MSP04 credential storage; MSP05 scoped encryption; MSP06 optional biometric app lock; MSP07 device integrity; MSP08 secure transport; MSP09 conditional pinning; MSP10 screen protection; MSP11 clipboard/leakage; MSP12 privacy by default; MSP13 telemetry redaction; MSP14 bundle secrets; MSP15 environment isolation; MSP16 signing; MSP17 MASVS/MASTG; MSP18 risk tests; MSP19 incidents; MSP20 acceptance..

Preserve S05 normal access 15m/idle 24h/absolute 7d, single-flight rotating refresh, RAM access/SecureStore refresh, current capabilities and server authority. No automatic refresh replay; rejected credentials fail closed. Optional local biometric lock is not server authentication/passkeys or offline authorization; default off, fallback and timeout separately reviewed, no custom PIN. Root/jailbreak/tamper/attestation signals conditional, no blanket blocking. HTTPS and normal cert validation in release; pinning only with threat, rotation and recovery evidence. Selective screen/preview/clipboard protection, not absolute; no ad SDK, fingerprinting, location/contact/mic collection by default. Privacy-safe crash/analytics, public client bundle/EXPO_PUBLIC values, no private secrets, SEC05 signing. Reuse SEC03 versioned MASVS/MASTG matrix, SEC08 and existing incident policy; MobSF/biometrics/screen capture/attestation candidates only, no compliance certification.

## MA08 — Performance & Resource Management

[Owner approval](https://github.com/sauron9521/gym-platform/issues/380#issuecomment-7285783984).

**Rules:** MP01 measure first; MP02 release mode; MP03 device matrix; MP04 startup; MP05 render; MP06 active workout; MP07 virtualization; MP08 subscriptions; MP09 memory; MP10 network; MP11 storage; MP12 energy; MP13 native resources; MP14 bundle; MP15 assets; MP16 observability; MP17 budgets; MP18 ratchet; MP19 library-first; MP20 acceptance..

Measure release-mode representative Android/iOS cold/warm start, interaction/frame latency, memory/leaks, traffic, storage, battery and artifact/install/download sizes. Prioritize active workout; narrow subscriptions and timer isolation, profile before memoization. FlatList/SectionList and pagination first; FlashList/Expo Image/React Compiler conditional. Defer noncritical startup, never bypass auth or local recovery. Exercise 60–90min scenario candidate; compare equivalent workloads, thermal/device/network/build context and repeated measurements. Example goals cold start <=3s, warm <=1s, feedback/local save <=100ms, navigation <=300ms; not measured or mandatory. 60Hz frame budget ~16.7ms, no mandatory 120fps. DevTools/native profilers/Instruments/Perfetto as appropriate, Macrobenchmark/XCTest pilot conditional. Report-only baseline, calibrate, warnings, owner-approved enforcement; OM/#1002 aggregate privacy-safe data and UNKNOWN when absent, Sentry separately gated.

## MA09 — Builds, OTA Updates & Distribution

[Owner approval](https://github.com/sauron9521/gym-platform/issues/380#issuecomment-7289046047).

**Rules:** MR01 EAS Build-first; MR02 CNG; MR03 environments; MR04 identity; MR05 profiles; MR06 versioning; MR07 runtime compatibility; MR08 controlled OTA; MR09 store compliance; MR10 workout protection; MR11 DB compatibility; MR12 signing; MR13 integrity; MR14 distribution; MR15 staged rollout; MR16 rollback; MR17 update management; MR18 CI/CD; MR19 release registry; MR20 acceptance..

Preserve development/preview/reminder-qa/production EAS profiles, distinct app IDs/origins/links/push/signing; candidate com.ovranto.athlete, .dev, .preview, .reminderqa require owner/availability review, legacy scheme remains until compatibility checked. Independent SemVer/build numbers, exact SHA/artifact digest/runtime/API/local DB compatibility, EAS Build ID/OTA ID. Preview native evidence first, separately verify store candidate, internal/closed testing and TestFlight, manual release GO and platform-specific rollout. EAS channels do not enable OTA; expo-updates not activated. Fingerprint candidate after monorepo review; signed production OTA conditional pilot after native pipeline, store rules, compatible runtime/data and tested recovery. No reload during critical workout/unsynced data/migration; native SDK/permissions/plugins require reviewed native build as applicable. Halt rollout/hotfix or compatible rollback, no guaranteed downgrade; RFM update policy and protected recovery, no automated store submission or purchase.

## MA10 — Mobile Governance, Testing & Acceptance

[Owner approval](https://github.com/sauron9521/gym-platform/issues/380#issuecomment-7289161350).

**Rules:** MGV01 consolidated strategy; MGV02 unified governance; MGV03 backlog preservation; MGV04 risk-based tests; MGV05 failure matrix; MGV06 device matrix; MGV07 MI01–MI40; MGV08 eight-stage roadmap; MGV09 MAR01–MAR15; MGV10 evidence; MGV11 PR standard; MGV12 ratchet; MGV13 independent gates; MGV14 Beta acceptance; MGV15 evolution..

MG01 strategic, MG02 implementation, MG03 quality, MG04 release and MG05 evolution governance. Retain QA01–QA10 and AAR01–AAR15. Vitest/Testing Library/vitest-native, fast-check approved direction, OpenAPI/Zod/real API integration, Maestro, EAS and physical Android/iOS. Device matrix representative supported OS/budget/midrange/current devices; emulator/simulator and Expo Web complementary, not substitute; no purchase authorized. One bounded task per PR, review current main/open work, local affected checks, green required CI exact head, manual owner merge, document scope/API/runtime/schema/risks and next step. Evidence and release GO remain independent.

## Consolidated implementation registry

MI01–MI40 are work groups, not new tickets or implementation authorization. Descriptions consolidate the approved scope; issue references are existing coordination/ownership candidates, not reassignment or status changes. Reconcile merged PRs and exact main before each task; do not reopen closed work merely because a group references it.

- **MI01 — Foundation and runtime inventory:** Verify Expo/CNG/runtime and existing mobile structure. ([#318](https://github.com/sauron9521/gym-platform/issues/318), [#854](https://github.com/sauron9521/gym-platform/issues/854)).
- **MI02 — FSD and public boundaries:** Verify thin routes, dependency direction, N10 entrypoints. ([#368](https://github.com/sauron9521/gym-platform/issues/368), [#356](https://github.com/sauron9521/gym-platform/issues/356)).
- **MI03 — Shared and native adapters:** Review real reuse and narrow capability ports. ([#370](https://github.com/sauron9521/gym-platform/issues/370), [#711](https://github.com/sauron9521/gym-platform/issues/711)).
- **MI04 — Foundation acceptance:** Verify build/runtime compatibility and existing gates. ([#348](https://github.com/sauron9521/gym-platform/issues/348), [#349](https://github.com/sauron9521/gym-platform/issues/349)).
- **MI05 — Navigation inventory:** Document route owners, params and capabilities. ([#382](https://github.com/sauron9521/gym-platform/issues/382), [#385](https://github.com/sauron9521/gym-platform/issues/385)).
- **MI06 — Guard and route contracts:** Verify current session, scope, fallback and route typing. ([#368](https://github.com/sauron9521/gym-platform/issues/368), [#324](https://github.com/sauron9521/gym-platform/issues/324)).
- **MI07 — Deep link safety:** Validate destinations, pending intent, environment associations. ([#574](https://github.com/sauron9521/gym-platform/issues/574), [#348](https://github.com/sauron9521/gym-platform/issues/348)).
- **MI08 — Navigation acceptance:** Cold/warm start, back, push, account switch and active workout. ([#349](https://github.com/sauron9521/gym-platform/issues/349), [#385](https://github.com/sauron9521/gym-platform/issues/385), [#389](https://github.com/sauron9521/gym-platform/issues/389)).
- **MI09 — State ownership:** Inventory server, local, durable and ephemeral state. ([#325](https://github.com/sauron9521/gym-platform/issues/325), [#322](https://github.com/sauron9521/gym-platform/issues/322)).
- **MI10 — Query and cache policy:** Scoped keys, invalidation, freshness and lifecycle. ([#287](https://github.com/sauron9521/gym-platform/issues/287), [#324](https://github.com/sauron9521/gym-platform/issues/324)).
- **MI11 — Store and form lifecycle:** Narrow selectors, reset and write acknowledgment. ([#325](https://github.com/sauron9521/gym-platform/issues/325), [#318](https://github.com/sauron9521/gym-platform/issues/318)).
- **MI12 — State acceptance:** Verify account isolation, uncertain writes and offline recovery. ([#324](https://github.com/sauron9521/gym-platform/issues/324), [#349](https://github.com/sauron9521/gym-platform/issues/349)).
- **MI13 — Local storage inventory:** Verify existing SQLCipher and SecureStore adapter. ([#345](https://github.com/sauron9521/gym-platform/issues/345)).
- **MI14 — Schema and migration:** Review versioning, transactions and future migration design. ([#345](https://github.com/sauron9521/gym-platform/issues/345), [#346](https://github.com/sauron9521/gym-platform/issues/346)).
- **MI15 — Keys, ownership and cleanup:** Verify lock/purge, key loss, backup and interruption. ([#345](https://github.com/sauron9521/gym-platform/issues/345), [#347](https://github.com/sauron9521/gym-platform/issues/347)).
- **MI16 — Native storage acceptance:** Actual device encryption, disk and recovery evidence. ([#347](https://github.com/sauron9521/gym-platform/issues/347), [#349](https://github.com/sauron9521/gym-platform/issues/349)).
- **MI17 — Concurrency and idempotency:** Verify revision/CAS and operation-specific replay contract. ([#344](https://github.com/sauron9521/gym-platform/issues/344), [#324](https://github.com/sauron9521/gym-platform/issues/324)).
- **MI18 — Durable active workout:** Extend account-scoped local draft model after technical review. ([#345](https://github.com/sauron9521/gym-platform/issues/345), [#322](https://github.com/sauron9521/gym-platform/issues/322)).
- **MI19 — Explicit sync and conflict handling:** Reviewed submission, dependency order and canonical reconciliation. ([#346](https://github.com/sauron9521/gym-platform/issues/346), [#322](https://github.com/sauron9521/gym-platform/issues/322)).
- **MI20 — Offline acceptance:** Device failure matrix, retained data and no duplicate effects. ([#347](https://github.com/sauron9521/gym-platform/issues/347), [#324](https://github.com/sauron9521/gym-platform/issues/324)).
- **MI21 — Native capabilities and permissions:** Registry, least privilege and platform fallback. ([#348](https://github.com/sauron9521/gym-platform/issues/348), [#385](https://github.com/sauron9521/gym-platform/issues/385)).
- **MI22 — Local reminders:** Verify scoped scheduling, quiet hours and cleanup. ([#342](https://github.com/sauron9521/gym-platform/issues/342), [#577](https://github.com/sauron9521/gym-platform/issues/577)).
- **MI23 — Remote push:** Consent, token lifecycle and secure open; activation separate. ([#343](https://github.com/sauron9521/gym-platform/issues/343), [#563](https://github.com/sauron9521/gym-platform/issues/563), [#574](https://github.com/sauron9521/gym-platform/issues/574)).
- **MI24 — Timer, feedback and background:** Verify deadline, audio/haptics, battery; background conditional. ([#325](https://github.com/sauron9521/gym-platform/issues/325), [#349](https://github.com/sauron9521/gym-platform/issues/349)).
- **MI25 — Mobile threat and control profile:** Map MASVS/MASTG to SEC03 evidence. ([#324](https://github.com/sauron9521/gym-platform/issues/324), [#349](https://github.com/sauron9521/gym-platform/issues/349), [#352](https://github.com/sauron9521/gym-platform/issues/352)).
- **MI26 — Session and private data controls:** Verify revocation, encrypted state and account isolation. ([#324](https://github.com/sauron9521/gym-platform/issues/324), [#347](https://github.com/sauron9521/gym-platform/issues/347)).
- **MI27 — Network, privacy and build security:** Validate transport, secrets, telemetry and environments. ([#348](https://github.com/sauron9521/gym-platform/issues/348), [#350](https://github.com/sauron9521/gym-platform/issues/350)).
- **MI28 — Security acceptance:** Physical negative scenarios, residual risk and S05 gate. ([#349](https://github.com/sauron9521/gym-platform/issues/349), [#352](https://github.com/sauron9521/gym-platform/issues/352)).
- **MI29 — Performance baseline:** Representative release-mode startup/render/memory. ([#349](https://github.com/sauron9521/gym-platform/issues/349), [#385](https://github.com/sauron9521/gym-platform/issues/385)).
- **MI30 — Workout and collection optimization:** Profile and compare equivalent behavior. ([#318](https://github.com/sauron9521/gym-platform/issues/318), [#325](https://github.com/sauron9521/gym-platform/issues/325), [#385](https://github.com/sauron9521/gym-platform/issues/385)).
- **MI31 — Resource and artifact budgets:** Measure energy, storage, traffic and artifact size. ([#348](https://github.com/sauron9521/gym-platform/issues/348), [#854](https://github.com/sauron9521/gym-platform/issues/854)).
- **MI32 — Performance monitoring and ratchet:** Report-only, calibrate, review before enforcement. ([#350](https://github.com/sauron9521/gym-platform/issues/350), [#1002](https://github.com/sauron9521/gym-platform/issues/1002)).
- **MI33 — EAS identity and signing:** Owner-approved IDs, environment and credentials. ([#348](https://github.com/sauron9521/gym-platform/issues/348)).
- **MI34 — Release identity and build evidence:** Exact SHA, artifact, version and compatibility. ([#348](https://github.com/sauron9521/gym-platform/issues/348), [#349](https://github.com/sauron9521/gym-platform/issues/349)).
- **MI35 — Distribution and update policy:** Store compliance, phased rollout, recovery. ([#499](https://github.com/sauron9521/gym-platform/issues/499), [#1000](https://github.com/sauron9521/gym-platform/issues/1000)).
- **MI36 — Conditional OTA pilot:** Runtime fingerprint, signed update, data-safe rollback. ([#348](https://github.com/sauron9521/gym-platform/issues/348), [#854](https://github.com/sauron9521/gym-platform/issues/854), [#1000](https://github.com/sauron9521/gym-platform/issues/1000)).
- **MI37 — Risk-based QA and failure matrix:** Map existing tests and evidence; no duplicate suite. ([#349](https://github.com/sauron9521/gym-platform/issues/349), [#324](https://github.com/sauron9521/gym-platform/issues/324), [#347](https://github.com/sauron9521/gym-platform/issues/347)).
- **MI38 — Governance and backlog reconciliation:** One PR/task, current main, preserved owners. ([#353](https://github.com/sauron9521/gym-platform/issues/353), [#380](https://github.com/sauron9521/gym-platform/issues/380)).
- **MI39 — Mobile acceptance registry:** Map MAR to AAR/QA/SEC, exact evidence. ([#349](https://github.com/sauron9521/gym-platform/issues/349), [#385](https://github.com/sauron9521/gym-platform/issues/385), [#352](https://github.com/sauron9521/gym-platform/issues/352)).
- **MI40 — Release acceptance and evolution:** Independent gates, owner GO and periodic risk review. ([#352](https://github.com/sauron9521/gym-platform/issues/352), [#323](https://github.com/sauron9521/gym-platform/issues/323)).

## Eight-stage implementation roadmap

1. Foundation and architecture audit: MI01–12, inventory actual implementation, route/state/package boundaries.
2. Native build foundation: MI33–34, owner-approved EAS identity/signing/isolated staging before device tests.
3. Existing reliability acceptance: MI13–16/25–28/37, current auth, SQLCipher, reviewed creation and read-only reconciliation; #324/#345/#347/#349.
4. Offline workout development: MI17–20, concurrency and operation contracts before active-workout sync; separately approve offline grant and storage lifecycle before enabling access.
5. Native capabilities and security: MI21–28, scoped reminders, push and permission/security evidence; activation remains separately gated.
6. Performance and UX: MI29–32, baseline, accessibility, resource measurements and calibrated ratchet.
7. Mobile Beta acceptance: MI37–40, current required device/staging/security/legal/store evidence and owner GO.
8. Post-Beta evolution: MI36 and separately approved selective automation, optional integrations and Health under S10.

These stages are dependencies, not a mandatory serial schedule or new Beta scope. Existing P0/security failures take precedence; optional OTA, remote push, full offline expansion and Health features do not silently expand existing Beta criteria. Preserve #353 milestones; no automatic scope/priority/issue changes.

## Failure matrix

MA10 MF01–MF20 are failure scenario identifiers scoped to MA10, distinct from MA01 MF foundation rules. Map into existing QA/SEC verification records, not duplicate test suites.

- MF01 offline; MF02 interrupted GET; MF03 interrupted POST; MF04 lost PATCH acknowledgement; MF05 duplicate tap; MF06 two-device conflict.
- MF07 process death; MF08 device restart; MF09 background/foreground; MF10 session expiry; MF11 revocation; MF12 account switch.
- MF13 corrupted SQLite; MF14 key loss; MF15 disk exhaustion; MF16 interrupted migration; MF17 incompatible OTA; MF18 permission denial; MF19 provider outage; MF20 clock/timezone change.

Verify actual server effects and exact mutation counts where applicable, including commit-then-drop response, canonical GET, no duplicate write or silent overwrite. Use disposable isolated staging accounts and scoped fault fixtures only, no production endpoints or user data.

## Acceptance registry

MAR01–MAR15 extend the existing AAR/QA10/SEC03 evidence records, not a parallel source of truth.

- MAR01 architecture/FSD: MA01–02, resolver-aware boundaries and route composition.
- MAR02 dependency boundaries: MA01/03, N10/SP rules and cycle checks.
- MAR03 navigation/deep links: MA02, validation, guards, device cold/warm starts.
- MAR04 state management: MA03, ownership, scope, reset, no duplicate persistence.
- MAR05 API compatibility: API03/04/07, generated contracts, negative authorization and compatible consumers.
- MAR06 local storage: MA04, actual encryption, keys, migrations, crash and cleanup.
- MAR07 offline sync: MA05, explicit scoped sync, conflict/recovery.
- MAR08 workout integrity: MA05, canonical state, mutation counts, no data loss/duplicates.
- MAR09 native capabilities: MA06, permissions, degraded behavior and resource lifecycle.
- MAR10 notifications: MA06, consent, generic payload, isolation, cancellation.
- MAR11 security/privacy: MA07 and S05/SEC03, physical negative tests and risk disposition.
- MAR12 performance: MA08, reproducible release baseline and reviewed budgets.
- MAR13 accessibility/UX: F06/F10, #385/#389, actual touch/keyboard/Dynamic Type/VoiceOver/TalkBack.
- MAR14 build/signing: MA09, exact artifact/identity/environment/runtime and signing proof.
- MAR15 release/recovery: MA09–10, store compatibility, recovery, independent gates.

**Evidence lifecycle:** PROPOSED -> APPROVED -> RECORDED (decision checkpoint; canonical publication verified separately) -> IMPLEMENTED (merged source verified) -> VERIFIED (scoped evidence) -> ACCEPTED (criteria met) -> RELEASE GO (explicit separate owner decision). Record Issue/PR, exact SHA, immutable artifact checksum/signing reference where applicable, app/build/runtime/OS/device, environment/origin, procedure, result PASS/FAIL/UNKNOWN/N/A with reason, UTC date, verifier, sanitized artifact references, limitations, residual risk and retest condition. Missing required evidence fails closed. Never publish real credentials, tokens, personal data or sensitive screenshots/logs.

## Quality and release governance

Reuse QA risk T0–T4, existing test runners, coverage ratchet and required CI. PR checks: affected lint/typecheck/unit/contract/build, relevant security/dependency/format checks; run local applicable checks before opening and disclose any unavailable checks. RC: exact candidate native build, staging smoke, applicable physical Android and iOS, signed-artifact and API/local-schema compatibility, failure matrix and recovery. No weakened tests, rerun-as-fix, automatic merge or production action. Report-only architecture/performance rules before reviewed enforcement. Separate native evidence from JS/export, emulator/simulator or CI.

Mobile readiness contributes to existing [Beta gate](../beta-readiness-gates.md) and [#352](https://github.com/sauron9521/gym-platform/issues/352): architecture, physical Android/iOS, current workout reliability, offline isolation, S05 security, S03/S04 legal, S06 reliability, applicable store requirements and explicit owner GO. Default NO-GO without evidence. MA acceptance does not replace S04/S05/S06 or create independent production authority. No second approver required under existing solo-owner policy.

## Open technical decisions

Final local SQLite schema and offline authorization/expiry and retained-owner storage design (S03 logout target vs current purge); exact supported devices/OS and app IDs/project/signing; performance budgets and production telemetry; fingerprint/OTA signing/recovery and store policy; automatic sync activation; Health integrations post-Beta. No purchases, new libraries, permissions, data migrations, builds, release activation or implementation authorized by publication. Revisit decisions after measured risks, platform/runtime changes, incident or validated demand; version revisions through bounded owner-reviewed PR.
