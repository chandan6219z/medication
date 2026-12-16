import { LogOut } from 'lucide-react';
import type { AuthSessionUser } from '../types';
import { BrandMark } from './BrandMark';

interface TopNavProps {
  user: AuthSessionUser;
  activeSection?: 'residents' | 'resident-detail' | 'patient';
  onNavigateHome?: () => void;
  onLogout: () => void;
}

export function TopNav({ user, activeSection, onNavigateHome, onLogout }: TopNavProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E2EAE7]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand */}
        <button
          type="button"
          onClick={onNavigateHome}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] rounded-xl py-1"
          aria-label="CareNest Home"
        >
          <BrandMark />
        </button>

        {/* Zone 2: Contextual Navigation */}
        <nav className="hidden sm:flex items-center gap-6 text-sm font-medium text-[#475D59]" aria-label="Primary">
          {user.role === 'caretaker' ? (
            <button
              type="button"
              onClick={onNavigateHome}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                activeSection === 'residents'
                  ? 'text-[#0F766E] font-semibold'
                  : 'text-[#475D59] hover:text-[#132A27]'
              }`}
            >
              Residents Directory
            </button>
          ) : (
            <span className="text-[#475D59] whitespace-nowrap shrink-0">
              Resident Care Portal
            </span>
          )}
        </nav>

        {/* Zone 3: User Identity & Single Logout Action */}
        <div className="flex items-center gap-4 shrink-0">
          <div className="hidden md:flex flex-col items-end">
            <span className="text-sm font-semibold text-[#132A27] truncate max-w-[180px]">
              {user.name}
            </span>
            <span className="text-xs text-[#647A75]">
              {user.role === 'caretaker'
                ? 'Caretaker'
                : user.roomNumber
                  ? `Room ${user.roomNumber}`
                  : 'Resident'}
            </span>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#D4E2DD] bg-white text-sm font-semibold text-[#132A27] hover:bg-[#F3F8F6] hover:border-[#0F766E]/40 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
          >
            <LogOut className="w-4 h-4 text-[#0F766E]" />
            <span>Log out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
