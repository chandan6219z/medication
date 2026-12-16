import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import type {
  AuthSessionUser,
  DoseLog,
  Medication,
  MedicationFormInput,
  Resident,
  ResidentFormInput,
  ToastMessage,
} from './types';
import {
  confirmServerDose,
  createServerMedication,
  createServerResident,
  deleteServerMedication,
  fetchCaretakerWorkspace,
  fetchPatientDashboard,
  fetchSession,
  logoutServerSession,
  refillServerMedication,
  updateServerMedication,
} from './lib/apiClient';
import { auth, signInWithGoogle, signOutFirebase } from './lib/firebase';
import {
  confirmFirestoreDose,
  createFirestoreMedication,
  createFirestoreResident,
  deleteFirestoreMedication,
  ensureFirestoreUserProfile,
  loadFirestoreWorkspace,
  refillFirestoreMedication,
  seedFirestoreStarterData,
  updateFirestoreMedication,
} from './lib/firestoreRepo';
import { getLocalDateString, getStockStatus } from './utils/medicationLogic';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginPage } from './components/LoginPage';
import { TopNav } from './components/TopNav';
import { CaretakerDashboard } from './components/CaretakerDashboard';
import { ResidentDetailPage } from './components/ResidentDetailPage';
import { PatientDashboard } from './components/PatientDashboard';
import { AddResidentModal } from './components/AddResidentModal';
import { ToastContainer } from './components/ToastContainer';

function parseResidentIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/resident\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

