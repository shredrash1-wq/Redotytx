import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = process.cwd();
const UPLOADS_DIR = path.resolve(ROOT_DIR, 'uploads');
const CLAIM_FILE = path.resolve(ROOT_DIR, '.admin-credential.json');
const FIREBASE_CONFIG_FILE = path.resolve(ROOT_DIR, 'firebase-applet-config.json');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
}

function readFirebaseApiKey(): string {
  try {
    if (fs.existsSync(FIREBASE_CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_FILE, 'utf8')) as FirebaseAppletConfig;
      return typeof parsed.apiKey === 'string' ? parsed.apiKey : '';
    }
  } catch {
    // Ignore parse errors
  }
  return '';
}

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface AdminClaimRecord {
  email: string;
  salt: string;
  hash: string;
  claimedAt: string;
}

function readAdminClaim(): AdminClaimRecord | null {
  try {
    if (fs.existsSync(CLAIM_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CLAIM_FILE, 'utf8')) as AdminClaimRecord;
      if (parsed && typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
        return parsed;
      }
    }
  } catch {
    // Ignore corrupt file
  }
  return null;
}

function hashPasscode(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signAdminToken(email: string): string {
  const exp = Date.now() + 12 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ email, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): { email: string; exp: number } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      email: string;
      exp: number;
    };
    if (!decoded || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

async function verifyFirebaseIdToken(idToken: string): Promise<{ uid: string; email: string; emailVerified: boolean } | null> {
  const apiKey = readFirebaseApiKey();
  if (!apiKey || !idToken) return null;
  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!response.ok) return null;
    const json = (await response.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = json.users?.[0];
    if (!user?.localId || !user?.email) return null;
    return {
      uid: user.localId,
      email: user.email,
      emailVerified: Boolean(user.emailVerified),
    };
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/admin/status', (_req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const claim = readAdminClaim();
    res.json({
      configured: envPasscode.length > 0 || claim !== null,
      mode: envPasscode.length > 0 ? 'env' : claim ? 'claimed' : 'unclaimed',
      adminEmail: claim?.email || 'admin@gmail.com',
    });
  });

  app.post('/api/admin/claim', (req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const existingClaim = readAdminClaim();
    if (envPasscode.length > 0 || existingClaim !== null) {
      res.status(409).json({ error: 'Admin passcode is already configured.' });
      return;
    }
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (email !== 'admin@gmail.com') {
      res.status(400).json({ error: 'Admin portal email must be admin@gmail.com.' });
      return;
    }
    if (passcode.length < 6 || passcode.length > 128) {
      res.status(400).json({ error: 'Passcode must be between 6 and 128 characters.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasscode(passcode, salt);
    const record: AdminClaimRecord = {
      email,
      salt,
      hash,
      claimedAt: new Date().toISOString(),
    };
    fs.writeFileSync(CLAIM_FILE, JSON.stringify(record, null, 2), { flag: 'wx' });
    const token = signAdminToken(email);
    res.json({ ok: true, token, email });
  });

  app.post('/api/admin/change-passcode', async (req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      res.status(400).json({
        error: 'ADMIN_PASSCODE is managed via environment secrets. Update it in Settings -> Secrets.',
      });
      return;
    }

    const adminTokenHeader = typeof req.headers['x-admin-token'] === 'string' ? req.headers['x-admin-token'] : '';
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    let authorized = false;
    if (adminTokenHeader && verifyAdminToken(adminTokenHeader)) {
      authorized = true;
    } else if (bearer) {
      const fbUser = await verifyFirebaseIdToken(bearer);
      if (fbUser && fbUser.email.toLowerCase() === 'laxer999x@gmail.com' && fbUser.emailVerified) {
        authorized = true;
      }
    }

    if (!authorized) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }

    const newPasscode = typeof req.body?.newPasscode === 'string' ? req.body.newPasscode : '';
    if (newPasscode.length < 6 || newPasscode.length > 128) {
      res.status(400).json({ error: 'New passcode must be between 6 and 128 characters.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasscode(newPasscode, salt);
    const record: AdminClaimRecord = {
      email: 'admin@gmail.com',
      salt,
      hash,
      claimedAt: new Date().toISOString(),
    };
    fs.writeFileSync(CLAIM_FILE, JSON.stringify(record, null, 2));
    const token = signAdminToken('admin@gmail.com');
    res.json({ ok: true, token, email: 'admin@gmail.com' });
  });

  app.post('/api/admin/verify', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (email !== 'admin@gmail.com' || !passcode) {
      res.status(401).json({ error: 'Invalid admin credentials.' });
      return;
    }

    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      const salt = 'env-static-check';
      const expected = hashPasscode(envPasscode, salt);
      const actual = hashPasscode(passcode, salt);
      if (!safeEqualHex(expected, actual)) {
        res.status(401).json({ error: 'Invalid admin credentials.' });
        return;
      }
      const token = signAdminToken(email);
      res.json({ ok: true, token, email });
      return;
    }

    const claim = readAdminClaim();
    if (!claim) {
      res.status(428).json({
        error: 'Admin passcode not yet claimed on this server.',
        needsClaim: true,
      });
      return;
    }

    const actual = hashPasscode(passcode, claim.salt);
    if (!safeEqualHex(claim.hash, actual)) {
      res.status(401).json({ error: 'Invalid admin credentials.' });
      return;
    }
    const token = signAdminToken(email);
    res.json({ ok: true, token, email });
  });

  app.get('/api/admin/session', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const decoded = verifyAdminToken(token);
    if (!decoded) {
      res.status(401).json({ valid: false });
      return;
    }
    res.json({ valid: true, email: decoded.email });
  });

  app.post('/api/upload', async (req, res) => {
    try {
      const adminTokenHeader = typeof req.headers['x-admin-token'] === 'string' ? req.headers['x-admin-token'] : '';
      const authHeader = req.headers.authorization || '';
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

      let authorized = false;
      if (adminTokenHeader && verifyAdminToken(adminTokenHeader)) {
        authorized = true;
      } else if (bearer) {
        const fbUser = await verifyFirebaseIdToken(bearer);
        if (
          fbUser &&
          ((fbUser.email.toLowerCase() === 'laxer999x@gmail.com' && fbUser.emailVerified) ||
            fbUser.email.toLowerCase() === 'admin@gmail.com')
        ) {
          authorized = true;
        }
      }

      if (!authorized) {
        res.status(403).json({ error: 'Admin authorization required to upload media.' });
        return;
      }

      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
      const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) {
        res.status(400).json({ error: 'Invalid image format. Only PNG, JPG, and WEBP are supported.' });
        return;
      }

      const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
        res.status(400).json({ error: 'Image file must be under 2 MB.' });
        return;
      }

      const fileName = `${crypto.randomUUID()}.${ext}`;
      const targetPath = path.resolve(UPLOADS_DIR, fileName);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload path.' });
        return;
      }

      fs.writeFileSync(targetPath, buffer);
      res.json({ url: `/uploads/${fileName}` });
    } catch {
      res.status(500).json({ error: 'Upload failed.' });
    }
  });

  app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Undetected Store server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
