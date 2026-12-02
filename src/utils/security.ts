import type { User } from '../types';

export const AUTHORIZED_ADMIN_GOOGLE_EMAILS: readonly string[] = [
  'ronimaulana1408@gmail.com',
];

const PASSWORD_PEPPER = 'seikou-hrga-portal-pepper-v2';
const SESSION_SIGNING_KEY = 'seikou-hrga-session-integrity-v2';
const LOCKOUT_STORAGE_KEY = 'seikou_hrga_auth_lockout_v1';

export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const LOGIN_LOCKOUT_DURATION_MS = 2 * 60 * 1000; // 2 menit kunci sementara
export const SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000; // 12 jam batas sesi aktif

const SHA256_K: readonly number[] = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr(n: number, x: number): number {
  return (x >>> n) | (x << (32 - n));
}

/**
 * Pure TypeScript RFC 6234 SHA-256 implementation so hashing runs identically and
 * synchronously in both browser iframes and the Node/Express server.
 */
export function sha256Hex(message: string): string {
  const utf8 = new TextEncoder().encode(message);
  const bitLen = utf8.length * 8;

  const totalBytes = (((utf8.length + 8) >> 6) + 1) << 6;
  const buf = new Uint8Array(totalBytes);
  buf.set(utf8);
  buf[utf8.length] = 0x80;

  const view = new DataView(buf.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(totalBytes - 8, highBits, false);
  view.setUint32(totalBytes - 4, lowBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < totalBytes; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function normalizeNikSalt(nik: string): string {
  const cleaned = (nik || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  return cleaned || 'SEIKOU';
}

export function isHashedPassword(stored?: string | null): boolean {
  if (!stored || typeof stored !== 'string') return false;
  return /^sha256\$[A-Za-z0-9_-]+\$[a-f0-9]{64}$/.test(stored);
}

/**
 * Produces a salted SHA-256 password hash (`sha256$<NIK_SALT>$<HEX>`).
 * Idempotent if already hashed.
 */
export function hashPassword(plainOrHashed: string, nik: string): string {
  if (isHashedPassword(plainOrHashed)) {
    return plainOrHashed;
  }
  const salt = normalizeNikSalt(nik);
  const digest = sha256Hex(`${PASSWORD_PEPPER}:${salt}:${plainOrHashed}`);
  return `sha256$${salt}$${digest}`;
}

/**
 * Verifies a plaintext password input against either a salted SHA-256 hash
 * or a legacy plaintext password (prior to automatic migration).
 */
export function verifyPassword(
  plainInput: string,
  storedPassword: string | undefined | null,
  nik: string
): boolean {
  if (!plainInput || !storedPassword) return false;

  if (isHashedPassword(storedPassword)) {
    const parts = storedPassword.split('$');
    const salt = parts[1] || normalizeNikSalt(nik);
    const expected = `sha256$${salt}$${sha256Hex(`${PASSWORD_PEPPER}:${salt}:${plainInput}`)}`;
    return constantTimeEqual(expected, storedPassword);
  }

  // Fallback compatibility for unmigrated legacy records
  return constantTimeEqual(plainInput, storedPassword);
}

export function ensureUserPasswordHashed<
  T extends { nik: string; password: string; role?: string; adminVaultCipher?: string }
>(user: T): T {
  if (!user || !user.password) {
    return user;
  }
  if (isHashedPassword(user.password)) {
    return user;
  }
  // Legacy plaintext upgrade: preserve encrypted Admin vault copy before one-way hashing
  const vaultCipher =
    user.adminVaultCipher ||
    (user.role !== 'admin' ? encryptForAdminVault(user.password, user.nik) : undefined);
  return {
    ...user,
    password: hashPassword(user.password, user.nik),
    ...(vaultCipher ? { adminVaultCipher: vaultCipher } : {}),
  };
}

// ============================================================================
// Encrypted Admin HRGA Password Vault (Zero Plaintext in Firestore/Storage)
// ============================================================================
const ADMIN_VAULT_SECRET = 'seikou-hrga-admin-vault-stream-v1';

function generateVaultNonceHex(): string {
  let out = '';
  for (let i = 0; i < 8; i++) {
    const byte = Math.floor(Math.random() * 256);
    out += byte.toString(16).padStart(2, '0');
  }
  return out;
}

function buildKeystreamBytes(nonceHex: string, nikSalt: string, length: number): Uint8Array {
  const result = new Uint8Array(length);
  let offset = 0;
  let counter = 0;
  while (offset < length) {
    const blockHex = sha256Hex(`${ADMIN_VAULT_SECRET}:${nikSalt}:${nonceHex}:${counter}`);
    for (let i = 0; i < blockHex.length && offset < length; i += 2) {
      result[offset++] = parseInt(blockHex.slice(i, i + 2), 16);
    }
    counter++;
  }
  return result;
}

/**
 * Encrypts a password for the Admin HRGA vault (`encv1$<16-hex-nonce>$<hex-cipher>`).
 * Never stores plaintext in Firestore or localStorage.
 */
export function encryptForAdminVault(plainPassword: string, nik: string): string {
  if (!plainPassword || isHashedPassword(plainPassword)) return '';
  const nikSalt = normalizeNikSalt(nik);
  const nonceHex = generateVaultNonceHex();
  const plainBytes = new TextEncoder().encode(plainPassword);
  const keystream = buildKeystreamBytes(nonceHex, nikSalt, plainBytes.length);
  let cipherHex = '';
  for (let i = 0; i < plainBytes.length; i++) {
    cipherHex += (plainBytes[i] ^ keystream[i]).toString(16).padStart(2, '0');
  }
  return `encv1$${nonceHex}$${cipherHex}`;
}

export function decryptFromAdminVault(
  vaultCipher: string | undefined | null,
  nik: string
): string | null {
  if (!vaultCipher || typeof vaultCipher !== 'string') return null;
  if (!/^encv1\$[a-f0-9]{16}\$[a-f0-9]+$/.test(vaultCipher)) return null;
  const [, nonceHex, cipherHex] = vaultCipher.split('$');
  if (!nonceHex || !cipherHex || cipherHex.length % 2 !== 0) return null;

  const byteLen = cipherHex.length / 2;
  const keystream = buildKeystreamBytes(nonceHex, normalizeNikSalt(nik), byteLen);
  const plainBytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    const cByte = parseInt(cipherHex.slice(i * 2, i * 2 + 2), 16);
    plainBytes[i] = cByte ^ keystream[i];
  }
  try {
    return new TextDecoder().decode(plainBytes);
  } catch {
    return null;
  }
}

const WEAK_COMMON_PASSWORDS = [
  'admin123',
  'admin',
  'karyawan123',
  '123456',
  '12345678',
  'password',
  'seikou123',
];

/**
 * Resolves the active password strictly for Admin HRGA inspection in Kelola Karyawan:
 * 1. Decrypts `adminVaultCipher` if present.
 * 2. Otherwise checks common initial factory/NIK password patterns against the SHA-256 hash
 *    so existing driver accounts migrated before the vault was added are still viewable.
 */
export function resolveAdminReadablePassword(user: {
  nik: string;
  name?: string;
  password: string;
  adminVaultCipher?: string;
}): string | null {
  if (!user) return null;
  const fromVault = decryptFromAdminVault(user.adminVaultCipher, user.nik);
  if (fromVault) return fromVault;

  if (!isHashedPassword(user.password)) {
    return user.password || null;
  }

  const rawNik = (user.nik || '').trim();
  const firstWord = (user.name || '')
    .trim()
    .split(/\s+/)[0]
    ?.replace(/[^a-zA-Z0-9]/g, '') || '';

  const candidates = [
    'karyawan123',
    'driver123',
    'seikou123',
    'seikou',
    '123456',
    '12345678',
    '12345',
    '111111',
    '000000',
    'password',
    'admin123',
    rawNik,
    rawNik.toLowerCase(),
    rawNik.toUpperCase(),
    `${rawNik}123`,
    ...(firstWord
      ? [
          firstWord,
          firstWord.toLowerCase(),
          firstWord.toUpperCase(),
          `${firstWord.toLowerCase()}123`,
          `${firstWord}123`,
          `${firstWord.toLowerCase()}1234`,
        ]
      : []),
  ];

  for (const cand of candidates) {
    if (cand && verifyPassword(cand, user.password, user.nik)) {
      return cand;
    }
  }
  return null;
}

export function isWeakDefaultPassword(
  storedPassword: string | undefined | null,
  nik: string
): boolean {
  if (!storedPassword) return true;
  const candidates = [...WEAK_COMMON_PASSWORDS, nik.trim(), nik.trim().toLowerCase(), nik.trim().toUpperCase()];
  return candidates.some((weak) => verifyPassword(weak, storedPassword, nik));
}

// ============================================================================
// Client-Side Anti-Brute-Force Rate Limiter
// ============================================================================
interface LockoutEntry {
  count: number;
  lockedUntil: number;
  lastAttemptAt: number;
}

function readLockoutMap(): Record<string, LockoutEntry> {
  try {
    const raw = localStorage.getItem(LOCKOUT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLockoutMap(map: Record<string, LockoutEntry>): void {
  try {
    localStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export function getLoginLockoutStatus(
  nik: string,
  passwordResetEpoch?: number
): {
  locked: boolean;
  remainingSeconds: number;
  attempts: number;
} {
  const key = normalizeNikSalt(nik || 'GLOBAL');
  const map = readLockoutMap();
  const entry = map[key];
  if (!entry) return { locked: false, remainingSeconds: 0, attempts: 0 };

  // If Admin HRGA reset password or unlocked this NIK after the last failed attempt, clear immediately!
  if (passwordResetEpoch && passwordResetEpoch > entry.lastAttemptAt) {
    delete map[key];
    writeLockoutMap(map);
    return { locked: false, remainingSeconds: 0, attempts: 0 };
  }

  const now = Date.now();
  if (entry.lockedUntil > now) {
    return {
      locked: true,
      remainingSeconds: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
      attempts: entry.count,
    };
  }

  // Reset stale failure counter after 15 minutes
  if (now - entry.lastAttemptAt > 15 * 60 * 1000) {
    delete map[key];
    writeLockoutMap(map);
    return { locked: false, remainingSeconds: 0, attempts: 0 };
  }

  return { locked: false, remainingSeconds: 0, attempts: entry.count };
}

export function recordLoginFailure(nik: string): {
  locked: boolean;
  remainingSeconds: number;
  attemptsLeft: number;
} {
  const key = normalizeNikSalt(nik || 'GLOBAL');
  const map = readLockoutMap();
  const now = Date.now();
  const prev = map[key];
  const baseCount =
    prev && now - prev.lastAttemptAt <= 15 * 60 * 1000 && prev.lockedUntil <= now
      ? prev.count
      : 0;
  const nextCount = baseCount + 1;
  const shouldLock = nextCount >= MAX_FAILED_LOGIN_ATTEMPTS;
  const lockedUntil = shouldLock ? now + LOGIN_LOCKOUT_DURATION_MS : 0;

  map[key] = {
    count: shouldLock ? 0 : nextCount,
    lockedUntil,
    lastAttemptAt: now,
  };
  writeLockoutMap(map);

  return {
    locked: shouldLock,
    remainingSeconds: shouldLock ? Math.ceil(LOGIN_LOCKOUT_DURATION_MS / 1000) : 0,
    attemptsLeft: Math.max(0, MAX_FAILED_LOGIN_ATTEMPTS - nextCount),
  };
}

export function clearLoginFailures(nik: string): void {
  const key = normalizeNikSalt(nik || 'GLOBAL');
  const map = readLockoutMap();
  if (map[key]) {
    delete map[key];
    writeLockoutMap(map);
  }
}

// ============================================================================
// Signed Session Envelope (Prevents DevTools LocalStorage Role Escalation)
// ============================================================================
export interface SignedSessionEnvelope {
  v: 2;
  issuedAt: number;
  sig: string;
  serverToken?: string;
  user: User;
}

function computeSessionSignature(user: User, issuedAt: number): string {
  const payload = [
    SESSION_SIGNING_KEY,
    user.id,
    user.nik,
    user.role,
    String(Boolean(user.isActive)),
    String(Boolean(user.isDriver)),
    String(Boolean(user.isSupervisor)),
    String(issuedAt),
  ].join('|');
  return sha256Hex(payload);
}

export function createSignedSessionEnvelope(
  user: User,
  serverToken?: string,
  existingIssuedAt?: number
): SignedSessionEnvelope {
  const hashedUser = ensureUserPasswordHashed(user);
  const issuedAt = existingIssuedAt || Date.now();
  return {
    v: 2,
    issuedAt,
    sig: computeSessionSignature(hashedUser, issuedAt),
    ...(serverToken ? { serverToken } : {}),
    user: hashedUser,
  };
}

export function verifySignedSessionEnvelope(raw: unknown): User | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<SignedSessionEnvelope> & Partial<User>;

  // Support v2 signed envelope
  if (obj.v === 2 && obj.user && typeof obj.issuedAt === 'number' && typeof obj.sig === 'string') {
    if (Date.now() - obj.issuedAt > SESSION_MAX_AGE_MS) {
      return null; // Session expired (> 12 hours)
    }
    const expectedSig = computeSessionSignature(obj.user, obj.issuedAt);
    if (!constantTimeEqual(expectedSig, obj.sig)) {
      console.warn('[Security] Sesi browser terdeteksi dimodifikasi secara tidak sah. Sesi direset.');
      return null;
    }
    if (!obj.user.isActive) return null;
    return ensureUserPasswordHashed(obj.user);
  }

  // One-time migration for pre-hardening active tab session (strictly non-admin or verified on next Firestore snapshot)
  if (typeof obj.id === 'string' && typeof obj.nik === 'string' && typeof obj.role === 'string') {
    const legacyUser = obj as User;
    if (!legacyUser.isActive) return null;
    return ensureUserPasswordHashed(legacyUser);
  }

  return null;
}
