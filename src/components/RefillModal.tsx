import React, { useEffect, useState } from 'react';
import { PackagePlus, X } from 'lucide-react';
import type { Medication } from '../types';

interface RefillModalProps {
  medication: Medication | null;
  onClose: () => void;
  onConfirmRefill: (medication: Medication, addedAmount: number) => Promise<void>;
}

const PRESET_AMOUNTS = [10, 30, 60];

export function RefillModal({ medication, onClose, onConfirmRefill }: RefillModalProps) {
  const [amount, setAmount] = useState('30');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!medication) return;
    setAmount(medication.unit_type === 'ml' ? '100' : '30');
    setError(null);
  }, [medication]);

  useEffect(() => {
    if (!medication) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [medication, onClose]);

  if (!medication) return null;

  const numericAmount = Number(amount);
  const validPreview = Number.isFinite(numericAmount) && numericAmount > 0;
  const previewTotal = validPreview
    ? Number((medication.available_quantity + numericAmount).toFixed(2))
    : medication.available_quantity;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Please enter a positive refill quantity.');
      return;
    }

    setSubmitting(true);
    try {
      await onConfirmRefill(medication, numericAmount);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to refill stock.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#132A27]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="refill-modal-title"
    >
      <div className="bg-white rounded-2xl border border-[#E2EAE7] w-full max-w-md shadow-xl">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#EEF3F1]">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#F0FDFA] text-[#0F766E] flex items-center justify-center">
              <PackagePlus className="w-5 h-5" />
            </span>
            <div>
              <h2 id="refill-modal-title" className="text-lg font-bold text-[#132A27]">
                Refill Stock
              </h2>
              <p className="text-xs text-[#647A75]">{medication.medicine_name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Refill Stock dialog"
            className="p-2 rounded-xl text-[#647A75] hover:text-[#132A27] hover:bg-[#F3F8F6] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5" noValidate>
          {error && (
            <div
              role="alert"
              className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm text-[#B91C1C]"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-between text-sm py-3 px-4 rounded-xl bg-[#F8FAF9] border border-[#E8EFEA]">
            <span className="text-[#475D59]">Current stock</span>
            <span className="font-semibold text-[#132A27] tabular-nums">
              {medication.available_quantity} {medication.unit_type}
            </span>
          </div>

          <div>
            <label htmlFor="refill-qty" className="block text-sm font-semibold text-[#132A27] mb-1.5">
              Quantity to Add ({medication.unit_type})
            </label>
            <input
              id="refill-qty"
              type="number"
              step="any"
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4E2DD] text-base font-semibold text-[#132A27] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
            />
            <div className="mt-2.5 flex items-center gap-2">
              {(medication.unit_type === 'ml' ? [50, 100, 150] : PRESET_AMOUNTS).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmount(String(preset))}
                  className="px-3 py-1.5 rounded-lg bg-[#F0FDFA] hover:bg-[#CCFBF1] text-xs font-semibold text-[#0F766E] transition-colors tabular-nums"
                >
                  +{preset} {medication.unit_type}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between text-sm pt-2 border-t border-[#EEF3F1]">
            <span className="text-[#475D59]">Updated available stock</span>
            <span className="text-base font-bold text-[#0F766E] tabular-nums">
              {previewTotal} {medication.unit_type}
            </span>
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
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
              {submitting ? 'Updating Stock...' : 'Confirm Refill'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
