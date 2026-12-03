import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  onIdTokenChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  auth,
  firebaseConfigError,
  firebaseProjectId,
  googleAuthProvider,
} from '../lib/firebase';
import {
  DEFAULT_ROLES,
  HIS_DIRECTORY,
} from '../data/mockData';
import {
  AmbulanceTransferRecord,
  AmbulanceTransferStatus,
  AuditLogEntry,
  BasicInsuranceInfo,
  BedRecord,
  CaseClassification,
  DepartmentRecord,
  ExtendedUserAccount,
  HospitalRecord,
  InsuranceCodingDetails,
  MedicalResponseDetails,
  OutboundReferralType,
  PatientEligibility,
  PermissionId,
  ReferralAttachmentItem,
  ReferralCase,
  ReferralChatMessage,
  ReferralStatus,
  RoleDefinition,
  RoleId,
  ServicePurchaseDetails,
  SystemNotification,
  SystemSettings,
} from '../types/rbac';

export { isReferralAcceptedForAmbulance } from '../utils/ambulance';

export type AuthStatus =
  | 'loading'
  | 'unauthenticated'
  | 'pending'
  | 'rejected'
  | 'inactive'
  | 'approved';

interface AppState {
  activeUserId: string;
  roles: Record<RoleId, RoleDefinition>;
  users: ExtendedUserAccount[];
  referrals: ReferralCase[];
  beds: BedRecord[];
  settings: SystemSettings;
  auditLogs: AuditLogEntry[];
  departments: DepartmentRecord[];
  hospitals: HospitalRecord[];
  notifications: SystemNotification[];
  ambulanceTransfers: AmbulanceTransferRecord[];
}

export interface NewOutboundInput {
  patientName: string;
  nationalId: string;
  mrn: string;
  age: number;
  gender: 'ذكر' | 'أنثى';
  specialty: string;
  diagnosis: string;
  clinicalSummary: string;
  vitals: string;
  targetHospital: string;
  requiredBedCategory: 'عناية' | 'عادي' | 'عزل';
  requiredBedType: string;
  outboundType: OutboundReferralType;
  patientEligibility: PatientEligibility;
  basicInsurance?: BasicInsuranceInfo;
}

export interface NewInboundInput {
  ministerialNumber: string;
  patientName: string;
  nationalId: string;
  age: number;
  gender: 'ذكر' | 'أنثى';
  patientEligibility: PatientEligibility;
  sourceHospital: string;
  diagnosis: string;
  clinicalSummary: string;
  vitals: string;
  specialty: string;
  referralType: OutboundReferralType;
  requiredBedCategory: 'عناية' | 'عادي' | 'عزل';
  requiredBedType: string;
  assignedPhysicianId: string;
}

export function computeOutboundInitialRouting(
  outboundType: OutboundReferralType,
  patientEligibility: PatientEligibility
): { status: ReferralStatus; destinationLabel: string } {
  if (outboundType === 'inpatient' || outboundType === 'emergency') {
    return {
      status: 'awaiting_bed_check',
      destinationLabel: 'إدارة الأسرّة (توجيه تلقائي لحالات التنويم والطارئة)',
    };
  }
  if (patientEligibility === 'visitor' && outboundType !== 'life_saving') {
    return {
      status: 'routed_to_insurance',
      destinationLabel: 'قسم التأمين (توجيه تلقائي للزائر غير المنقذ لحياته)',
    };
  }
  return {
    status: 'awaiting_coordinator_his',
    destinationLabel: 'المنسق (توجيه تلقائي لباقي الحالات)',
  };
}

