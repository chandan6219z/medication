import React, { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import type { ResidentFormInput } from '../types';
import { validateResidentInput } from '../utils/medicationLogic';

interface AddResidentModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: ResidentFormInput) => Promise<void>;
}

function generatePin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function AddResidentModal({ open, onClose, onSubmit }: AddResidentModalProps) {
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [allergiesNotes, setAllergiesNotes] = useState('');
  const [loginCode, setLoginCode] = useState('');
  const [pin, setPin] = useState(() => generatePin());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (open) {
      setFullName('');
      setAge('');
      setRoomNumber('');
      setEmergencyContact('');
      setAllergiesNotes('');
      setLoginCode('');
      setPin(generatePin());
      setErrors({});
      setServerError(null);
    }
  }, [open]);

  if (!open) return null;

  const handleRoomChange = (val: string) => {
    setRoomNumber(val);
    const cleaned = val.trim().replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (cleaned && (!loginCode || loginCode.startsWith('CN-'))) {
      setLoginCode(`CN-${cleaned}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    const effectiveCode = loginCode.trim() || (roomNumber.trim() ? `CN-${roomNumber.trim()}` : '');
    const fieldErrors = validateResidentInput({
      full_name: fullName,
      age,
      room_number: roomNumber,
      emergency_contact: emergencyContact,
      allergies_notes: allergiesNotes,
      patient_login_code: effectiveCode,
      patient_pin: pin,
      requirePin: true,
    });

    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) return;

    setSubmitting(true);
    try {
      await onSubmit({
        full_name: fullName.trim(),
        age: Number(age),
        room_number: roomNumber.trim(),
        emergency_contact: emergencyContact.trim(),
        allergies_notes: allergiesNotes.trim(),
        patient_login_code: effectiveCode.toUpperCase(),
        patient_pin: pin.trim(),
      });
      onClose();
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Failed to add resident.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#132A27]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-resident-title"
    >
      <div className="bg-white rounded-2xl border border-[#E2EAE7] w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#EEF3F1]">
          <div>
            <h2 id="add-resident-title" className="text-lg font-bold text-[#132A27]">
              Add New Resident
            </h2>
            <p className="text-xs text-[#647A75] mt-0.5">
              Create a resident profile and their senior portal login PIN.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Add Resident dialog"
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
            <label htmlFor="res-name" className="block text-sm font-semibold text-[#132A27] mb-1">
              Full Name
            </label>
            <input
              id="res-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Mrs. Clara Jenkins"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DD] text-sm text-[#132A27] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
            />
            {errors.full_name && (
              <p className="mt-1 text-xs text-[#EF4444]">{errors.full_name}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="res-age" className="block text-sm font-semibold text-[#132A27] mb-1">
                Age
              </label>
              <input
                id="res-age"
                type="number"
                min={1}
                max={130}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="e.g., 82"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DD] text-sm text-[#132A27] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
              />
              {errors.age && <p className="mt-1 text-xs text-[#EF4444]">{errors.age}</p>}
            </div>

            <div>
              <label htmlFor="res-room" className="block text-sm font-semibold text-[#132A27] mb-1">
                Room Number
              </label>
              <input
                id="res-room"
                type="text"
                value={roomNumber}
                onChange={(e) => handleRoomChange(e.target.value)}
                placeholder="e.g., 105"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DD] text-sm text-[#132A27] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
              />
              {errors.room_number && (
                <p className="mt-1 text-xs text-[#EF4444]">{errors.room_number}</p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="res-emergency"
              className="block text-sm font-semibold text-[#132A27] mb-1"
            >
              Emergency Contact
            </label>
            <input
              id="res-emergency"
              type="text"
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
              placeholder="e.g., Robert Jenkins (Son) · (555) 310-9842"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DD] text-sm text-[#132A27] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
            />
            {errors.emergency_contact && (
              <p className="mt-1 text-xs text-[#EF4444]">{errors.emergency_contact}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="res-allergies"
              className="block text-sm font-semibold text-[#132A27] mb-1"
            >
              Medical Notes &amp; Allergies
            </label>
            <textarea
              id="res-allergies"
              rows={3}
              value={allergiesNotes}
              onChange={(e) => setAllergiesNotes(e.target.value)}
              placeholder="e.g., Aspirin sensitivity. Prefers evening pills after dinner."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DD] text-sm text-[#132A27] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E] resize-none"
            />
            {errors.allergies_notes && (
              <p className="mt-1 text-xs text-[#EF4444]">{errors.allergies_notes}</p>
            )}
          </div>

          <div className="pt-2 border-t border-[#EEF3F1] grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="res-code" className="block text-sm font-semibold text-[#132A27] mb-1">
                Patient Login ID
              </label>
              <input
                id="res-code"
                type="text"
                value={loginCode}
                onChange={(e) => setLoginCode(e.target.value)}
                placeholder="e.g., CN-105"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DD] text-sm font-mono text-[#132A27] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
              />
              {errors.patient_login_code && (
                <p className="mt-1 text-xs text-[#EF4444]">{errors.patient_login_code}</p>
              )}
            </div>

            <div>
              <label htmlFor="res-pin" className="block text-sm font-semibold text-[#132A27] mb-1">
                Patient Login PIN
              </label>
              <div className="flex gap-2">
                <input
                  id="res-pin"
                  type="text"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="4-digit PIN"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DD] text-sm font-mono text-[#132A27] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />
                <button
                  type="button"
                  onClick={() => setPin(generatePin())}
                  aria-label="Generate random PIN"
                  className="px-3 rounded-xl border border-[#D4E2DD] text-[#475D59] hover:text-[#0F766E] hover:bg-[#F0FDFA] transition-colors shrink-0"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
              {errors.patient_pin && (
                <p className="mt-1 text-xs text-[#EF4444]">{errors.patient_pin}</p>
              )}
            </div>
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
              {submitting ? 'Saving Resident...' : 'Add Resident'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
