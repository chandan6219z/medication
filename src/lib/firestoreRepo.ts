import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { DoseLog, Medication, MedicationFormInput, Resident, ResidentFormInput } from '../types';
import {
  calculateDeductedQuantity,
  calculateRefilledStock,
  formatTimeTo12Hour,
  getLocalDateString,
} from '../utils/medicationLogic';

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function ensureFirestoreUserProfile(): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: user.uid,
        name: (user.displayName || 'CareNest Caretaker').slice(0, 100),
        email: (user.email || 'caretaker@carenest.org').slice(0, 160),
        role: 'caretaker',
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadFirestoreWorkspace(uid: string): Promise<{
  residents: Resident[];
  medications: Medication[];
  doseLogs: DoseLog[];
}> {
  try {
    const resQuery = query(collection(db, 'residents'), where('caretaker_id', '==', uid), limit(100));
    const medQuery = query(collection(db, 'medications'), where('caretaker_id', '==', uid), limit(250));
    const logQuery = query(collection(db, 'dose_logs'), where('caretaker_id', '==', uid), limit(300));

    const [resSnap, medSnap, logSnap] = await Promise.all([
      getDocs(resQuery),
      getDocs(medQuery),
      getDocs(logQuery),
    ]);

    const residents: Resident[] = resSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        caretaker_id: String(data.caretaker_id),
        full_name: String(data.full_name),
        age: Number(data.age),
        room_number: String(data.room_number),
        emergency_contact: String(data.emergency_contact ?? ''),
        allergies_notes: String(data.allergies_notes ?? ''),
        patient_login_code: String(data.patient_login_code),
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });

    const medications: Medication[] = medSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        resident_id: String(data.resident_id),
        caretaker_id: String(data.caretaker_id),
        medicine_name: String(data.medicine_name),
        dosage_per_serving: String(data.dosage_per_serving),
        units_per_serving: Number(data.units_per_serving),
        scheduled_time: String(data.scheduled_time),
        frequency: String(data.frequency),
        total_initial_quantity: Number(data.total_initial_quantity),
        available_quantity: Number(data.available_quantity),
        unit_type: data.unit_type,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });

    const doseLogs: DoseLog[] = logSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          medication_id: String(data.medication_id),
          resident_id: String(data.resident_id),
          caretaker_id: String(data.caretaker_id),
          medicine_name: String(data.medicine_name),
          dosage_per_serving: String(data.dosage_per_serving),
          unit_type: data.unit_type,
          date: String(data.date),
          scheduled_time: String(data.scheduled_time),
          status: data.status,
          confirmed_at: toIsoString(data.confirmed_at),
          quantity_deducted: Number(data.quantity_deducted),
        };
      })
      .sort((a, b) => b.confirmed_at.localeCompare(a.confirmed_at));

    return { residents, medications, doseLogs };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'residents');
  }
}

