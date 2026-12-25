# Image storage

Every image uploaded in admin (product photos, Home Hero Slides, AI Studio originals and AI drafts)
goes through `src/lib/file-storage.ts`.

| Where the site runs | Setting | Images are saved to |
| --- | --- | --- |
| Vercel (preview or production) | `BLOB_READ_WRITE_TOKEN` | Vercel Blob (permanent, served from Vercel's CDN) |
| Local development, or a server with its own disk | none | `public/uploads/` |

On Vercel **without** the token, uploads are refused with a clear message ("Image storage is not set up
yet"), because files written to Vercel's own disk vanish at the next deploy.

## Setting it up on Vercel
1. Vercel → project **dr-beppys** → Storage → Create → **Blob**, then connect it to the project
   (Production and Preview). Vercel adds `BLOB_READ_WRITE_TOKEN` automatically.
2. Redeploy.
3. Upload a test banner in Admin → Home Hero Slides and check it still shows after another deploy.

## Notes
- Files are public (anyone with the link can view them, like any website image) and get random names.
- Uploads are still checked by content (JPEG, PNG, WebP, AVIF or GIF, 8 MB max; no SVG).
- AI Studio only reads source photos from this site's own storage (local uploads or our own Blob
  store), never from other websites, and never uses AI drafts as a source.
- Images uploaded earlier to `public/uploads/` on a local machine are not copied to Blob automatically.
  Re-upload them in admin, or ask for a one-off copy script.
- Vercel Blob has a free allowance, then charges for storage and data transfer. Check the current
  prices on Vercel.
