export type UserRole = 'caretaker' | 'patient';

export type UnitType = 'Tablets' | 'Capsules' | 'Drops' | 'ml';

export type StockStatus = 'healthy' | 'low' | 'out';

export type DoseStatus = 'Taken' | 'Pending';

export type AuthProviderMode = 'server' | 'firebase';

export interface AuthSessionUser {
  id: string;
  name: string;
  email?: string;
  role: UserRole;
  provider: AuthProviderMode;
  residentId?: string;
  roomNumber?: string;
  patientLoginCode?: string;
}

export interface Resident {
  id: string;
  caretaker_id: string;
  full_name: string;
  age: number;
  room_number: string;
  emergency_contact: string;
  allergies_notes: string;
  patient_login_code: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Medication {
  id: string;
  resident_id: string;
  caretaker_id: string;
  medicine_name: string;
  dosage_per_serving: string;
  units_per_serving: number;
  scheduled_time: string; // e.g., "08:00 AM"
  frequency: string; // e.g., "Daily", "Morning & Night", "Twice Daily"
  total_initial_quantity: number;
  available_quantity: number;
  unit_type: UnitType;
  createdAt?: string;
  updatedAt?: string;
}

export interface DoseLog {
  id: string;
  medication_id: string;
  resident_id: string;
  caretaker_id: string;
  medicine_name: string;
  dosage_per_serving: string;
  unit_type: UnitType;
  date: string; // YYYY-MM-DD
  scheduled_time: string;
  status: DoseStatus;
  confirmed_at: string; // ISO timestamp
  quantity_deducted: number;
}

export interface ResidentFormInput {
  full_name: string;
  age: number;
  room_number: string;
  emergency_contact: string;
  allergies_notes: string;
  patient_login_code: string;
  patient_pin: string;
}

export interface MedicationFormInput {
  medicine_name: string;
  dosage_per_serving: string;
  units_per_serving: number;
  scheduled_time: string;
  frequency: string;
  total_initial_quantity: number;
  available_quantity: number;
  unit_type: UnitType;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'warning' | 'error';
  title: string;
  detail?: string;
}
