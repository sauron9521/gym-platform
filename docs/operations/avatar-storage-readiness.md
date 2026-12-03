# Avatar storage readiness (SA04)

[SA04 #921](https://github.com/sauron9521/ovranto/issues/921) owns avatar storage and migration. [SA06 #923](https://github.com/sauron9521/ovranto/issues/923) owns two-replica acceptance, and [#351](https://github.com/sauron9521/ovranto/issues/351) owns staging restore evidence.

## Adapter requirements

Keep the local disk implementation for the single-instance baseline. A shared adapter must allocate immutable unique keys, read the same sanitized bytes on either replica, distinguish a missing object from an upstream error, return a bounded batch of aged cleanup candidates and support retrying deletes. Keep the database reference check and current `/avatars/<key>` route. Keep the bucket private and run authorization and visibility checks through the API.

Evaluate an S3-compatible adapter using the approved AWS SDK before selecting a provider. Compare R2 and the target deployment provider's object storage for data residency and DPA, endpoint/API compatibility, conditional create semantics, paginated age filtering, timeouts, recovery and version deletion, and storage, request and egress costs. Validate the shortlisted endpoint with synthetic fixtures. Use separate staging and production identities scoped to the avatar bucket or prefix. Include read, write, list and delete permissions only where needed. Record operator access, restore and personal-data deletion procedures before any live cutover.

## Migration and rollback rehearsal

1. On a representative snapshot, compare current database references with valid local keys. Track missing references, orphan counts and byte checksums. Preserve original keys and content types when copying referenced images to the private candidate store.
2. Verify the shared copy by size and checksum. Rehearse a final catch-up with avatar writes and cleanup paused so the reference inventory stays stable. Resume mutations only after successful same-key reads from both replicas and a verified rollback copy.
3. To roll back after new writes, pause avatar mutations and cleanup again. Reconcile current database references and copy any new shared objects back to disk before switching readers. Verify reads and then resume mutations. If reconciliation fails, keep the current adapter active and investigate.
4. Coordinate retention of the original snapshot and object versions with the restore window and privacy deletion policy. Test recovery using matched database and object snapshots and verify deletion against the configured version-retention behavior. Keep automatic storage lifecycle deletion away from live keys.

## Two-replica evidence

Use two independent API instances with disposable PostgreSQL/Redis and the same private staging bucket. Route requests to a named instance so the evidence proves which side performed each operation. Use disposable identities and synthetic images.

| Scenario                                                        | Expected result                                                                             |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Upload via A and read via B                                     | Same key, content type and bytes through the existing avatar route.                         |
| Replace via B, then read both keys via A                        | The new reference is visible. The old key returns 404 even when cleanup fails.              |
| Storage write failure or database failure during upload         | Previous avatar remains current. Any abandoned upload is eligible for later cleanup.        |
| Delete via A and read via B                                     | The deleted key returns 404. Retried storage deletion succeeds when the object is absent.   |
| Run cleanup from both instances against aged and recent objects | Referenced and recent keys survive. Aged orphan deletion is safe to retry from either API.  |
| Restart one instance and rehearse rollback                      | Current references remain readable through the surviving instance and after reconciliation. |

Record the exact application revision, adapter and configuration, negative and positive results, and restore evidence. Use the existing [production reliability foundation](production-reliability-foundation.md) for broader replica and connection-budget acceptance. Provider selection, adapter implementation and live migration require their own review.
