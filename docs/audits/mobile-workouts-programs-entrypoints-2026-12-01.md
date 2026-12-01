# Mobile Workouts and Programs public entrypoints — F01.5g

Reviewed [main `5d17e19c`](https://github.com/sauron9521/gym-platform/commit/5d17e19ce553b2c3493e4fda6b41afa766778a21), under [#1006](https://github.com/sauron9521/gym-platform/issues/1006), following [ADR-011](../architecture/adr-011-client-fsd-boundaries.md) and [Mobile Auth/Profile adoption](mobile-auth-profile-entrypoints-2026-12-01.md).

## Adopted surfaces

| Slice                        | Entrypoints                                              |
| ---------------------------- | -------------------------------------------------------- |
| Workouts queries             | root, details, calendar, previous-set-query              |
| Workouts writes              | create, edit, set-row                                    |
| Workouts pure contracts      | create-schema, title-policy, presentation, previous-sets |
| Workouts draft orchestration | draft-lifecycle, draft-contract, draft-submission        |
| Workouts timer and UI        | timer, timer-view, keep-awake, active-card               |
| Programs                     | root, pagination                                         |

All 20 entrypoints use explicit named exports and type-only exports. The existing alias remains unchanged. Root layout and screen consumers use public paths; three same-slice aliases become direct internal imports. Implementation tests and mocks retain their private targets so the same underlying modules are exercised through public re-exports and internal callers. The draft lifecycle instance and its type are exported; the storage implementation, repository and timer store factory remain private.

## Platform contract isolation

Move the existing EncryptedOfflineDraftStorage interface into a neutral type-only module shared by the native adapter, web adapter and lifecycle. Previously the web resolver applied platform suffix precedence to a type import and reported a self-edge in the web adapter. The neutral module removes the diagnostic without changing TypeScript's interface or runtime behavior.

The lazy dynamic import of encrypted-draft-storage still resolves to the platform implementation: native uses the existing encrypted storage, web retains its existing unsupported adapter. No database identifier, marker, key handling, account isolation, submission protocol, timer state or storage behavior changes. The existing Auth capabilities and lifecycle contracts remain in use.

## Cumulative shadow evidence

The [native profile](../../apps/mobile/.dependency-cruiser.workouts-programs-shadow.mjs) and [web profile](../../apps/mobile/.dependency-cruiser.workouts-programs-web-shadow.mjs) extend the Auth/Profile rules. The [fixtures](../../apps/mobile/test/workouts-programs-boundaries.test.mjs) verify all new public paths, direct internal imports, negative alias/relative/type-only/root imports, dynamic platform storage resolution, and the platform-neutral type contract.

| Metric                    | Native before / after | Web before / after |
| ------------------------- | --------------------: | -----------------: |
| Owned source modules      |             159 / 180 |          159 / 180 |
| Outgoing records          |             686 / 715 |          686 / 715 |
| Unresolved records        |                 0 / 0 |              0 / 0 |
| Workouts private warnings |                30 / 0 |             30 / 0 |
| Programs private warnings |                 4 / 0 |              4 / 0 |
| Circular records          |                 0 / 0 |              1 / 0 |

The source diagnostics remain advisory and do not reproduce the full Metro resolver. Existing required CI gates are unchanged.

```bash
for config in workouts-programs workouts-programs-web; do
  pnpm exec depcruise --config apps/mobile/.dependency-cruiser.$config-shadow.mjs \
    --output-type json apps/mobile/src
done
pnpm --filter @ovranto/mobile test
pnpm --filter @ovranto/mobile lint
pnpm --filter @ovranto/mobile typecheck
pnpm --filter @ovranto/mobile build
```

Local Mobile checks passed: 169 contract tests (including two new resolver fixtures), 475 unit tests, lint, typecheck, workspace boundaries and documentation. Expo web and iOS JavaScript exports completed successfully. Native-device E2E and APK/IPA generation are outside this refactor.

Remaining Mobile features and screen boundaries are F01.5h follow-ups. Peer-contract review and CI enforcement remain F01.6.
