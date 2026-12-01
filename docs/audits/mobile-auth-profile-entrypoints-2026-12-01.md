# Mobile Auth and Profile public entrypoints — F01.5f

Reviewed [main `cec4f377`](https://github.com/sauron9521/gym-platform/commit/cec4f3773c83213448ea3a153220cdfde0bf4847), under [#1006](https://github.com/sauron9521/gym-platform/issues/1006), following [ADR-011](../architecture/adr-011-client-fsd-boundaries.md), the [client graph baseline](client-import-graph-baseline-2026-12-01.md) and [web adoption](web-client-slice-entrypoints-2026-12-01.md).

## Adopted surfaces

| Slice   | Entry         | Named exports                                                                                           |
| ------- | ------------- | ------------------------------------------------------------------------------------------------------- |
| Auth    | root          | AuthProvider, useAuth                                                                                   |
| Auth    | capabilities  | hasMobileAccess, hasAthleteAccess, hasTrainerAccess, parseAccountCapabilities; type AccountCapabilities |
| Auth    | lifecycle     | combinePrivateDataLifecycles; type PrivateDataLifecycle                                                 |
| Auth    | sign-in       | signInSchema; type SignInValues                                                                         |
| Profile | root          | useAccountQuery                                                                                         |
| Profile | edit          | useEditProfile                                                                                          |
| Profile | schema        | editProfileSchema; type EditProfileValues                                                               |
| Profile | locale-picker | AccountLocalePicker                                                                                     |
| Profile | locale-sync   | AccountLocaleSync                                                                                       |

Use the existing `@/features/` alias. All external source consumers use these explicit entrypoints; internal imports remain direct. Runtime mocks and their consumers migrate together. Implementation-focused contract tests continue to access private modules. No credential, authorization, query key, navigation, persistence or API behavior changes.

Move the existing Account type into a leaf module shared by Auth context and lifecycle; this removes the mixed type/runtime cycle without changing the account shape. The existing Auth provider retains the single token session and private-data lifecycle coordinator. Its storage import remains platform-resolved inside the slice, not publicly exported.

Existing peer consumers of Auth are App Settings, Exercises, Notifications, Profile, Programs, Progress, Trainer Athletes and Workouts. Their session/capability/lifecycle dependencies are existing scoped contracts, not blanket peer-layer permission. Ownership and layer-policy acceptance remain F01.6.

## Native and web resolver evidence

The [native profile](../../apps/mobile/.dependency-cruiser.auth-profile-shadow.mjs) and [web profile](../../apps/mobile/.dependency-cruiser.auth-profile-web-shadow.mjs) follow the native/browser condition and extension order from F01.2. The [fixtures](../../apps/mobile/test/auth-profile-boundaries.test.mjs) verify exact public entrypoints, direct internal imports, private alias/relative/type-only/root warnings, and the platform-specific token storage selection.

| Metric                   | Native before / after | Web before / after |
| ------------------------ | --------------------: | -----------------: |
| Owned source modules     |             149 / 159 |          149 / 159 |
| Outgoing records         |             672 / 686 |          672 / 686 |
| Unresolved records       |                 0 / 0 |              0 / 0 |
| Auth private warnings    |                59 / 0 |             59 / 0 |
| Profile private warnings |                 7 / 0 |              7 / 0 |
| Circular records         |                 2 / 0 |              3 / 1 |

The native profile resolves refresh-token-store.ts, while web resolves refresh-token-store.web.ts, before and after. The remaining web circular record is the previously documented type-only self-edge in encrypted-draft-storage.web.ts; the runtime suffix precedence differs from TypeScript's type resolution. Review in the Workouts migration; this is not a runtime cycle. The profiles are advisory and do not reproduce the full Metro resolver.

```bash
for config in auth-profile auth-profile-web; do
  pnpm exec depcruise --config apps/mobile/.dependency-cruiser.$config-shadow.mjs \
    --output-type json apps/mobile/src
done
pnpm --filter @ovranto/mobile test
pnpm --filter @ovranto/mobile lint
pnpm --filter @ovranto/mobile typecheck
pnpm --filter @ovranto/mobile build
```

Local Mobile checks passed: 167 contract tests (including two new resolver fixtures), 475 unit tests, lint, typecheck, workspace boundaries and documentation. Expo web and iOS JavaScript exports completed successfully. Native-device E2E, APK/IPA generation and a fresh bundle-size comparison are outside this refactor.

Mobile Workouts, Programs, Notifications and other slices remain F01.5g/h. Required CI enforcement remains F01.6.