export async function createFirestoreResident(
  uid: string,
  input: ResidentFormInput,
): Promise<Resident> {
  const id = makeDocId('res');
  const path = `residents/${id}`;
  try {
    const payload = {
      caretaker_id: uid,
      full_name: input.full_name.trim().slice(0, 100),
      age: Number(input.age),
      room_number: input.room_number.trim().slice(0, 24),
      emergency_contact: input.emergency_contact.trim().slice(0, 160),
      allergies_notes: input.allergies_notes.trim().slice(0, 500),
      patient_login_code: input.patient_login_code.trim().toUpperCase().slice(0, 32),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'residents', id), payload);
    const now = new Date().toISOString();
    return {
      id,
      caretaker_id: uid,
      full_name: payload.full_name,
      age: payload.age,
      room_number: payload.room_number,
      emergency_contact: payload.emergency_contact,
      allergies_notes: payload.allergies_notes,
      patient_login_code: payload.patient_login_code,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createFirestoreMedication(
  uid: string,
  residentId: string,
  input: MedicationFormInput,
): Promise<Medication> {
  const id = makeDocId('med');
  const path = `medications/${id}`;
  try {
    const payload = {
      resident_id: residentId,
      caretaker_id: uid,
      medicine_name: input.medicine_name.trim().slice(0, 120),
      dosage_per_serving: input.dosage_per_serving.trim().slice(0, 60),
      units_per_serving: Number(input.units_per_serving),
      scheduled_time: formatTimeTo12Hour(input.scheduled_time),
      frequency: input.frequency.trim().slice(0, 40),
      total_initial_quantity: Number(input.total_initial_quantity),
      available_quantity: Number(input.available_quantity),
      unit_type: input.unit_type,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'medications', id), payload);
    const now = new Date().toISOString();
    return {
      id,
      ...payload,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFirestoreMedication(
  medicationId: string,
  input: MedicationFormInput,
): Promise<void> {
  const path = `medications/${medicationId}`;
  try {
    await updateDoc(doc(db, 'medications', medicationId), {
      medicine_name: input.medicine_name.trim().slice(0, 120),
      dosage_per_serving: input.dosage_per_serving.trim().slice(0, 60),
      units_per_serving: Number(input.units_per_serving),
      scheduled_time: formatTimeTo12Hour(input.scheduled_time),
      frequency: input.frequency.trim().slice(0, 40),
      total_initial_quantity: Number(input.total_initial_quantity),
      available_quantity: Number(input.available_quantity),
      unit_type: input.unit_type,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFirestoreMedication(medicationId: string): Promise<void> {
  const path = `medications/${medicationId}`;
  try {
    await deleteDoc(doc(db, 'medications', medicationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function refillFirestoreMedication(
  med: Medication,
  addedAmount: number,
): Promise<{ available_quantity: number; total_initial_quantity: number }> {
  const path = `medications/${med.id}`;
  const updated = calculateRefilledStock(
    med.available_quantity,
    med.total_initial_quantity,
    addedAmount,
  );
  try {
    await updateDoc(doc(db, 'medications', med.id), {
      available_quantity: updated.available_quantity,
      total_initial_quantity: updated.total_initial_quantity,
      updatedAt: serverTimestamp(),
    });
    return updated;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function confirmFirestoreDose(
  uid: string,
  med: Medication,
): Promise<{ nextAvailable: number; log: DoseLog }> {
  const nextAvailable = calculateDeductedQuantity(med.available_quantity, med.units_per_serving);
  const logId = makeDocId('log');
  const today = getLocalDateString();
  const batch = writeBatch(db);

  batch.update(doc(db, 'medications', med.id), {
    available_quantity: nextAvailable,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'dose_logs', logId), {
    medication_id: med.id,
    resident_id: med.resident_id,
    caretaker_id: uid,
    medicine_name: med.medicine_name,
    dosage_per_serving: med.dosage_per_serving,
    unit_type: med.unit_type,
    date: today,
    scheduled_time: med.scheduled_time,
    status: 'Taken',
    confirmed_at: serverTimestamp(),
    quantity_deducted: med.units_per_serving,
  });

  try {
    await batch.commit();
    return {
      nextAvailable,
      log: {
        id: logId,
        medication_id: med.id,
        resident_id: med.resident_id,
        caretaker_id: uid,
        medicine_name: med.medicine_name,
        dosage_per_serving: med.dosage_per_serving,
        unit_type: med.unit_type,
        date: today,
        scheduled_time: med.scheduled_time,
        status: 'Taken',
        confirmed_at: new Date().toISOString(),
        quantity_deducted: med.units_per_serving,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `dose_logs/${logId}`);
  }
}

/**
 * Explicitly invoked by user button to seed a small starter set (<= 8 docs) in Firestore.
 */
export async function seedFirestoreStarterData(uid: string): Promise<void> {
  const res1 = await createFirestoreResident(uid, {
    full_name: 'Mr. Arthur Pendelton',
    age: 84,
    room_number: '101',
    emergency_contact: 'Claire Pendelton (Daughter) · (555) 234-8910',
    allergies_notes: 'Penicillin allergy. Prefers taking morning pills with warm tea.',
    patient_login_code: 'CN-101',
    patient_pin: '1010',
  });

  const res2 = await createFirestoreResident(uid, {
    full_name: 'Mrs. Margaret Holloway',
    age: 79,
    room_number: '102',
    emergency_contact: 'David Holloway (Son) · (555) 891-4421',
    allergies_notes: 'Mild lactose intolerance. Blood pressure check before evening dose.',
    patient_login_code: 'CN-102',
    patient_pin: '1020',
  });

  await createFirestoreMedication(uid, res1.id, {
    medicine_name: 'Amlodipine 5mg',
    dosage_per_serving: '1 tablet',
    units_per_serving: 1,
    scheduled_time: '08:00 AM',
    frequency: 'Daily',
    total_initial_quantity: 30,
    available_quantity: 24,
    unit_type: 'Tablets',
  });

  await createFirestoreMedication(uid, res1.id, {
    medicine_name: 'Vitamin D3 1000 IU',
    dosage_per_serving: '1 capsule',
    units_per_serving: 1,
    scheduled_time: '01:00 PM',
    frequency: 'Daily',
    total_initial_quantity: 30,
    available_quantity: 4,
    unit_type: 'Capsules',
  });

  await createFirestoreMedication(uid, res2.id, {
    medicine_name: 'Metformin 500mg',
    dosage_per_serving: '1 tablet',
    units_per_serving: 1,
    scheduled_time: '08:30 AM',
    frequency: 'Morning & Night',
    total_initial_quantity: 60,
    available_quantity: 38,
    unit_type: 'Tablets',
  });

  await createFirestoreMedication(uid, res2.id, {
    medicine_name: 'Calcium Oral Solution',
    dosage_per_serving: '5 ml',
    units_per_serving: 5,
    scheduled_time: '08:00 PM',
    frequency: 'Daily',
    total_initial_quantity: 150,
    available_quantity: 15,
    unit_type: 'ml',
  });
}
