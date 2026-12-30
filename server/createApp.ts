import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import multer from 'multer';
import nodemailer from 'nodemailer';
import { STARTER_LESSONS, STARTER_SECTIONS, STARTER_SUBSECTIONS } from '../src/lib/seedData.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FIREBASE_ADMIN_EMAIL = 'mdhussain15203026@gmail.com';
const IS_VERCEL = Boolean(process.env.VERCEL);

// On Vercel, only /tmp is writable at runtime; locally use ./data and ./uploads.
const DATA_DIR = IS_VERCEL
  ? path.join('/tmp', 'devops-opensource-data')
  : path.resolve(process.cwd(), 'data');
const UPLOAD_DIR = IS_VERCEL
  ? path.join('/tmp', 'devops-opensource-uploads')
  : path.resolve(process.cwd(), 'uploads');
const CONTENT_FILE = path.resolve(DATA_DIR, 'content.json');
const ADMIN_AUTH_FILE = path.resolve(DATA_DIR, 'admin-auth.json');
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_MAX_ATTEMPTS = 5;

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const SAFE_SLUG_RE = /^[a-z0-9-]{1,100}$/;
const SAFE_UPLOAD_FILENAME_RE = /^[a-f0-9-]{36}\.(png|jpg|webp|gif|pdf)$/;
const ALLOWED_ICON_KEYS = new Set([
  'terminal', 'git', 'box', 'ship', 'workflow', 'cloud',
  'repeat', 'layers', 'settings', 'book', 'server', 'shield',
]);

function ensureWritableDirs(): void {
  for (const dir of [UPLOAD_DIR, DATA_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(__dirname, '../firebase-applet-config.json'),
  ];
  for (const cfgPath of candidates) {
    try {
      if (fs.existsSync(cfgPath)) {
        const raw = fs.readFileSync(cfgPath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfig>;
        if (typeof parsed.projectId === 'string' && parsed.projectId) {
          return {
            projectId: parsed.projectId,
            firestoreDatabaseId: parsed.firestoreDatabaseId,
          };
        }
      }
    } catch {
      // Try next candidate
    }
  }
  return {
    projectId: process.env.FIREBASE_PROJECT_ID || '',
    firestoreDatabaseId: process.env.FIREBASE_DATABASE_ID || '(default)',
  };
}

const firebaseConfig = loadFirebaseConfig();
const JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const OTP_SECRET = process.env.OTP_HMAC_SECRET || crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) {
    return process.env.SESSION_SECRET.trim();
  }
  if (process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim()) {
    return crypto
      .createHmac('sha256', process.env.ADMIN_PASSWORD.trim())
      .update('devops-opensource-session-v1')
      .digest('hex');
  }
  return EPHEMERAL_SESSION_SECRET;
}

interface AdminAuthRecord {
  username: string;
  salt: string;
  hash: string;
  updatedAt: string;
}

interface SignedSessionPayload {
  u: string;
  exp: number;
  jti: string;
}

interface OtpRecord {
  hash: string;
  salt: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
}

interface StoredAttachment {
  id: string;
  name: string;
  url: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf';
}