interface AppContextValue {
  state: AppState;
  authStatus: AuthStatus;
  authUser: ExtendedUserAccount | null;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string, rememberMe: boolean) => Promise<boolean>;
  signUpWithEmail: (payload: {
    fullName: string;
    email: string;
    password: string;
    department: string;
    requestedRole: RoleId;
  }) => Promise<boolean>;
  resetPasswordWithEmail: (email: string) => Promise<boolean>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
  submitRegistrationRequest: (payload: {
    fullName: string;
    department: string;
    requestedRole: RoleId;
  }) => Promise<boolean>;
  activeUser: ExtendedUserAccount;
  activeRole: RoleDefinition;
  canSwitchRoles: boolean;
  hasPermission: (permission: PermissionId) => boolean;
  switchRoleDemo: (roleId: RoleId) => void;
  switchUser: (userId: string) => void;
  // Outbound & Inbound Coordinator actions
  pullHisData: (
    referralId: string,
    options?: {
      eligibilityVerified?: boolean;
      policyExpiryDate?: string;
      notes?: string;
    }
  ) => void;
  classifyReferral: (referralId: string, classification: CaseClassification) => void;
  issueMinisterialNumber: (
    referralId: string,
    ministerialNumber: string,
    targetHospital?: string
  ) => void;
  classifyAndAssignInbound: (
    referralId: string,
    specialty: string,
    requiredBedCategory: 'عناية' | 'عادي' | 'عزل',
    requiredBedType: string,
    physicianId: string
  ) => void;
  receiveExternalInboundReferral: (input: NewInboundInput) => ReferralCase;
  closeReferral: (
    referralId: string,
    closureReason: string,
    markTransferred?: boolean
  ) => void;
  // Physician actions
  createOutboundReferral: (input: NewOutboundInput) => ReferralCase;
  completeServicePurchase: (referralId: string, details: ServicePurchaseDetails) => void;
  submitMedicalResponse: (
    referralId: string,
    response: Omit<MedicalResponseDetails, 'respondedBy' | 'respondedAt'>
  ) => void;
  completeInboundClinicalProcedures: (referralId: string, notes: string) => void;
  // Bed Management actions
  assignOutboundBedAndCloseInternal: (referralId: string, bedId: string) => void;
  routeOutboundNoBed: (referralId: string, reason: string) => void;
  reserveBedForInbound: (referralId: string, bedId: string) => void;
  returnInboundNoBed: (referralId: string, reason: string) => void;
  confirmActualBedPlacement: (referralId: string) => void;
  toggleBedMaintenance: (bedId: string) => void;
  // Insurance actions
  submitInsuranceCoding: (
    referralId: string,
    coding: Omit<InsuranceCodingDetails, 'codedBy' | 'codedAt' | 'sentToPhysician'>
  ) => void;
  // SysAdmin actions
  toggleRolePermission: (roleId: RoleId, permissionId: PermissionId) => void;
  addUserAccount: (user: Omit<ExtendedUserAccount, 'id' | 'lastActive'>) => void;
  toggleUserActive: (userId: string) => void;
  updateUserRole: (userId: string, roleId: RoleId) => void;
  approveOrRejectRegistration: (
    userId: string,
    decision: 'approved' | 'rejected',
    roleId: RoleId,
    department: string
  ) => Promise<void>;
  updateSettings: (next: SystemSettings) => void;
  resetDemoData: () => void;
  // Restricted Communications, Attachments & Notifications
  fetchReferralComms: (refCode: string) => Promise<{
    allowed: boolean;
    messages: ReferralChatMessage[];
    attachments: ReferralAttachmentItem[];
  }>;
  sendReferralMessage: (
    refCode: string,
    messageText: string
  ) => Promise<ReferralChatMessage | null>;
  uploadReferralAttachment: (
    refCode: string,
    file: File
  ) => Promise<{ ok: boolean; attachment?: ReferralAttachmentItem; error?: string }>;
  downloadAttachment: (attachmentId: number, fileName: string) => Promise<void>;
  markNotificationsRead: (targetRole?: RoleId) => void;
  // Ambulance Transport (النقل الإسعافي)
  saveAmbulanceTransfer: (input: {
    refCode: string;
    transferStatus: AmbulanceTransferStatus;
    nonTransferReason?: string;
    ambulanceTeam?: string;
    driverOrParamedic?: string;
    dispatchNotes?: string;
    departedAtText?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

const EMPTY_SETTINGS: SystemSettings = {
  hospitalName: '',
  hisEndpointUrl: '',
  hisAutoSync: false,
  ministerialPrefix: '',
  lifeSavingSlaMinutes: 0,
  emergencySlaMinutes: 0,
  bedHoldMinutes: 0,
  strictInsuranceLock: false,
};

const ANONYMOUS_USER: ExtendedUserAccount = {
  id: '__anonymous__',
  uid: '__anonymous__',
  fullName: 'مستخدم غير مصادق',
  username: '',
  email: '',
  roleId: 'physician',
  department: '',
  active: false,
  lastActive: '',
};

const INITIAL_STATE: AppState = {
  activeUserId: ANONYMOUS_USER.id,
  roles: DEFAULT_ROLES,
  users: [],
  referrals: [],
  beds: [],
  settings: EMPTY_SETTINGS,
  auditLogs: [],
  departments: [],
  hospitals: [],
  notifications: [],
  ambulanceTransfers: [],
};

const AppContext = createContext<AppContextValue | null>(null);

function nowTimeStr() {
  return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function translateFirebaseErrorAr(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية. يرجى المحاولة مرة أخرى.';
    case 'auth/popup-blocked':
      return 'قام المتصفح بحظر نافذة تسجيل الدخول المنبثقة. يرجى السماح بالنوافذ المنبثقة للموقع ثم إعادة المحاولة.';
    case 'auth/network-request-failed':
      return 'تعذر الوصول إلى خدمة التحقق من الهوية، يرجى التحقق من الاتصال والمحاولة مجدداً.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
    case 'auth/invalid-email':
      return 'صيغة البريد الإلكتروني غير صحيحة.';
    case 'auth/email-already-in-use':
      return 'هذا البريد الإلكتروني مسجّل بالفعل. يرجى تسجيل الدخول أو استعادة كلمة المرور.';
    case 'auth/weak-password':
      return 'كلمة المرور ضعيفة جداً، يجب أن تتكون من 6 أحرف على الأقل.';
    case 'auth/operation-not-allowed':
      return 'تسجيل الدخول بالبريد وكلمة المرور غير مفعّل في مزود الهوية حالياً؛ يمكنك تسجيل الدخول بحساب Google المؤسسي.';
    case 'auth/user-disabled':
      return 'تم تعطيل هذا الحساب. يرجى مراجعة مدير النظام.';
    case 'auth/too-many-requests':
      return 'تم رصد محاولات متكررة، يرجى الانتظار قليلاً ثم إعادة المحاولة.';
    default:
      return 'تعذر إتمام تسجيل الدخول حالياً. يرجى المحاولة مرة أخرى.';
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppState>(INITIAL_STATE);
  const [authStatus, setAuthStatus] = useState<AuthStatus>('loading');
  const [authUser, setAuthUser] = useState<ExtendedUserAccount | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const firebaseUserRef = useRef<FirebaseUser | null>(null);
  const tokenRef = useRef<string | null>(null);
  const authSessionGenerationRef = useRef(0);
  const activeActorRef = useRef<{ roleId: RoleId; fullName: string }>({
    roleId: 'sys_admin',
    fullName: 'مدير النظام',
  });

  const activeUser: ExtendedUserAccount =
    authUser && authUser.roleId !== 'sys_admin'
      ? authUser
      : state.users.find((u) => u.id === state.activeUserId) ?? authUser ?? ANONYMOUS_USER;
  const activeRole =
    state.roles[activeUser.roleId] ?? DEFAULT_ROLES[activeUser.roleId] ?? DEFAULT_ROLES.physician;
  const canSwitchRoles = authUser?.roleId === 'sys_admin';

  useEffect(() => {
    activeActorRef.current = {
      roleId: activeUser.roleId,
      fullName: activeUser.fullName,
    };
  }, [activeUser.roleId, activeUser.fullName]);

  const getFreshHeaders = useCallback(
    async (extraHeaders?: Record<string, string>): Promise<Record<string, string>> => {
      if (firebaseUserRef.current) {
        try {
          tokenRef.current = await firebaseUserRef.current.getIdToken();
        } catch {
          // Keep last valid token in memory during brief background retries
        }
      }
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...extraHeaders,
      };
      if (tokenRef.current) {
        headers['Authorization'] = `Bearer ${tokenRef.current}`;
      }
      if (authUser?.roleId === 'sys_admin') {
        headers['x-acting-role'] = activeActorRef.current.roleId;
        headers['x-acting-name'] = encodeURIComponent(activeActorRef.current.fullName);
      }
      return headers;
    },
    [authUser?.roleId]
  );

  const refreshStateFromServer = useCallback(async () => {
    if (!firebaseUserRef.current && !tokenRef.current) return;
    const sessionGeneration = authSessionGenerationRef.current;
    try {
      const headers = await getFreshHeaders();
      const res = await fetch('/api/state', { headers });
      if (!res.ok) return;
      const payload = (await res.json()) as {
        roles: Record<RoleId, RoleDefinition>;
        users: ExtendedUserAccount[];
        referrals: ReferralCase[];
        beds: BedRecord[];
        settings: SystemSettings;
        auditLogs: AuditLogEntry[];
        departments: DepartmentRecord[];
        hospitals: HospitalRecord[];
        notifications: SystemNotification[];
        ambulanceTransfers?: AmbulanceTransferRecord[];
      };
      if (sessionGeneration !== authSessionGenerationRef.current) return;
      setState((prev) => {
        const keepCurrentUser =
          authUser?.roleId === 'sys_admin' &&
          payload.users.some((u) => u.id === prev.activeUserId);
        const resolvedActiveId = keepCurrentUser
          ? prev.activeUserId
          : payload.users.find((u) => u.id === authUser?.id)?.id ??
            payload.users[0]?.id ??
            prev.activeUserId;

        return {
          activeUserId: resolvedActiveId,
          roles: payload.roles,
          users: payload.users,
          referrals: payload.referrals,
          beds: payload.beds,
          settings: payload.settings,
          auditLogs: payload.auditLogs,
          departments: payload.departments ?? [],
          hospitals: payload.hospitals ?? [],
          notifications: payload.notifications ?? [],
          ambulanceTransfers: payload.ambulanceTransfers ?? [],
        };
      });
    } catch {
      // Silent background sync: never surface transient connection errors
    }
  }, [authUser?.id, authUser?.roleId, getFreshHeaders]);

  const silentSync = useCallback(
    async (url: string, method: 'POST' | 'PUT' | 'PATCH', body?: unknown) => {
      try {
        const headers = await getFreshHeaders();
        const res = await fetch(url, {
          method,
          headers,
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        if (res.ok) {
          await refreshStateFromServer();
        }
      } catch {
        // Background sync fails silently without showing disruptive errors to the user
      }
    },
    [getFreshHeaders, refreshStateFromServer]
  );

  // Sync Firebase Auth & Session state stably
  const syncSessionWithBackend = useCallback(async (fbUser: FirebaseUser | null) => {
    const sessionGeneration = ++authSessionGenerationRef.current;
    firebaseUserRef.current = fbUser;
    if (!fbUser) {
      tokenRef.current = null;
      setAuthUser(null);
      setAuthStatus('unauthenticated');
      return;
    }

    try {
      const token = await fbUser.getIdToken();
      if (sessionGeneration !== authSessionGenerationRef.current) return;
      tokenRef.current = token;
      const res = await fetch('/api/auth/session', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (sessionGeneration !== authSessionGenerationRef.current) return;

      if (!res.ok) {
        const errorBody = (await res.json().catch(() => null)) as { error?: string } | null;
        setAuthStatus('unauthenticated');
        setAuthError(
          errorBody?.error || 'تعذر التحقق من صلاحية الحساب في الخادم، يرجى إعادة المحاولة.'
        );
        return;
      }

      const data = (await res.json()) as { user: ExtendedUserAccount };
      setAuthUser(data.user);
      setAuthError(null);

      if (data.user.approvalStatus === 'pending') {
        setAuthStatus('pending');
      } else if (data.user.approvalStatus === 'rejected') {
        setAuthStatus('rejected');
      } else if (!data.user.active) {
        setAuthStatus('inactive');
      } else {
        setAuthStatus('approved');
        setState((prev) => {
          if (data.user.roleId !== 'ambulance_manager') {
            return { ...prev, activeUserId: data.user.id };
          }
          return {
            ...prev,
            activeUserId: data.user.id,
            users: [data.user],
            referrals: [],
            beds: [],
            settings: {
              hospitalName: '',
              hisEndpointUrl: '',
              hisAutoSync: false,
              ministerialPrefix: '',
              lifeSavingSlaMinutes: 0,
              emergencySlaMinutes: 0,
              bedHoldMinutes: 0,
              strictInsuranceLock: false,
            },
            auditLogs: [],
            departments: [],
            hospitals: [],
            notifications: [],
            ambulanceTransfers: [],
          };
        });
      }
    } catch {
      if (sessionGeneration !== authSessionGenerationRef.current) return;
      setAuthStatus('unauthenticated');
      setAuthError('حدث خطأ مؤقت أثناء التحقق من الجلسة. يرجى المحاولة مرة أخرى.');
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let unsubscribeAuth = () => {};
    let unsubscribeToken = () => {};

    const startFirebaseSession = async () => {
      if (firebaseConfigError || !auth || !googleAuthProvider || !firebaseProjectId) {
        setAuthStatus('unauthenticated');
        setAuthError(
          firebaseConfigError ||
            'إعداد Firebase للمعاينة غير صالح. تم إيقاف تسجيل الدخول لحماية البيئة.'
        );
        return;
      }

      try {
        const response = await fetch(
          `/api/health?firebaseProjectId=${encodeURIComponent(firebaseProjectId)}`
        );
        const health = (await response.json().catch(() => null)) as {
          firebaseProjectMatch?: boolean;
          error?: string;
        } | null;
        if (cancelled) return;
        if (!response.ok || health?.firebaseProjectMatch !== true) {
          setAuthStatus('unauthenticated');
          setAuthError(
            health?.error ||
              'إعداد Firebase للواجهة والخادم غير متطابق. تم إيقاف تسجيل الدخول في المعاينة.'
          );
          return;
        }

        unsubscribeAuth = onAuthStateChanged(auth, (fbUser) => {
          void syncSessionWithBackend(fbUser);
        });
        unsubscribeToken = onIdTokenChanged(auth, async (fbUser) => {
          firebaseUserRef.current = fbUser;
          if (fbUser) {
            try {
              tokenRef.current = await fbUser.getIdToken();
            } catch {
              // Ignore token refresh transient issues
            }
          } else {
            tokenRef.current = null;
          }
        });
      } catch {
        if (!cancelled) {
          setAuthStatus('unauthenticated');
          setAuthError('تعذر التحقق من إعداد Firebase في المعاينة. تم إيقاف تسجيل الدخول.');
        }
      }
    };

    void startFirebaseSession();
    return () => {
      cancelled = true;
      unsubscribeAuth();
      unsubscribeToken();
    };
  }, [syncSessionWithBackend]);

  // Initial load + silent 12s background refresh for notifications & updates
  useEffect(() => {
    if (authStatus !== 'approved') return;
    void refreshStateFromServer();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshStateFromServer();
      }
    }, 12000);
    return () => window.clearInterval(timer);
  }, [authStatus, refreshStateFromServer]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    if (!auth || !googleAuthProvider || firebaseConfigError) {
      setAuthError(firebaseConfigError || 'إعداد Firebase غير صالح؛ تم إيقاف تسجيل الدخول.');
      return;
    }
    try {
      await setPersistence(auth, browserLocalPersistence).catch(() => {});
      const cred = await signInWithPopup(auth, googleAuthProvider);
      await syncSessionWithBackend(cred.user);
    } catch (err) {
      setAuthError(translateFirebaseErrorAr(err));
    }
  };

  const signInWithEmail = async (
    email: string,
    password: string,
    rememberMe: boolean
  ): Promise<boolean> => {
    setAuthError(null);
    if (!auth || firebaseConfigError) {
      setAuthError(firebaseConfigError || 'إعداد Firebase غير صالح؛ تم إيقاف تسجيل الدخول.');
      return false;
    }
    try {
      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence
      ).catch(() => {});
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await syncSessionWithBackend(cred.user);
      return true;
    } catch (err) {
      setAuthError(translateFirebaseErrorAr(err));
      return false;
    }
  };

  const signUpWithEmail = async (payload: {
    fullName: string;
    email: string;
    password: string;
    department: string;
    requestedRole: RoleId;
  }): Promise<boolean> => {
    setAuthError(null);
    if (!auth || firebaseConfigError) {
      setAuthError(firebaseConfigError || 'إعداد Firebase غير صالح؛ تم إيقاف إنشاء الحساب.');
      return false;
    }
    try {
      await setPersistence(auth, browserLocalPersistence).catch(() => {});
      const cred = await createUserWithEmailAndPassword(
        auth,
        payload.email.trim(),
        payload.password
      );
      await updateProfile(cred.user, { displayName: payload.fullName.trim() }).catch(
        () => {}
      );
      const token = await cred.user.getIdToken(true);
      tokenRef.current = token;
      firebaseUserRef.current = cred.user;

      // Ensure user row is created in PostgreSQL and pre-filled with requested role/department
      await syncSessionWithBackend(cred.user);
      await fetch('/api/auth/register-request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fullName: payload.fullName.trim(),
          department: payload.department,
          requestedRole: payload.requestedRole,
        }),
      });
      await syncSessionWithBackend(cred.user);
      return true;
    } catch (err) {
      setAuthError(translateFirebaseErrorAr(err));
      return false;
    }
  };

  const resetPasswordWithEmail = async (email: string): Promise<boolean> => {
    setAuthError(null);
    if (!auth || firebaseConfigError) {
      setAuthError(firebaseConfigError || 'إعداد Firebase غير صالح؛ تم إيقاف العملية.');
      return false;
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return true;
    } catch (err) {
      setAuthError(translateFirebaseErrorAr(err));
      return false;
    }
  };

  const signOutUser = async () => {
    setAuthError(null);
    if (!auth) {
      setAuthStatus('unauthenticated');
      return;
    }
    try {
      await signOut(auth);
      tokenRef.current = null;
      firebaseUserRef.current = null;
      setAuthUser(null);
      setAuthStatus('unauthenticated');
    } catch {
      setAuthError('تعذر تسجيل الخروج حالياً.');
    }
  };

  const clearAuthError = () => setAuthError(null);

  const submitRegistrationRequest = async (payload: {
    fullName: string;
    department: string;
    requestedRole: RoleId;
  }): Promise<boolean> => {
    try {
      const headers = await getFreshHeaders();
      const res = await fetch('/api/auth/register-request', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        setAuthError('تعذر إرسال طلب التسجيل، يرجى التأكد من البيانات.');
        return false;
      }
      const data = (await res.json()) as { user: ExtendedUserAccount };
      setAuthUser(data.user);
      setAuthError(null);
      return true;
    } catch {
      setAuthError('تعذر إرسال طلب التسجيل حالياً.');
      return false;
    }
  };

  const hasPermission = (permission: PermissionId): boolean => {
    return activeRole.permissions.includes(permission);
  };

  const appendAudit = (
    prevLogs: AuditLogEntry[],
    action: string,
    targetId?: string
  ): AuditLogEntry[] => {
    const entry: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: nowTimeStr(),
      userId: activeUser.id,
      userName: activeUser.fullName,
      roleId: activeUser.roleId,
      action,
      targetId,
    };
    return [entry, ...prevLogs].slice(0, 80);
  };

  const switchRoleDemo = (roleId: RoleId) => {
    if (!canSwitchRoles) return;
    const matchingUser =
      state.users.find(
        (u) => u.roleId === roleId && u.active && u.approvalStatus !== 'pending'
      ) ?? state.users.find((u) => u.roleId === roleId);
    if (!matchingUser) return;
    setState((prev) => ({
      ...prev,
      activeUserId: matchingUser.id,
    }));
  };

  const switchUser = (userId: string) => {
    if (!canSwitchRoles) return;
    setState((prev) => ({
      ...prev,
      activeUserId: userId,
    }));
  };

  // Outbound Step 1 & 2
  const createOutboundReferral = (input: NewOutboundInput): ReferralCase => {
    const t = nowTimeStr();
    const newId = `REF-${1051 + state.referrals.length + Math.floor(Math.random() * 90)}`;
    const routing = computeOutboundInitialRouting(
      input.outboundType,
      input.patientEligibility
    );

    const newReferral: ReferralCase = {
      id: newId,
      direction: 'outbound',
      outboundType: input.outboundType,
      patientEligibility: input.patientEligibility,
      basicInsurance: input.basicInsurance,
      patientName: input.patientName,
      nationalId: input.nationalId,
      mrn: input.mrn,
      age: input.age,
      gender: input.gender,
      specialty: input.specialty,
      diagnosis: input.diagnosis,
      clinicalSummary: input.clinicalSummary,
      vitals: input.vitals,
      sourceHospital: 'مستشفانا (المركز الرئيسي)',
      targetHospital: input.targetHospital,
      classification: input.outboundType,
      status: routing.status,
      hisPulled: false,
      requiredBedCategory: input.requiredBedCategory,
      requiredBedType: input.requiredBedType,
      createdBy: activeUser.fullName,
      createdAt: `2026-11-29 ${t}`,
      updatedAt: `2026-11-29 ${t}`,
      timeline: [
        {
          id: `tl-${Date.now()}`,
          timestamp: t,
          actorName: activeUser.fullName,
          actorRole: activeUser.roleId,
          action: `إنشاء إحالة صادرة (${input.outboundType}) — ${routing.destinationLabel}`,
        },
      ],
    };

    setState((prev) => ({
      ...prev,
      referrals: [newReferral, ...prev.referrals],
      auditLogs: appendAudit(
        prev.auditLogs,
        `إنشاء إحالة صادرة ${newId} وتوجيهها تلقائياً إلى ${routing.destinationLabel}`,
        newId
      ),
    }));

    void silentSync('/api/referrals/outbound', 'POST', {
      refCode: newId,
      outboundType: input.outboundType,
      patientEligibility: input.patientEligibility,
      basicInsurance: input.basicInsurance,
      patientName: input.patientName,
      nationalId: input.nationalId,
      mrn: input.mrn,
      age: input.age,
      gender: input.gender,
      specialty: input.specialty,
      diagnosis: input.diagnosis,
      clinicalSummary: input.clinicalSummary,
      vitals: input.vitals,
      targetHospital: input.targetHospital,
      requiredBedCategory: input.requiredBedCategory,
      requiredBedType: input.requiredBedType,
      status: routing.status,
      destinationLabel: routing.destinationLabel,
    });

    return newReferral;
  };

  // Outbound Step 3A
  const assignOutboundBedAndCloseInternal = (referralId: string, bedId: string) => {
    const t = nowTimeStr();
    setState((prev) => {
      const targetBed = prev.beds.find((b) => b.id === bedId);
      const targetRef = prev.referrals.find((r) => r.id === referralId);
      if (!targetBed || !targetRef || targetBed.status !== 'available') return prev;

      const beds = prev.beds.map((b) =>
        b.id === bedId
          ? {
              ...b,
              status: 'occupied' as const,
              patientName: targetRef.patientName,
              referralId: targetRef.id,
              updatedAt: t,
            }
          : b
      );

      const referrals = prev.referrals.map((ref) =>
        ref.id === referralId
          ? {
              ...ref,
                status: 'awaiting_coordinator_his' as const,
                assignedBedId: targetBed.id,
                assignedWard: targetBed.ward,
                closureReason: undefined,
              updatedAt: `2026-11-29 ${t}`,
              timeline: [
                ...ref.timeline,
                {
                  id: `tl-${Date.now()}`,
                  timestamp: t,
                  actorName: activeUser.fullName,
                  actorRole: activeUser.roleId,
                  action: `تأكيد توفر السرير ${targetBed.bedNumber} — تحويل الإحالة مباشرة إلى المنسق لإصدار الرقم الوزاري`,
                },
              ],
            }
          : ref
      );

      return {
        ...prev,
        beds,
        referrals,
        auditLogs: appendAudit(
          prev.auditLogs,
          `تأكيد توفر السرير ${targetBed.bedNumber} وتحويل الإحالة ${referralId} مباشرة إلى المنسق`,
          referralId
        ),
      };
    });

    void silentSync(`/api/referrals/${encodeURIComponent(referralId)}/outbound-assign-bed`, 'POST', {
      bedId,
    });
  };

  // Outbound Step 3B
  const routeOutboundNoBed = (referralId: string, reason: string) => {
    const t = nowTimeStr();
    setState((prev) => {
      const targetRef = prev.referrals.find((r) => r.id === referralId);
      if (!targetRef) return prev;

      const isVisitor = targetRef.patientEligibility === 'visitor';
      const nextStatus: ReferralStatus = 'routed_to_insurance';
      const routeMsg = isVisitor
        ? 'عدم توفر سرير (مريض زائر) — تحويل آلي إلى التأمين'
        : 'عدم توفر سرير (مريض غير زائر) — حفظ السبب وتحويل المعاملة إلى DRG قبل الرقم الوزاري';

      const referrals = prev.referrals.map((ref) =>
        ref.id === referralId
          ? {
              ...ref,
              status: nextStatus,
              noBedReason: reason,
              updatedAt: `2026-11-29 ${t}`,
              timeline: [
                ...ref.timeline,
                {
                  id: `tl-${Date.now()}`,
                  timestamp: t,
                  actorName: activeUser.fullName,
                  actorRole: activeUser.roleId,
                  action: routeMsg,
                  details: reason,
                },
              ],
            }
          : ref
      );

      return {
        ...prev,
        referrals,
        auditLogs: appendAudit(prev.auditLogs, `${routeMsg} (${referralId})`, referralId),
      };
    });

    void silentSync(`/api/referrals/${encodeURIComponent(referralId)}/outbound-no-bed`, 'POST', {
      reason,
    });
  };

  // Outbound Step 4A
  const submitInsuranceCoding = (
    referralId: string,
    coding: Omit<InsuranceCodingDetails, 'codedBy' | 'codedAt' | 'sentToPhysician'>
  ) => {
    const t = nowTimeStr();
    setState((prev) => ({
      ...prev,
      referrals: prev.referrals.map((ref) =>
        ref.id === referralId
          ? {
              ...ref,
              status: ref.patientEligibility !== 'visitor' && ref.noBedReason?.trim()
                ? 'awaiting_coordinator_his'
                : 'awaiting_physician_service_purchase',
              insuranceCoding: {
                ...coding,
                codedBy: activeUser.fullName,
                codedAt: t,
                sentToPhysician: true,
              },
              updatedAt: `2026-11-29 ${t}`,
              timeline: [
                ...ref.timeline,
                {
                  id: `tl-${Date.now()}`,
                  timestamp: t,
                  actorName: activeUser.fullName,
                  actorRole: activeUser.roleId,
                  action: ref.patientEligibility !== 'visitor' && ref.noBedReason?.trim()
                    ? `تسجيل DRG (${coding.drgCode}) وإرسال المعاملة للمنسق لإصدار الرقم الوزاري`
                    : `تسجيل DRG (${coding.drgCode}) وكود التأمين وICD وإعادة المعاملة للطبيب لشراء الخدمة`,
                },
              ],
            }
          : ref
      ),
      auditLogs: appendAudit(
        prev.auditLogs,
        `ترميز DRG/ICD من التأمين وإعادة ${referralId} للطبيب لتعبئة شراء الخدمة`,
        referralId
      ),
    }));

    void silentSync(`/api/referrals/${encodeURIComponent(referralId)}/insurance-coding`, 'POST', coding);
  };

  // Outbound Step 4B
  const completeServicePurchase = (referralId: string, details: ServicePurchaseDetails) => {
    const t = nowTimeStr();
    setState((prev) => ({
      ...prev,
      referrals: prev.referrals.map((ref) =>
        ref.id === referralId
          ? {
              ...ref,
              classification: 'service_purchase',
              status: 'awaiting_coordinator_his',
              servicePurchase: {
                ...details,
                isServicePurchase: true,
                completedByPhysician: true,
                completedAt: t,
              },
              updatedAt: `2026-11-29 ${t}`,
              timeline: [
                ...ref.timeline,
                {
                  id: `tl-${Date.now()}`,
                  timestamp: t,
                  actorName: activeUser.fullName,
                  actorRole: activeUser.roleId,
                  action: `تعبئة واعتماد نموذج شراء الخدمة (${details.serviceCode}) وإرساله للمنسق`,
                },
              ],
            }
          : ref
      ),
      auditLogs: appendAudit(
        prev.auditLogs,
        `اعتماد نموذج شراء الخدمة للإحالة ${referralId} وإرسالها للمنسق`,
        referralId
      ),
    }));

    void silentSync(`/api/referrals/${encodeURIComponent(referralId)}/service-purchase`, 'POST', details);
  };

  // Outbound Step 5A
  const pullHisData = (
    referralId: string,
    options?: {
      eligibilityVerified?: boolean;
      policyExpiryDate?: string;
      notes?: string;
    }
  ) => {
    const t = nowTimeStr();
    let syncPayload = {
      eligibilityVerified: true,
      policyExpiryDate: '2027-06-30',
      notes: '',
    };

    setState((prev) => {
      const referrals = prev.referrals.map((ref) => {
        if (ref.id !== referralId) return ref;
        const hisMatch = HIS_DIRECTORY[ref.nationalId];
        const resolvedExpiry =
          options?.policyExpiryDate ||
          ref.policyExpiryDate ||
          ref.basicInsurance?.expiryDate ||
          hisMatch?.policyExpiryDate ||
          '2027-06-30';
        const verified = options?.eligibilityVerified ?? true;
        const resolvedNotes =
          options?.notes ||
          (hisMatch
            ? `تم السحب من HIS (${hisMatch.hisSyncedAt}) · الأهلية: ${hisMatch.insuranceEligibility} · انتهاء الوثيقة: ${resolvedExpiry}`
            : `تم السحب من HIS والتحقق من الأهلية (تاريخ انتهاء الوثيقة: ${resolvedExpiry}).`);

        syncPayload = {
          eligibilityVerified: verified,
          policyExpiryDate: resolvedExpiry,
          notes: resolvedNotes,
        };

        return {
          ...ref,
          hisPulled: true,
          mrn: hisMatch?.mrn ?? ref.mrn,
          vitals: hisMatch?.vitals ?? ref.vitals,
          eligibilityVerified: verified,
          policyExpiryDate: resolvedExpiry,
          hisNotes: resolvedNotes,
          updatedAt: `2026-11-29 ${t}`,
          timeline: [
            ...ref.timeline,
            {
              id: `tl-${Date.now()}`,
              timestamp: t,
              actorName: activeUser.fullName,
              actorRole: activeUser.roleId,
              action: `سحب بيانات HIS والتحقق من الأهلية وتاريخ انتهاء الوثيقة (${resolvedExpiry})`,
            },
          ],
        };
      });
      return {
        ...prev,
        referrals,
        auditLogs: appendAudit(
          prev.auditLogs,
          `سحب بيانات HIS والتحقق من الوثيقة للطلب ${referralId}`,
          referralId
        ),
      };
    });

    void silentSync(`/api/referrals/${encodeURIComponent(referralId)}/pull-his`, 'POST', syncPayload);
  };

  // Outbound Step 5B
  const issueMinisterialNumber = (
    referralId: string,
    ministerialNumber: string,
    targetHospital?: string
  ) => {
    const t = nowTimeStr();
    const finalMoh =
      ministerialNumber.trim() ||
      `${state.settings.ministerialPrefix}-${Math.floor(884200 + Math.random() * 900)}`;
    const existingRef = state.referrals.find((r) => r.id === referralId);
    const resolvedHospital = targetHospital || existingRef?.targetHospital || '';

    setState((prev) => ({
      ...prev,
      referrals: prev.referrals.map((ref) =>
        ref.id === referralId
          ? {
              ...ref,
              ministerialNumber: finalMoh,
              targetHospital: resolvedHospital || ref.targetHospital,
              status:
                ref.direction === 'outbound'
                  ? ('pending_receiving_hospital' as const)
                  : ref.status,
              physicianNotifiedReady: true,
              updatedAt: `2026-11-29 ${t}`,
              timeline: [
                ...ref.timeline,
                {
                  id: `tl-${Date.now()}`,
                  timestamp: t,
                  actorName: activeUser.fullName,
                  actorRole: activeUser.roleId,
                  action: `إصدار وإدخال الرقم الوزاري ${finalMoh} وإشعار الطبيب بأن المعاملة مكتملة وبانتظار قبول المستشفى المستقبِل`,
                },
              ],
            }
          : ref
      ),
      auditLogs: appendAudit(
        prev.auditLogs,
        `إدخال الرقم الوزاري ${finalMoh} وإشعار الطبيب للطلب ${referralId}`,
        referralId
      ),
    }));

    void silentSync(`/api/referrals/${encodeURIComponent(referralId)}/issue-ministerial`, 'POST', {
      ministerialNumber: finalMoh,
      targetHospital: resolvedHospital,
    });
  };

  const classifyReferral = (referralId: string, classification: CaseClassification) => {
    const t = nowTimeStr();
    setState((prev) => ({
      ...prev,
      referrals: prev.referrals.map((ref) =>
        ref.id === referralId
          ? {
              ...ref,
              classification,
              updatedAt: `2026-11-29 ${t}`,
              timeline: [
                ...ref.timeline,
                {
                  id: `tl-${Date.now()}`,
                  timestamp: t,
                  actorName: activeUser.fullName,
                  actorRole: activeUser.roleId,
                  action: `تحديث تصنيف الحالة إلى: ${classification}`,
                },
              ],
            }
          : ref
      ),
      auditLogs: appendAudit(prev.auditLogs, `تصنيف الإحالة ${referralId}`, referralId),
    }));

    void silentSync(`/api/referrals/${encodeURIComponent(referralId)}/classify`, 'POST', {
      classification,
    });
  };

  // Inbound Step 1
  const receiveExternalInboundReferral = (input: NewInboundInput): ReferralCase => {
    const t = nowTimeStr();
    const newId = `REF-${1051 + state.referrals.length + Math.floor(Math.random() * 90)}`;
    const mrn = `EXT-${Math.floor(10000 + Math.random() * 89999)}`;
    const physician = state.users.find((u) => u.id === input.assignedPhysicianId);

    const newRef: ReferralCase = {
      id: newId,
      direction: 'inbound',
      patientEligibility: input.patientEligibility,
      ministerialNumber: input.ministerialNumber.trim(),
      patientName: input.patientName.trim(),
      nationalId: input.nationalId.trim(),
      mrn,
      age: input.age,
      gender: input.gender,
      specialty: input.specialty,
      assignedPhysicianId: physician?.id,
      assignedPhysicianName: physician?.fullName,
      diagnosis: input.diagnosis.trim(),
      clinicalSummary: input.clinicalSummary.trim(),
      vitals: input.vitals,
      sourceHospital: input.sourceHospital.trim(),
      targetHospital: 'مستشفانا (المركز الرئيسي)',
      classification: input.referralType,
      status: physician ? 'pending_medical_review' : 'awaiting_coordinator_inbound_assign',
      hisPulled: true,
      requiredBedCategory: input.requiredBedCategory,
      requiredBedType: input.requiredBedType,
      createdBy: activeUser.fullName,
      createdAt: `2026-11-29 ${t}`,
      updatedAt: `2026-11-29 ${t}`,
      timeline: [
        {
          id: `tl-${Date.now()}`,
          timestamp: t,
          actorName: activeUser.fullName,
          actorRole: activeUser.roleId,
          action: physician
            ? `استقبال إحالة واردة (${input.specialty}) وتعيين ${physician.fullName}`
            : 'استقبال إحالة واردة جديدة',
        },
      ],
    };

    setState((prev) => ({
      ...prev,
      referrals: [newRef, ...prev.referrals],
      auditLogs: appendAudit(
        prev.auditLogs,
        `استقبال وتصنيف إحالة واردة ${newId}`,
        newId
      ),
    }));

    void silentSync('/api/referrals/inbound', 'POST', {
      refCode: newId,
      ministerialNumber: input.ministerialNumber.trim(),
      patientName: input.patientName.trim(),
      nationalId: input.nationalId.trim(),
      patientEligibility: input.patientEligibility,
      mrn,
      age: input.age,
      gender: input.gender,
      sourceHospital: input.sourceHospital.trim(),
      diagnosis: input.diagnosis.trim(),
      clinicalSummary: input.clinicalSummary.trim(),
      vitals: input.vitals,
      specialty: input.specialty,
      referralType: input.referralType,
      requiredBedCategory: input.requiredBedCategory,
      requiredBedType: input.requiredBedType,
      assignedPhysicianId: physician?.id,
      assignedPhysicianName: physician?.fullName,
    });

    return newRef;
  };

  const classifyAndAssignInbound = (
    referralId: string,
    specialty: string,
    requiredBedCategory: 'عناية' | 'عادي' | 'عزل',
    requiredBedType: string,
    physicianId: string
  ) => {
    const t = nowTimeStr();
    const physician = state.users.find((u) => u.id === physicianId);
    const physicianName = physician?.fullName ?? 'الطبيب المختص';

    setState((prev) => {
      const referrals = prev.referrals.map((ref) =>
        ref.id === referralId
          ? {
              ...ref,
              specialty,
              requiredBedCategory,
              requiredBedType,
              assignedPhysicianId: physician?.id,
              assignedPhysicianName: physicianName,
              status: 'pending_medical_review' as const,
              updatedAt: `2026-11-29 ${t}`,
              timeline: [
                ...ref.timeline,
                {
                  id: `tl-${Date.now()}`,
                  timestamp: t,
                  actorName: activeUser.fullName,
                  actorRole: activeUser.roleId,
                  action: `تصنيف التخصص (${specialty} · سرير ${requiredBedCategory}) وتعيين ${physicianName}`,
                },
              ],
            }
          : ref
      );
      return {
        ...prev,
        referrals,
        auditLogs: appendAudit(
          prev.auditLogs,
          `تصنيف الإحالة الواردة ${referralId} وتعيين الطبيب المختص`,
          referralId
        ),
      };
    });

    void silentSync(`/api/referrals/${encodeURIComponent(referralId)}/inbound-assign`, 'POST', {
      specialty,
      requiredBedCategory,
      requiredBedType,
      assignedPhysicianId: physicianId,
      assignedPhysicianName: physicianName,
    });
  };

  // Inbound Step 2
  const submitMedicalResponse = (
    referralId: string,
    response: Omit<MedicalResponseDetails, 'respondedBy' | 'respondedAt'>
  ) => {
    const t = nowTimeStr();
    setState((prev) => ({
      ...prev,
      referrals: prev.referrals.map((ref) => {
        if (ref.id !== referralId) return ref;
        const isAccepted =
          response.decision === 'accepted' || response.decision === 'accepted_with_notes';
        const nextStatus: ReferralStatus = isAccepted
          ? 'awaiting_bed_reservation'
          : 'returned_to_coordinator_inbound';

        return {
          ...ref,
          status: nextStatus,
          medicalResponse: {
            ...response,
            respondedBy: activeUser.fullName,
            respondedAt: t,
          },
          updatedAt: `2026-11-29 ${t}`,
          timeline: [
            ...ref.timeline,
            {
              id: `tl-${Date.now()}`,
              timestamp: t,
              actorName: activeUser.fullName,
              actorRole: activeUser.roleId,
              action: isAccepted
                ? `قرار سريري (${response.templateTitle}) — تحويل تلقائي لإدارة الأسرّة لحجز السرير`
                : `قرار سريري (${response.templateTitle}) — إعادة للمنسق`,
              details: response.clinicalNotes,
            },
          ],
        };
      }),
      auditLogs: appendAudit(
        prev.auditLogs,
        `إصدار القرار السريري للإحالة الواردة ${referralId}`,
        referralId
      ),
    }));

    void silentSync(`/api/referrals/${encodeURIComponent(referralId)}/medical-response`, 'POST', response);
  };

  // Inbound Step 3A
  const reserveBedForInbound = (referralId: string, bedId: string) => {
    const t = nowTimeStr();
    setState((prev) => {
      const targetBed = prev.beds.find((b) => b.id === bedId);
      const targetRef = prev.referrals.find((r) => r.id === referralId);
      if (!targetBed || !targetRef || targetBed.status !== 'available') return prev;

      const beds = prev.beds.map((b) =>
        b.id === bedId
          ? {
              ...b,
              status: 'reserved' as const,
              patientName: targetRef.patientName,
              referralId: targetRef.id,
              updatedAt: t,
            }
          : b
      );

      const referrals = prev.referrals.map((ref) =>
        ref.id === referralId
          ? {
              ...ref,
              status: 'bed_reserved_for_physician' as const,
              assignedBedId: targetBed.id,
              assignedWard: targetBed.ward,
              updatedAt: `2026-11-29 ${t}`,
              timeline: [
                ...ref.timeline,
                {
                  id: `tl-${Date.now()}`,
                  timestamp: t,
                  actorName: activeUser.fullName,
                  actorRole: activeUser.roleId,
                  action: `حجز السرير ${targetBed.bedNumber} (${targetBed.bedCategory}) مبدئياً وإعادة الطلب للطبيب لإكمال الإجراءات`,
                },
              ],
            }
          : ref
      );

      return {
        ...prev,
        beds,
        referrals,
        auditLogs: appendAudit(
          prev.auditLogs,
          `حجز مبدئي للسرير ${targetBed.bedNumber} وإعادة ${referralId} للطبيب`,
          referralId
        ),
      };
    });

    void silentSync(`/api/referrals/${encodeURIComponent(referralId)}/reserve-bed`, 'POST', {
      bedId,
    });
  };

  // Inbound Step 3B
  const returnInboundNoBed = (referralId: string, reason: string) => {
    const t = nowTimeStr();
    setState((prev) => ({
      ...prev,
      referrals: prev.referrals.map((ref) =>
        ref.id === referralId
          ? {
              ...ref,
              status: 'no_bed_return_coordinator',
              noBedReason: reason,
              updatedAt: `2026-11-29 ${t}`,
              timeline: [
                ...ref.timeline,
                {
                  id: `tl-${Date.now()}`,
                  timestamp: t,
                  actorName: activeUser.fullName,
                  actorRole: activeUser.roleId,
                  action: 'عدم توفر سرير — إعادة المعاملة للمنسق للاعتذار',
                  details: reason,
                },
              ],
            }
          : ref
      ),
      auditLogs: appendAudit(
        prev.auditLogs,
        `عدم توفر سرير للإحالة الواردة ${referralId} وإعادتها للمنسق للاعتذار`,
        referralId
      ),
    }));

    void silentSync(`/api/referrals/${encodeURIComponent(referralId)}/inbound-no-bed`, 'POST', {
      reason,
    });
  };

  // Inbound Step 4A
  const completeInboundClinicalProcedures = (referralId: string, notes: string) => {
    const t = nowTimeStr();
    setState((prev) => ({
      ...prev,
      referrals: prev.referrals.map((ref) =>
        ref.id === referralId
          ? {
              ...ref,
              status: 'awaiting_bed_confirmation',
              inboundClinicalCompleted: true,
              inboundClinicalCompletionNotes: notes,
              updatedAt: `2026-11-29 ${t}`,
              timeline: [
                ...ref.timeline,
                {
                  id: `tl-${Date.now()}`,
                  timestamp: t,
                  actorName: activeUser.fullName,
                  actorRole: activeUser.roleId,
                  action: 'إكمال الإجراءات السريرية من الطبيب — إحالة لإدارة الأسرّة لتأكيد التسكين الفعلي',
                  details: notes,
                },
              ],
            }
          : ref
      ),
      auditLogs: appendAudit(
        prev.auditLogs,
        `إكمال الإجراءات السريرية للإحالة الواردة ${referralId}`,
        referralId
      ),
    }));

    void silentSync(
      `/api/referrals/${encodeURIComponent(referralId)}/inbound-complete-clinical`,
      'POST',
      { notes }
    );
  };

  // Inbound Step 4B
  const confirmActualBedPlacement = (referralId: string) => {
    const t = nowTimeStr();
    setState((prev) => {
      const targetRef = prev.referrals.find((r) => r.id === referralId);
      if (!targetRef) return prev;

      const beds = prev.beds.map((b) =>
        b.id === targetRef.assignedBedId
          ? {
              ...b,
              status: 'occupied' as const,
              updatedAt: t,
            }
          : b
      );

      const referrals = prev.referrals.map((ref) =>
        ref.id === referralId
          ? {
              ...ref,
              status: 'awaiting_patient_arrival' as const,
              updatedAt: `2026-11-29 ${t}`,
              timeline: [
                ...ref.timeline,
                {
                  id: `tl-${Date.now()}`,
                  timestamp: t,
                  actorName: activeUser.fullName,
                  actorRole: activeUser.roleId,
                  action: 'تأكيد التسكين الفعلي للسرير — متابعة المنسق لوصول المريض وإغلاق الإحالة',
                },
              ],
            }
          : ref
      );

      return {
        ...prev,
        beds,
        referrals,
        auditLogs: appendAudit(
          prev.auditLogs,
          `تأكيد التسكين الفعلي للإحالة ${referralId}`,
          referralId
        ),
      };
    });

    void silentSync(
      `/api/referrals/${encodeURIComponent(referralId)}/confirm-bed-placement`,
      'POST',
      {}
    );
  };

  // Final Closure
  const closeReferral = (
    referralId: string,
    closureReason: string,
    markTransferred?: boolean
  ) => {
    const t = nowTimeStr();
    setState((prev) => ({
      ...prev,
      referrals: prev.referrals.map((ref) =>
        ref.id === referralId
          ? {
              ...ref,
              status: markTransferred ? 'transferred' : 'closed',
              closureReason,
              updatedAt: `2026-11-29 ${t}`,
              timeline: [
                ...ref.timeline,
                {
                  id: `tl-${Date.now()}`,
                  timestamp: t,
                  actorName: activeUser.fullName,
                  actorRole: activeUser.roleId,
                  action: markTransferred
                    ? 'تأكيد نقل المريض وإتمام الإحالة'
                    : 'تأكيد الوصول / الاعتذار وإغلاق الإحالة نهائياً',
                  details: closureReason,
                },
              ],
            }
          : ref
      ),
      auditLogs: appendAudit(
        prev.auditLogs,
        `${markTransferred ? 'تأكيد نقل' : 'إغلاق نهائي'} للإحالة ${referralId}`,
        referralId
      ),
    }));

    void silentSync(`/api/referrals/${encodeURIComponent(referralId)}/close`, 'POST', {
      closureReason,
      markTransferred: Boolean(markTransferred),
    });
  };

  const toggleBedMaintenance = (bedId: string) => {
    const t = nowTimeStr();
    setState((prev) => ({
      ...prev,
      beds: prev.beds.map((b) => {
        if (b.id !== bedId || b.status === 'occupied' || b.status === 'reserved') return b;
        return {
          ...b,
          status: b.status === 'maintenance' ? 'available' : 'maintenance',
          updatedAt: t,
        };
      }),
    }));

    void silentSync(`/api/beds/${encodeURIComponent(bedId)}/toggle-maintenance`, 'POST', {});
  };

  const toggleRolePermission = (roleId: RoleId, permissionId: PermissionId) => {
    const role = state.roles[roleId];
    const exists = role.permissions.includes(permissionId);
    const nextPerms = exists
      ? role.permissions.filter((p) => p !== permissionId)
      : [...role.permissions, permissionId];

    setState((prev) => ({
      ...prev,
      roles: {
        ...prev.roles,
        [roleId]: {
          ...prev.roles[roleId],
          permissions: nextPerms,
        },
      },
      auditLogs: appendAudit(
        prev.auditLogs,
        `تعديل صلاحية (${permissionId}) للدور (${role.nameAr})`,
        roleId
      ),
    }));

    void silentSync('/api/admin/permissions', 'POST', {
      roleId,
      permissions: nextPerms,
    });
  };

  const addUserAccount = (user: Omit<ExtendedUserAccount, 'id' | 'lastActive'>) => {
    const newUser: ExtendedUserAccount = {
      ...user,
      id: `usr-${Date.now()}`,
      approvalStatus: 'approved',
      lastActive: 'أضيف حديثاً',
    };
    setState((prev) => ({
      ...prev,
      users: [newUser, ...prev.users],
      auditLogs: appendAudit(
        prev.auditLogs,
        `إنشاء حساب مستخدم جديد: ${user.fullName}`,
        newUser.id
      ),
    }));

    void silentSync('/api/admin/users', 'POST', user);
  };

  const toggleUserActive = (userId: string) => {
    const target = state.users.find((u) => u.id === userId);
    const nextActive = target ? !target.active : true;
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === userId ? { ...u, active: nextActive } : u)),
      auditLogs: appendAudit(prev.auditLogs, `تغيير حالة تفعيل الحساب ${userId}`, userId),
    }));

    void silentSync(`/api/admin/users/${encodeURIComponent(userId)}`, 'PATCH', {
      active: nextActive,
    });
  };

  const updateUserRole = (userId: string, roleId: RoleId) => {
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === userId ? { ...u, roleId } : u)),
      auditLogs: appendAudit(
        prev.auditLogs,
        `تعديل الدور الوظيفي للمستخدم ${userId} إلى ${prev.roles[roleId].nameAr}`,
        userId
      ),
    }));

    void silentSync(`/api/admin/users/${encodeURIComponent(userId)}`, 'PATCH', {
      roleId,
    });
  };

  const approveOrRejectRegistration = async (
    userId: string,
    decision: 'approved' | 'rejected',
    roleId: RoleId,
    department: string
  ) => {
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId
          ? {
              ...u,
              approvalStatus: decision,
              roleId,
              department,
              active: decision === 'approved',
              lastActive: decision === 'approved' ? 'معتمد حديثاً' : 'مرفوض',
            }
          : u
      ),
      auditLogs: appendAudit(
        prev.auditLogs,
        decision === 'approved'
          ? `اعتماد طلب تسجيل وتعيين الدور (${state.roles[roleId].nameAr})`
          : 'رفض طلب التسجيل الجديد',
        userId
      ),
    }));

    await silentSync(`/api/admin/registrations/${encodeURIComponent(userId)}/decision`, 'POST', {
      decision,
      roleId,
      department,
    });
  };

  const updateSettings = (next: SystemSettings) => {
    setState((prev) => ({
      ...prev,
      settings: next,
      auditLogs: appendAudit(prev.auditLogs, 'تحديث الإعدادات التقنية للنظام'),
    }));

    void silentSync('/api/admin/settings', 'PUT', next);
  };

  const resetDemoData = () => {
    void refreshStateFromServer();
  };

  // Restricted Chat & Medical Attachments
  const fetchReferralComms = useCallback(
    async (refCode: string) => {
      try {
        const headers = await getFreshHeaders();
        const res = await fetch(
          `/api/referrals/${encodeURIComponent(refCode)}/communications`,
          { headers }
        );
        if (!res.ok) {
          return { allowed: false, messages: [], attachments: [] };
        }
        return (await res.json()) as {
          allowed: boolean;
          messages: ReferralChatMessage[];
          attachments: ReferralAttachmentItem[];
        };
      } catch {
        return { allowed: true, messages: [], attachments: [] };
      }
    },
    [getFreshHeaders]
  );

  const sendReferralMessage = useCallback(
    async (refCode: string, messageText: string): Promise<ReferralChatMessage | null> => {
      try {
        const headers = await getFreshHeaders();
        const res = await fetch(
          `/api/referrals/${encodeURIComponent(refCode)}/messages`,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({ messageText }),
          }
        );
        if (!res.ok) return null;
        const data = (await res.json()) as { message: ReferralChatMessage };
        return data.message;
      } catch {
        return null;
      }
    },
    [getFreshHeaders]
  );

  const uploadReferralAttachment = useCallback(
    async (
      refCode: string,
      file: File
    ): Promise<{ ok: boolean; attachment?: ReferralAttachmentItem; error?: string }> => {
      if (file.size > 5 * 1024 * 1024) {
        return { ok: false, error: 'الحد الأقصى لحجم المرفق الطبي 5 ميجابايت.' };
      }
      try {
        const base64Data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const raw = String(reader.result || '');
            const idx = raw.indexOf(',');
            resolve(idx >= 0 ? raw.slice(idx + 1) : raw);
          };
          reader.onerror = () => reject(new Error('read_error'));
          reader.readAsDataURL(file);
        });

        const headers = await getFreshHeaders();
        const res = await fetch(
          `/api/referrals/${encodeURIComponent(refCode)}/attachments`,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({
              fileName: file.name,
              mimeType: file.type || 'application/octet-stream',
              fileSizeBytes: file.size,
              fileDataBase64: base64Data,
            }),
          }
        );
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          return {
            ok: false,
            error: errData.error || 'تعذر حفظ المرفق الطبي، تحقق من الصيغة.',
          };
        }
        const data = (await res.json()) as { attachment: ReferralAttachmentItem };
        return { ok: true, attachment: data.attachment };
      } catch {
        return { ok: false, error: 'تعذر قراءة أو رفع الملف حالياً.' };
      }
    },
    [getFreshHeaders]
  );

  const downloadAttachment = useCallback(
    async (attachmentId: number, fileName: string) => {
      try {
        const headers = await getFreshHeaders();
        const res = await fetch(`/api/attachments/${attachmentId}/download`, { headers });
        if (!res.ok) return;
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = blobUrl;
        anchor.download = fileName;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(blobUrl);
      } catch {
        // Silent fallback
      }
    },
    [getFreshHeaders]
  );

  const markNotificationsRead = useCallback(
    (targetRole?: RoleId) => {
      const roleToMark = targetRole ?? activeUser.roleId;
      setState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.targetRole === roleToMark ? { ...n, isRead: true } : n
        ),
      }));
      void silentSync('/api/notifications/mark-read', 'POST', {
        targetRole: roleToMark,
      });
    },
    [activeUser.roleId, silentSync]
  );

  const saveAmbulanceTransfer = useCallback(
    async (input: {
      refCode: string;
      transferStatus: AmbulanceTransferStatus;
      nonTransferReason?: string;
      ambulanceTeam?: string;
      driverOrParamedic?: string;
      dispatchNotes?: string;
      departedAtText?: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (
        input.transferStatus === 'not_transferred' &&
        !input.nonTransferReason?.trim()
      ) {
        return {
          ok: false,
          error: 'يجب ذكر سبب عدم النقل عند اختيار لم يُنقل.',
        };
      }

      const t = nowTimeStr();
      const cleanReason =
        input.transferStatus === 'not_transferred'
          ? input.nonTransferReason?.trim()
          : undefined;

      setState((prev) => {
        const existing = prev.ambulanceTransfers.find(
          (tr) => tr.referralRefCode === input.refCode
        );
        const optimisticRecord: AmbulanceTransferRecord = {
          id: existing?.id ?? -Date.now(),
          referralRefCode: input.refCode,
          transferStatus: input.transferStatus,
          nonTransferReason: cleanReason,
          ambulanceTeam:
            input.transferStatus === 'not_transferred'
              ? undefined
              : input.ambulanceTeam?.trim() || existing?.ambulanceTeam,
          driverOrParamedic:
            input.transferStatus === 'not_transferred'
              ? undefined
              : input.driverOrParamedic?.trim() || existing?.driverOrParamedic,
          dispatchNotes: input.dispatchNotes?.trim() || existing?.dispatchNotes,
          dispatchedBy: existing?.dispatchedBy ?? activeUser.fullName,
          decisionRecordedAtText:
            existing && existing.transferStatus === input.transferStatus
              ? existing.decisionRecordedAtText ?? t
              : t,
          departedAtText:
            input.transferStatus === 'transferred'
              ? input.departedAtText?.trim() || existing?.departedAtText
              : undefined,
          updatedBy: activeUser.fullName,
          updatedAtText: t,
        };

        const nextTransfers = existing
          ? prev.ambulanceTransfers.map((tr) =>
              tr.referralRefCode === input.refCode ? optimisticRecord : tr
            )
          : [optimisticRecord, ...prev.ambulanceTransfers];

        const nextReferrals = prev.referrals.map((ref) => {
          if (ref.id !== input.refCode) return ref;
          if (
            input.transferStatus === 'transferred' &&
            ref.direction === 'outbound' &&
            ref.status === 'pending_receiving_hospital'
          ) {
            return {
              ...ref,
              status: 'transferred' as const,
              updatedAt: `2026-11-29 ${t}`,
            };
          }
          return ref;
        });

        const logAction =
          input.transferStatus === 'transferred'
            ? `النقل الإسعافي: تم النقل (${input.refCode})`
            : input.transferStatus === 'not_transferred'
            ? `النقل الإسعافي: لم يُنقل (${input.refCode}) — ${cleanReason}`
            : `إضافة الإحالة المقبولة ${input.refCode} لقائمة النقل الإسعافي`;

        return {
          ...prev,
          ambulanceTransfers: nextTransfers,
          referrals: nextReferrals,
          auditLogs: appendAudit(prev.auditLogs, logAction, input.refCode),
        };
      });

      try {
        const headers = await getFreshHeaders();
        const res = await fetch('/api/ambulance-transfers', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            refCode: input.refCode,
            transferStatus: input.transferStatus,
            nonTransferReason: cleanReason ?? '',
            ...(input.transferStatus === 'not_transferred'
              ? {}
              : {
                  ambulanceTeam: input.ambulanceTeam?.trim() ?? '',
                  driverOrParamedic: input.driverOrParamedic?.trim() ?? '',
                }),
            dispatchNotes: input.dispatchNotes?.trim() ?? '',
            departedAtText:
              input.transferStatus === 'transferred' ? input.departedAtText?.trim() ?? '' : '',
          }),
        });
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          await refreshStateFromServer();
          return {
            ok: false,
            error: errBody.error || 'تعذر حفظ حالة النقل الإسعافي على الخادم.',
          };
        }
        await refreshStateFromServer();
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: 'تعذر الاتصال بالخادم لحفظ حالة النقل الإسعافي.',
        };
      }
    },
    [activeUser.fullName, getFreshHeaders, refreshStateFromServer]
  );

  return (
    <AppContext.Provider
      value={{
        state,
        authStatus,
        authUser,
        authError,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPasswordWithEmail,
        signOutUser,
        clearAuthError,
        submitRegistrationRequest,
        activeUser,
        activeRole,
        canSwitchRoles,
        hasPermission,
        switchRoleDemo,
        switchUser,
        pullHisData,
        classifyReferral,
        issueMinisterialNumber,
        classifyAndAssignInbound,
        receiveExternalInboundReferral,
        closeReferral,
        createOutboundReferral,
        completeServicePurchase,
        submitMedicalResponse,
        completeInboundClinicalProcedures,
        assignOutboundBedAndCloseInternal,
        routeOutboundNoBed,
        reserveBedForInbound,
        returnInboundNoBed,
        confirmActualBedPlacement,
        toggleBedMaintenance,
        submitInsuranceCoding,
        toggleRolePermission,
        addUserAccount,
        toggleUserActive,
        updateUserRole,
        approveOrRejectRegistration,
        updateSettings,
        resetDemoData,
        fetchReferralComms,
        sendReferralMessage,
        uploadReferralAttachment,
        downloadAttachment,
        markNotificationsRead,
        saveAmbulanceTransfer,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
