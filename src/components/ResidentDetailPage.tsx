import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  History,
  PackagePlus,
  Pencil,
  Phone,
  Pill,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { DoseLog, Medication, MedicationFormInput, Resident } from '../types';
import {
  findTodaysDoseLog,
  formatConfirmedTime,
  formatReadableDate,
  getLocalDateString,
  getRemainingServings,
  getStockLabel,
  getStockPercentage,
  getStockStatus,
  sortMedicationsByTime,
} from '../utils/medicationLogic';
import { MedicationModal } from './MedicationModal';
import { RefillModal } from './RefillModal';

interface ResidentDetailPageProps {
  resident: Resident;
  medications: Medication[];
  doseLogs: DoseLog[];
  onBack: () => void;
  onAddMedication: (residentId: string, input: MedicationFormInput) => Promise<void>;
  onEditMedication: (medicationId: string, input: MedicationFormInput) => Promise<void>;
  onDeleteMedication: (medication: Medication) => Promise<void>;
  onRefillMedication: (medication: Medication, addedAmount: number) => Promise<void>;
  onConfirmDose: (medication: Medication) => Promise<void>;
}

export function ResidentDetailPage({
  resident,
  medications,
  doseLogs,
  onBack,
  onAddMedication,
  onEditMedication,
  onDeleteMedication,
  onRefillMedication,
  onConfirmDose,
}: ResidentDetailPageProps) {
  const [activeTab, setActiveTab] = useState<'schedule' | 'history'>('schedule');
  const [medModalOpen, setMedModalOpen] = useState(false);
  const [editingMed, setEditingMed] = useState<Medication | null>(null);
  const [refillMed, setRefillMed] = useState<Medication | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const today = getLocalDateString();

  const sortedMeds = useMemo(() => sortMedicationsByTime(medications), [medications]);

  const residentLogs = useMemo(
    () =>
      [...doseLogs]
        .filter((l) => l.resident_id === resident.id)
        .sort((a, b) => b.confirmed_at.localeCompare(a.confirmed_at)),
    [doseLogs, resident.id],
  );

  const takenTodayCount = useMemo(
    () => sortedMeds.filter((m) => Boolean(findTodaysDoseLog(m.id, residentLogs, today))).length,
    [sortedMeds, residentLogs, today],
  );

  const handleConfirmClick = async (med: Medication) => {
    setConfirmingId(med.id);
    try {
      await onConfirmDose(med);
    } finally {
      setConfirmingId(null);
    }
  };

  const handleDeleteConfirm = async (med: Medication) => {
    setDeletingId(med.id);
    try {
      await onDeleteMedication(med);
      setDeleteConfirmId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      {/* Back Button */}
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-semibold text-[#475D59] hover:text-[#0F766E] mb-6 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] rounded-lg px-1 py-0.5"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Residents List</span>
      </button>

      {/* Resident Profile Header Card */}
      <section className="bg-white rounded-2xl border border-[#E2EAE7] p-6 sm:p-7 shadow-[0_1px_3px_rgba(15,118,110,0.05)] mb-7">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#132A27] tracking-tight">
              {resident.full_name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#475D59]">
              <span className="font-semibold text-[#132A27]">Room {resident.room_number}</span>
              <span aria-hidden="true" className="text-[#A8BBB5]">
                ·
              </span>
              <span className="tabular-nums">Age {resident.age}</span>
              <span aria-hidden="true" className="text-[#A8BBB5]">
                ·
              </span>
              <span className="font-mono text-xs text-[#475D59]">
                ID {resident.patient_login_code}
              </span>
              {resident.emergency_contact && (
                <>
                  <span aria-hidden="true" className="text-[#A8BBB5]">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#475D59]">
                    <Phone className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                    <span>{resident.emergency_contact}</span>
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingMed(null);
              setMedModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm shadow-[0_2px_8px_rgba(15,118,110,0.2)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F766E]"
          >
            <Plus className="w-4 h-4" />
            <span>Add Medicine</span>
          </button>
        </div>

        {/* Allergies & Medical Care Notes */}
        {resident.allergies_notes && (
          <div className="mt-5 pt-4 border-t border-[#EEF3F1] flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-[#475D59]">Allergies &amp; Care Notes</p>
              <p className="text-sm text-[#132A27] mt-0.5 leading-relaxed">
                {resident.allergies_notes}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Schedule vs Recent History Tab Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div
          className="inline-flex items-center gap-1.5 p-1.5 bg-[#EEF3F1] rounded-xl self-start"
          role="tablist"
          aria-label="Resident medication views"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'schedule'}
            onClick={() => setActiveTab('schedule')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'schedule'
                ? 'bg-white text-[#0F766E] shadow-sm'
                : 'text-[#475D59] hover:text-[#132A27]'
            }`}
          >
            <CalendarClock className="w-4 h-4" />
            <span>Today&apos;s Schedule</span>
            <span className="text-xs font-mono tabular-nums opacity-75">({sortedMeds.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'history'}
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'history'
                ? 'bg-white text-[#0F766E] shadow-sm'
                : 'text-[#475D59] hover:text-[#132A27]'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Recent History</span>
            <span className="text-xs font-mono tabular-nums opacity-75">
              ({residentLogs.length})
            </span>
          </button>
        </div>

        {activeTab === 'schedule' && sortedMeds.length > 0 && (
          <p className="text-sm text-[#475D59] tabular-nums">
            <span className="font-semibold text-[#132A27]">{takenTodayCount}</span> of{' '}
            <span className="font-semibold text-[#132A27]">{sortedMeds.length}</span> doses given
            today
          </p>
        )}
      </div>

      {/* Tab 1: Today's Medication Schedule */}
      {activeTab === 'schedule' ? (
        sortedMeds.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E2EAE7] p-12 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#F0FDFA] text-[#0F766E] flex items-center justify-center mx-auto mb-4">
              <Pill className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-bold text-[#132A27]">
              No medicines added for this resident yet
            </h2>
            <p className="text-sm text-[#475D59] max-w-md mx-auto mt-1.5 leading-relaxed">
              Add a prescription with scheduled times and available supply so caretakers can confirm
              daily doses and track stock automatically.
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingMed(null);
                setMedModalOpen(true);
              }}
              className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Medicine</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4" data-testid="medication-schedule-list">
            {sortedMeds.map((med) => {
              const todaysLog = findTodaysDoseLog(med.id, residentLogs, today);
              const isTaken = Boolean(todaysLog);
              const stockStatus = getStockStatus(med.available_quantity, med.units_per_serving);
              const stockPct = getStockPercentage(
                med.available_quantity,
                med.total_initial_quantity,
              );
              const servingsLeft = getRemainingServings(
                med.available_quantity,
                med.units_per_serving,
              );
              const isOut = stockStatus === 'out';
              const isLow = stockStatus === 'low';
              const isConfirming = confirmingId === med.id;

              const barColor = isOut
                ? 'bg-[#EF4444]'
                : isLow
                  ? 'bg-[#F59E0B]'
                  : 'bg-[#10B981]';

              const stockStatusStyle = isOut
                ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                : isLow
                  ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                  : 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]';

              return (
                <article
                  key={med.id}
                  data-testid={`med-card-${med.id}`}
                  className="bg-white rounded-2xl border border-[#E2EAE7] p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,118,110,0.04)] transition-all"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                    {/* Left: Time & Prescription Info */}
                    <div className="flex items-start gap-4 min-w-0 flex-1">
                      <div className="w-24 sm:w-28 shrink-0 rounded-xl bg-[#F4F8F7] px-3 py-2.5 text-center">
                        <p className="text-base font-bold text-[#0F766E] tabular-nums whitespace-nowrap">
                          {med.scheduled_time}
                        </p>
                        <p className="text-xs text-[#647A75] mt-0.5 truncate">{med.frequency}</p>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <h3 className="text-lg font-bold text-[#132A27]">{med.medicine_name}</h3>
                          <span className="text-sm font-medium text-[#475D59]">
                            {med.dosage_per_serving} per dose
                          </span>
                        </div>

                        {/* Stock Bar + Semantic Status */}
                        <div className="mt-3.5 max-w-md">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1.5">
                            <span className="font-semibold text-[#132A27] tabular-nums">
                              Available: {med.available_quantity} / {med.total_initial_quantity}{' '}
                              {med.unit_type}
                            </span>
                            <span className="text-[#647A75] tabular-nums">
                              {servingsLeft} {servingsLeft === 1 ? 'serving' : 'servings'} left
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[#EEF3F1] overflow-hidden">
                            {stockPct > 0 && (
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                                style={{ width: `${stockPct}%` }}
                              />
                            )}
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${stockStatusStyle}`}
                            >
                              {isOut ? (
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              ) : isLow ? (
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>{getStockLabel(stockStatus)}</span>
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Right: Primary Confirm Action + Secondary Controls */}
                    <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end justify-between gap-3 pt-4 lg:pt-0 border-t lg:border-t-0 border-[#EEF3F1] shrink-0">
                      {isTaken && todaysLog ? (
                        <div
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-sm font-semibold whitespace-nowrap"
                          aria-label={`${med.medicine_name} taken at ${formatConfirmedTime(todaysLog.confirmed_at)}`}
                        >
                          <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                          <span>Taken ✓</span>
                          <span className="text-xs font-mono tabular-nums text-[#047857]/80">
                            · {formatConfirmedTime(todaysLog.confirmed_at)}
                          </span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isOut || isConfirming}
                          onClick={() => handleConfirmClick(med)}
                          aria-label={`Confirm Given ${med.medicine_name}`}
                          className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F766E] ${
                            isOut
                              ? 'bg-[#F3F4F6] text-[#9CA3AF] border border-[#E5E7EB]'
                              : 'bg-[#0F766E] hover:bg-[#115E59] text-white shadow-[0_1px_4px_rgba(15,118,110,0.2)]'
                          }`}
                        >
                          <span>
                            {isConfirming
                              ? 'Confirming...'
                              : isOut
                                ? 'Refill Required'
                                : 'Confirm Given ✓'}
                          </span>
                        </button>
                      )}

                      {/* Quick Refill, Edit, Delete Controls */}
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setRefillMed(med)}
                          aria-label={`Refill stock for ${med.medicine_name}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4E2DD] bg-white hover:bg-[#F0FDFA] hover:border-[#0F766E]/40 text-xs font-semibold text-[#0F766E] transition-colors whitespace-nowrap"
                        >
                          <PackagePlus className="w-3.5 h-3.5" />
                          <span>Refill Stock (+)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingMed(med);
                            setMedModalOpen(true);
                          }}
                          aria-label={`Edit ${med.medicine_name}`}
                          className="p-2 rounded-lg border border-[#E2EAE7] text-[#475D59] hover:text-[#132A27] hover:bg-[#F3F8F6] transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        {deleteConfirmId === med.id ? (
                          <div className="inline-flex items-center gap-1 bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-2 py-1">
                            <button
                              type="button"
                              disabled={deletingId === med.id}
                              onClick={() => handleDeleteConfirm(med)}
                              aria-label={`Confirm delete ${med.medicine_name}`}
                              className="text-xs font-semibold text-[#B91C1C] hover:underline px-1"
                            >
                              {deletingId === med.id ? '...' : 'Remove'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(null)}
                              aria-label={`Cancel delete ${med.medicine_name}`}
                              className="text-xs text-[#647A75] hover:text-[#132A27] px-1"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmId(med.id)}
                            aria-label={`Delete ${med.medicine_name}`}
                            className="p-2 rounded-lg border border-[#E2EAE7] text-[#647A75] hover:text-[#EF4444] hover:border-[#FECACA] hover:bg-[#FEF2F2] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : /* Tab 2: Recent History */
      residentLogs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E2EAE7] p-12 text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#F4F8F7] text-[#647A75] flex items-center justify-center mx-auto mb-4">
            <History className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold text-[#132A27]">No confirmed doses yet</h2>
          <p className="text-sm text-[#475D59] max-w-md mx-auto mt-1.5">
            Once a caretaker confirms a scheduled dose, the exact timestamp and deducted quantity
            will appear in this log.
          </p>
        </div>
      ) : (
        <div
          data-testid="dose-history-table"
          className="bg-white rounded-2xl border border-[#E2EAE7] overflow-hidden shadow-[0_1px_3px_rgba(15,118,110,0.04)]"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EEF3F1] bg-[#FAFDFC] text-xs font-semibold text-[#475D59]">
                  <th className="py-3.5 px-5">Date</th>
                  <th className="py-3.5 px-5">Medicine</th>
                  <th className="py-3.5 px-5">Scheduled</th>
                  <th className="py-3.5 px-5">Confirmed At</th>
                  <th className="py-3.5 px-5 text-right">Deducted</th>
                  <th className="py-3.5 px-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF3F1] text-sm">
                {residentLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAFDFC] transition-colors">
                    <td className="py-3.5 px-5 font-medium text-[#132A27] tabular-nums whitespace-nowrap">
                      {formatReadableDate(log.date)}
                    </td>
                    <td className="py-3.5 px-5">
                      <span className="font-semibold text-[#132A27]">{log.medicine_name}</span>
                      <span className="block text-xs text-[#647A75]">{log.dosage_per_serving}</span>
                    </td>
                    <td className="py-3.5 px-5 text-[#475D59] tabular-nums whitespace-nowrap">
                      {log.scheduled_time}
                    </td>
                    <td className="py-3.5 px-5 font-mono text-xs text-[#132A27] tabular-nums whitespace-nowrap">
                      {formatConfirmedTime(log.confirmed_at)}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono text-xs text-[#475D59] tabular-nums whitespace-nowrap">
                      -{log.quantity_deducted} {log.unit_type}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#047857]">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                        <span>{log.status}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modals */}
      <MedicationModal
        open={medModalOpen}
        editingMedication={editingMed}
        residentName={resident.full_name}
        onClose={() => {
          setMedModalOpen(false);
          setEditingMed(null);
        }}
        onSubmit={async (input) => {
          if (editingMed) {
            await onEditMedication(editingMed.id, input);
          } else {
            await onAddMedication(resident.id, input);
          }
        }}
      />

      <RefillModal
        medication={refillMed}
        onClose={() => setRefillMed(null)}
        onConfirmRefill={onRefillMedication}
      />
    </main>
  );
}
