import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const SERVER_ROOT = path.resolve(__dirname, '..');
export const REPO_ROOT = path.resolve(SERVER_ROOT, '..');

// Load .env from server/ first, then allow a repo-root .env to fill gaps.
dotenv.config({ path: path.join(SERVER_ROOT, '.env'), quiet: true });
dotenv.config({ path: path.join(REPO_ROOT, '.env'), quiet: true });

const bool = (v, d = false) => (v === undefined || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));
const int = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));

export const config = {
  env: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: int(process.env.PORT, 4000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  publicApiUrl: process.env.PUBLIC_API_URL || '',

  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: int(process.env.DB_PORT, 3306),
    user: process.env.DB_USER || 'musicverse',
    password: process.env.DB_PASSWORD ?? 'change-me',
    database: process.env.DB_NAME || 'musicverse',
    poolSize: int(process.env.DB_POOL_SIZE, 10),
    debug: bool(process.env.DB_DEBUG, false),
    // Optional socket path for local MAMP/XAMPP style setups
    socketPath: process.env.DB_SOCKET || undefined,
  },

  auth: {
    jwtSecret: process.env.JWT_SECRET || 'dev-only-insecure-secret-change-me-please-32chars',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    cookieName: process.env.AUTH_COOKIE || 'mv_session',
    cookieSecure: bool(process.env.COOKIE_SECURE, process.env.NODE_ENV === 'production'),
  },

  uploads: {
    dir: path.join(SERVER_ROOT, 'uploads'),
    maxBytes: int(process.env.UPLOAD_MAX_MB, 40) * 1024 * 1024,
    audioDir: path.join(SERVER_ROOT, 'uploads', 'audio'),
    imageDir: path.join(SERVER_ROOT, 'uploads', 'images'),
  },

  publicDir: path.join(SERVER_ROOT, 'public'),

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    redirectUri: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:4000/api/auth/google/callback',
    get enabled() {
      return Boolean(this.clientId && this.clientSecret);
    },
  },

  seed: {
    adminUsername: process.env.ADMIN_USERNAME || 'admin',
    adminEmail: process.env.ADMIN_EMAIL || 'admin@musicverse.local',
    adminPassword: process.env.ADMIN_PASSWORD || 'Musicverse@123',
    demoUsername: process.env.DEMO_USERNAME || 'demo',
    demoEmail: process.env.DEMO_EMAIL || 'demo@musicverse.local',
    demoPassword: process.env.DEMO_PASSWORD || 'Musicverse@123',
  },
};

if (config.isProd && config.auth.jwtSecret.includes('dev-only')) {
  // Fail fast rather than running production with the fallback secret.
  throw new Error('JWT_SECRET must be set to a strong secret when NODE_ENV=production');
}