function CareNestApp() {
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [authBootstrapping, setAuthBootstrapping] = useState(true);
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);

  // Caretaker workspace state
  const [residents, setResidents] = useState<Resident[]>([]);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [doseLogs, setDoseLogs] = useState<DoseLog[]>([]);
  const [dataLoading, setDataLoading] = useState(false);

  // Patient portal state
  const [patientResident, setPatientResident] = useState<Resident | null>(null);

  // UI controls
  const [addResidentOpen, setAddResidentOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, detail?: string) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, type, title, detail }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const navigate = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Bootstrap authentication (server cookie session OR Firebase Google session)
  useEffect(() => {
    let active = true;
    let firebaseChecked = false;
    let serverChecked = false;
    let serverUserFound: AuthSessionUser | null = null;
    let firebaseUserFound: AuthSessionUser | null = null;

    const finishIfReady = () => {
      if (!active || !firebaseChecked || !serverChecked) return;
      setUser(serverUserFound || firebaseUserFound);
      setAuthBootstrapping(false);
    };

    fetchSession()
      .then((res) => {
        serverUserFound = res.user;
      })
      .catch(() => {
        serverUserFound = null;
      })
      .finally(() => {
        serverChecked = true;
        finishIfReady();
      });

    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        firebaseUserFound = {
          id: fbUser.uid,
          name: fbUser.displayName || fbUser.email || 'CareNest Caretaker',
          email: fbUser.email || undefined,
          role: 'caretaker',
          provider: 'firebase',
        };
      } else {
        firebaseUserFound = null;
      }
      firebaseChecked = true;
      finishIfReady();
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Load role-appropriate data whenever authenticated user changes
  const refreshData = useCallback(async (activeUser: AuthSessionUser) => {
    setDataLoading(true);
    try {
      if (activeUser.role === 'patient') {
        const data = await fetchPatientDashboard();
        setPatientResident(data.resident);
        setMedications(data.medications);
        setDoseLogs(data.doseLogs);
        return;
      }

      if (activeUser.provider === 'firebase') {
        await ensureFirestoreUserProfile();
        const data = await loadFirestoreWorkspace(activeUser.id);
        setResidents(data.residents);
        setMedications(data.medications);
        setDoseLogs(data.doseLogs);
      } else {
        const data = await fetchCaretakerWorkspace();
        setResidents(data.residents);
        setMedications(data.medications);
        setDoseLogs(data.doseLogs);
      }
    } catch (err) {
      pushToast(
        'error',
        'Could not load medication records',
        err instanceof Error ? err.message : 'Please try refreshing the page.',
      );
    } finally {
      setDataLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    if (!user) {
      setResidents([]);
      setMedications([]);
      setDoseLogs([]);
      setPatientResident(null);
      return;
    }
    void refreshData(user);
  }, [user, refreshData]);

  const handleAuthenticated = (sessionUser: AuthSessionUser) => {
    setUser(sessionUser);
    navigate(sessionUser.role === 'patient' ? '/patient' : '/');
    pushToast('success', `Signed in as ${sessionUser.name}`);
  };

  const handleGoogleLogin = async () => {
    const credential = await signInWithGoogle();
    const fbUser = credential.user;
    const sessionUser: AuthSessionUser = {
      id: fbUser.uid,
      name: fbUser.displayName || fbUser.email || 'CareNest Caretaker',
      email: fbUser.email || undefined,
      role: 'caretaker',
      provider: 'firebase',
    };
    setUser(sessionUser);
    navigate('/');
    pushToast('success', 'Connected with Google Cloud Sync');
  };

  const handleLogout = async () => {
    try {
      if (user?.provider === 'firebase') {
        await signOutFirebase();
      } else {
        await logoutServerSession();
      }
    } catch {
      // Proceed with client state sign-out
    }
    setUser(null);
    navigate('/');
    pushToast('success', 'You have been logged out');
  };

  // Caretaker CRUD Handlers
  const handleAddResident = async (input: ResidentFormInput) => {
    if (!user || user.role !== 'caretaker') return;
    if (user.provider === 'firebase') {
      const created = await createFirestoreResident(user.id, input);
      setResidents((prev) => [...prev, created]);
      pushToast('success', `${created.full_name} added`, `Room ${created.room_number} · ID ${created.patient_login_code}`);
    } else {
      const { resident } = await createServerResident(input);
      setResidents((prev) => [...prev, resident]);
      pushToast(
        'success',
        `${resident.full_name} added`,
        `Room ${resident.room_number} · Patient ID ${resident.patient_login_code}`,
      );
    }
  };

  const handleAddMedication = async (residentId: string, input: MedicationFormInput) => {
    if (!user || user.role !== 'caretaker') return;
    if (user.provider === 'firebase') {
      const created = await createFirestoreMedication(user.id, residentId, input);
      setMedications((prev) => [...prev, created]);
      pushToast('success', `${created.medicine_name} scheduled`, `${created.scheduled_time} · ${created.available_quantity} ${created.unit_type} in stock`);
    } else {
      const { medication } = await createServerMedication(residentId, input);
      setMedications((prev) => [...prev, medication]);
      pushToast(
        'success',
        `${medication.medicine_name} scheduled`,
        `${medication.scheduled_time} · ${medication.available_quantity} ${medication.unit_type} in stock`,
      );
    }
  };

  const handleEditMedication = async (medicationId: string, input: MedicationFormInput) => {
    if (!user || user.role !== 'caretaker') return;
    if (user.provider === 'firebase') {
      await updateFirestoreMedication(medicationId, input);
      setMedications((prev) =>
        prev.map((m) =>
          m.id === medicationId
            ? {
                ...m,
                ...input,
                total_initial_quantity: Math.max(
                  input.total_initial_quantity,
                  input.available_quantity,
                ),
                updatedAt: new Date().toISOString(),
              }
            : m,
        ),
      );
      pushToast('success', `${input.medicine_name} updated`);
    } else {
      const { medication } = await updateServerMedication(medicationId, input);
      setMedications((prev) => prev.map((m) => (m.id === medicationId ? medication : m)));
      pushToast('success', `${medication.medicine_name} updated`);
    }
  };

  const handleDeleteMedication = async (med: Medication) => {
    if (!user || user.role !== 'caretaker') return;
    if (user.provider === 'firebase') {
      await deleteFirestoreMedication(med.id);
    } else {
      await deleteServerMedication(med.id);
    }
    setMedications((prev) => prev.filter((m) => m.id !== med.id));
    pushToast('success', `${med.medicine_name} removed from schedule`);
  };

  const handleRefillMedication = async (med: Medication, addedAmount: number) => {
    if (!user || user.role !== 'caretaker') return;
    if (user.provider === 'firebase') {
      const updated = await refillFirestoreMedication(med, addedAmount);
      setMedications((prev) =>
        prev.map((m) =>
          m.id === med.id
            ? {
                ...m,
                available_quantity: updated.available_quantity,
                total_initial_quantity: updated.total_initial_quantity,
                updatedAt: new Date().toISOString(),
              }
            : m,
        ),
      );
      pushToast(
        'success',
        `Stock refilled for ${med.medicine_name}`,
        `Now ${updated.available_quantity} ${med.unit_type} available`,
      );
    } else {
      const { medication } = await refillServerMedication(med.id, addedAmount);
      setMedications((prev) => prev.map((m) => (m.id === med.id ? medication : m)));
      pushToast(
        'success',
        `Stock refilled for ${medication.medicine_name}`,
        `Now ${medication.available_quantity} ${medication.unit_type} available`,
      );
    }
  };

  const handleConfirmDose = async (med: Medication) => {
    if (!user || user.role !== 'caretaker') return;
    try {
      let nextAvailable = med.available_quantity;
      if (user.provider === 'firebase') {
        const result = await confirmFirestoreDose(user.id, med);
        nextAvailable = result.nextAvailable;
        setMedications((prev) =>
          prev.map((m) =>
            m.id === med.id ? { ...m, available_quantity: result.nextAvailable } : m,
          ),
        );
        setDoseLogs((prev) => [result.log, ...prev]);
      } else {
        const { medication, doseLog } = await confirmServerDose(med.id, getLocalDateString());
        nextAvailable = medication.available_quantity;
        setMedications((prev) => prev.map((m) => (m.id === med.id ? medication : m)));
        setDoseLogs((prev) => [doseLog, ...prev]);
      }

      const nextStatus = getStockStatus(nextAvailable, med.units_per_serving);
      if (nextStatus === 'out') {
        pushToast(
          'warning',
          `Confirmed ${med.medicine_name} — Out of Stock`,
          `0 ${med.unit_type} left. Please refill before the next scheduled dose.`,
        );
      } else if (nextStatus === 'low') {
        pushToast(
          'warning',
          `Confirmed ${med.medicine_name} — Low Stock`,
          `${nextAvailable} ${med.unit_type} remaining. Consider refilling soon.`,
        );
      } else {
        pushToast(
          'success',
          `Dose confirmed: ${med.medicine_name}`,
          `Deducted ${med.units_per_serving} ${med.unit_type} · ${nextAvailable} remaining`,
        );
      }
    } catch (err) {
      pushToast(
        'error',
        'Could not confirm dose',
        err instanceof Error ? err.message : 'Please try again.',
      );
    }
  };

  const handleSeedFirestoreDemo = async () => {
    if (!user || user.provider !== 'firebase') return;
    await seedFirestoreStarterData(user.id);
    await refreshData(user);
    pushToast('success', 'Sample residents added to your cloud workspace');
  };

  if (authBootstrapping) {
    return (
      <div className="min-h-screen bg-[#F8FAF9] flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 rounded-full border-2 border-[#CCFBF1] border-t-[#0F766E] animate-spin mx-auto mb-3" />
          <p className="text-sm font-medium text-[#475D59]">Opening CareNest...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginPage onAuthenticated={handleAuthenticated} onGoogleLogin={handleGoogleLogin} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Patient Portal View
  if (user.role === 'patient') {
    const activeResident: Resident = patientResident || {
      id: user.residentId || user.id,
      caretaker_id: '',
      full_name: user.name,
      age: 0,
      room_number: user.roomNumber || '',
      emergency_contact: '',
      allergies_notes: '',
      patient_login_code: user.patientLoginCode || '',
    };

    return (
      <div className="min-h-screen bg-[#F8FAF9]">
        <TopNav user={user} activeSection="patient" onLogout={handleLogout} />
        <PatientDashboard
          resident={activeResident}
          medications={medications}
          doseLogs={doseLogs}
          loading={dataLoading}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  // Caretaker Routing: Dedicated Resident Page (/resident/:id) vs Residents List Home (/)
  const activeResidentId = parseResidentIdFromPath(pathname);
  const selectedResident = activeResidentId
    ? residents.find((r) => r.id === activeResidentId) || null
    : null;

  return (
    <div className="min-h-screen bg-[#F8FAF9]">
      <TopNav
        user={user}
        activeSection={selectedResident ? 'resident-detail' : 'residents'}
        onNavigateHome={() => navigate('/')}
        onLogout={handleLogout}
      />

      {activeResidentId && !dataLoading && !selectedResident ? (
        <main className="max-w-3xl mx-auto px-4 py-16 text-center">
          <div className="bg-white rounded-2xl border border-[#E2EAE7] p-10">
            <h1 className="text-xl font-bold text-[#132A27]">Resident not found</h1>
            <p className="text-sm text-[#475D59] mt-2">
              This resident profile may have been moved or does not belong to your account.
            </p>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="mt-6 px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold transition-colors"
            >
              Return to Residents List
            </button>
          </div>
        </main>
      ) : selectedResident ? (
        <ResidentDetailPage
          resident={selectedResident}
          medications={medications.filter((m) => m.resident_id === selectedResident.id)}
          doseLogs={doseLogs.filter((l) => l.resident_id === selectedResident.id)}
          onBack={() => navigate('/')}
          onAddMedication={handleAddMedication}
          onEditMedication={handleEditMedication}
          onDeleteMedication={handleDeleteMedication}
          onRefillMedication={handleRefillMedication}
          onConfirmDose={handleConfirmDose}
        />
      ) : (
        <CaretakerDashboard
          caretakerName={user.name}
          residents={residents}
          medications={medications}
          doseLogs={doseLogs}
          loading={dataLoading}
          canSeedDemo={user.provider === 'firebase'}
          onSeedDemo={handleSeedFirestoreDemo}
          onOpenAddResident={() => setAddResidentOpen(true)}
          onSelectResident={(residentId) => navigate(`/resident/${encodeURIComponent(residentId)}`)}
        />
      )}

      <AddResidentModal
        open={addResidentOpen}
        onClose={() => setAddResidentOpen(false)}
        onSubmit={handleAddResident}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CareNestApp />
    </ErrorBoundary>
  );
}
