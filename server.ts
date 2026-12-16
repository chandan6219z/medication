import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import type { AuthSessionUser, DoseLog, Medication, Resident, UnitType } from './src/types.ts';
import {
  calculateDeductedQuantity,
  calculateRefilledStock,
  formatTimeTo12Hour,
  getLocalDateString,
  validateMedicationInput,
  validateResidentInput,
} from './src/utils/medicationLogic.ts';

interface StoredUser {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: 'caretaker' | 'patient';
  createdAt: string;
}

interface StoredResident extends Resident {
  pin_hash: string;
}

interface DatabaseSchema {
  users: StoredUser[];
  residents: StoredResident[];
  medications: Medication[];
  dose_logs: DoseLog[];
}

interface SessionPayload {
  userId: string;
  role: 'caretaker' | 'patient';
  residentId?: string;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  session?: SessionPayload;
}

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'carenest-db.json');
const SESSION_COOKIE = 'carenest_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Session signing key from env with secure runtime random fallback
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecret(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(secret, salt, 64);
  const expected = Buffer.from(keyHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signSessionToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.userId || !parsed.role || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    if (key) result[key] = val;
  }
  return result;
}

function createInitialSeedDatabase(): DatabaseSchema {
  const now = new Date();
  const today = getLocalDateString(now);
  const yesterdayDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const yesterday = getLocalDateString(yesterdayDate);
  const twoDaysAgoDate = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
  const twoDaysAgo = getLocalDateString(twoDaysAgoDate);

  const caretakerId = 'caretaker_demo_sarah';

  const users: StoredUser[] = [
    {
      id: caretakerId,
      name: 'Nurse Sarah Chen',
      email: 'sarah.chen@carenest.org',
      password_hash: hashSecret('carenest123'),
      role: 'caretaker',
      createdAt: twoDaysAgoDate.toISOString(),
    },
  ];

  const residents: StoredResident[] = [
    {
      id: 'res_arthur_101',
      caretaker_id: caretakerId,
      full_name: 'Mr. Arthur Pendelton',
      age: 84,
      room_number: '101',
      emergency_contact: 'Claire Pendelton (Daughter) · (555) 234-8910',
      allergies_notes: 'Penicillin allergy. Prefers taking morning pills with warm chamomile tea.',
      patient_login_code: 'CN-101',
      pin_hash: hashSecret('1010'),
      createdAt: twoDaysAgoDate.toISOString(),
      updatedAt: yesterdayDate.toISOString(),
    },
    {
      id: 'res_margaret_102',
      caretaker_id: caretakerId,
      full_name: 'Mrs. Margaret Holloway',
      age: 79,
      room_number: '102',
      emergency_contact: 'David Holloway (Son) · (555) 891-4421',
      allergies_notes: 'Mild lactose intolerance. Check seated blood pressure before evening dose.',
      patient_login_code: 'CN-102',
      pin_hash: hashSecret('1020'),
      createdAt: twoDaysAgoDate.toISOString(),
      updatedAt: yesterdayDate.toISOString(),
    },
    {
      id: 'res_harold_103',
      caretaker_id: caretakerId,
      full_name: 'Mr. Harold Takahashi',
      age: 88,
      room_number: '103',
      emergency_contact: 'Kenji Takahashi (Nephew) · (555) 402-7733',
      allergies_notes: 'No known drug allergies. Uses hearing aid on left ear; speak clearly.',
      patient_login_code: 'CN-103',
      pin_hash: hashSecret('1030'),
      createdAt: twoDaysAgoDate.toISOString(),
      updatedAt: yesterdayDate.toISOString(),
    },
    {
      id: 'res_eleanor_104',
      caretaker_id: caretakerId,
      full_name: 'Mrs. Eleanor Vance',
      age: 81,
      room_number: '104',
      emergency_contact: 'Miriam Vance (Sister) · (555) 619-3304',
      allergies_notes: 'Sulfa drug sensitivity. Takes eye drops while reclined in reading chair.',
      patient_login_code: 'CN-104',
      pin_hash: hashSecret('1040'),
      createdAt: twoDaysAgoDate.toISOString(),
      updatedAt: yesterdayDate.toISOString(),
    },
  ];

  const medications: Medication[] = [
    // Mr. Arthur Pendelton (Room 101) — 1 taken today, 1 healthy pending, 1 LOW STOCK pending
    {
      id: 'med_arthur_amlodipine',
      resident_id: 'res_arthur_101',
      caretaker_id: caretakerId,
      medicine_name: 'Amlodipine 5mg',
      dosage_per_serving: '1 tablet',
      units_per_serving: 1,
      scheduled_time: '08:00 AM',
      frequency: 'Daily',
      total_initial_quantity: 30,
      available_quantity: 22,
      unit_type: 'Tablets',
      createdAt: twoDaysAgoDate.toISOString(),
      updatedAt: now.toISOString(),
    },
    {
      id: 'med_arthur_vitd',
      resident_id: 'res_arthur_101',
      caretaker_id: caretakerId,
      medicine_name: 'Vitamin D3 1000 IU',
      dosage_per_serving: '1 capsule',
      units_per_serving: 1,
      scheduled_time: '01:00 PM',
      frequency: 'Daily',
      total_initial_quantity: 30,
      available_quantity: 4,
      unit_type: 'Capsules',
      createdAt: twoDaysAgoDate.toISOString(),
      updatedAt: yesterdayDate.toISOString(),
    },
    {
      id: 'med_arthur_atorvastatin',
      resident_id: 'res_arthur_101',
      caretaker_id: caretakerId,
      medicine_name: 'Atorvastatin 10mg',
      dosage_per_serving: '1 tablet',
      units_per_serving: 1,
      scheduled_time: '08:30 PM',
      frequency: 'Nightly',
      total_initial_quantity: 30,
      available_quantity: 18,
      unit_type: 'Tablets',
      createdAt: twoDaysAgoDate.toISOString(),
      updatedAt: yesterdayDate.toISOString(),
    },

    // Mrs. Margaret Holloway (Room 102) — 1 taken today, 1 low stock liquid
    {
      id: 'med_margaret_metformin',
      resident_id: 'res_margaret_102',
      caretaker_id: caretakerId,
      medicine_name: 'Metformin 500mg',
      dosage_per_serving: '1 tablet',
      units_per_serving: 1,
      scheduled_time: '08:30 AM',
      frequency: 'Morning & Night',
      total_initial_quantity: 60,
      available_quantity: 41,
      unit_type: 'Tablets',
      createdAt: twoDaysAgoDate.toISOString(),
      updatedAt: now.toISOString(),
    },
    {
      id: 'med_margaret_calcium',
      resident_id: 'res_margaret_102',
      caretaker_id: caretakerId,
      medicine_name: 'Calcium Citrate Oral Solution',
      dosage_per_serving: '5 ml',
      units_per_serving: 5,
      scheduled_time: '02:00 PM',
      frequency: 'Daily',
      total_initial_quantity: 150,
      available_quantity: 20,
      unit_type: 'ml',
      createdAt: twoDaysAgoDate.toISOString(),
      updatedAt: yesterdayDate.toISOString(),
    },
    {
      id: 'med_margaret_lisinopril',
      resident_id: 'res_margaret_102',
      caretaker_id: caretakerId,
      medicine_name: 'Lisinopril 10mg',
      dosage_per_serving: '1 tablet',
      units_per_serving: 1,
      scheduled_time: '08:00 PM',
      frequency: 'Daily',
      total_initial_quantity: 30,
      available_quantity: 19,
      unit_type: 'Tablets',
      createdAt: twoDaysAgoDate.toISOString(),
      updatedAt: yesterdayDate.toISOString(),
    },

    // Mr. Harold Takahashi (Room 103) — includes 1 low stock (1 tablet left!)
    {
      id: 'med_harold_donepezil',
      resident_id: 'res_harold_103',
      caretaker_id: caretakerId,
      medicine_name: 'Donepezil 5mg',
      dosage_per_serving: '1 tablet',
      units_per_serving: 1,
      scheduled_time: '09:00 AM',
      frequency: 'Daily',
      total_initial_quantity: 30,
      available_quantity: 16,
      unit_type: 'Tablets',
      createdAt: twoDaysAgoDate.toISOString(),
      updatedAt: yesterdayDate.toISOString(),
    },
    {
      id: 'med_harold_aspirin',
      resident_id: 'res_harold_103',
      caretaker_id: caretakerId,
      medicine_name: 'Low-Dose Aspirin 81mg',
      dosage_per_serving: '1 tablet',
      units_per_serving: 1,
      scheduled_time: '12:30 PM',
      frequency: 'Daily',
      total_initial_quantity: 30,
      available_quantity: 1,
      unit_type: 'Tablets',
      createdAt: twoDaysAgoDate.toISOString(),
      updatedAt: yesterdayDate.toISOString(),
    },

    // Mrs. Eleanor Vance (Room 104) — includes eye drops + healthy tablets
    {
      id: 'med_eleanor_levothyroxine',
      resident_id: 'res_eleanor_104',
      caretaker_id: caretakerId,
      medicine_name: 'Levothyroxine 50mcg',
      dosage_per_serving: '1 tablet',
      units_per_serving: 1,
      scheduled_time: '07:30 AM',
      frequency: 'Daily',
      total_initial_quantity: 30,
      available_quantity: 25,
      unit_type: 'Tablets',
      createdAt: twoDaysAgoDate.toISOString(),
      updatedAt: now.toISOString(),
    },
    {
      id: 'med_eleanor_eyedrops',
      resident_id: 'res_eleanor_104',
      caretaker_id: caretakerId,
      medicine_name: 'Latanoprost Eye Drops',
      dosage_per_serving: '2 drops',
      units_per_serving: 2,
      scheduled_time: '09:00 PM',
      frequency: 'Nightly',
      total_initial_quantity: 60,
      available_quantity: 34,
      unit_type: 'Drops',
      createdAt: twoDaysAgoDate.toISOString(),
      updatedAt: yesterdayDate.toISOString(),
    },
  ];

  const todayMorning805 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 8, 5).toISOString();
  const todayMorning835 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 8, 35).toISOString();
  const todayMorning736 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 7, 36).toISOString();
  const yesterdayMorning804 = new Date(
    yesterdayDate.getFullYear(),
    yesterdayDate.getMonth(),
    yesterdayDate.getDate(),
    8,
    4,
  ).toISOString();
  const yesterdayAfternoon110 = new Date(
    yesterdayDate.getFullYear(),
    yesterdayDate.getMonth(),
    yesterdayDate.getDate(),
    13,
    10,
  ).toISOString();
  const yesterdayEvening832 = new Date(
    yesterdayDate.getFullYear(),
    yesterdayDate.getMonth(),
    yesterdayDate.getDate(),
    20,
    32,
  ).toISOString();
  const twoDaysMorning808 = new Date(
    twoDaysAgoDate.getFullYear(),
    twoDaysAgoDate.getMonth(),
    twoDaysAgoDate.getDate(),
    8,
    8,
  ).toISOString();

  const dose_logs: DoseLog[] = [
    {
      id: 'log_seed_1',
      medication_id: 'med_arthur_amlodipine',
      resident_id: 'res_arthur_101',
      caretaker_id: caretakerId,
      medicine_name: 'Amlodipine 5mg',
      dosage_per_serving: '1 tablet',
      unit_type: 'Tablets',
      date: today,
      scheduled_time: '08:00 AM',
      status: 'Taken',
      confirmed_at: todayMorning805,
      quantity_deducted: 1,
    },
    {
      id: 'log_seed_2',
      medication_id: 'med_margaret_metformin',
      resident_id: 'res_margaret_102',
      caretaker_id: caretakerId,
      medicine_name: 'Metformin 500mg',
      dosage_per_serving: '1 tablet',
      unit_type: 'Tablets',
      date: today,
      scheduled_time: '08:30 AM',
      status: 'Taken',
      confirmed_at: todayMorning835,
      quantity_deducted: 1,
    },
    {
      id: 'log_seed_3',
      medication_id: 'med_eleanor_levothyroxine',
      resident_id: 'res_eleanor_104',
      caretaker_id: caretakerId,
      medicine_name: 'Levothyroxine 50mcg',
      dosage_per_serving: '1 tablet',
      unit_type: 'Tablets',
      date: today,
      scheduled_time: '07:30 AM',
      status: 'Taken',
      confirmed_at: todayMorning736,
      quantity_deducted: 1,
    },
    {
      id: 'log_seed_4',
      medication_id: 'med_arthur_amlodipine',
      resident_id: 'res_arthur_101',
      caretaker_id: caretakerId,
      medicine_name: 'Amlodipine 5mg',
      dosage_per_serving: '1 tablet',
      unit_type: 'Tablets',
      date: yesterday,
      scheduled_time: '08:00 AM',
      status: 'Taken',
      confirmed_at: yesterdayMorning804,
      quantity_deducted: 1,
    },
    {
      id: 'log_seed_5',
      medication_id: 'med_arthur_vitd',
      resident_id: 'res_arthur_101',
      caretaker_id: caretakerId,
      medicine_name: 'Vitamin D3 1000 IU',
      dosage_per_serving: '1 capsule',
      unit_type: 'Capsules',
      date: yesterday,
      scheduled_time: '01:00 PM',
      status: 'Taken',
      confirmed_at: yesterdayAfternoon110,
      quantity_deducted: 1,
    },
    {
      id: 'log_seed_6',
      medication_id: 'med_arthur_atorvastatin',
      resident_id: 'res_arthur_101',
      caretaker_id: caretakerId,
      medicine_name: 'Atorvastatin 10mg',
      dosage_per_serving: '1 tablet',
      unit_type: 'Tablets',
      date: yesterday,
      scheduled_time: '08:30 PM',
      status: 'Taken',
      confirmed_at: yesterdayEvening832,
      quantity_deducted: 1,
    },
    {
      id: 'log_seed_7',
      medication_id: 'med_arthur_amlodipine',
      resident_id: 'res_arthur_101',
      caretaker_id: caretakerId,
      medicine_name: 'Amlodipine 5mg',
      dosage_per_serving: '1 tablet',
      unit_type: 'Tablets',
      date: twoDaysAgo,
      scheduled_time: '08:00 AM',
      status: 'Taken',
      confirmed_at: twoDaysMorning808,
      quantity_deducted: 1,
    },
  ];

  return { users, residents, medications, dose_logs };
}

