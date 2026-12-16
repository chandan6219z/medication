import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  Clock,
  Plus,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import type { DoseLog, Medication, Resident } from '../types';
import {
  computeDashboardSummary,
  computeResidentProgress,
  getLocalDateString,
} from '../utils/medicationLogic';

interface CaretakerDashboardProps {
  caretakerName: string;
  residents: Resident[];
  medications: Medication[];
  doseLogs: DoseLog[];
  loading: boolean;
  canSeedDemo: boolean;
  onSeedDemo?: () => Promise<void>;
  onOpenAddResident: () => void;
  onSelectResident: (residentId: string) => void;
}

export function CaretakerDashboard({
  caretakerName,
  residents,
  medications,
  doseLogs,
  loading,
  canSeedDemo,
  onSeedDemo,
  onOpenAddResident,
  onSelectResident,
}: CaretakerDashboardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'alerts' | 'pending'>('all');
  const [seeding, setSeeding] = useState(false);

  const today = getLocalDateString();
  const summary = useMemo(
    () => computeDashboardSummary(residents, medications, doseLogs, today),
    [residents, medications, doseLogs, today],
  );

  const enrichedResidents = useMemo(() => {
    return residents
      .map((resident) => ({
        resident,
        progress: computeResidentProgress(resident.id, medications, doseLogs, today),
      }))
      .sort((a, b) => a.resident.room_number.localeCompare(b.resident.room_number, undefined, { numeric: true }));
  }, [residents, medications, doseLogs, today]);

  const filteredResidents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedResidents.filter(({ resident, progress }) => {
      if (filterMode === 'alerts' && progress.lowStockCount + progress.outOfStockCount === 0) {
        return false;
      }
      if (filterMode === 'pending' && progress.pendingCount === 0) {
        return false;
      }
      if (!q) return true;
      return (
        resident.full_name.toLowerCase().includes(q) ||
        resident.room_number.toLowerCase().includes(q) ||
        resident.patient_login_code.toLowerCase().includes(q)
      );
    });
  }, [enrichedResidents, searchQuery, filterMode]);

  const handleSeed = async () => {
    if (!onSeedDemo) return;
    setSeeding(true);
    try {
      await onSeedDemo();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      {/* Greeting & Primary CTA Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#132A27] tracking-tight text-balance">
            Residents Overview
          </h1>
          <p className="text-sm text-[#475D59] mt-1">
            Welcome back, {caretakerName}. Select a resident to confirm doses or manage stock.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAddResident}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm shadow-[0_2px_8px_rgba(15,118,110,0.2)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F766E]"
        >
          <Plus className="w-4 h-4" />
          <span>Add Resident</span>
        </button>
      </div>

      {/* Top 3 Summary Metric Cards */}
      <section aria-label="Daily Care Metrics" className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div
          data-testid="metric-total-residents"
          className="bg-white rounded-2xl border border-[#E2EAE7] p-5 flex items-center justify-between gap-4 shadow-[0_1px_3px_rgba(15,118,110,0.04)]"
        >
          <div>
            <p className="text-sm font-medium text-[#475D59]">Total Residents</p>
            <p className="text-3xl font-bold text-[#132A27] mt-1 tabular-nums">
              {summary.totalResidents}
            </p>
            <p className="text-xs text-[#647A75] mt-1">Active care profiles</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-[#F0FDFA] text-[#0F766E] flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
        </div>

        <div
          data-testid="metric-doses-pending"
          className="bg-white rounded-2xl border border-[#E2EAE7] p-5 flex items-center justify-between gap-4 shadow-[0_1px_3px_rgba(15,118,110,0.04)]"
        >
          <div>
            <p className="text-sm font-medium text-[#475D59]">Doses Pending Today</p>
            <p className="text-3xl font-bold text-[#132A27] mt-1 tabular-nums">
              {summary.dosesPendingToday}
            </p>
            <p className="text-xs text-[#647A75] mt-1 tabular-nums">
              {summary.dosesTakenToday} of {summary.totalDosesToday} confirmed today
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-[#FFFBEB] text-[#F59E0B] flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div
          data-testid="metric-stock-alerts"
          className="bg-white rounded-2xl border border-[#E2EAE7] p-5 flex items-center justify-between gap-4 shadow-[0_1px_3px_rgba(15,118,110,0.04)]"
        >
          <div>
            <p className="text-sm font-medium text-[#475D59]">Low / Out-of-Stock Alerts</p>
            <p
              className={`text-3xl font-bold mt-1 tabular-nums ${
                summary.lowOrOutStockCount > 0 ? 'text-[#B45309]' : 'text-[#047857]'
              }`}
            >
              {summary.lowOrOutStockCount}
            </p>
            <p className="text-xs text-[#647A75] mt-1">
              {summary.lowOrOutStockCount > 0
                ? 'Medications needing refill soon'
                : 'All supplies are healthy'}
            </p>
          </div>
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
              summary.lowOrOutStockCount > 0
                ? 'bg-[#FEF2F2] text-[#EF4444]'
                : 'bg-[#ECFDF5] text-[#10B981]'
            }`}
          >
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>
      </section>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-6">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#647A75] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="resident-search" className="sr-only">
            Search residents by name or room number
          </label>
          <input
            id="resident-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by resident name, room, or ID..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#D4E2DD] bg-white text-sm text-[#132A27] placeholder:text-[#7D918C] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
          />
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 bg-[#EEF3F1] rounded-xl self-start"
          role="group"
          aria-label="Filter residents"
        >
          {(
            [
              { id: 'all', label: 'All Residents' },
              { id: 'pending', label: 'Doses Pending' },
              { id: 'alerts', label: 'Low Stock' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filterMode === tab.id
                  ? 'bg-white text-[#0F766E] shadow-sm'
                  : 'text-[#475D59] hover:text-[#132A27]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Residents List Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-busy="true">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="bg-white rounded-2xl border border-[#E2EAE7] p-6 h-44 animate-pulse"
            />
          ))}
        </div>
      ) : residents.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E2EAE7] p-12 text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#F0FDFA] text-[#0F766E] flex items-center justify-center mx-auto mb-4">
            <Users className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold text-[#132A27]">No residents added yet</h2>
          <p className="text-sm text-[#475D59] max-w-md mx-auto mt-1.5 leading-relaxed">
            Add your first resident to create their daily medication schedule, automatic stock
            counter, and senior portal PIN.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenAddResident}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Resident</span>
            </button>
            {canSeedDemo && onSeedDemo && (
              <button
                type="button"
                disabled={seeding}
                onClick={handleSeed}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#D4E2DD] bg-white hover:bg-[#F3F8F6] text-sm font-semibold text-[#132A27] transition-colors disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4 text-[#0F766E]" />
                <span>{seeding ? 'Loading Sample Residents...' : 'Load Sample Residents'}</span>
              </button>
            )}
          </div>
        </div>
      ) : filteredResidents.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E2EAE7] p-10 text-center">
          <p className="text-base font-semibold text-[#132A27]">No matching residents</p>
          <p className="text-sm text-[#475D59] mt-1">
            Try clearing your search text or switching back to All Residents.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setFilterMode('all');
            }}
            className="mt-4 px-4 py-2 rounded-xl border border-[#D4E2DD] text-sm font-semibold text-[#0F766E] hover:bg-[#F0FDFA] transition-colors"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div
          data-testid="residents-grid"
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          {filteredResidents.map(({ resident, progress }) => {
            const pct =
              progress.totalCount > 0
                ? Math.round((progress.takenCount / progress.totalCount) * 100)
                : 0;
            const allDone = progress.totalCount > 0 && progress.takenCount === progress.totalCount;
            const hasOut = progress.outOfStockCount > 0;
            const hasLow = progress.lowStockCount > 0;

            return (
              <button
                key={resident.id}
                type="button"
                onClick={() => onSelectResident(resident.id)}
                className="group w-full flex flex-col justify-start text-left bg-white rounded-2xl border border-[#E2EAE7] hover:border-[#0F766E]/45 p-6 shadow-[0_1px_3px_rgba(15,118,110,0.04)] hover:shadow-[0_6px_18px_rgba(15,118,110,0.08)] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
              >
                <div className="w-full flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold text-[#132A27] group-hover:text-[#0F766E] transition-colors truncate">
                      {resident.full_name}
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-[#475D59]">
                      <span className="font-medium text-[#132A27]">
                        Room {resident.room_number}
                      </span>
                      <span aria-hidden="true" className="text-[#A8BBB5]">
                        ·
                      </span>
                      <span className="tabular-nums">Age {resident.age}</span>
                      <span aria-hidden="true" className="text-[#A8BBB5]">
                        ·
                      </span>
                      <span className="font-mono text-xs text-[#647A75]">
                        {resident.patient_login_code}
                      </span>
                    </div>
                  </div>
                  <span className="w-9 h-9 rounded-xl bg-[#F4F8F7] group-hover:bg-[#CCFBF1] text-[#475D59] group-hover:text-[#0F766E] flex items-center justify-center transition-colors shrink-0">
                    <ChevronRight className="w-5 h-5" />
                  </span>
                </div>

                {/* Medication Progress Today */}
                <div className="w-full mt-5 pt-4 border-t border-[#EEF3F1]">
                  <div className="flex items-center justify-between text-sm mb-2">
                    <span className="text-[#475D59] font-medium">Today&apos;s schedule</span>
                    <span
                      className={`font-semibold tabular-nums ${
                        allDone ? 'text-[#047857]' : 'text-[#132A27]'
                      }`}
                    >
                      {progress.totalCount === 0
                        ? 'No medicines scheduled'
                        : `${progress.takenCount} of ${progress.totalCount} doses taken`}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#EEF3F1] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        allDone ? 'bg-[#10B981]' : 'bg-[#0F766E]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Stock Alert Notice (Only when relevant) */}
                {(hasOut || hasLow) && (
                  <div
                    className={`w-full mt-4 flex items-center gap-2 text-xs font-semibold px-3 py-2 rounded-xl ${
                      hasOut
                        ? 'bg-[#FEF2F2] text-[#B91C1C]'
                        : 'bg-[#FFFBEB] text-[#B45309]'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      {hasOut
                        ? `${progress.outOfStockCount} medicine out of stock — refill needed`
                        : `${progress.lowStockCount} medicine running low on stock`}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </main>
  );
}
