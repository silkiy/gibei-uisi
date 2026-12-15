# Phase 2 asset lifecycle and recovery

## Deployment order

1. Review `supabase/migrations/20261215060842_admin_asset_lifecycle.sql`.
2. Apply migrations to an approved target **before deploying the new handlers**.
   This work only applied them to the disposable local stack; remote deployment
   requires separate authorization.
3. Deploy the app, verify admin login and run a valid upload/replace/delete.

If the migration is absent or a reservation cannot be verified, new handlers fail
closed before writing/deleting Storage bytes. Existing duplicate `assets.storage_path`
values make migration backfill fail instead of silently choosing an owner.
Review and reconcile those duplicates before retrying a real deployment.

## Lifecycle

| State | Meaning |
| --- | --- |
| `pending` | App reserved a unique generated path before upload; lease lasts one hour |
| `active` | Asset metadata owns the path; normal Storage deletion/move/overwrite is blocked |
| `retired` | Path cannot be reused; bytes can be cleaned safely |
| `retired`, `cleaned_at` set | Storage absence verified and completion recorded |

Metadata swaps/deletes retire the old path in the same database transaction.
Foreign keys still prevent deletion of referenced asset metadata.
Direct authenticated writes cannot modify lifecycle rows or reset a tombstone.
Storage insertion requires a live reservation and holds a shared row lock until
commit, preventing late uploads from arriving after retirement/acknowledgement.
Internal privileged functions use an empty search path and verify active admin
membership; exposed RPC wrappers use invoker permissions.

Reservations/tombstones are intentionally retained. Do not delete them to reduce
queue size: that would allow old paths to be reused during a delayed cleanup.
The pending-job index limits retry queries; attempts are timestamped so failed
jobs do not permanently starve later jobs.

## Retry

With an authenticated admin browser session, send a same-origin, bodyless:

```http
POST /api/admin/assets/cleanup
```

No path, asset ID, bucket or job body is accepted. A response exposes only:

```json
{"processed": 2, "completed": 2, "failed": 0, "hasMore": false}
```

Each call first retires up to ten expired pending uploads, then attempts up to ten
retired objects. Repeat when `hasMore` is true. HTTP 500 with safe counts indicates
incomplete work; retry after the underlying failure is resolved. Jobs survive a
process restart. Acknowledgement failure leaves a retryable job even if the bytes
were already removed; replay is idempotent.

There is **no automatic scheduler** and no public cleanup endpoint. Ordinary
mutations still attempt their own cleanup immediately. Cache revalidation errors
are reported separately; the object queue is not a durable cache invalidation queue.
Manual superuser/Storage-admin maintenance is outside the application protocol.

## Local verification

The approved disposable workspace is `.tools/supabase-phase2-local`, API port
55421, database port 55422. It is not linked to a hosted project.
CLI is `.tools/supabase-cli-3.6.0/supabase.exe`; use
`--workdir .tools/supabase-phase2-local --network-id gibei-phase2-local`
for its local commands. Never copy `.env.local` into that workspace.

Run `supabase test db` against that workspace after copying the current migrations
and SQL tests. A database reset destroys **local test data**, including test users;
recreate the local account fixture afterwards. Do not use these commands against
a hosted project.

The opt-in Node integration scripts require `LOCAL_SUPABASE_FIXTURE` to point to
an ignored JSON account fixture with this structure (never commit real values):

```text
apiUrl: http://127.0.0.1:55421
publishableKey: local publishable key
users:
  - kind: admin, email: local test email, password: local test password
  - kind: nonadmin, email: local test email, password: local test password
```

Create those disposable users in local Auth and grant only the first user active
membership in `public.admins`. Public signup can remain disabled. No service-role
key is needed by the scripts or app.

```powershell
$env:LOCAL_SUPABASE_FIXTURE = (Resolve-Path '.tools/supabase-phase2-local/test-accounts-private.json').Path
node tests/integration/asset-path-race.mjs
node tests/integration/asset-recovery.mjs
# Requires a local Next app started with explicit local URL/key environment overrides:
$env:LOCAL_APP_URL = 'http://127.0.0.1:3101'
node tests/integration/asset-cleanup-http.mjs
```

HTTP testing must use an app built/started with local environment overrides, not
the hosted settings in `.env.local`. Credentials/cookies are not printed.
The 20 MiB fixture is a PDF-signature fixture, not full PDF format validation.

Verified: **103 SQL assertions**, **89 unit tests**, local Auth/Storage/path-race/
fresh-process recovery, actual HTTP SSR-cookie authorization and 20 MiB upload,
lint, typecheck, build, public browser regression and dependency audit.
Human P1/P2 review remains required.
