# NM08.3 — Logical Profile measurement units

Reviewed main [`680865bc`](https://github.com/sauron9521/gym-platform/commit/680865bc5c841ed4b98d2ac2e27a292d774dc007) after [NM08.2](nm08-openapi-response-completeness.md). Implement R4 from [NM08.1](nm08-contract-database-naming-audit.md) within DN07/DN10/DN13–18. The existing UI and profile DTO already use centimetres and kilograms; this is a logical rename, not a unit conversion.

| Boundary                   | Height   | Weight   |
| -------------------------- | -------- | -------- |
| Prisma                     | heightCm | weightKg |
| PostgreSQL profiles        | height   | weight   |
| Existing HTTP input/output | height   | weight   |

Explicit Prisma @map retains both physical columns, nullable Int and Decimal(5,2) types. Existing migrations, defaults, constraints, raw SQL names and persisted values are unchanged. The account select and payload type now use unit-qualified internal fields; the transport mapper maps legacy request fields to Prisma and removes internal names before producing legacy HTTP keys. Date-only birthday, numeric weight, null/undefined distinction, partial PATCH, nullable profile, privacy projection and name/displayName behavior are preserved. No client migration, generated HTTP schema changes or new dependencies.

## Evidence

- Regenerate the Prisma client; validate the schema and frozen baseline.
- Compare the reviewed and changed schema directories with Prisma migrate diff --from-schema/--to-schema --exit-code --script: empty migration, exit 0.
- Replay all 24 existing migrations in a unique disposable PostgreSQL 17 test container, then compare the real test database against the new schema: no difference. No change to migration SQL or working development database.
- Unit tests cover internal projection, mapped input, nullable values, partial updates, date serialization and absence of internal field names from HTTP output. Existing provider tests now assert the generated Prisma values and the same physical columns using a parameterized SQL query; reject internal-only keys in HTTP PATCH. Body measurement history remains independent of manually managed profile weight.
- Fresh API/OpenAPI and generated client regeneration returns zero tracked diff. Existing HTTP routes, operationIds, types, responses and all four client implementations remain untouched.
- API lint and full API/E2E TypeScript checks passed. Targeted real HTTP suites: 54/54 tests (accounts, body measurements, authentication, OpenAPI contract).

The SQL evidence establishes physical parity and the tests establish scoped runtime compatibility. No live production database inspection, full browser/native E2E or rolling two-version deployment was performed. Do not infer release acceptance. Existing #919/#920 and related roadmap ownership remain unchanged.

Next: NM08.4 bounded TrainerAthlete model/enum logical rename, preserve physical mappings and existing relation/transport identifiers. Review generated delegates, raw SQL, consumer projections and enum casts before implementation.
