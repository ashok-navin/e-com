// Custom production server for cPanel / Phusion Passenger Node.js
const { createServer } = require('http');
const { parse } = require('url');
const next = require('next');

const fs = require('fs');
const path = require('path');

// Automatically fix directory permissions on .next and public in case cPanel unzipped with restrictive modes
try {
  const fixPermissions = (dir) => {
    try {
      fs.chmodSync(dir, 0o755);
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          fixPermissions(fullPath);
        } else {
          try { fs.chmodSync(fullPath, 0o644); } catch (_) {}
        }
      }
    } catch (_) {}
  };

  const nextDir = path.join(__dirname, '.next');
  if (fs.existsSync(nextDir)) fixPermissions(nextDir);

  const publicDir = path.join(__dirname, 'public');
  if (fs.existsSync(publicDir)) fixPermissions(publicDir);
} catch (_) {}

// Ensure production mode is always enforced on cPanel / Passenger
process.env.NODE_ENV = 'production';
const dev = false;
const hostname = process.env.HOSTNAME || '0.0.0.0';
const port = parseInt(process.env.PORT, 10) || 3000;

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

// Uploaded media (admin-supplied): raster images only. SVG can carry script, so it is never served from /uploads.
const UPLOAD_MIME_TYPES = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};
// Bundled site images in /public/images (part of the repository, not user-supplied)
const IMAGE_MIME_TYPES = Object.assign({}, UPLOAD_MIME_TYPES, { '.svg': 'image/svg+xml' });

const UPLOAD_SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; img-src 'self'; sandbox",
};

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

/** Resolves a URL path inside /public; returns null if it would escape the given top-level folder. */
function resolvePublicFile(pathname, folder) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch (_) {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const base = path.join(PUBLIC_DIR, folder);
  const target = path.resolve(PUBLIC_DIR, '.' + decoded);
  if (!target.startsWith(base + path.sep)) return null;
  return target;
}

app.prepare().then(() => {
  createServer(async (req, res) => {
    try {
      const parsedUrl = parse(req.url, true);
      const { pathname } = parsedUrl;

      // Instantly serve dynamic uploaded media and public images without waiting for server restart
      const isUpload = !!pathname && pathname.startsWith('/uploads/');
      if (pathname && (isUpload || pathname.startsWith('/images/'))) {
        const filePath = resolvePublicFile(pathname, isUpload ? 'uploads' : 'images');
        const contentType = filePath
          ? (isUpload ? UPLOAD_MIME_TYPES : IMAGE_MIME_TYPES)[path.extname(filePath).toLowerCase()]
          : undefined;

        if (!filePath || !contentType) {
          // Outside the folder or not an allowed image type: never fall through to anything else
          res.writeHead(404, Object.assign({ 'Content-Type': 'text/plain' }, UPLOAD_SECURITY_HEADERS));
          res.end('File Not Found');
          return;
        }

        let stat = null;
        try { stat = fs.statSync(filePath); } catch (_) {}
        if (stat && stat.isFile()) {
          const headers = {
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
            'X-Content-Type-Options': 'nosniff',
          };
          res.writeHead(200, isUpload ? Object.assign(headers, UPLOAD_SECURITY_HEADERS) : headers);
          fs.createReadStream(filePath).pipe(res);
          return;
        }
      }

      // Ensure HTML pages are never cached by proxy or browser so updates apply instantly
      if (pathname && !pathname.startsWith('/_next/static/') && !pathname.startsWith('/images/')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      }

      await handle(req, res, parsedUrl);
    } catch (err) {
      console.error('Error handling request:', req.url, err);
      res.statusCode = 500;
      res.end('Internal Server Error');
    }
  })
  .once('error', (err) => {
    console.error('Server error:', err);
    process.exit(1);
  })
  .listen(port, () => {
    console.log(`> Server ready on http://${hostname}:${port}`);
  });
})
.catch((err) => {
  console.error('Fatal error preparing Next.js app:', err);
  process.exit(1);
});
