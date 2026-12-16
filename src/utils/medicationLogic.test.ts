import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDeductedQuantity,
  calculateRefilledStock,
  computeDashboardSummary,
  computeResidentProgress,
  formatTimeTo12Hour,
  formatTimeTo24Hour,
  getRemainingServings,
  getStockLabel,
  getStockPercentage,
  getStockStatus,
  sortMedicationsByTime,
  validateMedicationInput,
  validateResidentInput,
} from './medicationLogic';
import type { DoseLog, Medication, Resident } from '../types';

test('stock status classifies healthy, low (<=5 servings), and out of stock correctly', () => {
  assert.equal(getStockStatus(30, 1), 'healthy');
  assert.equal(getStockStatus(6, 1), 'healthy');
  assert.equal(getStockStatus(5, 1), 'low');
  assert.equal(getStockStatus(1, 1), 'low');
  assert.equal(getStockStatus(0, 1), 'out');

  // Multi-unit servings (e.g., 5 ml per serving)
  assert.equal(getRemainingServings(25, 5), 5);
  assert.equal(getStockStatus(25, 5), 'low');
  assert.equal(getStockStatus(30, 5), 'healthy');
  assert.equal(getStockStatus(4, 5), 'out');
  assert.equal(getStockLabel('out'), 'Out of Stock — Refill Needed');
});

test('deducting a confirmed dose decrements available quantity and rejects out-of-stock doses', () => {
  assert.equal(calculateDeductedQuantity(30, 1), 29);
  assert.equal(calculateDeductedQuantity(15, 5), 10);
  assert.equal(calculateDeductedQuantity(1, 1), 0);

  assert.throws(() => calculateDeductedQuantity(0, 1), /Out of stock/);
  assert.throws(() => calculateDeductedQuantity(2, 5), /Out of stock/);
});

test('refilling stock increases available quantity and scales total when exceeding previous initial', () => {
  assert.deepEqual(calculateRefilledStock(3, 30, 20), {
    available_quantity: 23,
    total_initial_quantity: 30,
  });
  assert.deepEqual(calculateRefilledStock(10, 30, 30), {
    available_quantity: 40,
    total_initial_quantity: 40,
  });
  assert.throws(() => calculateRefilledStock(10, 30, 0), /positive/);
  assert.throws(() => calculateRefilledStock(10, 30, -5), /positive/);
});

test('time conversion and chronological sorting order morning doses before evening doses', () => {
  assert.equal(formatTimeTo12Hour('08:00'), '08:00 AM');
  assert.equal(formatTimeTo12Hour('20:30'), '08:30 PM');
  assert.equal(formatTimeTo12Hour('00:15'), '12:15 AM');
  assert.equal(formatTimeTo24Hour('08:30 PM'), '20:30');
  assert.equal(formatTimeTo24Hour('12:00 AM'), '00:00');

  const sorted = sortMedicationsByTime([
    { scheduled_time: '09:00 PM', medicine_name: 'Melatonin' },
    { scheduled_time: '08:00 AM', medicine_name: 'Amlodipine' },
    { scheduled_time: '01:00 PM', medicine_name: 'Metformin' },
  ]);
  assert.deepEqual(
    sorted.map((m) => m.medicine_name),
    ['Amlodipine', 'Metformin', 'Melatonin'],
  );
});

test('dashboard summary and resident progress accurately track taken, pending, and low stock', () => {
  const residents: Resident[] = [
    {
      id: 'res-1',
      caretaker_id: 'c-1',
      full_name: 'Mr. Arthur',
      age: 84,
      room_number: '101',
      emergency_contact: '555-0101',
      allergies_notes: 'Penicillin',
      patient_login_code: 'CN-101',
    },
  ];
  const medications: Medication[] = [
    {
      id: 'med-1',
      resident_id: 'res-1',
      caretaker_id: 'c-1',
      medicine_name: 'Amlodipine',
      dosage_per_serving: '1 tablet',
      units_per_serving: 1,
      scheduled_time: '08:00 AM',
      frequency: 'Daily',
      total_initial_quantity: 30,
      available_quantity: 20,
      unit_type: 'Tablets',
    },
    {
      id: 'med-2',
      resident_id: 'res-1',
      caretaker_id: 'c-1',
      medicine_name: 'Vitamin D3',
      dosage_per_serving: '1 capsule',
      units_per_serving: 1,
      scheduled_time: '01:00 PM',
      frequency: 'Daily',
      total_initial_quantity: 30,
      available_quantity: 4,
      unit_type: 'Capsules',
    },
  ];
  const logs: DoseLog[] = [
    {
      id: 'log-1',
      medication_id: 'med-1',
      resident_id: 'res-1',
      caretaker_id: 'c-1',
      medicine_name: 'Amlodipine',
      dosage_per_serving: '1 tablet',
      unit_type: 'Tablets',
      date: '2026-12-15',
      scheduled_time: '08:00 AM',
      status: 'Taken',
      confirmed_at: '2026-12-15T08:05:00.000Z',
      quantity_deducted: 1,
    },
  ];

  const summary = computeDashboardSummary(residents, medications, logs, '2026-12-15');
  assert.equal(summary.totalResidents, 1);
  assert.equal(summary.dosesTakenToday, 1);
  assert.equal(summary.dosesPendingToday, 1);
  assert.equal(summary.lowOrOutStockCount, 1);

  const progress = computeResidentProgress('res-1', medications, logs, '2026-12-15');
  assert.equal(progress.takenCount, 1);
  assert.equal(progress.totalCount, 2);
  assert.equal(progress.lowStockCount, 1);
  assert.equal(getStockPercentage(4, 30), 13);
});

test('form validation blocks empty fields, invalid ages, and negative quantities', () => {
  const resErrors = validateResidentInput({
    full_name: '',
    age: -5,
    room_number: '',
    patient_login_code: '!',
    patient_pin: '12',
    requirePin: true,
  });
  assert.ok(resErrors.full_name);
  assert.ok(resErrors.age);
  assert.ok(resErrors.room_number);
  assert.ok(resErrors.patient_login_code);
  assert.ok(resErrors.patient_pin);

  const medErrors = validateMedicationInput({
    medicine_name: '',
    dosage_per_serving: '',
    units_per_serving: 0,
    scheduled_time: '',
    frequency: '',
    total_initial_quantity: -10,
    available_quantity: -2,
    unit_type: 'InvalidUnit',
  });
  assert.ok(medErrors.medicine_name);
  assert.ok(medErrors.dosage_per_serving);
  assert.ok(medErrors.units_per_serving);
  assert.ok(medErrors.scheduled_time);
  assert.ok(medErrors.total_initial_quantity);
  assert.ok(medErrors.available_quantity);
  assert.ok(medErrors.unit_type);
});
