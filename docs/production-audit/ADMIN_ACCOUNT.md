# First admin (Owner) account

There is no built-in admin password. Create the Owner yourself, from your own computer, against the site's database:

```powershell
$env:DATABASE_URL="postgres://..."   # the same value as on Vercel
npm run db:migrate                   # once, if the tables don't exist yet
npm run create-owner
```

The script asks for the Owner's e-mail and a password of at least 10 characters. The password is hidden while you type, stored only as a scrypt hash, and never printed or logged.

Then sign in at `/admin/login` and add staff in **Admin → Users & roles**.

- **Forgot the Owner password?** Run `npm run create-owner` again with the same e-mail. It resets the password and re-activates the account as Owner.
- **No temporary password in logs:** once an active Owner exists, the app never creates the first-run temporary password in the server log.
- **Sessions:** `SESSION_SECRET` must also be set on the host (32+ random characters), otherwise sign-in cannot create a session.
