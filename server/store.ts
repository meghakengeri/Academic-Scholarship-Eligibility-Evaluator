import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  DocumentKey,
  DocumentVaultData,
  ScholarshipEvaluationResult,
  StoredDocumentItem,
  StudentProfileMetrics,
} from '../src/types/scholarship.ts';
import { DOCUMENT_CATALOG } from '../src/types/scholarship.ts';

export const MAX_EMAIL_REPETITIONS = 2;
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;

export interface StoredStudentRecord {
  id: string;
  fullName: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  createdAt: string;
  vault: DocumentVaultData;
  history: ScholarshipEvaluationResult[];
}

export interface PasswordResetTokenRecord {
  tokenHash: string;
  studentId: string;
  email: string;
  expiresAt: number;
  used: boolean;
  createdAt: string;
}

interface StoreSchema {
  students: Record<string, StoredStudentRecord>;
  resetTokens?: Record<string, PasswordResetTokenRecord>;
  resetCountsByEmail?: Record<string, number>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.resolve(DATA_DIR, 'scholarship_registry.json');

export function createEmptyVault(): DocumentVaultData {
  const documents = {} as Record<DocumentKey, StoredDocumentItem>;
  for (const entry of DOCUMENT_CATALOG) {
    documents[entry.key] = {
      key: entry.key,
      label: entry.label,
      uploaded: false,
      fileName: '',
      fileMimeType: '',
      attachments: [],
      referenceNumber: '',
      verifiedNote: '',
      updatedAt: '',
    };
  }
  const metrics: StudentProfileMetrics = {
    tenthPercent: '',
    twelfthPercent: '',
    stream: 'Science (PCM / PCB)',
    category: 'OBC',
    annualFamilyIncome: '',
    domicileState: 'Karnataka',
    rationCardType: 'BPL',
    annualTuitionFees: '',
    aadhaarBankSeeded: true,
    educationLevel: 'Undergraduate',
  };
  return {
    documents,
    metrics,
    lastSavedAt: null,
  };
}

function ensureStoreFile(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_FILE)) {
    const initial: StoreSchema = {
      students: {},
      resetTokens: {},
      resetCountsByEmail: {},
    };
    fs.writeFileSync(STORE_FILE, JSON.stringify(initial), 'utf8');
  }
}

function readStore(): StoreSchema {
  ensureStoreFile();
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as StoreSchema;
    if (!parsed || typeof parsed !== 'object' || !parsed.students) {
      return { students: {}, resetTokens: {}, resetCountsByEmail: {} };
    }
    return {
      students: parsed.students,
      resetTokens: parsed.resetTokens || {},
      resetCountsByEmail: parsed.resetCountsByEmail || {},
    };
  } catch {
    return { students: {}, resetTokens: {}, resetCountsByEmail: {} };
  }
}

