# Detailed naming and resolution inventory (NM01)

Reviewed main `8b69cb4f3fe8ec8077cbc0a22974bf3f054edaab` on 2026-11-30, after #1084 and #1085. This is static naming evidence, not the complete scalability/runtime inventory required by #918. Existing architecture checks remain authoritative; no new scanner or CI rule is introduced.

## Source import baseline

The existing API TypeScript AST import parser (`apps/api/scripts/import-parser.mjs`) was applied read-only to tracked source files under each workspace's src directory (TS/TSX/JS/JSX/MTS/MJS; excluding declarations and generated directories). Counts are observed specifiers, including tests colocated in src and re-exports, not unique dependencies or violations. Type-only and re-export counts overlap the other columns. The parser is not a complete module resolver or a JSX-aware graph analysis; dynamic computed imports, external resolution, test directories outside src and runtime behavior need separate coverage.

| Scope    | Files | Relative | Local alias | Prisma alias | Workspace | Other | Type-only | Re-export |
| -------- | ----: | -------: | ----------: | -----------: | --------: | ----: | --------: | --------: |
| API      |   587 |     1147 |         480 |          125 |        14 |   805 |       366 |       112 |
| Web      |   168 |      233 |         182 |            0 |        53 |   323 |        97 |         4 |
| Trainer  |    35 |       19 |          37 |            0 |        22 |    55 |        22 |         0 |
| Admin    |    22 |       11 |          30 |            0 |         9 |    35 |         3 |         1 |
| Mobile   |   147 |      130 |         250 |            0 |        32 |   263 |        77 |         2 |
| Landing  |    51 |       15 |          71 |            0 |        18 |    48 |        22 |         6 |
| Packages |    19 |       31 |           0 |            0 |         1 |    23 |        10 |        14 |

API local alias counts: #src/core 194, #src/common 185, #src/infra 84, #src/api 15 and #src/app.module 2. The last two root composition imports need a deliberate relative import or documented exception, not a speculative extra alias. No #mail alias is justified by this observed alias inventory. Keep #prisma independent.

| Client  | Observed @/ groups and counts        |
| ------- | ------------------------------------ |
| Web     | features 40, shared 139, widgets 3   |
| Trainer | features 8, shared 28, widgets 1     |
| Admin   | features 7, shared 23                |
| Mobile  | features 126, shared 109, screens 15 |
| Landing | app 7, i18n 18, shared 38, widgets 8 |

Do not infer absent layers from zero imports alone. Only introduce aliases for actual directories. Tests, scripts, configs and historical references remain separate inventory scopes.

Reproduce the source counts from the pinned revision with the existing parser after a frozen install (read-only, no generated code or permanent tool):

```js
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseModuleImports } from './apps/api/scripts/import-parser.mjs';

const files = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).trim().split('\n');
for (const scope of [
  'apps/api',
  'apps/web',
  'apps/trainer',
  'apps/admin',
  'apps/mobile',
  'apps/landing',
  'packages',
]) {
  const selected = files.filter(
    (f) =>
      f.startsWith(scope + '/') &&
      /\/src\/.*\.(?:ts|tsx|js|jsx|mts|mjs)$/.test(f) &&
      !f.includes('/generated/') &&
      !f.endsWith('.d.ts'),
  );
  const imports = selected.flatMap((f) => parseModuleImports(readFileSync(f, 'utf8'), f));
  const counts = {};
  for (const { path: p } of imports) {
    const key = !p
      ? 'unresolved'
      : p.startsWith('#prisma/')
        ? 'prisma'
        : p.startsWith('#src/') || p.startsWith('@/')
          ? 'local'
          : p.startsWith('@gym/')
            ? 'workspace'
            : p.startsWith('.')
              ? 'relative'
              : 'other';
    counts[key] = (counts[key] ?? 0) + 1;
  }
  console.log(
    scope,
    selected.length,
    counts,
    imports.filter((i) => i.typeOnly).length,
    imports.filter((i) => i.kind === 're-export').length,
  );
}
```

## Barrel and entrypoint classification

