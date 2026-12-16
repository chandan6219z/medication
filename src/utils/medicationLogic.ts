import type { DoseLog, Medication, Resident, StockStatus, UnitType } from '../types';

export const ALLOWED_UNIT_TYPES: readonly UnitType[] = ['Tablets', 'Capsules', 'Drops', 'ml'];
export const LOW_STOCK_SERVING_THRESHOLD = 5;

/**
 * Returns local calendar date in YYYY-MM-DD format.
 */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Converts a 24-hour "HH:MM" time input into 12-hour "08:00 AM" display format.
 * If already in 12-hour format, returns normalized uppercase AM/PM string.
 */
export function formatTimeTo12Hour(timeInput: string): string {
  const trimmed = timeInput.trim().toUpperCase();
  const twelveHourMatch = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (twelveHourMatch) {
    const h = String(Number(twelveHourMatch[1])).padStart(2, '0');
    return `${h}:${twelveHourMatch[2]} ${twelveHourMatch[3]}`;
  }
  const twentyFourMatch = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (!twentyFourMatch) {
    return trimmed;
  }
  const hours24 = Number(twentyFourMatch[1]);
  const minutes = twentyFourMatch[2];
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${String(hours12).padStart(2, '0')}:${minutes} ${period}`;
}

/**
 * Converts "08:00 AM" or "02:30 PM" to HTML <input type="time"> "HH:MM" value.
 */
export function formatTimeTo24Hour(timeStr: string): string {
  const trimmed = timeStr.trim().toUpperCase();
  const twentyFourMatch = trimmed.match(/^(\d{2}):(\d{2})$/);
  if (twentyFourMatch) {
    return trimmed;
  }
  const match = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (!match) {
    return '08:00';
  }
  let hours = Number(match[1]);
  const minutes = match[2];
  const period = match[3];
  if (period === 'PM' && hours < 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;
  return `${String(hours).padStart(2, '0')}:${minutes}`;
}

/**
 * Parses a time string ("08:00 AM", "20:00", etc.) into minutes since midnight for sorting.
 */
export function parseTimeToMinutes(timeStr: string): number {
  const normalized = formatTimeTo24Hour(timeStr);
  const [hStr, mStr] = normalized.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return 24 * 60;
  return h * 60 + m;
}

/**
 * Sorts medications chronologically by scheduled_time, then alphabetically by name.
 */
export function sortMedicationsByTime<T extends Pick<Medication, 'scheduled_time' | 'medicine_name'>>(
  meds: T[],
): T[] {
  return [...meds].sort((a, b) => {
    const diff = parseTimeToMinutes(a.scheduled_time) - parseTimeToMinutes(b.scheduled_time);
    if (diff !== 0) return diff;
    return a.medicine_name.localeCompare(b.medicine_name);
  });
}

/**
 * Calculates how many whole servings remain for a medication.
 */
export function getRemainingServings(availableQuantity: number, unitsPerServing: number): number {
  if (unitsPerServing <= 0 || availableQuantity <= 0) return 0;
  return Math.floor(availableQuantity / unitsPerServing);
}

/**
 * Determines semantic stock status:
 * - 'out': 0 available (or less than 1 full serving)
 * - 'low': <= 5 servings remaining
 * - 'healthy': > 5 servings remaining
 */
export function getStockStatus(availableQuantity: number, unitsPerServing: number): StockStatus {
  if (availableQuantity <= 0 || availableQuantity < unitsPerServing) {
    return 'out';
  }
  const servingsLeft = getRemainingServings(availableQuantity, unitsPerServing);
  if (servingsLeft <= LOW_STOCK_SERVING_THRESHOLD) {
    return 'low';
  }
  return 'healthy';
}

export function getStockLabel(status: StockStatus): string {
  switch (status) {
    case 'out':
      return 'Out of Stock — Refill Needed';
    case 'low':
      return 'Low Stock';
    case 'healthy':
      return 'Healthy Stock';
  }
}

/**
 * Computes the next available quantity after confirming a dose.
 * Throws if stock is insufficient.
 */
export function calculateDeductedQuantity(
  availableQuantity: number,
  unitsPerServing: number,
): number {
  if (unitsPerServing <= 0) {
    throw new Error('Units per serving must be greater than zero.');
  }
  if (availableQuantity <= 0 || availableQuantity < unitsPerServing) {
    throw new Error('Out of stock — please refill before confirming this dose.');
  }
  const next = Number((availableQuantity - unitsPerServing).toFixed(2));
  return Math.max(0, next);
}

/**
 * Computes new available and total_initial_quantity after a stock refill.
 */
export function calculateRefilledStock(
  currentAvailable: number,
  currentTotal: number,
  addedAmount: number,
): { available_quantity: number; total_initial_quantity: number } {
  if (!Number.isFinite(addedAmount) || addedAmount <= 0) {
    throw new Error('Refill quantity must be a positive number.');
  }
  const nextAvailable = Number((currentAvailable + addedAmount).toFixed(2));
  const nextTotal = Math.max(currentTotal, nextAvailable);
  return {
    available_quantity: nextAvailable,
    total_initial_quantity: nextTotal,
  };
}

/**
 * Computes the visual stock progress bar percentage (0–100).
 */
export function getStockPercentage(availableQuantity: number, totalInitialQuantity: number): number {
  if (totalInitialQuantity <= 0 || availableQuantity <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((availableQuantity / totalInitialQuantity) * 100)));
}

/**
 * Checks if a medication has already been confirmed today.
 */
export function findTodaysDoseLog(
  medicationId: string,
  doseLogs: DoseLog[],
  todayDate: string = getLocalDateString(),
): DoseLog | undefined {
  return doseLogs.find(
    (log) => log.medication_id === medicationId && log.date === todayDate && log.status === 'Taken',
  );
}

/**
 * Computes summary KPI metrics for the Caretaker Home dashboard.
 */
export function computeDashboardSummary(
  residents: Resident[],
  medications: Medication[],
  doseLogs: DoseLog[],
  todayDate: string = getLocalDateString(),
): {
  totalResidents: number;
  dosesPendingToday: number;
  dosesTakenToday: number;
  totalDosesToday: number;
  lowOrOutStockCount: number;
} {
  const takenMedIdsToday = new Set(
    doseLogs
      .filter((log) => log.date === todayDate && log.status === 'Taken')
      .map((log) => log.medication_id),
  );

  let dosesTakenToday = 0;
  let lowOrOutStockCount = 0;

  for (const med of medications) {
    if (takenMedIdsToday.has(med.id)) {
      dosesTakenToday += 1;
    }
    const status = getStockStatus(med.available_quantity, med.units_per_serving);
    if (status === 'low' || status === 'out') {
      lowOrOutStockCount += 1;
    }
  }

  return {
    totalResidents: residents.length,
    dosesPendingToday: Math.max(0, medications.length - dosesTakenToday),
    dosesTakenToday,
    totalDosesToday: medications.length,
    lowOrOutStockCount,
  };
}

/**
 * Computes per-resident medication progress and stock alerts.
 */
export function computeResidentProgress(
  residentId: string,
  medications: Medication[],
  doseLogs: DoseLog[],
  todayDate: string = getLocalDateString(),
): {
  totalCount: number;
  takenCount: number;
  pendingCount: number;
  lowStockCount: number;
  outOfStockCount: number;
} {
  const residentMeds = medications.filter((m) => m.resident_id === residentId);
  const takenMedIds = new Set(
    doseLogs
      .filter((l) => l.resident_id === residentId && l.date === todayDate && l.status === 'Taken')
      .map((l) => l.medication_id),
  );

  let takenCount = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const med of residentMeds) {
    if (takenMedIds.has(med.id)) takenCount += 1;
    const status = getStockStatus(med.available_quantity, med.units_per_serving);
    if (status === 'low') lowStockCount += 1;
    if (status === 'out') outOfStockCount += 1;
  }

  return {
    totalCount: residentMeds.length,
    takenCount,
    pendingCount: Math.max(0, residentMeds.length - takenCount),
    lowStockCount,
    outOfStockCount,
  };
}

/**
 * Validates Add/Edit Resident form fields (shared with backend & Firestore constraints).
 */
export function validateResidentInput(input: {
  full_name: string;
  age: number | string;
  room_number: string;
  emergency_contact?: string;
  allergies_notes?: string;
  patient_login_code: string;
  patient_pin?: string;
  requirePin?: boolean;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = input.full_name.trim();
  const room = input.room_number.trim();
  const code = input.patient_login_code.trim();
  const ageNum = typeof input.age === 'string' ? Number(input.age) : input.age;

  if (!name) {
    errors.full_name = 'Full name is required.';
  } else if (name.length > 100) {
    errors.full_name = 'Full name must be 100 characters or fewer.';
  }

  if (!Number.isFinite(ageNum) || !Number.isInteger(ageNum) || ageNum < 1 || ageNum > 130) {
    errors.age = 'Please enter a valid age between 1 and 130.';
  }

  if (!room) {
    errors.room_number = 'Room number is required.';
  } else if (room.length > 24) {
    errors.room_number = 'Room number must be 24 characters or fewer.';
  }

  if (!code) {
    errors.patient_login_code = 'Patient ID code is required.';
  } else if (code.length < 3 || code.length > 32 || !/^[A-Za-z0-9-]+$/.test(code)) {
    errors.patient_login_code = 'Patient ID must be 3–32 letters, numbers, or hyphens.';
  }

  if (input.requirePin) {
    const pin = (input.patient_pin ?? '').trim();
    if (!pin || pin.length < 4 || pin.length > 12) {
      errors.patient_pin = 'Patient PIN must be 4–12 characters.';
    }
  }

  if ((input.emergency_contact ?? '').trim().length > 160) {
    errors.emergency_contact = 'Emergency contact must be 160 characters or fewer.';
  }

  if ((input.allergies_notes ?? '').trim().length > 500) {
    errors.allergies_notes = 'Allergies and notes must be 500 characters or fewer.';
  }

  return errors;
}

/**
 * Validates Add/Edit Medication form fields (prevents negative quantities & empty values).
 */
export function validateMedicationInput(input: {
  medicine_name: string;
  dosage_per_serving: string;
  units_per_serving: number | string;
  scheduled_time: string;
  frequency: string;
  total_initial_quantity: number | string;
  available_quantity: number | string;
  unit_type: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = input.medicine_name.trim();
  const dosage = input.dosage_per_serving.trim();
  const freq = input.frequency.trim();
  const time = input.scheduled_time.trim();
  const units = Number(input.units_per_serving);
  const totalQty = Number(input.total_initial_quantity);
  const availQty = Number(input.available_quantity);

  if (!name) {
    errors.medicine_name = 'Medicine name is required.';
  } else if (name.length > 120) {
    errors.medicine_name = 'Medicine name must be 120 characters or fewer.';
  }

  if (!dosage) {
    errors.dosage_per_serving = 'Serving description is required (e.g., 1 tablet, 5 ml).';
  } else if (dosage.length > 60) {
    errors.dosage_per_serving = 'Serving description must be 60 characters or fewer.';
  }

  if (!Number.isFinite(units) || units <= 0 || units > 1000) {
    errors.units_per_serving = 'Quantity per serving must be greater than 0.';
  }

  if (!time) {
    errors.scheduled_time = 'Scheduled time is required.';
  } else {
    const formatted = formatTimeTo12Hour(time);
    if (!/^[0-9]{2}:[0-9]{2}\s?(AM|PM)$/.test(formatted)) {
      errors.scheduled_time = 'Please choose a valid time.';
    }
  }

  if (!freq) {
    errors.frequency = 'Frequency is required.';
  }

  if (!Number.isFinite(totalQty) || totalQty < 0 || totalQty > 100000) {
    errors.total_initial_quantity = 'Total stock cannot be negative.';
  }

  if (!Number.isFinite(availQty) || availQty < 0 || availQty > 100000) {
    errors.available_quantity = 'Available stock cannot be negative.';
  }

  if (!ALLOWED_UNIT_TYPES.includes(input.unit_type as UnitType)) {
    errors.unit_type = 'Please select a valid unit type.';
  }

  return errors;
}

/**
 * Generates a warm time-of-day greeting for senior residents.
 */
export function getTimeOfDayGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

/**
 * Formats an ISO timestamp into a friendly local clock string like "08:04 AM".
 */
export function formatConfirmedTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * Formats a YYYY-MM-DD date string into a warm readable label like "Dec 15, 2026".
 */
export function formatReadableDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
