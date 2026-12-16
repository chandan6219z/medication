import React, { useState } from 'react';
import {
  ArrowRight,
  HeartHandshake,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
  UserCheck,
} from 'lucide-react';
import type { AuthSessionUser } from '../types';
import { caretakerLogin, caretakerSignup, demoLogin, patientLogin } from '../lib/apiClient';
import { BrandMark } from './BrandMark';

interface LoginPageProps {
  onAuthenticated: (user: AuthSessionUser) => void;
  onGoogleLogin: () => Promise<void>;
}

const WELCOME_HERO_IMAGE = '/src/assets/images/carenest_welcome_lounge_1797348298039.jpg';

export function LoginPage({ onAuthenticated, onGoogleLogin }: LoginPageProps) {
  const [roleTab, setRoleTab] = useState<'caretaker' | 'patient'>('caretaker');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');

  // Caretaker fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Patient fields
  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [imageError, setImageError] = useState(false);

  const handleCaretakerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (authMode === 'signup' && !name.trim()) {
      setError('Please enter your full name to create an account.');
      return;
    }
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const result =
        authMode === 'signup'
          ? await caretakerSignup(name.trim(), email.trim(), password)
          : await caretakerLogin(email.trim(), password);
      onAuthenticated(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePatientSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!identifier.trim()) {
      setError('Please enter your Name, Room Number, or Patient ID.');
      return;
    }
    if (!pin.trim()) {
      setError('Please enter your Patient PIN.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await patientLogin(identifier.trim(), pin.trim());
      onAuthenticated(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemo = async (role: 'caretaker' | 'patient') => {
    setError(null);
    setSubmitting(true);
    try {
      const result = await demoLogin(role);
      onAuthenticated(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start demo session.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onGoogleLogin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in could not be completed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAF9] flex flex-col lg:flex-row">
      {/* Left Warm Editorial Showcase Panel */}
      <div className="relative lg:w-[46%] xl:w-[48%] min-h-[260px] lg:min-h-screen overflow-hidden bg-[#0F766E] flex flex-col justify-between p-8 lg:p-12">
        {!imageError ? (
          <img
            src={WELCOME_HERO_IMAGE}
            alt="Sunlit modern senior living lounge at CareNest"
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div
            className="absolute inset-0 bg-gradient-to-br from-[#0F766E] via-[#115E59] to-[#134E4A]"
            aria-hidden="true"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#0D3B37]/92 via-[#0D3B37]/45 to-[#0D3B37]/30"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center gap-2.5 text-white">
          <span className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-sm border border-white/20 inline-flex items-center justify-center">
            <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" stroke="currentColor" strokeWidth="2">
              <path
                d="M12 20.5C12 20.5 4.5 15.8 4.5 9.8C4.5 7.2 6.5 5.2 9 5.2C10.5 5.2 11.4 6 12 6.9C12.6 6 13.5 5.2 15 5.2C17.5 5.2 19.5 7.2 19.5 9.8C19.5 15.8 12 20.5 12 20.5Z"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path d="M12 9.5V14.5M9.5 12H14.5" strokeLinecap="round" />
            </svg>
          </span>
          <span className="text-xl font-bold tracking-tight">CareNest</span>
        </div>

        <div className="relative z-10 max-w-lg pt-12 lg:pt-0">
          <h1 className="text-3xl sm:text-4xl font-bold text-white leading-tight text-balance">
            Calm, dependable medication care for every resident.
          </h1>
          <p className="mt-4 text-sm sm:text-base text-white/88 leading-relaxed max-w-md">
            Confirm daily schedules in one tap, keep stock levels automatically updated, and give
            residents a clear, reassuring view of their day.
          </p>
          <div className="mt-8 pt-6 border-t border-white/20 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-white/85 whitespace-nowrap">
            <span>Automatic stock tracking</span>
            <span aria-hidden="true">·</span>
            <span>Low-supply refill alerts</span>
            <span aria-hidden="true">·</span>
            <span>Senior-friendly view</span>
          </div>
        </div>
      </div>

      {/* Right Authentication Workspace */}
      <main className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-md">
          <div className="mb-7 lg:hidden">
            <BrandMark size="lg" />
          </div>

          <div className="bg-white rounded-2xl border border-[#E2EAE7] p-6 sm:p-8 shadow-[0_2px_12px_rgba(15,118,110,0.05)]">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-[#132A27] tracking-tight">
                Welcome to CareNest
              </h2>
              <p className="text-sm text-[#475D59] mt-1">
                Choose your role to sign in or try the interactive home demo.
              </p>
            </div>

            {/* Dual Role Segmented Toggle */}
            <div
              className="grid grid-cols-2 gap-1.5 p-1.5 bg-[#F1F5F4] rounded-xl mb-6"
              role="tablist"
              aria-label="Select account role"
            >
              <button
                type="button"
                role="tab"
                aria-selected={roleTab === 'caretaker'}
                onClick={() => {
                  setRoleTab('caretaker');
                  setError(null);
                }}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-semibold transition-all whitespace-nowrap ${
                  roleTab === 'caretaker'
                    ? 'bg-white text-[#0F766E] shadow-sm'
                    : 'text-[#475D59] hover:text-[#132A27]'
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Caretaker</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={roleTab === 'patient'}
                onClick={() => {
                  setRoleTab('patient');
                  setError(null);
                }}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-semibold transition-all whitespace-nowrap ${
                  roleTab === 'patient'
                    ? 'bg-white text-[#0F766E] shadow-sm'
                    : 'text-[#475D59] hover:text-[#132A27]'
                }`}
              >
                <HeartHandshake className="w-4 h-4 shrink-0" />
                <span>Patient (Resident)</span>
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm text-[#B91C1C]"
              >
                {error}
              </div>
            )}

            {roleTab === 'caretaker' ? (
              <form onSubmit={handleCaretakerSubmit} className="space-y-4" noValidate>
                {authMode === 'signup' && (
                  <div>
                    <label
                      htmlFor="caretaker-name"
                      className="block text-sm font-semibold text-[#132A27] mb-1.5"
                    >
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#647A75] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="caretaker-name"
                        type="text"
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g., Nurse Hannah Brooks"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#D4E2DD] bg-[#FAFDFC] text-sm text-[#132A27] placeholder:text-[#7D918C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="caretaker-email"
                    className="block text-sm font-semibold text-[#132A27] mb-1.5"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#647A75] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="caretaker-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="sarah.chen@carenest.org"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#D4E2DD] bg-[#FAFDFC] text-sm text-[#132A27] placeholder:text-[#7D918C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="caretaker-password"
                    className="block text-sm font-semibold text-[#132A27] mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#647A75] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="caretaker-password"
                      type="password"
                      autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#D4E2DD] bg-[#FAFDFC] text-sm text-[#132A27] placeholder:text-[#7D918C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-4 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F766E]"
                >
                  <span>
                    {submitting
                      ? 'Please wait...'
                      : authMode === 'signup'
                        ? 'Create Caretaker Account'
                        : 'Sign In as Caretaker'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="flex items-center justify-between pt-1 text-xs text-[#475D59]">
                  <span>
                    {authMode === 'login' ? 'New caretaker at CareNest?' : 'Already have an account?'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode(authMode === 'login' ? 'signup' : 'login');
                      setError(null);
                    }}
                    className="font-semibold text-[#0F766E] hover:underline"
                  >
                    {authMode === 'login' ? 'Create an account' : 'Back to sign in'}
                  </button>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleGoogleClick}
                    className="w-full py-2.5 px-4 rounded-xl border border-[#D4E2DD] bg-white hover:bg-[#F3F8F6] text-sm font-medium text-[#132A27] inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <UserCheck className="w-4 h-4 text-[#0F766E]" />
                    <span>Continue with Google Cloud Sync</span>
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handlePatientSubmit} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="patient-identifier"
                    className="block text-base font-semibold text-[#132A27] mb-1.5"
                  >
                    Name, Room Number, or Patient ID
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#647A75] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="patient-identifier"
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="e.g., 101 or CN-101"
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#D4E2DD] bg-[#FAFDFC] text-base text-[#132A27] placeholder:text-[#7D918C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="patient-pin"
                    className="block text-base font-semibold text-[#132A27] mb-1.5"
                  >
                    Personal PIN
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#647A75] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="patient-pin"
                      type="password"
                      inputMode="numeric"
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="Enter your 4-digit PIN"
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#D4E2DD] bg-[#FAFDFC] text-base text-[#132A27] placeholder:text-[#7D918C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-[#647A75]">
                    Ask your caretaker if you need a reminder of your Room ID or PIN.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 px-4 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-base inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F766E]"
                >
                  <span>{submitting ? 'Opening your schedule...' : 'View My Medicines'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}

            {/* Quick Demo Login Section */}
            <div className="mt-7 pt-6 border-t border-[#E8EFEA]">
              <div className="flex items-center gap-2 mb-3">
                <Sparkles className="w-4 h-4 text-[#0F766E]" />
                <span className="text-xs font-semibold text-[#475D59]">
                  Quick Demo Login — Explore immediately
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleQuickDemo('caretaker')}
                  className="py-2.5 px-3.5 rounded-xl bg-[#F0FDFA] hover:bg-[#CCFBF1]/70 border border-[#99F6E4] text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
                >
                  <span className="block text-sm font-semibold text-[#0F766E]">
                    Demo Caretaker
                  </span>
                  <span className="block text-xs text-[#475D59] mt-0.5">Nurse Sarah Chen</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleQuickDemo('patient')}
                  className="py-2.5 px-3.5 rounded-xl bg-[#F8FAF9] hover:bg-[#EEF4F2] border border-[#D4E2DD] text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
                >
                  <span className="block text-sm font-semibold text-[#132A27]">
                    Demo Patient
                  </span>
                  <span className="block text-xs text-[#475D59] mt-0.5">
                    Mr. Arthur · Room 101
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