function writeStore(store: StoreSchema): void {
  ensureStoreFile();
  const tmpFile = path.resolve(DATA_DIR, `scholarship_registry.${crypto.randomUUID()}.tmp`);
  if (!tmpFile.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store path');
  }
  fs.writeFileSync(tmpFile, JSON.stringify(store), 'utf8');
  fs.renameSync(tmpFile, STORE_FILE);
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, expectedHash: string, salt: string): boolean {
  const { hash } = hashPassword(password, salt);
  const hashBuf = Buffer.from(hash, 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (hashBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(hashBuf, expectedBuf);
}

function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function findStudentsByEmail(email: string): StoredStudentRecord[] {
  const normalized = email.trim().toLowerCase();
  const store = readStore();
  return Object.values(store.students)
    .filter((student) => student.email.toLowerCase() === normalized)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function findStudentByEmail(email: string): StoredStudentRecord | null {
  return findStudentsByEmail(email)[0] || null;
}

export function authenticateStudent(email: string, password: string): StoredStudentRecord | null {
  const candidates = findStudentsByEmail(email);
  for (const candidate of candidates) {
    if (verifyPassword(password, candidate.passwordHash, candidate.passwordSalt)) {
      return candidate;
    }
  }
  return null;
}

export function findStudentById(id: string): StoredStudentRecord | null {
  const store = readStore();
  return store.students[id] || null;
}

export function createStudentAccount(fullName: string, email: string, password: string): StoredStudentRecord {
  const store = readStore();
  const normalizedEmail = email.trim().toLowerCase();
  const existingMatches = Object.values(store.students).filter(
    (existing) => existing.email.toLowerCase() === normalizedEmail
  );

  if (existingMatches.length >= MAX_EMAIL_REPETITIONS) {
    throw new Error('EMAIL_LIMIT_REACHED');
  }

  const { hash, salt } = hashPassword(password);
  const id = crypto.randomUUID();
  const record: StoredStudentRecord = {
    id,
    fullName: fullName.trim(),
    email: normalizedEmail,
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: new Date().toISOString(),
    vault: createEmptyVault(),
    history: [],
  };
  store.students[id] = record;
  writeStore(store);
  return record;
}

export function getResetCountForEmail(email: string): number {
  const normalized = email.trim().toLowerCase();
  const store = readStore();
  return store.resetCountsByEmail?.[normalized] || 0;
}

export function createPasswordResetToken(email: string): {
  rawToken: string;
  tokenHash: string;
  student: StoredStudentRecord;
} {
  const normalized = email.trim().toLowerCase();
  const store = readStore();
  const count = store.resetCountsByEmail?.[normalized] || 0;
  if (count >= MAX_EMAIL_REPETITIONS) {
    throw new Error('RESET_LIMIT_REACHED');
  }

  const candidates = Object.values(store.students)
    .filter((s) => s.email.toLowerCase() === normalized)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const student = candidates[0];
  if (!student) {
    throw new Error('STUDENT_NOT_FOUND');
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashResetToken(rawToken);
  const now = Date.now();

  const nextTokens: Record<string, PasswordResetTokenRecord> = {};
  for (const [k, rec] of Object.entries(store.resetTokens || {})) {
    if (!rec.used && rec.expiresAt > now) {
      nextTokens[k] = rec;
    }
  }

  nextTokens[tokenHash] = {
    tokenHash,
    studentId: student.id,
    email: student.email,
    expiresAt: now + RESET_TOKEN_TTL_MS,
    used: false,
    createdAt: new Date().toISOString(),
  };

  store.resetTokens = nextTokens;
  writeStore(store);
  return { rawToken, tokenHash, student };
}

export function incrementResetCountForEmail(email: string): number {
  const normalized = email.trim().toLowerCase();
  const store = readStore();
  const counts = store.resetCountsByEmail || {};
  const next = (counts[normalized] || 0) + 1;
  counts[normalized] = next;
  store.resetCountsByEmail = counts;
  writeStore(store);
  return next;
}

export function revokePasswordResetToken(tokenHash: string): void {
  const store = readStore();
  if (store.resetTokens && store.resetTokens[tokenHash]) {
    delete store.resetTokens[tokenHash];
    writeStore(store);
  }
}

export function verifyPasswordResetToken(rawToken: string): {
  valid: boolean;
  email?: string;
  fullName?: string;
} {
  const tokenHash = hashResetToken(rawToken);
  const store = readStore();
  const rec = store.resetTokens?.[tokenHash];
  if (!rec || rec.used || rec.expiresAt <= Date.now()) {
    return { valid: false };
  }
  const student = store.students[rec.studentId];
  if (!student) {
    return { valid: false };
  }
  return {
    valid: true,
    email: student.email,
    fullName: student.fullName,
  };
}

export function consumePasswordResetToken(rawToken: string, newPassword: string): StoredStudentRecord {
  const tokenHash = hashResetToken(rawToken);
  const store = readStore();
  const rec = store.resetTokens?.[tokenHash];
  if (!rec || rec.used || rec.expiresAt <= Date.now()) {
    throw new Error('INVALID_OR_EXPIRED_TOKEN');
  }
  const student = store.students[rec.studentId];
  if (!student) {
    throw new Error('STUDENT_NOT_FOUND');
  }

  const { hash, salt } = hashPassword(newPassword);
  student.passwordHash = hash;
  student.passwordSalt = salt;
  rec.used = true;
  writeStore(store);
  return student;
}

export function saveStudentVault(studentId: string, vault: DocumentVaultData): DocumentVaultData {
  const store = readStore();
  const student = store.students[studentId];
  if (!student) {
    throw new Error('STUDENT_NOT_FOUND');
  }
  const updatedVault: DocumentVaultData = {
    documents: vault.documents,
    metrics: vault.metrics,
    lastSavedAt: new Date().toISOString(),
  };
  student.vault = updatedVault;
  writeStore(store);
  return updatedVault;
}

export function appendEvaluationHistory(
  studentId: string,
  result: ScholarshipEvaluationResult
): ScholarshipEvaluationResult[] {
  const store = readStore();
  const student = store.students[studentId];
  if (!student) {
    throw new Error('STUDENT_NOT_FOUND');
  }
  student.history = [result, ...student.history].slice(0, 15);
  writeStore(store);
  return student.history;
}
