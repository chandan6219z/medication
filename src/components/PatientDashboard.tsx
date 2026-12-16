import { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Package, Pill } from 'lucide-react';
import type { DoseLog, Medication, Resident } from '../types';
import {
  findTodaysDoseLog,
  formatConfirmedTime,
  getLocalDateString,
  getRemainingServings,
  getStockPercentage,
  getStockStatus,
  getTimeOfDayGreeting,
  sortMedicationsByTime,
} from '../utils/medicationLogic';

interface PatientDashboardProps {
  resident: Resident;
  medications: Medication[];
  doseLogs: DoseLog[];
  loading: boolean;
}

export function PatientDashboard({
  resident,
  medications,
  doseLogs,
  loading,
}: PatientDashboardProps) {
  const today = getLocalDateString();
  const greeting = getTimeOfDayGreeting();
  const todayFormatted = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const sortedMeds = useMemo(() => sortMedicationsByTime(medications), [medications]);

  const takenCount = useMemo(
    () => sortedMeds.filter((m) => Boolean(findTodaysDoseLog(m.id, doseLogs, today))).length,
    [sortedMeds, doseLogs, today],
  );

  if (loading) {
    return (
      <main className="max-w-4xl mx-auto px-5 sm:px-8 py-10 space-y-6" aria-busy="true">
        <div className="h-28 rounded-2xl bg-white border border-[#E2EAE7] animate-pulse" />
        <div className="h-44 rounded-2xl bg-white border border-[#E2EAE7] animate-pulse" />
      </main>
    );
  }

  return (
    <main className="max-w-4xl mx-auto px-5 sm:px-8 py-8 sm:py-12">
      {/* Warm Senior-Friendly Welcome Banner */}
      <section className="bg-white rounded-2xl border border-[#E2EAE7] p-7 sm:p-9 shadow-[0_2px_10px_rgba(15,118,110,0.05)] mb-10">
        <p className="text-base font-medium text-[#0F766E]">{todayFormatted}</p>
        <h1 className="text-3xl sm:text-4xl font-bold text-[#132A27] mt-2 leading-tight text-balance">
          {greeting}, {resident.full_name} — Room {resident.room_number}
        </h1>
        <p className="text-lg text-[#475D59] mt-3 tabular-nums">
          {sortedMeds.length === 0
            ? 'You have no medicines scheduled for today.'
            : takenCount === sortedMeds.length
              ? `All ${sortedMeds.length} of your medicines have been taken today.`
              : `${takenCount} of ${sortedMeds.length} medicines taken today. Your caretaker will bring your upcoming doses on time.`}
        </p>
      </section>

      {/* Section 1: My Medicines Today */}
      <section aria-labelledby="patient-today-heading" className="mb-12">
        <div className="flex items-center gap-3 mb-5">
          <span className="w-10 h-10 rounded-xl bg-[#F0FDFA] text-[#0F766E] flex items-center justify-center shrink-0">
            <Pill className="w-5 h-5" />
          </span>
          <h2 id="patient-today-heading" className="text-2xl font-bold text-[#132A27]">
            My Medicines Today
          </h2>
        </div>

        {sortedMeds.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E2EAE7] p-10 text-center">
            <p className="text-lg font-semibold text-[#132A27]">No medicines scheduled today</p>
            <p className="text-base text-[#475D59] mt-1">
              Please speak with your caretaker if you expect a prescription here.
            </p>
          </div>
        ) : (
          <div className="space-y-4" data-testid="patient-medicines-today">
            {sortedMeds.map((med) => {
              const log = findTodaysDoseLog(med.id, doseLogs, today);
              const isTaken = Boolean(log);

              return (
                <article
                  key={med.id}
                  className="bg-white rounded-2xl border border-[#E2EAE7] p-6 sm:p-7 shadow-[0_1px_4px_rgba(15,118,110,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-5"
                >
                  <div className="flex items-start sm:items-center gap-5">
                    <div className="min-w-[116px] rounded-xl bg-[#F0FDFA] px-4 py-3 text-center shrink-0">
                      <span className="block text-xl font-bold text-[#0F766E] tabular-nums whitespace-nowrap">
                        {med.scheduled_time}
                      </span>
                      <span className="block text-sm text-[#475D59] mt-0.5">{med.frequency}</span>
                    </div>
                    <div>
                      <h3 className="text-xl sm:text-2xl font-bold text-[#132A27]">
                        {med.medicine_name}
                      </h3>
                      <p className="text-lg text-[#475D59] mt-1">
                        Dosage: <span className="font-semibold text-[#132A27]">{med.dosage_per_serving}</span>
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {isTaken && log ? (
                      <div className="inline-flex items-center gap-2.5 px-5 py-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857]">
                        <CheckCircle2 className="w-6 h-6 text-[#10B981] shrink-0" />
                        <div className="text-left">
                          <span className="block text-lg font-bold leading-tight">Taken ✓</span>
                          <span className="block text-sm tabular-nums opacity-85">
                            Given at {formatConfirmedTime(log.confirmed_at)}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-2.5 px-5 py-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309]">
                        <Clock className="w-6 h-6 text-[#F59E0B] shrink-0" />
                        <span className="text-lg font-bold">Upcoming</span>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: My Medicine Stock (Read-Only) */}
      <section aria-labelledby="patient-stock-heading">
        <div className="flex items-center gap-3 mb-5">
          <span className="w-10 h-10 rounded-xl bg-[#F4F8F7] text-[#0F766E] flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </span>
          <div>
            <h2 id="patient-stock-heading" className="text-2xl font-bold text-[#132A27]">
              My Medicine Stock
            </h2>
            <p className="text-base text-[#475D59]">
              Remaining supply managed safely by your caretaker.
            </p>
          </div>
        </div>

        {sortedMeds.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E2EAE7] p-8 text-center text-base text-[#475D59]">
            No active prescriptions on file.
          </div>
        ) : (
          <div
            data-testid="patient-medicine-stock"
            className="grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            {sortedMeds.map((med) => {
              const status = getStockStatus(med.available_quantity, med.units_per_serving);
              const pct = getStockPercentage(med.available_quantity, med.total_initial_quantity);
              const servingsLeft = getRemainingServings(
                med.available_quantity,
                med.units_per_serving,
              );

              const barColor =
                status === 'out'
                  ? 'bg-[#EF4444]'
                  : status === 'low'
                    ? 'bg-[#F59E0B]'
                    : 'bg-[#10B981]';

              return (
                <article
                  key={med.id}
                  className="bg-white rounded-2xl border border-[#E2EAE7] p-6 shadow-[0_1px_4px_rgba(15,118,110,0.04)]"
                >
                  <h3 className="text-xl font-bold text-[#132A27]">{med.medicine_name}</h3>
                  <p className="text-lg font-semibold text-[#0F766E] mt-2 tabular-nums">
                    {med.available_quantity} {med.unit_type} left
                  </p>
                  <p className="text-base text-[#475D59] mt-0.5 tabular-nums">
                    About {servingsLeft} {servingsLeft === 1 ? 'dose' : 'doses'} remaining
                  </p>

                  <div className="mt-4 h-3 w-full rounded-full bg-[#EEF3F1] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {status !== 'healthy' && (
                    <div
                      className={`mt-4 flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold ${
                        status === 'out'
                          ? 'bg-[#FEF2F2] text-[#B91C1C]'
                          : 'bg-[#FFFBEB] text-[#B45309]'
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        {status === 'out'
                          ? 'Out of stock — your caretaker has been notified for a refill.'
                          : 'Running low — refill coming up soon.'}
                      </span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
