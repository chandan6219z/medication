import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Medication, MedicationFormInput, UnitType } from '../types';
import {
  ALLOWED_UNIT_TYPES,
  formatTimeTo12Hour,
  formatTimeTo24Hour,
  validateMedicationInput,
} from '../utils/medicationLogic';

interface MedicationModalProps {
  open: boolean;
  editingMedication: Medication | null;
  residentName: string;
  onClose: () => void;
  onSubmit: (input: MedicationFormInput) => Promise<void>;
}

const FREQUENCY_OPTIONS = ['Daily', 'Morning & Night', 'Twice Daily', 'Nightly', 'With Meals'];

function buildServingLabel(units: number, unitType: UnitType): string {
  const singularMap: Record<UnitType, string> = {
    Tablets: 'tablet',
    Capsules: 'capsule',
    Drops: 'drop',
    ml: 'ml',
  };
  if (unitType === 'ml') return `${units} ml`;
  return `${units} ${units === 1 ? singularMap[unitType] : unitType.toLowerCase()}`;
}

export function MedicationModal({
  open,
  editingMedication,
  residentName,
  onClose,
  onSubmit,
}: MedicationModalProps) {
  const [medicineName, setMedicineName] = useState('');
  const [scheduledTime, setScheduledTime] = useState('08:00');
  const [frequency, setFrequency] = useState('Daily');
  const [unitsPerServing, setUnitsPerServing] = useState('1');
  const [dosagePerServing, setDosagePerServing] = useState('1 tablet');
  const [dosageEditedManually, setDosageEditedManually] = useState(false);
  const [unitType, setUnitType] = useState<UnitType>('Tablets');
  const [availableQuantity, setAvailableQuantity] = useState('30');
  const [totalInitialQuantity, setTotalInitialQuantity] = useState('30');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setServerError(null);
    if (editingMedication) {
      setMedicineName(editingMedication.medicine_name);
      setScheduledTime(formatTimeTo24Hour(editingMedication.scheduled_time));
      setFrequency(editingMedication.frequency);
      setUnitsPerServing(String(editingMedication.units_per_serving));
      setDosagePerServing(editingMedication.dosage_per_serving);
      setDosageEditedManually(true);
      setUnitType(editingMedication.unit_type);
      setAvailableQuantity(String(editingMedication.available_quantity));
      setTotalInitialQuantity(String(editingMedication.total_initial_quantity));
    } else {
      setMedicineName('');
      setScheduledTime('08:00');
      setFrequency('Daily');
      setUnitsPerServing('1');
      setDosagePerServing('1 tablet');
      setDosageEditedManually(false);
      setUnitType('Tablets');
      setAvailableQuantity('30');
      setTotalInitialQuantity('30');
    }
  }, [open, editingMedication]);

  if (!open) return null;

  const handleUnitsChange = (val: string) => {
    setUnitsPerServing(val);
    const num = Number(val);
    if (!dosageEditedManually && Number.isFinite(num) && num > 0) {
      setDosagePerServing(buildServingLabel(num, unitType));
    }
  };

  const handleUnitTypeChange = (nextUnit: UnitType) => {
    setUnitType(nextUnit);
    const num = Number(unitsPerServing);
    if (!dosageEditedManually && Number.isFinite(num) && num > 0) {
      setDosagePerServing(buildServingLabel(num, nextUnit));
    }
  };

  const handleAvailableChange = (val: string) => {
    setAvailableQuantity(val);
    if (!editingMedication) {
      setTotalInitialQuantity(val);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    const parsedTotal = editingMedication
      ? Number(totalInitialQuantity)
      : Number(availableQuantity);

    const fieldErrors = validateMedicationInput({
      medicine_name: medicineName,
      dosage_per_serving: dosagePerServing,
      units_per_serving: unitsPerServing,
      scheduled_time: scheduledTime,
      frequency,
      total_initial_quantity: parsedTotal,
      available_quantity: availableQuantity,
      unit_type: unitType,
    });

    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) return;

    setSubmitting(true);
    try {
      await onSubmit({
        medicine_name: medicineName.trim(),
        dosage_per_serving: dosagePerServing.trim(),
        units_per_serving: Number(unitsPerServing),
        scheduled_time: formatTimeTo12Hour(scheduledTime),
        frequency,
        total_initial_quantity: Math.max(parsedTotal, Number(availableQuantity)),
        available_quantity: Number(availableQuantity),
        unit_type: unitType,
      });
      onClose();
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to save medication.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#132A27]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="med-modal-title"
    >
      <div className="bg-white rounded-2xl border border-[#E2EAE7] w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#EEF3F1]">
          <div>
            <h2 id="med-modal-title" className="text-lg font-bold text-[#132A27]">
              {editingMedication ? 'Edit Medicine' : 'Add Medicine'}
            </h2>
            <p className="text-xs text-[#647A75] mt-0.5">Prescription for {residentName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Medicine dialog"
            className="p-2 rounded-xl text-[#647A75] hover:text-[#132A27] hover:bg-[#F3F8F6] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4" noValidate>
          {serverError && (
            <div
              role="alert"
              className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm text-[#B91C1C]"
            >
              {serverError}
            </div>
          )}

          <div>
            <label htmlFor="med-name" className="block text-sm font-semibold text-[#132A27] mb-1">
              Medicine Name
            </label>
            <input
              id="med-name"
              type="text"
              value={medicineName}
              onChange={(e) => setMedicineName(e.target.value)}
              placeholder="e.g., Amlodipine 5mg"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DD] text-sm text-[#132A27] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
            />
            {errors.medicine_name && (
              <p className="mt-1 text-xs text-[#EF4444]">{errors.medicine_name}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="med-time" className="block text-sm font-semibold text-[#132A27] mb-1">
                Scheduled Time
              </label>
              <input
                id="med-time"
                type="time"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DD] text-sm text-[#132A27] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
              />
              {errors.scheduled_time && (
                <p className="mt-1 text-xs text-[#EF4444]">{errors.scheduled_time}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="med-frequency"
                className="block text-sm font-semibold text-[#132A27] mb-1"
              >
                Frequency
              </label>
              <select
                id="med-frequency"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DD] bg-white text-sm text-[#132A27] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
              >
                {FREQUENCY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="med-units"
                className="block text-sm font-semibold text-[#132A27] mb-1"
              >
                Quantity per Serving
              </label>
              <input
                id="med-units"
                type="number"
                step="any"
                min="0.5"
                value={unitsPerServing}
                onChange={(e) => handleUnitsChange(e.target.value)}
                placeholder="e.g., 1"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DD] text-sm text-[#132A27] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
              />
              {errors.units_per_serving && (
                <p className="mt-1 text-xs text-[#EF4444]">{errors.units_per_serving}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="med-unit-type"
                className="block text-sm font-semibold text-[#132A27] mb-1"
              >
                Unit Type
              </label>
              <select
                id="med-unit-type"
                value={unitType}
                onChange={(e) => handleUnitTypeChange(e.target.value as UnitType)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DD] bg-white text-sm text-[#132A27] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
              >
                {ALLOWED_UNIT_TYPES.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="med-dosage-label"
              className="block text-sm font-semibold text-[#132A27] mb-1"
            >
              Dosage Display Label
            </label>
            <input
              id="med-dosage-label"
              type="text"
              value={dosagePerServing}
              onChange={(e) => {
                setDosageEditedManually(true);
                setDosagePerServing(e.target.value);
              }}
              placeholder="e.g., 1 tablet or 5 ml"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DD] text-sm text-[#132A27] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
            />
            {errors.dosage_per_serving && (
              <p className="mt-1 text-xs text-[#EF4444]">{errors.dosage_per_serving}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="med-available-stock"
                className="block text-sm font-semibold text-[#132A27] mb-1"
              >
                {editingMedication ? 'Available Stock Quantity' : 'Total Available Stock'}
              </label>
              <input
                id="med-available-stock"
                type="number"
                step="any"
                min="0"
                value={availableQuantity}
                onChange={(e) => handleAvailableChange(e.target.value)}
                placeholder="e.g., 30"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DD] text-sm text-[#132A27] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
              />
              {errors.available_quantity && (
                <p className="mt-1 text-xs text-[#EF4444]">{errors.available_quantity}</p>
              )}
            </div>

            {editingMedication && (
              <div>
                <label
                  htmlFor="med-total-stock"
                  className="block text-sm font-semibold text-[#132A27] mb-1"
                >
                  Pack / Full Stock Capacity
                </label>
                <input
                  id="med-total-stock"
                  type="number"
                  step="any"
                  min="0"
                  value={totalInitialQuantity}
                  onChange={(e) => setTotalInitialQuantity(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DD] text-sm text-[#132A27] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />
                {errors.total_initial_quantity && (
                  <p className="mt-1 text-xs text-[#EF4444]">{errors.total_initial_quantity}</p>
                )}
              </div>
            )}
          </div>

          <div className="pt-4 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#D4E2DD] text-sm font-semibold text-[#475D59] hover:bg-[#F3F8F6] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold transition-colors disabled:opacity-60"
            >
              {submitting
                ? 'Saving...'
                : editingMedication
                  ? 'Save Changes'
                  : 'Add Medicine'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
