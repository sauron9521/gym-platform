# Body measurements module

**Source:** [`apps/api/src/core/body-measurements/`](../../../apps/api/src/core/body-measurements/)

Authenticated tracking of body measurements and statistics. Use the Zod request schema / generated OpenAPI for field types, precision and date handling.

| Method | Path                               |
| ------ | ---------------------------------- |
| POST   | `/body-measurements`               |
| GET    | `/body-measurements`               |
| GET    | `/body-measurements/statistics`    |
| GET    | `/body-measurements/:id`           |
| GET    | `/v1/body-measurements`            |
| GET    | `/v1/body-measurements/statistics` |
| GET    | `/v1/body-measurements/:id`        |
| PATCH  | `/body-measurements/:id`           |
| DELETE | `/body-measurements/:id`           |

Both URI forms for reads accept the same session or bearer credentials and return
the same owner-scoped data. Create, update and delete use the unversioned URIs.

Do not round fractional measurements in API validation or persistence unless the contract specifies it. Keep each athlete's measurements private.

**Tests:** `test/e2e/body-measurements/body-measurements.e2e-spec.ts` and co-located module unit tests. Cover invalid numeric input, boundaries, sorting and user isolation when changing this module.

See [testing guide](../testing.md).
