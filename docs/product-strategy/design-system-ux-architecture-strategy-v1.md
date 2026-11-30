# OVRANTO — Design System & UX Architecture Strategy v1.0

**Status:** UX01–UX10 OWNER APPROVED (2026-11-30 Kyiv); canonical publication requires manual owner merge and main verification. 180 enumerated rules (corrected arithmetic only), 40 logical work groups, eight roadmap stages and 15 acceptance categories. No implementation, new dependencies, purchases, CI changes, issue closure or release GO.

**Authority:** [E19 #381](https://github.com/sauron9521/gym-platform/issues/381), [Design System v2 #383](https://github.com/sauron9521/gym-platform/issues/383), [Master #353](https://github.com/sauron9521/gym-platform/issues/353), [ADR-005](../architecture/adr-005-product-ownership-trainer-migration.md), [AG](architecture-governance-strategy-v1.md), [F](frontend-standardization-v1.md), [SP](shared-packages-strategy-v1.md), [QA](testing-quality-assurance-strategy-v1.md), [API](api-design-contract-management-strategy-v1.md), [DG](data-governance-standard-v1.md), [RFM](release-feature-management-v1.md), S01–S12 and independently approved MA01–MA10 (publication PR #1107 remains separate). Earlier #383 approved details remain binding; no redesign or scope expansion. Current product directories apps/athlete, apps/mobile, apps/trainer, apps/admin and apps/website; shared namespace @ovranto.

## Evidence baseline

Publication base [363411bc](https://github.com/sauron9521/gym-platform/commit/363411bc246fc6e13c14694586a607f316771717). Prior selective inspections during UX discussions: [design-tokens](../../packages/design-tokens/README.md), [ui-web](../../packages/ui-web/README.md), [i18n](../../packages/i18n/README.md), [datetime](../../packages/datetime/README.md), [design evidence](../design/README.md), mobile theme.ts, app manifests and Athlete Playwright configuration. Existing palette generator, parity tests, shared primitives, typed catalogs and native theme resolver observed; four Web apps documented Light/Dark/System, full native runtime parity not verified. Athlete Playwright fixture configuration has failure screenshots, not proof of complete visual baselines. Direct chart-library dependencies absent in inspected Athlete/Trainer/Admin manifests; native SVG present. No fresh runtime, benchmark, physical device, accessibility, brand legal or Beta acceptance. Re-pin current main before implementation; historical source notes may be superseded.

## UX01 — Design System Architecture

[Owner decision](https://github.com/sauron9521/gym-platform/issues/381#issuecomment-7289587282).

Preserve Premium Athletic Minimal, Deep Teal/Terracotta, Manrope, Lucide, restrained borders/shadows, 12–16px radii, contextual density, original two-stroke mark direction and selective imagery. Brand rights/font licenses/app icons remain separate evidence under #390. Existing @ovranto/design-tokens is the canonical semantic source; Web @ovranto/ui-web Radix/shadcn-style/Tailwind/CVA and app-local Mobile shared/ui Gluestack/UniWind retain separate runtimes. L1 foundations, L2 primitives, L3 composites, L4 business components, L5 product screens; share proven L2/L3 reuse only, L4/L5 in owning FSD slices. No universal UI, speculative ui-native/icons/charts/theme packages or library replacement. Preserve SP07, F06, N05/N10 and S02. Native Trainer Mobile remains deferred.

**Rules:**

- DS01 — Unified Design System.
- DS02 — Preserve Design System v2.
- DS03 — Single Source of Truth.
- DS04 — Cross-platform Semantic Consistency.
- DS05 — Platform-specific UI Implementation.
- DS06 — Product-specific UX.
- DS07 — Component Ownership Layers.
- DS08 — Shared Package Boundaries.
- DS09 — FSD Alignment.
- DS10 — Library-first.
- DS11 — Accessibility by Design.
- DS12 — Full Light/Dark/System Support.
- DS13 — Incremental Design Evolution.
- DS14 — Visual Regression Protection.
- DS15 — Design System Acceptance.

## UX02 — Design Tokens & Theming

[Owner decision](https://github.com/sauron9521/gym-platform/issues/381#issuecomment-7289723184).

Use palette-source.json and generate-theme.mjs, generated CSS/native TypeScript and existing legacy exports; do not edit generated output. Primitive → semantic → selective component tokens; type-safe references and compatible names. Actual brand teal #075c55, terracotta #c76537; light primary #075c55, dark #70cfb6, actual base radius 0.875rem. Existing source defines separate Light/Dark palettes, foregrounds and set complete/active/pending/error. Preserve generator parity/drift/contrast tests and native UniWind mappings; evaluate offline/uncertain/conflict/disabled/info roles only as needed with MA05. System default, local validated Light/Dark override, SSR initial class/host-only cookie, native OS theme changes, no lost workout state, no mandatory cross-device theme sync. Candidate spacing 4/8/12/16/20/24/32/40/48/64, typography display 40/48, headings 32/40, 24/32, 20/28, body 16/24, label 14/20, caption 12/16, weights and tabular numerals: inventory before adoption, not new enforced values. Preserve existing subtle 150–250ms motion guidance, reduced motion, platform-specific elevation/stacking. DTCG/Style Dictionary conditional only. Hardcoded semantic colors shadow then ratchet, justified brand/illustration exceptions. Native theme.ts inspection shows resolveMobileTheme/mobilePalettes; README previously lagged source; all screen switching unverified.

**Rules:**

- DT01 — Canonical Token Source.
- DT02 — Primitive Tokens.
- DT03 — Semantic Tokens.
- DT04 — Selective Component Tokens.
- DT05 — Typed Token Contracts.
- DT06 — Shared Color System.
- DT07 — Typography Standard.
- DT08 — Spacing Standard.
- DT09 — Radius & Elevation.
- DT10 — Motion Tokens.
- DT11 — Light/Dark/System.
- DT12 — Theme Persistence.
- DT13 — Cross-platform Parity.
- DT14 — Generated Artifacts.
- DT15 — Token Drift Protection.
- DT16 — Accessible Functional States.
- DT17 — Token Deprecation & Compatibility.
- DT18 — Design Token Acceptance.

## UX03 — Component Architecture

[Owner decision](https://github.com/sauron9521/gym-platform/issues/381#issuecomment-7289825145).

Typed public props, standard events/ref semantics compatible with React version, CVA where justified, composition/slots instead of boolean explosion, semantic variants, accessible labels and focus. Preserve primary filled/secondary outline/tertiary text hierarchy, existing public names and variants. Applicable default/hover/pressed/focus/disabled/loading/error/success states; platform-specific interactions. RHF adapter and Zod validation separate from primitives, business rules server/domain owned. Existing ui-web Button/Input/Card slots/BrandLogo/AsyncFeedback and cn utilities; current root client entrypoint and server-safe utils. Narrow server/client subpaths only after compatibility and bundle review; no forced refactor. Candidate catalog controls/forms/surfaces/overlays/navigation/feedback/data/date/search/brand is inventory, not mandatory creation. Keep feature forms, queries, permissions, routing and business widgets local; extract proven reuse. Maintain FSD and N10 explicit exports; no empty folder structures. Radix/shadcn/CVA/clsx/tailwind-merge and Gluestack/UniWind retained. React Aria conditional; no Base UI/Material UI migration.

**Rules:**

- CA01 — Component Ownership.
- CA02 — Platform-specific Components.
- CA03 — Typed Component API.
- CA04 — Variant Architecture.
- CA05 — Composition over Configuration.
- CA06 — Selective Compound Components.
- CA07 — Semantic Styling.
- CA08 — Component State Matrix.
- CA09 — Accessible Component Defaults.
- CA10 — Form Component Separation.
- CA11 — Shared Component Extraction.
- CA12 — Business Logic Isolation.
- CA13 — Server / Client Boundaries.
- CA14 — Explicit Public Exports.
- CA15 — Component Compatibility.
- CA16 — Component Documentation.
- CA17 — Component Testing.
- CA18 — Component Acceptance.

## UX04 — Layout, Responsive & Navigation

[Owner decision](https://github.com/sauron9521/gym-platform/issues/381#issuecomment-7290029795).

Feature parity through layout adaptation, especially full Trainer Web core builder on phone. Tailwind standard breakpoint direction (640/768/1024/1280/1536px equivalents under default configuration); CSS-first media/container queries where justified, not device inference. App-owned shell/header/sidebar/page context/content/overlays; shared only reusable primitives. Athlete Web compact responsive sidebar/drawer; Mobile four tabs Home/Workouts/Progress/Profile per S02; Trainer persistent sidebar and focused builder: desktop days/exercises/parameters panels, compact two-panel/contextual drawer, phone sequential views/sheets, explicit Save Draft/Preview/Publish/Assign. Admin role-scoped navigation; no UI authorization. F07 TanStack Table/nuqs, preserve URL filters, selection/actions, accessible tables/cards/expandable rows, scoped overflow for justified multidimensional data. Router/feature/local UI ownership, no global resize store. Safe areas, keyboard avoidance, Dynamic Type, touch, system back, preserve active workout and dirty state across layout changes. Candidate widths 320/390/768/1024/1280/1536/1920+; review real layouts, zoom, overlays, locales/themes; no orientation or route change authorized.

**Rules:**

- RL01 — Responsive by Design.
- RL02 — Feature Parity.
- RL03 — Standard Breakpoints.
- RL04 — Container-aware Components.
- RL05 — Product-specific App Shell.
- RL06 — Layout Ownership.
- RL07 — Responsive Navigation.
- RL08 — Capability-aware Navigation.
- RL09 — Multi-panel Workspace.
- RL10 — Responsive Program Builder.
- RL11 — Adaptive Data Tables.
- RL12 — URL State Preservation.
- RL13 — Unsaved State Protection.
- RL14 — Mobile Safe Areas.
- RL15 — Keyboard & Touch Layout.
- RL16 — Accessible Reflow.
- RL17 — Responsive Testing Matrix.
- RL18 — Responsive Acceptance.

## UX05 — Interaction & Feedback Patterns

[Owner decision](https://github.com/sauron9521/gym-platform/issues/381#issuecomment-7290644289).

Backend authoritative result → api-client typed classification → feature state → localized safe messages → existing AsyncFeedback and platform UI. Inline primary, toast supplemental, persistent banner/critical feedback, confirmation dialog or native sheet/full screen when warranted; avoid duplicate announcements and toast storms. Read initial/refresh/stale/empty/error/offline separate from writes pending/local saved/pending sync/uncertain/conflict/rejected/server confirmed; no universal enum. Skeleton initial, spinner discrete action, measurable progress only with known progress, truthful empty after confirmed empty, safe authorized cached data during refresh only. Toast duration 3–5s success/4–6s info examples, not locked; Sonner conditional. Risk-based confirmation, safe cancel/focus, step-up for approved privileged actions, explicit destructive consequences. Low-risk reversible optimism only; no false confirmed workouts, publication, assignment, permissions or payment. API05/API07/F04/F05/F08/MA05 read-only reconciliation before uncertain write retries; safe permitted retry only, Retry-After, no blind replay. Preserve inputs/dirty form, explicit Save Draft, no silent autosave or reset after ambiguous result. Functional reduced motion, haptic/audio preferences, MA06/08. Trainer sees only authorized server facts, not private local drafts.

**Rules:**

- IF01 — Truthful Feedback.
- IF02 — Unified Feedback Architecture.
- IF03 — Feedback Hierarchy.
- IF04 — Contextual Inline Feedback.
- IF05 — Toast Governance.
- IF06 — Persistent Critical Feedback.
- IF07 — Loading & Skeleton Standards.
- IF08 — Empty State Semantics.
- IF09 — Accessible Status Announcements.
- IF10 — Confirmation Policy.
- IF11 — Destructive Action Protection.
- IF12 — Risk-based Optimistic UI.
- IF13 — Offline Feedback.
- IF14 — Synchronization State Visibility.
- IF15 — Safe Error Recovery.
- IF16 — Unsaved Changes Protection.
- IF17 — Functional Motion.
- IF18 — Interaction Acceptance.

## UX06 — Accessibility & Internationalization

[Owner decision](https://github.com/sauron9521/gym-platform/issues/381#issuecomment-7291940018).

WCAG 2.2 AA Web target, native platform accessibility. Normal text 4.5:1, large 3:1, applicable nontext 3:1; color not sole cue. AA target size 24 CSS px with applicable exceptions; preferred core Web 44 CSS px, iOS 44pt, Android 48dp; preserve approved compact 48dp native set-row visual target with actual touch/text scaling. Semantic HTML/native props, keyboard order/visible focus/modal trap and restoration, labels/errors/skip navigation, accessible reorder without drag; 200% text resize and applicable 320 CSS px reflow; system native font scaling and reduced motion, no every-second timer announcement. Existing axe/Playwright/Testing Library/Maestro plus manual NVDA/VoiceOver/TalkBack and real devices, no automated conformance claim. Retain @ovranto/i18n uk/en typed ICU catalog, parity/argument checks, next-intl/react-intl, selective loading, explicit supported preference > supported Accept-Language > uk fallback. Language, zone, region, units, theme independent; actual currency per contract. @ovranto/datetime date-fns/tz and Intl; canonical new-contract kg/cm/m/s/kcal/kg×reps, convert display/input only, review precision/current contracts before change, no historical rewrite or units package. System exercises DB translations, original user content, separate localized email/legal versions; no default machine translation, new languages/TMS conditional.

**Rules:**

- AX01 — Accessibility by Design.
- AX02 — WCAG 2.2 AA.
- AX03 — Semantic Components.
- AX04 — Contrast & Color Independence.
- AX05 — Keyboard Navigation.
- AX06 — Focus Management.
- AX07 — Screen Reader Support.
- AX08 — Accessible Touch Targets.
- AX09 — Adaptive Typography.
- AX10 — Reduced Motion.
- AX11 — Accessible Forms.
- AX12 — Accessible Alternative Interactions.
- AX13 — Typed Internationalization.
- AX14 — Locale & Preference Separation.
- AX15 — Canonical Measurement Units.
- AX16 — DateTime Localization.
- AX17 — Content Translation Boundaries.
- AX18 — Automated Accessibility Testing.
- AX19 — Manual Accessibility Testing.
- AX20 — Accessibility & Localization Acceptance.

## UX07 — Data Visualization

[Owner decision](https://github.com/sauron9521/gym-platform/issues/381#issuecomment-7292224747).

Server-confirmed domain facts and typed API → scoped feature queries/model → presentation. Recharts + shadcn charts bounded Web pilot, retain react-native-svg first, Victory Native XL conditional native dependency/runtime review, ECharts/D3/Skia conditional. No install or charts package; proven shared presentation only via existing ui-web. Current chart-1/2 light #075c55/#c76537, dark #70cfb6/#eca17b. Appropriate line/bar/area/donut/heatmap/scatter by purpose, accessible legends/non-color cues/keyboard/touch and text/table alternative, no misleading scales or 3D. Athlete actual weight/history/frequency/volume/records where supported; planned vs actual only comparable metrics, no automatic negative judgment. Estimated 1RM/muscle distribution formulas separate approval. Trainer current authorized athletes only; Admin product/financial/technical aggregates separated, Grafana operational telemetry remains independent. S07 metric definitions/version/source/unit/window/as-of/denominator/small cohort privacy, zero vs missing/incomplete/insufficient/stale/pending; no invented KPI or silent interpolation. Bounded date range/server aggregation, selective downsampling preserving extrema after profiling, cancellation and measured render cost. UX chart examples synthetic, not new product scope.

**Rules:**

- DV01 — Data Visualization Architecture.
- DV02 — Authoritative Data Sources.
- DV03 — Metric Definition & Ownership.
- DV04 — Platform-specific Charting.
- DV05 — Library-first.
- DV06 — Semantic Chart Tokens.
- DV07 — Light/Dark Chart Parity.
- DV08 — Chart Selection Standard.
- DV09 — Athlete Progress Visualization.
- DV10 — Planned vs Actual.
- DV11 — Trainer Analytics.
- DV12 — Admin Analytics.
- DV13 — Honest Missing Data.
- DV14 — Accessible Charts.
- DV15 — Responsive Chart Layout.
- DV16 — Chart Interactions.
- DV17 — Large Dataset Performance.
- DV18 — Shared Chart Boundaries.
- DV19 — Visualization Testing.
- DV20 — Data Visualization Acceptance.

## UX08 — Product-specific UX

[Owner decision](https://github.com/sauron9521/gym-platform/issues/381#issuecomment-7292394766).

Preserve S01/S02/ADR-005: Trainer Web primary trainer, Athlete Mobile primary athlete, Athlete Web compatible additional workspace, Admin privileged, Website public, one API/identity and separate capabilities/sessions. Trainer dashboard actionable client tasks, 3–4 actual KPI with details where supported, versioned program draft/edit/save/preview/publish/assign/review; no automatic assignment, published versions immutable per contract. Pending Trainer application private draft only under separately reviewed ownership, no real client capability. Secure link/QR same invite contract; independent athlete quick start. Native active workout priority continue/next assignment/own workout, compact rows, current exercise expanded/others collapsed, single active teal outline 1.5–2px without layout shift, pending no advance, confirmed next set, truthful local/offline status, sticky Finish with dirty/pending protection, ADR-009 timer after confirmed set, no marketing interruptions. Athlete Web retain routes until verified cutover, own history/exercises/programs/progress/profile/export. Admin scoped operations/tables/approval/step-up/audit, Super Admin RFM workspaces, initially read-only Operations Center/release views, deployment/rollback protected Actions. Website truthful public localized CTA, SEO/legal, no private data or invented claims. Cross-product assigned program → workout → confirmed results → authorized review → one workout-level comment; no forced Athlete Pro. Reminder/weekly summary, detailed feedback, AI, Health, paid billing, clubs, marketplace, native Trainer app remain deferred/gated. Exact layouts/routes illustrative; no scope expansion.

**Rules:**

- PX01 — Product-specific UX.
- PX02 — Trainer-first Experience.
- PX03 — Product Ownership.
- PX04 — Unified Identity.
- PX05 — Capability-aware Experience.
- PX06 — Trainer Workspace.
- PX07 — Versioned Program Lifecycle.
- PX08 — Athlete Mobile-first.
- PX09 — Active Workout Experience.
- PX10 — Athlete Web Experience.
- PX11 — Admin Workspace.
- PX12 — Super Admin Governance.
- PX13 — Website Experience.
- PX14 — Cross-product Journeys.
- PX15 — Feature Ownership Matrix.
- PX16 — MVP Scope Protection.
- PX17 — User Data Ownership.
- PX18 — Product-specific Acceptance.
- PX19 — Evidence-based UX Evolution.
- PX20 — Product UX Governance.

## UX09 — Design Tooling & Visual Testing

[Owner decision](https://github.com/sauron9521/gym-platform/issues/381#issuecomment-7292658418).

Repo decisions/tokens/public API canonical, optional Figma concepts/variables/variants/prototypes, no paid account or bidirectional sync; Penpot alternative only if justified. One bounded Web Storybook pilot existing Button/Input/Card/AsyncFeedback/BrandLogo after dependency/React/Tailwind/pnpm/Turbo/CI review, not per-app catalogs; native deferred. Document purpose/API/variants/states/themes/locales/a11y/usage/restrictions/compatibility. Existing docs/design and QA06/09/#389; Playwright screenshot assertions candidate after inventory (failure screenshots alone not comparison). Pin browser/OS/fonts/viewport/DPR/locale/zone/time/theme/animation/synthetic fixtures, protect private data, representative matrix not Cartesian product. Compare approved references #390/#392 and baseline/current/diff, explicit owner review before updates, no auto-accept or rerun-as-fix. Preserve existing required CI; affected smoke and conditional extended scheduled/RC matrix, shadow/calibrate/ratchet only after review. Real Android/iOS device visual/a11y QA distinct from Expo Web/JS/functional Maestro. Chromatic conditional, Percy deferred, no purchases.

**Rules:**

- VT01 — Design Source of Truth.
- VT02 — Design-to-Code Consistency.
- VT03 — Optional Design Tooling.
- VT04 — Shared Web Storybook.
- VT05 — Component Documentation.
- VT06 — Visual Regression Testing.
- VT07 — Deterministic Screenshots.
- VT08 — Responsive Visual Matrix.
- VT09 — Theme & Locale Coverage.
- VT10 — Baseline Governance.
- VT11 — Manual Visual Review.
- VT12 — Affected-based CI.
- VT13 — Shadow Mode.
- VT14 — Visual Regression Ratchet.
- VT15 — Native Visual Acceptance.
- VT16 — Test Data Privacy.
- VT17 — Library-first.
- VT18 — Design Tooling Acceptance.

## UX10 — Design Governance & Acceptance

[Owner decision](https://github.com/sauron9521/gym-platform/issues/381#issuecomment-7292704319).

DGM01 strategic decisions, DGM02 tokens/components, DGM03 product implementation, DGM04 quality/acceptance, DGM05 evolution. Reuse AG10/QA10, Master #353 and E19/M02. One scoped task per PR; link issue/rules, review current main/open PRs, local affected checks, exact-head required CI and manual owner merge. Document semantic tokens, FSD/public API, theme/locale/responsive/a11y/feedback, screenshot evidence where applicable, compatibility and risks. Preserve mandatory gates; report-only baseline then reviewed ratchet and scoped time-limited exceptions. No historical debt excuse for critical defects. Five maturity levels Foundation, Standardized, Adopted, Governed, Optimized; no level assigned without audited evidence. UX metrics task completion, time to first value/program creation, logging friction, form errors, recovery, accessibility/visual defects and adoption; define denominator/baseline and privacy before targets, S03/S07/DG no new telemetry. Ordinary fixes vs component/variant/token changes vs breaking APIs, new dependency/brand/redesign separate approval. Independent UX/native/security/legal/reliability/Beta gates.

**Rules:**

- DGV01 — Consolidated Design Strategy.
- DGV02 — Unified Governance.
- DGV03 — Existing Backlog Preservation.
- DGV04 — Design Implementation Registry.
- DGV05 — Eight-stage Roadmap.
- DGV06 — Design Acceptance Registry.
- DGV07 — Product Acceptance Matrix.
- DGV08 — Design System Maturity.
- DGV09 — UI Pull Request Standard.
- DGV10 — Design Architecture Ratchet.
- DGV11 — Evidence-based Acceptance.
- DGV12 — Design Compatibility.
- DGV13 — Continuous Design Evolution.
- DGV14 — UX Quality Metrics.
- DGV15 — Independent Release Gates.

## DI01–DI40 implementation registry

Descriptions consolidate approved scope; issue links indicate coordination/ownership candidates, not assignments or status changes. No new issues solely for group IDs. Reconcile real scope, merged changes and outstanding acceptance before each PR.

- **DI01 — Foundation inventory:** Audit product surfaces and ownership against approved design. ([#382](https://github.com/sauron9521/gym-platform/issues/382), [#383](https://github.com/sauron9521/gym-platform/issues/383)).
- **DI02 — Brand and assets:** Verify actual marks, fonts, licensing and usage. ([#390](https://github.com/sauron9521/gym-platform/issues/390), [#393](https://github.com/sauron9521/gym-platform/issues/393)).
- **DI03 — Shared/runtime boundaries:** Audit public exports and platform-specific dependencies. ([#370](https://github.com/sauron9521/gym-platform/issues/370), [#391](https://github.com/sauron9521/gym-platform/issues/391)).
- **DI04 — Foundation acceptance:** Verify approved visual direction and affected consumers. ([#389](https://github.com/sauron9521/gym-platform/issues/389), [#392](https://github.com/sauron9521/gym-platform/issues/392)).
- **DI05 — Token inventory:** Inventory categories, mappings and legacy usage. ([#383](https://github.com/sauron9521/gym-platform/issues/383), [#391](https://github.com/sauron9521/gym-platform/issues/391)).
- **DI06 — Token generator/parity:** Preserve deterministic outputs, typed contracts and tests. ([#391](https://github.com/sauron9521/gym-platform/issues/391), [#389](https://github.com/sauron9521/gym-platform/issues/389)).
- **DI07 — Theme completion:** Verify system/override persistence, SSR and native switching. ([#385](https://github.com/sauron9521/gym-platform/issues/385), [#391](https://github.com/sauron9521/gym-platform/issues/391)).
- **DI08 — Token ratchet:** Calibrate semantic color and deprecation checks. ([#391](https://github.com/sauron9521/gym-platform/issues/391), [#389](https://github.com/sauron9521/gym-platform/issues/389)).
- **DI09 — Component inventory:** Catalogue actual primitives, composites and duplication. ([#391](https://github.com/sauron9521/gym-platform/issues/391), [#319](https://github.com/sauron9521/gym-platform/issues/319)).
- **DI10 — Component API/variants:** Preserve contracts, accessible defaults and composition. ([#391](https://github.com/sauron9521/gym-platform/issues/391), [#383](https://github.com/sauron9521/gym-platform/issues/383)).
- **DI11 — Scoped extraction:** Proven reuse, server/client boundaries and consumer parity. ([#330](https://github.com/sauron9521/gym-platform/issues/330), [#331](https://github.com/sauron9521/gym-platform/issues/331), [#372](https://github.com/sauron9521/gym-platform/issues/372)).
- **DI12 — Component acceptance:** Theme/locale/state/accessibility tests. ([#389](https://github.com/sauron9521/gym-platform/issues/389), [#391](https://github.com/sauron9521/gym-platform/issues/391)).
- **DI13 — Navigation and shell inventory:** Map actual route/capability ownership and app shells. ([#382](https://github.com/sauron9521/gym-platform/issues/382), [#384](https://github.com/sauron9521/gym-platform/issues/384), [#386](https://github.com/sauron9521/gym-platform/issues/386), [#387](https://github.com/sauron9521/gym-platform/issues/387)).
- **DI14 — Responsive layout:** CSS-first adaptive layouts and reflow. ([#384](https://github.com/sauron9521/gym-platform/issues/384), [#386](https://github.com/sauron9521/gym-platform/issues/386), [#388](https://github.com/sauron9521/gym-platform/issues/388)).
- **DI15 — Trainer builder and tables:** Full phone core actions and accessible tables. ([#365](https://github.com/sauron9521/gym-platform/issues/365), [#386](https://github.com/sauron9521/gym-platform/issues/386), [#387](https://github.com/sauron9521/gym-platform/issues/387), [#711](https://github.com/sauron9521/gym-platform/issues/711)).
- **DI16 — Native layout acceptance:** Safe areas, keyboard, touch, state preservation. ([#385](https://github.com/sauron9521/gym-platform/issues/385), [#389](https://github.com/sauron9521/gym-platform/issues/389)).
- **DI17 — Async feedback inventory:** Reuse typed error and existing feedback contracts. ([#330](https://github.com/sauron9521/gym-platform/issues/330), [#331](https://github.com/sauron9521/gym-platform/issues/331)).
- **DI18 — Read states and announcements:** Skeleton/refresh/empty/error and accessible feedback. ([#389](https://github.com/sauron9521/gym-platform/issues/389), [#391](https://github.com/sauron9521/gym-platform/issues/391)).
- **DI19 — Critical write interactions:** Confirmation, dirty guard and safe recovery. ([#324](https://github.com/sauron9521/gym-platform/issues/324), [#326](https://github.com/sauron9521/gym-platform/issues/326), [#365](https://github.com/sauron9521/gym-platform/issues/365)).
- **DI20 — Offline feedback acceptance:** Truthful state, explicit reconciliation and device proof. ([#322](https://github.com/sauron9521/gym-platform/issues/322), [#347](https://github.com/sauron9521/gym-platform/issues/347), [#385](https://github.com/sauron9521/gym-platform/issues/385)).
- **DI21 — Accessibility inventory:** Applicable WCAG/native controls and manual gaps. ([#389](https://github.com/sauron9521/gym-platform/issues/389), [#385](https://github.com/sauron9521/gym-platform/issues/385)).
- **DI22 — Keyboard/touch/text accessibility:** Focus, alternative reorder, scaling and device checks. ([#385](https://github.com/sauron9521/gym-platform/issues/385), [#386](https://github.com/sauron9521/gym-platform/issues/386), [#389](https://github.com/sauron9521/gym-platform/issues/389)).
- **DI23 — Locale and units:** Catalog parity, localized formats and contract-safe conversions. ([#372](https://github.com/sauron9521/gym-platform/issues/372), [#319](https://github.com/sauron9521/gym-platform/issues/319)).
- **DI24 — A11y/locale acceptance:** Representative actual device/browser/screen reader evidence. ([#389](https://github.com/sauron9521/gym-platform/issues/389), [#349](https://github.com/sauron9521/gym-platform/issues/349)).
- **DI25 — Metric and chart inventory:** Source, scope, unit, denominator, chart roles. ([#384](https://github.com/sauron9521/gym-platform/issues/384), [#385](https://github.com/sauron9521/gym-platform/issues/385), [#1002](https://github.com/sauron9521/gym-platform/issues/1002)).
- **DI26 — Web chart pilot:** Bounded Recharts pilot after compatibility/approval. ([#711](https://github.com/sauron9521/gym-platform/issues/711), [#384](https://github.com/sauron9521/gym-platform/issues/384), [#391](https://github.com/sauron9521/gym-platform/issues/391)).
- **DI27 — Native chart evaluation:** Existing SVG first, profile before additional dependencies. ([#385](https://github.com/sauron9521/gym-platform/issues/385), [#349](https://github.com/sauron9521/gym-platform/issues/349)).
- **DI28 — Visualization acceptance:** Missing data, privacy, accessibility and performance. ([#389](https://github.com/sauron9521/gym-platform/issues/389), [#1002](https://github.com/sauron9521/gym-platform/issues/1002)).
- **DI29 — Trainer journeys:** Versioned program and client workflow. ([#355](https://github.com/sauron9521/gym-platform/issues/355), [#365](https://github.com/sauron9521/gym-platform/issues/365), [#366](https://github.com/sauron9521/gym-platform/issues/366), [#386](https://github.com/sauron9521/gym-platform/issues/386)).
- **DI30 — Athlete journeys:** Workout, history, recovery and free coached path. ([#318](https://github.com/sauron9521/gym-platform/issues/318), [#324](https://github.com/sauron9521/gym-platform/issues/324), [#384](https://github.com/sauron9521/gym-platform/issues/384), [#385](https://github.com/sauron9521/gym-platform/issues/385)).
- **DI31 — Admin/Website journeys:** Scoped operations and truthful public discovery. ([#387](https://github.com/sauron9521/gym-platform/issues/387), [#388](https://github.com/sauron9521/gym-platform/issues/388), [#558](https://github.com/sauron9521/gym-platform/issues/558)).
- **DI32 — Cross-product acceptance:** Verified assignment, workout, feedback and access boundaries. ([#382](https://github.com/sauron9521/gym-platform/issues/382), [#352](https://github.com/sauron9521/gym-platform/issues/352), [#366](https://github.com/sauron9521/gym-platform/issues/366)).
- **DI33 — Design reference inventory:** Approved references and current docs/design evidence. ([#390](https://github.com/sauron9521/gym-platform/issues/390), [#392](https://github.com/sauron9521/gym-platform/issues/392)).
- **DI34 — Component catalog pilot:** Bounded Web Storybook evaluation. ([#391](https://github.com/sauron9521/gym-platform/issues/391), [#711](https://github.com/sauron9521/gym-platform/issues/711)).
- **DI35 — Visual baseline pilot:** Deterministic screenshots and reviewed diffs. ([#389](https://github.com/sauron9521/gym-platform/issues/389), [#335](https://github.com/sauron9521/gym-platform/issues/335)).
- **DI36 — Native and cross-browser QA:** Representative real devices and browser checks. ([#349](https://github.com/sauron9521/gym-platform/issues/349), [#389](https://github.com/sauron9521/gym-platform/issues/389)).
- **DI37 — Backlog reconciliation:** Re-pin main and map existing owners/PRs. ([#353](https://github.com/sauron9521/gym-platform/issues/353), [#381](https://github.com/sauron9521/gym-platform/issues/381), [#382](https://github.com/sauron9521/gym-platform/issues/382)).
- **DI38 — UI PR and ratchet:** Scoped checks and reviewed enforcement. ([#389](https://github.com/sauron9521/gym-platform/issues/389), [#391](https://github.com/sauron9521/gym-platform/issues/391), [#335](https://github.com/sauron9521/gym-platform/issues/335)).
- **DI39 — Acceptance registry:** Link DAR to AAR/QA and actual artifacts. ([#389](https://github.com/sauron9521/gym-platform/issues/389), [#352](https://github.com/sauron9521/gym-platform/issues/352)).
- **DI40 — Evolution and metrics:** Review evidence, privacy and owner decisions. ([#381](https://github.com/sauron9521/gym-platform/issues/381), [#353](https://github.com/sauron9521/gym-platform/issues/353), [#352](https://github.com/sauron9521/gym-platform/issues/352)).

## Eight-stage roadmap

1. Design and UX inventory (DI01–04/09/13/17/21/25/33/37, P0): current main, screens/owners/fixtures/evidence and risks.
2. Foundation and token completion (DI05–08, P1): semantic source, generator, typography/spacing inventory and real theme parity.
3. Component standardization (DI09–12/18/22–23, P1): proven shared primitives and compatible APIs, feedback and a11y.
4. Critical product journeys (DI15/19–20/29–30/32, P0): full Trainer editor, confirmed Athlete workout, safe recovery and cross-product workflow. Existing P0/security/data safety takes precedence over token or tooling work.
5. Cross-product UX rollout (DI13–16/31, P1): app-owned responsive navigation and relevant Admin/Athlete/Website parity.
6. Visualization and tooling (DI25–28/34–35, P1–P2): bounded evaluated pilots only after separate approval; no mandatory new packages.
7. Visual and accessibility acceptance (DI04/12/16/24/28/36/39, P0): actual browser, keyboard, screen-reader and Android/iOS evidence.
8. Continuous design evolution (DI37–40): calibrated ratchet, compatible changes and privacy-safe evidence-based metrics.

These are dependency groups, not a strict serial schedule or new milestone/priority assignments. Maintain #353, M02/E19, #382–392 and existing issue ownership. Inventory before extraction or redesign; critical reliability and security work may proceed independently.

## DAR01–DAR15 acceptance registry

Reuse AAR, QA10, MA acceptance and SEC evidence; do not create a parallel gate or test framework.

- **DAR01 — Design System Architecture (UX01):** approved direction, package/runtime and ownership boundaries.
- **DAR02 — Design Token Integrity (UX02):** deterministic generation, contrast, types, parity and drift.
- **DAR03 — Light/Dark/System Parity (UX02):** SSR/OS override/persistence and actual affected surfaces.
- **DAR04 — Component Architecture (UX03):** typed compatible API, semantic variants/states and reuse.
- **DAR05 — Responsive Layout (UX04):** reflow, representative viewport and full core mobile Web actions.
- **DAR06 — Navigation & Product Ownership (UX04/08):** role/capability scope, route and back/dirty state safety.
- **DAR07 — Interaction & Feedback (UX05):** truthful status, safe confirmation/recovery and no duplicate writes.
- **DAR08 — Accessibility (UX06):** applicable WCAG/native, actual keyboard/screen-reader/touch.
- **DAR09 — Internationalization (UX06):** uk/en ICU parity, localized formats and no data mutation.
- **DAR10 — Data Visualization (UX07):** server facts, missing data, authorization, accessible representation.
- **DAR11 — Trainer Experience (UX08):** versioned draft/preview/publish/assign and phone workflow.
- **DAR12 — Athlete Experience (UX08):** active workout, history, recovery and local/server distinction.
- **DAR13 — Admin & Website Experience (UX08):** privileged controls and truthful public claims/SEO.
- **DAR14 — Visual Regression Protection (UX09):** deterministic reviewed baselines and device evidence.
- **DAR15 — Design System Governance (UX10):** issue scope, exact evidence, ratchet and compatible evolution.

## Product acceptance and evidence

All five surfaces: applicable Light/Dark/System, uk/en, responsive, accessibility, visual QA. Athlete Web/Mobile: workout recovery as applicable; Trainer: complete core builder on phone/desktop; Admin: permission-scoped critical actions; Website: SEO and truthful public links; Mobile: independent physical Android/iOS device QA. Matrix describes requirements, not completed checks.

Use QA01 T0–T4 and QA10 evidence lifecycle: PROPOSED → APPROVED → RECORDED (decision checkpoint, canonical publication separately verified) → IMPLEMENTED (merged code) → VERIFIED (scoped evidence) → ACCEPTED (criteria met) → separate RELEASE GO. Record issue/PR, rule/DAR, exact SHA and artifact digest where applicable, browser/OS/device/build/profile/environment, procedure/fixtures, result PASS/FAIL/UNKNOWN/N/A with rationale, UTC date, verifier, sanitized evidence, residual risk and retest condition. Required missing/unknown evidence is not PASS; no invented maturity or conformance claim. Keep secrets/PII and private workout data out of screenshots and public artifacts.

PR checklist: scoped issue; FSD/public APIs; semantic tokens; affected theme/locale/viewport; applicable accessibility and async states; before/after visual evidence where justified; local checks and exact-head required CI; compatibility/rollback limitations; manual owner review and merge. Document skipped/unavailable checks. Preserve QA09 flaky classification; no screenshot-only bypass, automatic baseline acceptance, blanket retry increases or weaker security gates. Review existing #389 historical locale flake rather than assume fixed from rerun. Ratchet historical noncritical debt only after parity/calibration; existing hard gates stay intact. Temporary exceptions scoped with owner, reason, issue, expiry and retest.

## Independent gates and open technical decisions

[Closed Beta matrix](../beta-readiness-gates.md) and [#352](https://github.com/sauron9521/gym-platform/issues/352) remain independent NO_GO until current required evidence and explicit owner decision; design approval is not legal/security/reliability/device/store/production approval. No new mandatory second approver. Existing approved 3–4 real dashboard KPIs, subtle 150–250ms motion, compact 48dp native set target, active teal focus/state guidance and S02 scope remain unchanged. Open: exact token scales and native theme coverage, public component entrypoint optimization, chart-library compatibility and metric formulas, responsive screen specifics, Storybook configuration/visual thresholds, measurement rounding, legal asset rights, actual native/accessibility evidence and UX metric baselines. All optional dependencies, subscriptions, CI enforcement and telemetry activation require separate review.