| Location                    | Finding                                                                     | Treatment                                                                              |
| --------------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| API core                    | 11 public-api.ts contracts                                                  | Preserve and narrow only through reviewed contract work (#919)                         |
| API auth                    | mailers, providers, services, stores index.ts, all wildcard re-exports      | Review actual consumers in NM05.1/NM06; replace gratuitous barrels with direct imports |
| API shared auth controllers | index.ts wildcard for sessions controller                                   | Review alongside interfaces rename; keep DI composition intact                         |
| API infra database          | index.ts wildcard for PrismaService and PrismaModule                        | Review stable infrastructure entrypoint; explicit exports if retained                  |
| Web, Trainer, Admin         | No tracked source index.ts/tsx/js/d.ts                                      | Adopt slice public APIs incrementally; not a blanket violation                         |
| Mobile                      | Four app route index.tsx and one Gluestack provider index.tsx               | Routes and implementation entrypoint, not five barrels; preserve framework conventions |
| Landing                     | shared/ui/marketing/index.ts named exports                                  | Legitimate narrow shared UI entrypoint                                                 |
| Packages                    | Seven index files across five packages, including declaration/runtime pairs | Preserve package exports; do not count declarations as separate public contracts       |

The mobile root index.js is outside src and is an application entrypoint. Package exports at the reviewed revision: api-client, datetime and domain expose root; ui-web exposes root and utils; i18n root/async/locales/request-locale; design-tokens exposes dark.css/native/ovranto.css/ovranto-native without a root export. Do not invent a root barrel for design-tokens. CSS side effects and native/browser entrypoints must remain intact.

## Resolution and enforcement matrix

| Consumer                                                | Current evidence                                                                                                               | Required migration parity                                                                                                          |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| API tsconfig.json, tsconfig.build.json and package.json | NodeNext, #src and #prisma source paths and native package imports targeting dist                                              | Add native imports and source mappings atomically; check built Node resolution, emitted extensions and DI identity                 |
| API unit/E2E Vitest configs                             | tsconfigPaths and explicit #src/#prisma source overrides                                                                       | Keep aliases pointing to source, not dist; test unit and real PG E2E                                                               |
| API structural and feature dependency scripts           | check-architecture.mjs and check-feature-dependencies.mjs parse #src and source paths directly                                 | Normalize to resolved paths, preserve public-api/DI allowlists, relative/deep-import bans, type-only rules and regression fixtures |
| Dependency Cruiser config and root scripts              | Matches src/api, src/core and @gym ownership; existing relative/named import parity checks                                     | Update source paths, alias resolution and fixture parity before enforcing; no second graph tool                                    |
| Next app tsconfigs and shared ESLint config             | @/*, shared-to-higher-layer no-restricted-imports patterns                                                                     | Add layer aliases only with matching restrictions and negative tests; retain Next conventions, server/client builds                |
| Mobile tsconfig, Metro and ESLint                       | @/*, Expo default Metro plus Uniwind; separate shared boundary patterns                                                        | Verify Metro bundling and native tests; keep React singleton test aliases, CSS and route entrypoints                               |
| Mobile Vitest and shared test helpers                   | Native renderer React alias; shared DOM test aliases                                                                           | Do not rewrite library-specific React aliases; test actual resolver behavior                                                       |
| Knip, workspace checks, pnpm, Turbo                     | Explicit workspace directory entries and package names                                                                         | Preserve package export boundaries, graph, lockfile, selectors and unused-export exceptions                                        |
| Docker, workflow, operational and script selectors      | Tracked file references in .github, infra, ops, scripts, tooling, turbo.json, knip.json: apps/web 15; apps/landing 9; @gym/ 24 | Each app move updates build contexts, paths and affected scopes; preserve existing external artifact/service names until NM09/NM11 |

These last counts are files containing the string (git grep -l -F), not live deployment dependencies. Required-check names, secrets, actual DNS, active registry and deployed resources remain unverified. Do not change those based on static grep.

## Order and issue reconciliation

Use the existing roadmap and the related issue scopes; verified via GitHub issue metadata on 2026-11-30:

| Issue      | Status / milestone                              | Naming responsibility                                                                |
| ---------- | ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| #353, #380 | Open / intentionally unassigned global roadmaps | Canonical navigation; no new milestone                                               |
| #393       | Open / M02 (#2)                                 | Brand and routing; NM02, external DNS assessment only                                |
| #370       | Open / M03 (#3)                                 | Shared-package ownership and exports; NM04                                           |
| #924       | Open / M03 (#3)                                 | Future scaffolding; consume standards, not create another generator                  |
| #354       | Open / M05 (#5)                                 | Backend architecture owner; NM05/NM06                                                |
| #918       | Open / M05 (#5)                                 | Reuse static naming evidence; full scalability baseline still open                   |
| #919       | Open / M05 (#5)                                 | Narrow public contracts; no automatic completion from barrel cleanup                 |
| #920       | Open / M05 (#5)                                 | Extend guardrails and alias parity                                                   |
| #1006      | Open / unassigned                               | Frontend FSD boundaries, NM03/NM07                                                   |
| #711       | Open / unassigned                               | Library-first tooling, NM09/NM12                                                     |
| #909       | Closed / M05 (#5)                               | Completed ADR-010 migration; preserve acceptance, do not reopen for path-only rename |

The existing manual milestone workflow and [milestone policy](../../development/github-roadmap-milestones.md) remain authoritative. No new milestones, assignments or issue closures are needed for this evidence-only PR. Related issue metadata was checked; this is not a complete enumeration of every repository milestone or unrelated issue.

Delivery recommendation: first brand-only text and metadata (NM02), then move one client app at a time (NM03), coordinating directory, app package suffix and selectors in the same PR. Preserve @gym temporarily until the atomic workspace namespace migration (NM04), with that temporary exception recorded; do not rename deployed images, volumes, DNS or mobile identifiers in these app-path PRs. Reassess exact dependency order against fresh main before each change. NM05.0 moves interfaces and establishes native aliases with old alias support until all consumers migrate. Then one Core feature rename per PR, followed by naming normalization. No new generated scanners. Use the existing tests and verify production runtime/bundles before removing legacy aliases.

For detailed API/DB, external and infrastructure migrations, retain the separate owner approval gates. No runtime or release acceptance from this static evidence.
