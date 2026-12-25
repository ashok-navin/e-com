# Backup and restore runbook

The restore drill must be done **with the owner** before launch (roadmap Phase 6). The steps below are ready; the drill itself has not been run against production yet.

## What has to be backed up
| Data | Where | How |
|---|---|---|
| Orders, customers, consent, products, settings, audit log … | PostgreSQL (`DATABASE_URL`) | `pg_dump` (below) or the host's automatic backups |
| Product images, AI originals and approved AI images | `public/uploads/` on the server disk | Copy the folder (or move to object storage; see the Phase 4/7 notes) |
| Secrets | Hosting environment variables (`SESSION_SECRET`, Razorpay, SMTP, WhatsApp, VAPID, `CRON_SECRET`) | Keep a copy in the owner's password manager; they are never in the database or the repository |

`src/data/*.json` is only used without a database (local development). In production the database is the only store.

## Backup
```bash
# Custom-format dump (compressed, restorable table by table). Run from a trusted machine.
pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL" --file "drbeppys-$(date +%Y%m%d-%H%M).dump"
```
- How often and how long to keep backups is the owner's decision. Daily, kept for 30 days, is a common starting point, not a recommendation for this shop.
- If the database is on Supabase, check which automatic backups the chosen plan includes and whether point-in-time recovery is available. Download a manual dump before every deploy that adds a migration.
- Store dumps encrypted and **outside** the hosting account. They contain customer names, addresses and phone numbers.

## Restore (drill: into a NEW, empty database, never over production)
```bash
createdb drbeppys_restore_test          # or create an empty database in the provider console
pg_restore --no-owner --no-privileges --dbname "$RESTORE_URL" drbeppys-YYYYMMDD-HHMM.dump
DATABASE_URL="$RESTORE_URL" npm run db:status   # every migration should show as applied
```
Then check the restored copy:
1. Row counts match the source (`SELECT count(*) FROM orders;` and the same for `customers`, `products`, `communication_consent`).
2. Start the app against it (`DATABASE_URL=$RESTORE_URL npm run build && npm start`) and open a recent order's tracking link, the admin orders page and a product page.
3. Optionally run the end-to-end suite against the **restored copy only**: `E2E_DATABASE_URL=$RESTORE_URL npm run test:e2e`. The suite writes a test order and test admin accounts, so never point it at production.
4. Note how long the restore took. That is the realistic recovery time to tell the owner.

## Drill record (fill in)
| Date | Dump used | Restore time | Row counts OK | App checks OK | Done by |
|---|---|---|---|---|---|
| | | | | | |