function loadDatabase(): DatabaseSchema {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const seed = createInitialSeedDatabase();
    saveDatabase(seed);
    return seed;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as DatabaseSchema;
    if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.residents)) {
      const seed = createInitialSeedDatabase();
      saveDatabase(seed);
      return seed;
    }
    return parsed;
  } catch (err) {
    console.error('Failed to read database file, reinitializing:', err);
    const seed = createInitialSeedDatabase();
    saveDatabase(seed);
    return seed;
  }
}

function saveDatabase(data: DatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

function stripResidentPin(resident: StoredResident): Resident {
  const { pin_hash: _ignored, ...publicFields } = resident;
  return publicFields;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '');
  const isHttps = req.secure || forwardedProto.includes('https');
  const attrs = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
    'SameSite=None',
    'Secure',
    ...(isHttps ? ['Partitioned'] : []),
  ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; Path=/; HttpOnly; Max-Age=0; SameSite=None; Secure`,
  );
}

function extractSession(req: Request): SessionPayload | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    const verified = verifySessionToken(bearer);
    if (verified) return verified;
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE];
  if (cookieToken) {
    return verifySessionToken(cookieToken);
  }
  return null;
}

function verifyCsrfHeader(req: Request, res: Response, next: NextFunction): void {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const requestedWith = req.headers['x-requested-with'];
    const origin = req.headers.origin;
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const originMatchesHost =
      typeof origin === 'string' &&
      typeof host === 'string' &&
      (() => {
        try {
          return new URL(origin).host === host;
        } catch {
          return false;
        }
      })();

    if (requestedWith !== 'CareNest' && !originMatchesHost) {
      res.status(403).json({ error: 'Forbidden request origin.' });
      return;
    }
  }
  next();
}

function requireSession(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const session = extractSession(req);
  if (!session) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  req.session = session;
  next();
}

function requireCaretaker(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  requireSession(req, res, () => {
    if (req.session?.role !== 'caretaker') {
      res.status(403).json({ error: 'Caretaker access is required for this action.' });
      return;
    }
    next();
  });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));

  // Ensure DB is initialized on first boot
  let db = loadDatabase();

  app.use('/api', verifyCsrfHeader);

  // Auth: Current session
  app.get('/api/auth/me', (req: Request, res: Response) => {
    const session = extractSession(req);
    if (!session) {
      res.json({ user: null });
      return;
    }
    db = loadDatabase();
    if (session.role === 'caretaker') {
      const user = db.users.find((u) => u.id === session.userId && u.role === 'caretaker');
      if (!user) {
        res.json({ user: null });
        return;
      }
      const sessionUser: AuthSessionUser = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: 'caretaker',
        provider: 'server',
      };
      res.json({ user: sessionUser });
      return;
    }

    const resident = db.residents.find((r) => r.id === session.residentId);
    if (!resident) {
      res.json({ user: null });
      return;
    }
    const patientUser: AuthSessionUser = {
      id: resident.id,
      name: resident.full_name,
      role: 'patient',
      provider: 'server',
      residentId: resident.id,
      roomNumber: resident.room_number,
      patientLoginCode: resident.patient_login_code,
    };
    res.json({ user: patientUser });
  });

  // Auth: Quick Demo Login (Caretaker or Patient)
  app.post('/api/auth/demo', (req: Request, res: Response) => {
    const role = req.body?.role;
    db = loadDatabase();

    if (role === 'caretaker') {
      const demoCaretaker = db.users.find((u) => u.id === 'caretaker_demo_sarah') || db.users[0];
      if (!demoCaretaker) {
        res.status(404).json({ error: 'Demo caretaker account not available.' });
        return;
      }
      const payload: SessionPayload = {
        userId: demoCaretaker.id,
        role: 'caretaker',
        exp: Date.now() + SESSION_TTL_MS,
      };
      const token = signSessionToken(payload);
      setSessionCookie(req, res, token);
      const user: AuthSessionUser = {
        id: demoCaretaker.id,
        name: demoCaretaker.name,
        email: demoCaretaker.email,
        role: 'caretaker',
        provider: 'server',
      };
      res.json({ user, token });
      return;
    }

    if (role === 'patient') {
      const demoResident =
        db.residents.find((r) => r.id === 'res_arthur_101') || db.residents[0];
      if (!demoResident) {
        res.status(404).json({ error: 'Demo resident profile not available.' });
        return;
      }
      const payload: SessionPayload = {
        userId: demoResident.id,
        role: 'patient',
        residentId: demoResident.id,
        exp: Date.now() + SESSION_TTL_MS,
      };
      const token = signSessionToken(payload);
      setSessionCookie(req, res, token);
      const user: AuthSessionUser = {
        id: demoResident.id,
        name: demoResident.full_name,
        role: 'patient',
        provider: 'server',
        residentId: demoResident.id,
        roomNumber: demoResident.room_number,
        patientLoginCode: demoResident.patient_login_code,
      };
      res.json({ user, token });
      return;
    }

    res.status(400).json({ error: 'Invalid demo role requested.' });
  });

  // Auth: Caretaker Sign Up
  app.post('/api/auth/caretaker/signup', (req: Request, res: Response) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!name || name.length > 100) {
      res.status(400).json({ error: 'Please enter your full name (1–100 characters).' });
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    db = loadDatabase();
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const newUser: StoredUser = {
      id: `caretaker_${crypto.randomBytes(6).toString('hex')}`,
      name,
      email,
      password_hash: hashSecret(password),
      role: 'caretaker',
      createdAt: new Date().toISOString(),
    };

    db.users.push(newUser);
    saveDatabase(db);

    const payload: SessionPayload = {
      userId: newUser.id,
      role: 'caretaker',
      exp: Date.now() + SESSION_TTL_MS,
    };
    const token = signSessionToken(payload);
    setSessionCookie(req, res, token);

    const user: AuthSessionUser = {
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
      role: 'caretaker',
      provider: 'server',
    };
    res.status(201).json({ user, token });
  });

  // Auth: Caretaker Login
  app.post('/api/auth/caretaker/login', (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    db = loadDatabase();
    const user = db.users.find((u) => u.email.toLowerCase() === email && u.role === 'caretaker');
    if (!user || !verifySecret(password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const payload: SessionPayload = {
      userId: user.id,
      role: 'caretaker',
      exp: Date.now() + SESSION_TTL_MS,
    };
    const token = signSessionToken(payload);
    setSessionCookie(req, res, token);

    const sessionUser: AuthSessionUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: 'caretaker',
      provider: 'server',
    };
    res.json({ user: sessionUser, token });
  });

  // Auth: Patient (Resident) Login by Name / Room Number / Patient ID + PIN
  app.post('/api/auth/patient/login', (req: Request, res: Response) => {
    const identifier =
      typeof req.body?.identifier === 'string' ? req.body.identifier.trim().toLowerCase() : '';
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';

    if (!identifier || !pin) {
      res.status(400).json({ error: 'Please enter your Name, Room Number, or Patient ID and PIN.' });
      return;
    }

    db = loadDatabase();
    const candidates = db.residents.filter(
      (r) =>
        r.patient_login_code.toLowerCase() === identifier ||
        r.room_number.toLowerCase() === identifier ||
        r.full_name.toLowerCase() === identifier ||
        r.full_name.toLowerCase().includes(identifier),
    );

    const matched = candidates.find((r) => verifySecret(pin, r.pin_hash));
    if (!matched) {
      res.status(401).json({ error: 'We could not match that Room/ID and PIN. Please ask your caretaker.' });
      return;
    }

    const payload: SessionPayload = {
      userId: matched.id,
      role: 'patient',
      residentId: matched.id,
      exp: Date.now() + SESSION_TTL_MS,
    };
    const token = signSessionToken(payload);
    setSessionCookie(req, res, token);

    const user: AuthSessionUser = {
      id: matched.id,
      name: matched.full_name,
      role: 'patient',
      provider: 'server',
      residentId: matched.id,
      roomNumber: matched.room_number,
      patientLoginCode: matched.patient_login_code,
    };
    res.json({ user, token });
  });

  // Auth: Logout
  app.post('/api/auth/logout', (_req: Request, res: Response) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // Caretaker Workspace: Residents, Medications, Dose Logs scoped to authenticated caretaker
  app.get('/api/workspace', requireCaretaker, (req: AuthenticatedRequest, res: Response) => {
    db = loadDatabase();
    const caretakerId = req.session!.userId;
    const residents = db.residents
      .filter((r) => r.caretaker_id === caretakerId)
      .map(stripResidentPin);
    const residentIds = new Set(residents.map((r) => r.id));
    const medications = db.medications.filter(
      (m) => m.caretaker_id === caretakerId && residentIds.has(m.resident_id),
    );
    const doseLogs = db.dose_logs
      .filter((l) => l.caretaker_id === caretakerId && residentIds.has(l.resident_id))
      .sort((a, b) => b.confirmed_at.localeCompare(a.confirmed_at));

    res.json({ residents, medications, doseLogs });
  });

  // Patient Read-Only Dashboard
  app.get('/api/patient/dashboard', requireSession, (req: AuthenticatedRequest, res: Response) => {
    if (req.session!.role !== 'patient' || !req.session!.residentId) {
      res.status(403).json({ error: 'Patient access required.' });
      return;
    }
    db = loadDatabase();
    const resident = db.residents.find((r) => r.id === req.session!.residentId);
    if (!resident) {
      res.status(404).json({ error: 'Resident record not found.' });
      return;
    }
    const medications = db.medications.filter((m) => m.resident_id === resident.id);
    const doseLogs = db.dose_logs
      .filter((l) => l.resident_id === resident.id)
      .sort((a, b) => b.confirmed_at.localeCompare(a.confirmed_at));

    res.json({
      resident: stripResidentPin(resident),
      medications,
      doseLogs,
    });
  });

  // Caretaker: Add Resident
  app.post('/api/residents', requireCaretaker, (req: AuthenticatedRequest, res: Response) => {
    const input = {
      full_name: String(req.body?.full_name ?? ''),
      age: Number(req.body?.age),
      room_number: String(req.body?.room_number ?? ''),
      emergency_contact: String(req.body?.emergency_contact ?? ''),
      allergies_notes: String(req.body?.allergies_notes ?? ''),
      patient_login_code: String(req.body?.patient_login_code ?? ''),
      patient_pin: String(req.body?.patient_pin ?? ''),
      requirePin: true,
    };

    const errors = validateResidentInput(input);
    const firstError = Object.values(errors)[0];
    if (firstError) {
      res.status(400).json({ error: firstError, fieldErrors: errors });
      return;
    }

    db = loadDatabase();
    const normalizedCode = input.patient_login_code.trim().toUpperCase();
    if (db.residents.some((r) => r.patient_login_code.toUpperCase() === normalizedCode)) {
      res.status(409).json({ error: 'That Patient ID code is already assigned to another resident.' });
      return;
    }

    const now = new Date().toISOString();
    const newResident: StoredResident = {
      id: `res_${crypto.randomBytes(6).toString('hex')}`,
      caretaker_id: req.session!.userId,
      full_name: input.full_name.trim(),
      age: input.age,
      room_number: input.room_number.trim(),
      emergency_contact: input.emergency_contact.trim(),
      allergies_notes: input.allergies_notes.trim(),
      patient_login_code: normalizedCode,
      pin_hash: hashSecret(input.patient_pin.trim()),
      createdAt: now,
      updatedAt: now,
    };

    db.residents.push(newResident);
    saveDatabase(db);
    res.status(201).json({ resident: stripResidentPin(newResident) });
  });

  // Caretaker: Add Medication for a Resident
  app.post(
    '/api/residents/:residentId/medications',
    requireCaretaker,
    (req: AuthenticatedRequest, res: Response) => {
      db = loadDatabase();
      const resident = db.residents.find(
        (r) => r.id === req.params.residentId && r.caretaker_id === req.session!.userId,
      );
      if (!resident) {
        res.status(404).json({ error: 'Resident not found.' });
        return;
      }

      const input = {
        medicine_name: String(req.body?.medicine_name ?? ''),
        dosage_per_serving: String(req.body?.dosage_per_serving ?? ''),
        units_per_serving: Number(req.body?.units_per_serving),
        scheduled_time: String(req.body?.scheduled_time ?? ''),
        frequency: String(req.body?.frequency ?? ''),
        total_initial_quantity: Number(req.body?.total_initial_quantity),
        available_quantity: Number(req.body?.available_quantity),
        unit_type: String(req.body?.unit_type ?? ''),
      };

      const errors = validateMedicationInput(input);
      const firstError = Object.values(errors)[0];
      if (firstError) {
        res.status(400).json({ error: firstError, fieldErrors: errors });
        return;
      }

      const now = new Date().toISOString();
      const medication: Medication = {
        id: `med_${crypto.randomBytes(6).toString('hex')}`,
        resident_id: resident.id,
        caretaker_id: req.session!.userId,
        medicine_name: input.medicine_name.trim(),
        dosage_per_serving: input.dosage_per_serving.trim(),
        units_per_serving: input.units_per_serving,
        scheduled_time: formatTimeTo12Hour(input.scheduled_time),
        frequency: input.frequency.trim(),
        total_initial_quantity: Math.max(input.total_initial_quantity, input.available_quantity),
        available_quantity: input.available_quantity,
        unit_type: input.unit_type as UnitType,
        createdAt: now,
        updatedAt: now,
      };

      db.medications.push(medication);
      saveDatabase(db);
      res.status(201).json({ medication });
    },
  );

  // Caretaker: Edit Medication
  app.put(
    '/api/medications/:medicationId',
    requireCaretaker,
    (req: AuthenticatedRequest, res: Response) => {
      db = loadDatabase();
      const index = db.medications.findIndex(
        (m) => m.id === req.params.medicationId && m.caretaker_id === req.session!.userId,
      );
      if (index === -1) {
        res.status(404).json({ error: 'Medication not found.' });
        return;
      }

      const input = {
        medicine_name: String(req.body?.medicine_name ?? ''),
        dosage_per_serving: String(req.body?.dosage_per_serving ?? ''),
        units_per_serving: Number(req.body?.units_per_serving),
        scheduled_time: String(req.body?.scheduled_time ?? ''),
        frequency: String(req.body?.frequency ?? ''),
        total_initial_quantity: Number(req.body?.total_initial_quantity),
        available_quantity: Number(req.body?.available_quantity),
        unit_type: String(req.body?.unit_type ?? ''),
      };

      const errors = validateMedicationInput(input);
      const firstError = Object.values(errors)[0];
      if (firstError) {
        res.status(400).json({ error: firstError, fieldErrors: errors });
        return;
      }

      const existing = db.medications[index];
      const updated: Medication = {
        ...existing,
        medicine_name: input.medicine_name.trim(),
        dosage_per_serving: input.dosage_per_serving.trim(),
        units_per_serving: input.units_per_serving,
        scheduled_time: formatTimeTo12Hour(input.scheduled_time),
        frequency: input.frequency.trim(),
        total_initial_quantity: Math.max(input.total_initial_quantity, input.available_quantity),
        available_quantity: input.available_quantity,
        unit_type: input.unit_type as UnitType,
        updatedAt: new Date().toISOString(),
      };

      db.medications[index] = updated;
      saveDatabase(db);
      res.json({ medication: updated });
    },
  );

  // Caretaker: Delete Medication
  app.delete(
    '/api/medications/:medicationId',
    requireCaretaker,
    (req: AuthenticatedRequest, res: Response) => {
      db = loadDatabase();
      const index = db.medications.findIndex(
        (m) => m.id === req.params.medicationId && m.caretaker_id === req.session!.userId,
      );
      if (index === -1) {
        res.status(404).json({ error: 'Medication not found.' });
        return;
      }
      const [removed] = db.medications.splice(index, 1);
      saveDatabase(db);
      res.json({ deletedId: removed.id });
    },
  );

  // Caretaker: Refill Medication Stock
  app.post(
    '/api/medications/:medicationId/refill',
    requireCaretaker,
    (req: AuthenticatedRequest, res: Response) => {
      db = loadDatabase();
      const index = db.medications.findIndex(
        (m) => m.id === req.params.medicationId && m.caretaker_id === req.session!.userId,
      );
      if (index === -1) {
        res.status(404).json({ error: 'Medication not found.' });
        return;
      }

      const addedAmount = Number(req.body?.added_amount);
      if (!Number.isFinite(addedAmount) || addedAmount <= 0 || addedAmount > 50000) {
        res.status(400).json({ error: 'Please enter a valid positive refill quantity.' });
        return;
      }

      const med = db.medications[index];
      const nextStock = calculateRefilledStock(
        med.available_quantity,
        med.total_initial_quantity,
        addedAmount,
      );

      const updated: Medication = {
        ...med,
        available_quantity: nextStock.available_quantity,
        total_initial_quantity: nextStock.total_initial_quantity,
        updatedAt: new Date().toISOString(),
      };

      db.medications[index] = updated;
      saveDatabase(db);
      res.json({ medication: updated });
    },
  );

  // Caretaker: Confirm Dose Given (Automatic Stock Deduction + Immutable Log)
  app.post(
    '/api/medications/:medicationId/confirm',
    requireCaretaker,
    (req: AuthenticatedRequest, res: Response) => {
      db = loadDatabase();
      const index = db.medications.findIndex(
        (m) => m.id === req.params.medicationId && m.caretaker_id === req.session!.userId,
      );
      if (index === -1) {
        res.status(404).json({ error: 'Medication not found.' });
        return;
      }

      const med = db.medications[index];
      const dateStr =
        typeof req.body?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.date)
          ? req.body.date
          : getLocalDateString();

      const alreadyConfirmed = db.dose_logs.some(
        (l) => l.medication_id === med.id && l.date === dateStr && l.status === 'Taken',
      );
      if (alreadyConfirmed) {
        res.status(409).json({ error: 'This dose has already been confirmed for today.' });
        return;
      }

      let nextAvailable: number;
      try {
        nextAvailable = calculateDeductedQuantity(med.available_quantity, med.units_per_serving);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Insufficient stock to confirm dose.',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const updatedMed: Medication = {
        ...med,
        available_quantity: nextAvailable,
        updatedAt: nowIso,
      };
      db.medications[index] = updatedMed;

      const doseLog: DoseLog = {
        id: `log_${crypto.randomBytes(6).toString('hex')}`,
        medication_id: med.id,
        resident_id: med.resident_id,
        caretaker_id: req.session!.userId,
        medicine_name: med.medicine_name,
        dosage_per_serving: med.dosage_per_serving,
        unit_type: med.unit_type,
        date: dateStr,
        scheduled_time: med.scheduled_time,
        status: 'Taken',
        confirmed_at: nowIso,
        quantity_deducted: med.units_per_serving,
      };
      db.dose_logs.unshift(doseLog);
      saveDatabase(db);

      res.status(201).json({ medication: updatedMed, doseLog });
    },
  );

  // Mount Vite middleware in dev or serve built assets in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CareNest server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