interface StoredSection {
  id: string;
  title: string;
  slug: string;
  description: string;
  iconKey: string;
  order: number;
  isPublic: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredSubsection {
  id: string;
  sectionId: string;
  title: string;
  description: string;
  order: number;
  isPublic: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredLesson {
  id: string;
  sectionId: string;
  subsectionId: string;
  title: string;
  description: string;
  attachments: StoredAttachment[];
  authorName: string;
  isPublic: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface ContentStore {
  sections: StoredSection[];
  subsections: StoredSubsection[];
  lessons: StoredLesson[];
}

const revokedSessionIds = new Set<string>();
const otpStore = new Map<string, OtpRecord>();
const rateLimitMap = new Map<string, number[]>();

const ALLOWED_MIME_EXTENSIONS = new Map<string, { ext: string; kind: 'image' | 'pdf' }>([
  ['image/png', { ext: 'png', kind: 'image' }],
  ['image/jpeg', { ext: 'jpg', kind: 'image' }],
  ['image/webp', { ext: 'webp', kind: 'image' }],
  ['image/gif', { ext: 'gif', kind: 'image' }],
  ['application/pdf', { ext: 'pdf', kind: 'pdf' }],
]);

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const timestamps = (rateLimitMap.get(key) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) return false;
  timestamps.push(now);
  rateLimitMap.set(key, timestamps);
  return true;
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function safeEqualStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSessionToken(username: string): { token: string; expiresIn: number } {
  const payload: SignedSessionPayload = {
    u: username,
    exp: Date.now() + SESSION_TTL_MS,
    jti: crypto.randomUUID(),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    expiresIn: Math.floor(SESSION_TTL_MS / 1000),
  };
}

function verifySignedSessionToken(token: string): SignedSessionPayload | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  if (!safeEqualStrings(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<SignedSessionPayload>;
    if (
      typeof parsed.u !== 'string' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.jti !== 'string'
    ) {
      return null;
    }
    if (parsed.exp <= Date.now() || revokedSessionIds.has(parsed.jti)) {
      return null;
    }
    return { u: parsed.u, exp: parsed.exp, jti: parsed.jti };
  } catch {
    return null;
  }
}

function readClaimedAdminAuth(): AdminAuthRecord | null {
  try {
    if (!fs.existsSync(ADMIN_AUTH_FILE)) return null;
    const raw = fs.readFileSync(ADMIN_AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AdminAuthRecord>;
    if (
      typeof parsed.username === 'string' &&
      typeof parsed.salt === 'string' &&
      typeof parsed.hash === 'string'
    ) {
      return {
        username: parsed.username,
        salt: parsed.salt,
        hash: parsed.hash,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeClaimedAdminAuth(record: AdminAuthRecord, exclusive = false): void {
  ensureWritableDirs();
  if (exclusive) {
    fs.writeFileSync(ADMIN_AUTH_FILE, JSON.stringify(record, null, 2), { flag: 'wx', mode: 0o600 });
  } else {
    const tmpPath = `${ADMIN_AUTH_FILE}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(record, null, 2), { mode: 0o600 });
    fs.renameSync(tmpPath, ADMIN_AUTH_FILE);
  }
}

function getEnvAdminConfig(): { username: string; password: string } | null {
  const envPassword = (process.env.ADMIN_PASSWORD || '').trim();
  if (!envPassword) return null;
  const envUsername = (process.env.ADMIN_USERNAME || 'admin').trim() || 'admin';
  return { username: envUsername, password: envPassword };
}

function slugify(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  return cleaned || 'section';
}

function makeDocId(prefix: string): string {
  const safePrefix = slugify(prefix).slice(0, 32) || 'item';
  return `${safePrefix}-${crypto.randomUUID().slice(0, 12)}`;
}

function buildInitialContentStore(): ContentStore {
  const now = new Date().toISOString();
  return {
    sections: STARTER_SECTIONS.map((s) => ({
      id: s.id,
      title: s.title,
      slug: slugify(s.title),
      description: s.description,
      iconKey: s.iconKey,
      order: s.order,
      isPublic: true,
      createdBy: 'admin',
      createdAt: now,
      updatedAt: now,
    })),
    subsections: STARTER_SUBSECTIONS.map((sub) => ({
      id: sub.id,
      sectionId: sub.sectionId,
      title: sub.title,
      description: sub.description,
      order: sub.order,
      isPublic: true,
      createdBy: 'admin',
      createdAt: now,
      updatedAt: now,
    })),
    lessons: STARTER_LESSONS.map((l) => ({
      id: l.id,
      sectionId: l.sectionId,
      subsectionId: l.subsectionId,
      title: l.title,
      description: l.description,
      attachments: [],
      authorName: 'Admin',
      isPublic: true,
      createdBy: 'admin',
      createdAt: now,
      updatedAt: now,
    })),
  };
}

function readContentStore(): ContentStore {
  ensureWritableDirs();
  if (!fs.existsSync(CONTENT_FILE)) {
    const initial = buildInitialContentStore();
    writeContentStore(initial);
    return initial;
  }
  const raw = fs.readFileSync(CONTENT_FILE, 'utf8');
  const parsed = JSON.parse(raw) as Partial<ContentStore>;
  return {
    sections: Array.isArray(parsed.sections) ? parsed.sections : [],
    subsections: Array.isArray(parsed.subsections) ? parsed.subsections : [],
    lessons: Array.isArray(parsed.lessons) ? parsed.lessons : [],
  };
}

function writeContentStore(store: ContentStore): void {
  ensureWritableDirs();
  const tmpPath = `${CONTENT_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, CONTENT_FILE);
}

function isSafeAttachmentUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  if (/^\/api\/uploads\/[a-f0-9-]{36}\.(png|jpg|webp|gif|pdf)$/.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeAttachments(raw: unknown): StoredAttachment[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: StoredAttachment[] = [];
  for (const item of raw.slice(0, 10)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const url = typeof obj.url === 'string' ? obj.url.trim() : '';
    const kind = obj.kind === 'image' || obj.kind === 'pdf' ? obj.kind : null;
    if (!kind || !isSafeAttachmentUrl(url)) continue;
    cleaned.push({
      id: typeof obj.id === 'string' && SAFE_ID_RE.test(obj.id) ? obj.id : crypto.randomUUID(),
      name: typeof obj.name === 'string' ? obj.name.trim().slice(0, 200) : 'attachment',
      url,
      mimeType: typeof obj.mimeType === 'string' ? obj.mimeType.slice(0, 100) : 'application/octet-stream',
      size: typeof obj.size === 'number' && Number.isFinite(obj.size) && obj.size >= 0 ? Math.min(obj.size, 20971520) : 0,
      kind,
    });
  }
  return cleaned;
}

function matchesMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 8) return false;
  switch (mimeType) {
    case 'image/png':
      return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    case 'image/jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'image/gif':
      return buffer.subarray(0, 6).toString('ascii') === 'GIF87a' || buffer.subarray(0, 6).toString('ascii') === 'GIF89a';
    case 'image/webp':
      return buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    case 'application/pdf':
      return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    default:
      return false;
  }
}

function sanitizeDisplayFilename(originalName: string, fallbackExt: string): string {
  const base = path.basename(originalName || `file.${fallbackExt}`).replace(/[^\w.\- ]+/g, '_').trim();
  if (!base) return `attachment.${fallbackExt}`;
  return base.slice(0, 180);
}

function hashOtp(otp: string, salt: string): string {
  return crypto.createHmac('sha256', OTP_SECRET).update(`${salt}:${otp}`).digest('hex');
}

function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

interface VerifiedUser {
  uid: string;
  username: string;
  source: 'local-admin' | 'firebase-admin';
}

async function verifyFirebaseAdminDoc(uid: string, idToken: string): Promise<boolean> {
  if (!firebaseConfig.projectId) return false;
  try {
    const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(uid)}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function verifyAdminToken(token: string): Promise<VerifiedUser | null> {
  // 1. Check stateless HMAC-signed Admin session token
  const session = verifySignedSessionToken(token);
  if (session) {
    return { uid: 'local-admin', username: session.u, source: 'local-admin' };
  }

  // 2. Otherwise verify Firebase Admin ID token
  if (!firebaseConfig.projectId) return null;
  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: `https://securetoken.google.com/${firebaseConfig.projectId}`,
      audience: firebaseConfig.projectId,
    });
    const uid = typeof payload.sub === 'string' ? payload.sub : '';
    const email = typeof payload.email === 'string' ? payload.email : '';
    const emailVerified = payload.email_verified === true;
    if (!uid) return null;

    let isAdmin = emailVerified && email.toLowerCase() === FIREBASE_ADMIN_EMAIL.toLowerCase();
    if (!isAdmin) {
      isAdmin = await verifyFirebaseAdminDoc(uid, token);
    }
    if (!isAdmin) return null;

    return {
      uid,
      username: typeof payload.name === 'string' && payload.name ? payload.name : email || 'Admin',
      source: 'firebase-admin',
    };
  } catch {
    return null;
  }
}

async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Admin login required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token missing.' });
    return;
  }
  const verified = await verifyAdminToken(token);
  if (!verified) {
    res.status(403).json({ error: 'Invalid or expired admin session. Please sign in again.' });
    return;
  }
  (req as Request & { adminUser?: VerifiedUser }).adminUser = verified;
  next();
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_EXTENSIONS.has(file.mimetype)) {
      cb(new Error('Only PNG, JPEG, WebP, GIF images and PDF documents are allowed.'));
      return;
    }
    cb(null, true);
  },
});

export function createApiApp(): Express {
  ensureWritableDirs();
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      smtpConfigured: isSmtpConfigured(),
      runtime: IS_VERCEL ? 'vercel' : 'node',
    });
  });

  // --- Custom Admin Login Endpoints ---
  app.get('/api/admin/auth/status', (_req, res) => {
    const envCfg = getEnvAdminConfig();
    const claimed = readClaimedAdminAuth();
    res.json({
      configured: Boolean(envCfg || claimed),
      envConfigured: Boolean(envCfg),
      usernameHint: envCfg ? envCfg.username : claimed ? claimed.username : 'admin',
    });
  });

  app.post('/api/admin/auth/setup', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`admin-setup:${clientIp}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many requests. Please wait a few minutes.' });
      return;
    }
    if (getEnvAdminConfig()) {
      res.status(409).json({ error: 'Admin password is already configured via server environment.' });
      return;
    }
    if (readClaimedAdminAuth()) {
      res.status(409).json({ error: 'Admin account has already been claimed. Please sign in.' });
      return;
    }
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : 'admin';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (username.length < 3 || username.length > 64) {
      res.status(400).json({ error: 'Username must be between 3 and 64 characters.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(password, salt);
    try {
      writeClaimedAdminAuth(
        { username, salt, hash, updatedAt: new Date().toISOString() },
        true
      );
    } catch {
      res.status(409).json({ error: 'Admin account has already been claimed. Please sign in.' });
      return;
    }
    const session = signSessionToken(username);
    res.status(201).json({
      token: session.token,
      username,
      expiresIn: session.expiresIn,
      envConfigured: false,
    });
  });

  app.post('/api/admin/auth/login', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`admin-login:${clientIp}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait 15 minutes.' });
      return;
    }
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || !password) {
      res.status(400).json({ error: 'Enter both username and password.' });
      return;
    }

    const envCfg = getEnvAdminConfig();
    if (envCfg) {
      const userOk = safeEqualStrings(username.toLowerCase(), envCfg.username.toLowerCase());
      const passOk = safeEqualStrings(password, envCfg.password);
      if (!userOk || !passOk) {
        res.status(401).json({ error: 'Incorrect admin username or password.' });
        return;
      }
      const session = signSessionToken(envCfg.username);
      res.json({
        token: session.token,
        username: envCfg.username,
        expiresIn: session.expiresIn,
        envConfigured: true,
      });
      return;
    }

    const claimed = readClaimedAdminAuth();
    if (!claimed) {
      res.status(409).json({ error: 'Admin password has not been set up yet.' });
      return;
    }
    const userOk = safeEqualStrings(username.toLowerCase(), claimed.username.toLowerCase());
    const candidateHash = hashPassword(password, claimed.salt);
    const passOk = safeEqualHex(candidateHash, claimed.hash);
    if (!userOk || !passOk) {
      res.status(401).json({ error: 'Incorrect admin username or password.' });
      return;
    }
    const session = signSessionToken(claimed.username);
    res.json({
      token: session.token,
      username: claimed.username,
      expiresIn: session.expiresIn,
      envConfigured: false,
    });
  });

  app.post('/api/admin/auth/change-password', requireAdmin, (req: Request, res: Response) => {
    const adminUser = (req as Request & { adminUser?: VerifiedUser }).adminUser;
    if (adminUser?.source !== 'local-admin') {
      res.status(400).json({ error: 'Password changes apply only to local Admin Login accounts.' });
      return;
    }
    if (getEnvAdminConfig()) {
      res.status(400).json({
        error: 'Your admin password is managed via ADMIN_PASSWORD in Environment Variables. Update it there to change it.',
      });
      return;
    }
    const claimed = readClaimedAdminAuth();
    if (!claimed) {
      res.status(404).json({ error: 'No local admin credential found.' });
      return;
    }
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const newUsername =
      typeof req.body?.username === 'string' && req.body.username.trim().length >= 3
        ? req.body.username.trim().slice(0, 64)
        : claimed.username;

    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
      return;
    }
    const currentHash = hashPassword(currentPassword, claimed.salt);
    if (!safeEqualHex(currentHash, claimed.hash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(newPassword, salt);
    writeClaimedAdminAuth({
      username: newUsername,
      salt,
      hash,
      updatedAt: new Date().toISOString(),
    });
    res.json({ updated: true, username: newUsername });
  });

  app.get('/api/admin/auth/me', requireAdmin, (req: Request, res: Response) => {
    const adminUser = (req as Request & { adminUser?: VerifiedUser }).adminUser;
    res.json({
      authenticated: true,
      username: adminUser?.username || 'admin',
      source: adminUser?.source || 'local-admin',
      envConfigured: Boolean(getEnvAdminConfig()),
    });
  });

  app.post('/api/admin/auth/logout', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const parsed = verifySignedSessionToken(token);
      if (parsed) {
        revokedSessionIds.add(parsed.jti);
        if (revokedSessionIds.size > 5000) {
          revokedSessionIds.clear();
        }
      }
    }
    res.json({ loggedOut: true });
  });

  // --- Public Read / Admin Write Learning Content API ---
  app.get('/api/content', (_req, res) => {
    try {
      const store = readContentStore();
      const sections = [...store.sections]
        .filter((s) => s.isPublic !== false)
        .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
      const subsections = [...store.subsections]
        .filter((s) => s.isPublic !== false)
        .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
      const lessons = [...store.lessons]
        .filter((l) => l.isPublic !== false)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      res.json({ sections, subsections, lessons });
    } catch {
      res.status(500).json({ error: 'Could not read learning content.' });
    }
  });

  app.post('/api/content/sections', requireAdmin, (req: Request, res: Response) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 100) : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 400) : '';
    const iconKey =
      typeof req.body?.iconKey === 'string' && ALLOWED_ICON_KEYS.has(req.body.iconKey)
        ? req.body.iconKey
        : 'terminal';
    const order =
      typeof req.body?.order === 'number' && Number.isFinite(req.body.order)
        ? Math.max(0, Math.min(1000, Math.round(req.body.order)))
        : 1;
    if (!title) {
      res.status(400).json({ error: 'Section title is required.' });
      return;
    }
    const adminUser = (req as Request & { adminUser?: VerifiedUser }).adminUser;
    const now = new Date().toISOString();
    const store = readContentStore();
    const slug = slugify(title);
    const id = makeDocId(title);
    const section: StoredSection = {
      id,
      title,
      slug: SAFE_SLUG_RE.test(slug) ? slug : 'section',
      description,
      iconKey,
      order,
      isPublic: true,
      createdBy: adminUser?.uid || 'admin',
      createdAt: now,
      updatedAt: now,
    };
    store.sections.push(section);
    writeContentStore(store);
    res.status(201).json(section);
  });

  app.put('/api/content/sections/:id', requireAdmin, (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!SAFE_ID_RE.test(id)) {
      res.status(400).json({ error: 'Invalid section ID.' });
      return;
    }
    const store = readContentStore();
    const idx = store.sections.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Section not found.' });
      return;
    }
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 100) : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 400) : '';
    const iconKey =
      typeof req.body?.iconKey === 'string' && ALLOWED_ICON_KEYS.has(req.body.iconKey)
        ? req.body.iconKey
        : store.sections[idx].iconKey;
    const order =
      typeof req.body?.order === 'number' && Number.isFinite(req.body.order)
        ? Math.max(0, Math.min(1000, Math.round(req.body.order)))
        : store.sections[idx].order;
    if (!title) {
      res.status(400).json({ error: 'Section title is required.' });
      return;
    }
    const slug = slugify(title);
    const updated: StoredSection = {
      ...store.sections[idx],
      title,
      slug: SAFE_SLUG_RE.test(slug) ? slug : store.sections[idx].slug,
      description,
      iconKey,
      order,
      updatedAt: new Date().toISOString(),
    };
    store.sections[idx] = updated;
    writeContentStore(store);
    res.json(updated);
  });

  app.delete('/api/content/sections/:id', requireAdmin, (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!SAFE_ID_RE.test(id)) {
      res.status(400).json({ error: 'Invalid section ID.' });
      return;
    }
    const store = readContentStore();
    store.sections = store.sections.filter((s) => s.id !== id);
    store.subsections = store.subsections.filter((sub) => sub.sectionId !== id);
    store.lessons = store.lessons.filter((l) => l.sectionId !== id);
    writeContentStore(store);
    res.json({ deleted: true });
  });

  app.post('/api/content/subsections', requireAdmin, (req: Request, res: Response) => {
    const sectionId = typeof req.body?.sectionId === 'string' ? req.body.sectionId.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 100) : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 400) : '';
    const order =
      typeof req.body?.order === 'number' && Number.isFinite(req.body.order)
        ? Math.max(0, Math.min(1000, Math.round(req.body.order)))
        : 1;
    if (!SAFE_ID_RE.test(sectionId) || !title) {
      res.status(400).json({ error: 'Parent section and subsection title are required.' });
      return;
    }
    const store = readContentStore();
    if (!store.sections.some((s) => s.id === sectionId)) {
      res.status(404).json({ error: 'Parent section not found.' });
      return;
    }
    const adminUser = (req as Request & { adminUser?: VerifiedUser }).adminUser;
    const now = new Date().toISOString();
    const subsection: StoredSubsection = {
      id: makeDocId(`${sectionId}-${title}`),
      sectionId,
      title,
      description,
      order,
      isPublic: true,
      createdBy: adminUser?.uid || 'admin',
      createdAt: now,
      updatedAt: now,
    };
    store.subsections.push(subsection);
    writeContentStore(store);
    res.status(201).json(subsection);
  });

  app.put('/api/content/subsections/:id', requireAdmin, (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!SAFE_ID_RE.test(id)) {
      res.status(400).json({ error: 'Invalid subsection ID.' });
      return;
    }
    const store = readContentStore();
    const idx = store.subsections.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Subsection not found.' });
      return;
    }
    const sectionId = typeof req.body?.sectionId === 'string' ? req.body.sectionId.trim() : store.subsections[idx].sectionId;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 100) : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 400) : '';
    const order =
      typeof req.body?.order === 'number' && Number.isFinite(req.body.order)
        ? Math.max(0, Math.min(1000, Math.round(req.body.order)))
        : store.subsections[idx].order;
    if (!title || !store.sections.some((s) => s.id === sectionId)) {
      res.status(400).json({ error: 'Valid parent section and title are required.' });
      return;
    }
    const updated: StoredSubsection = {
      ...store.subsections[idx],
      sectionId,
      title,
      description,
      order,
      updatedAt: new Date().toISOString(),
    };
    store.subsections[idx] = updated;
    writeContentStore(store);
    res.json(updated);
  });

  app.delete('/api/content/subsections/:id', requireAdmin, (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!SAFE_ID_RE.test(id)) {
      res.status(400).json({ error: 'Invalid subsection ID.' });
      return;
    }
    const store = readContentStore();
    store.subsections = store.subsections.filter((s) => s.id !== id);
    store.lessons = store.lessons.filter((l) => l.subsectionId !== id);
    writeContentStore(store);
    res.json({ deleted: true });
  });

  app.post('/api/content/lessons', requireAdmin, (req: Request, res: Response) => {
    const sectionId = typeof req.body?.sectionId === 'string' ? req.body.sectionId.trim() : '';
    const subsectionId = typeof req.body?.subsectionId === 'string' ? req.body.subsectionId.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 160) : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 20000) : '';
    if (!SAFE_ID_RE.test(sectionId) || !title || !description) {
      res.status(400).json({ error: 'Section, title, and description are required.' });
      return;
    }
    const store = readContentStore();
    if (!store.sections.some((s) => s.id === sectionId)) {
      res.status(404).json({ error: 'Selected section not found.' });
      return;
    }
    if (subsectionId && !store.subsections.some((s) => s.id === subsectionId && s.sectionId === sectionId)) {
      res.status(400).json({ error: 'Selected subsection does not belong to this section.' });
      return;
    }
    const adminUser = (req as Request & { adminUser?: VerifiedUser }).adminUser;
    const now = new Date().toISOString();
    const lesson: StoredLesson = {
      id: makeDocId(title),
      sectionId,
      subsectionId,
      title,
      description,
      attachments: sanitizeAttachments(req.body?.attachments),
      authorName: (adminUser?.username || 'Admin').slice(0, 100),
      isPublic: true,
      createdBy: adminUser?.uid || 'admin',
      createdAt: now,
      updatedAt: now,
    };
    store.lessons.push(lesson);
    writeContentStore(store);
    res.status(201).json(lesson);
  });

  app.put('/api/content/lessons/:id', requireAdmin, (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!SAFE_ID_RE.test(id)) {
      res.status(400).json({ error: 'Invalid lesson ID.' });
      return;
    }
    const store = readContentStore();
    const idx = store.lessons.findIndex((l) => l.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Lesson not found.' });
      return;
    }
    const sectionId = typeof req.body?.sectionId === 'string' ? req.body.sectionId.trim() : store.lessons[idx].sectionId;
    const subsectionId = typeof req.body?.subsectionId === 'string' ? req.body.subsectionId.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 160) : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 20000) : '';
    if (!title || !description || !store.sections.some((s) => s.id === sectionId)) {
      res.status(400).json({ error: 'Valid section, title, and description are required.' });
      return;
    }
    if (subsectionId && !store.subsections.some((s) => s.id === subsectionId && s.sectionId === sectionId)) {
      res.status(400).json({ error: 'Selected subsection does not belong to this section.' });
      return;
    }
    const adminUser = (req as Request & { adminUser?: VerifiedUser }).adminUser;
    const updated: StoredLesson = {
      ...store.lessons[idx],
      sectionId,
      subsectionId,
      title,
      description,
      attachments: sanitizeAttachments(req.body?.attachments),
      authorName: (adminUser?.username || store.lessons[idx].authorName || 'Admin').slice(0, 100),
      updatedAt: new Date().toISOString(),
    };
    store.lessons[idx] = updated;
    writeContentStore(store);
    res.json(updated);
  });

  app.delete('/api/content/lessons/:id', requireAdmin, (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!SAFE_ID_RE.test(id)) {
      res.status(400).json({ error: 'Invalid lesson ID.' });
      return;
    }
    const store = readContentStore();
    store.lessons = store.lessons.filter((l) => l.id !== id);
    writeContentStore(store);
    res.json({ deleted: true });
  });

  app.post('/api/content/seed', requireAdmin, (_req: Request, res: Response) => {
    const store = readContentStore();
    if (store.sections.length > 0) {
      res.json({ seeded: false, message: 'Sections already exist.' });
      return;
    }
    const initial = buildInitialContentStore();
    writeContentStore(initial);
    res.status(201).json({ seeded: true, ...initial });
  });

  // Upload image or PDF attachment (Admin only)
  app.post(
    '/api/uploads',
    requireAdmin,
    (req: Request, res: Response, next: NextFunction) => {
      upload.single('file')(req, res, (err: unknown) => {
        if (err) {
          const message = err instanceof Error ? err.message : 'File upload failed.';
          res.status(400).json({ error: message });
          return;
        }
        next();
      });
    },
    (req: Request, res: Response) => {
      ensureWritableDirs();
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No file selected.' });
        return;
      }
      const meta = ALLOWED_MIME_EXTENSIONS.get(file.mimetype);
      if (!meta || !matchesMagicBytes(file.buffer, file.mimetype)) {
        res.status(400).json({ error: 'File contents do not match an allowed image or PDF format.' });
        return;
      }
      const id = crypto.randomUUID();
      const storedFilename = `${id}.${meta.ext}`;
      const targetPath = path.resolve(UPLOAD_DIR, storedFilename);
      if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }
      fs.writeFileSync(targetPath, file.buffer);
      res.status(201).json({
        id,
        name: sanitizeDisplayFilename(file.originalname, meta.ext),
        url: `/api/uploads/${storedFilename}`,
        mimeType: file.mimetype,
        size: file.size,
        kind: meta.kind,
      });
    }
  );

  // Serve uploaded attachments safely with strict path confinement
  app.get('/api/uploads/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!SAFE_UPLOAD_FILENAME_RE.test(filename)) {
      res.status(400).json({ error: 'Invalid file identifier.' });
      return;
    }
    const targetPath = path.resolve(UPLOAD_DIR, filename);
    if (!targetPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const ext = path.extname(filename).toLowerCase();
    const mimeByExt: Record<string, string> = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.pdf': 'application/pdf',
    };
    const contentType = mimeByExt[ext] || 'application/octet-stream';
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Content-Type', contentType);
    if (ext === '.pdf' && req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    } else {
      res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    }
    res.sendFile(targetPath);
  });

  // Delete uploaded attachment (Admin only)
  app.delete('/api/uploads/:filename', requireAdmin, (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!SAFE_UPLOAD_FILENAME_RE.test(filename)) {
      res.status(400).json({ error: 'Invalid file identifier.' });
      return;
    }
    const targetPath = path.resolve(UPLOAD_DIR, filename);
    if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid file path.' });
      return;
    }
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
    res.json({ deleted: true });
  });

  // Request 6-digit OTP for Forgot Password
  app.post('/api/auth/request-otp', async (req: Request, res: Response) => {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!rawEmail || rawEmail.length > 254 || !emailRe.test(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`otp:${clientIp}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many OTP requests. Please wait a few minutes.' });
      return;
    }

    const existing = otpStore.get(rawEmail);
    if (existing && Date.now() - existing.lastSentAt < 30 * 1000) {
      res.status(429).json({ error: 'Please wait 30 seconds before requesting another code.' });
      return;
    }

    if (!isSmtpConfigured()) {
      res.status(200).json({
        sent: false,
        smtpConfigured: false,
        message:
          'Custom SMTP email delivery is not configured on this server yet. Use the Send Reset Email button to reset your password immediately.',
      });
      return;
    }

    const code = String(crypto.randomInt(100000, 999999));
    const salt = crypto.randomBytes(16).toString('hex');
    otpStore.set(rawEmail, {
      hash: hashOtp(code, salt),
      salt,
      expiresAt: Date.now() + OTP_TTL_MS,
      attempts: 0,
      lastSentAt: Date.now(),
    });

    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });
      await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: rawEmail,
        subject: 'Your DevOps OpenSource Password Reset Code',
        text: `Your 6-digit password reset verification code is ${code}. It expires in 10 minutes. If you did not request this, you can safely ignore this email.`,
      });
      res.json({ sent: true, smtpConfigured: true, expiresInSeconds: OTP_TTL_MS / 1000 });
    } catch {
      otpStore.delete(rawEmail);
      res.status(502).json({ error: 'Could not send OTP email right now. Please try the reset link option instead.' });
    }
  });

  // Verify 6-digit OTP
  app.post('/api/auth/verify-otp', (req: Request, res: Response) => {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
    if (!rawEmail || !/^\d{6}$/.test(otp)) {
      res.status(400).json({ error: 'Enter your email and the 6-digit verification code.' });
      return;
    }

    const record = otpStore.get(rawEmail);
    if (!record) {
      res.status(400).json({ error: 'No active verification code found. Please request a new code.' });
      return;
    }

    if (Date.now() > record.expiresAt) {
      otpStore.delete(rawEmail);
      res.status(400).json({ error: 'This code has expired. Please request a new one.' });
      return;
    }

    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      otpStore.delete(rawEmail);
      res.status(429).json({ error: 'Too many invalid attempts. Please request a new verification code.' });
      return;
    }

    const candidateHash = hashOtp(otp, record.salt);
    if (!safeEqualHex(candidateHash, record.hash)) {
      record.attempts += 1;
      otpStore.set(rawEmail, record);
      res.status(400).json({ error: `Incorrect verification code. ${OTP_MAX_ATTEMPTS - record.attempts} attempts remaining.` });
      return;
    }

    otpStore.delete(rawEmail);
    res.json({ verified: true });
  });

  return app;
}
