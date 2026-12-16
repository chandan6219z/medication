import type {
  AuthSessionUser,
  DoseLog,
  Medication,
  MedicationFormInput,
  Resident,
  ResidentFormInput,
} from '../types';

let inMemoryBearerToken: string | null = null;

export function setInMemoryToken(token: string | null) {
  inMemoryBearerToken = token;
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'CareNest');
  if (inMemoryBearerToken) {
    headers.set('Authorization', `Bearer ${inMemoryBearerToken}`);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchSession(): Promise<{ user: AuthSessionUser | null }> {
  return apiRequest<{ user: AuthSessionUser | null }>('/api/auth/me');
}

export async function caretakerLogin(email: string, password: string): Promise<{
  user: AuthSessionUser;
  token: string;
}> {
  const res = await apiRequest<{ user: AuthSessionUser; token: string }>('/api/auth/caretaker/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  setInMemoryToken(res.token);
  return res;
}

export async function caretakerSignup(name: string, email: string, password: string): Promise<{
  user: AuthSessionUser;
  token: string;
}> {
  const res = await apiRequest<{ user: AuthSessionUser; token: string }>('/api/auth/caretaker/signup', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
  setInMemoryToken(res.token);
  return res;
}

export async function patientLogin(identifier: string, pin: string): Promise<{
  user: AuthSessionUser;
  token: string;
}> {
  const res = await apiRequest<{ user: AuthSessionUser; token: string }>('/api/auth/patient/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, pin }),
  });
  setInMemoryToken(res.token);
  return res;
}

export async function demoLogin(role: 'caretaker' | 'patient'): Promise<{
  user: AuthSessionUser;
  token: string;
}> {
  const res = await apiRequest<{ user: AuthSessionUser; token: string }>('/api/auth/demo', {
    method: 'POST',
    body: JSON.stringify({ role }),
  });
  setInMemoryToken(res.token);
  return res;
}

export async function logoutServerSession(): Promise<void> {
  await apiRequest('/api/auth/logout', { method: 'POST' });
  setInMemoryToken(null);
}

export async function fetchCaretakerWorkspace(): Promise<{
  residents: Resident[];
  medications: Medication[];
  doseLogs: DoseLog[];
}> {
  return apiRequest('/api/workspace');
}

export async function fetchPatientDashboard(): Promise<{
  resident: Resident;
  medications: Medication[];
  doseLogs: DoseLog[];
}> {
  return apiRequest('/api/patient/dashboard');
}

export async function createServerResident(input: ResidentFormInput): Promise<{ resident: Resident }> {
  return apiRequest('/api/residents', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function createServerMedication(
  residentId: string,
  input: MedicationFormInput,
): Promise<{ medication: Medication }> {
  return apiRequest(`/api/residents/${encodeURIComponent(residentId)}/medications`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateServerMedication(
  medicationId: string,
  input: MedicationFormInput,
): Promise<{ medication: Medication }> {
  return apiRequest(`/api/medications/${encodeURIComponent(medicationId)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function deleteServerMedication(medicationId: string): Promise<{ deletedId: string }> {
  return apiRequest(`/api/medications/${encodeURIComponent(medicationId)}`, {
    method: 'DELETE',
  });
}

export async function refillServerMedication(
  medicationId: string,
  addedAmount: number,
): Promise<{ medication: Medication }> {
  return apiRequest(`/api/medications/${encodeURIComponent(medicationId)}/refill`, {
    method: 'POST',
    body: JSON.stringify({ added_amount: addedAmount }),
  });
}

export async function confirmServerDose(
  medicationId: string,
  localDate: string,
): Promise<{ medication: Medication; doseLog: DoseLog }> {
  return apiRequest(`/api/medications/${encodeURIComponent(medicationId)}/confirm`, {
    method: 'POST',
    body: JSON.stringify({ date: localDate }),
  });
}
