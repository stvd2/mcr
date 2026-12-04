import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Clock,
  XCircle,
  LogOut,
  CheckCircle2,
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowRight,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DEFAULT_ROLES } from '../../data/mockData';
import { RoleId } from '../../types/rbac';

type AuthPanelMode = 'signin' | 'signup' | 'forgot';

const ROLE_OPTIONS: RoleId[] = [
  'physician',
  'coordinator',
  'bed_manager',
  'insurance',
  'medical_director',
];

export const AuthScreen: React.FC = () => {
  const {
    state,
    authStatus,
    authUser,
    authError,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resetPasswordWithEmail,
    submitRegistrationRequest,
    signOutUser,
    clearAuthError,
  } = useApp();

  const [mode, setMode] = useState<AuthPanelMode>('signin');
  const [submitting, setSubmitting] = useState(false);

  // Sign-in / Forgot-password form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  // Registration / Pending profile state
  const [fullName, setFullName] = useState(authUser?.fullName || '');
  const [department, setDepartment] = useState(authUser?.department || '');
  const [requestedRole, setRequestedRole] = useState<RoleId>(
    authUser?.requestedRole || 'physician'
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (authUser) {
      setFullName(authUser.fullName || '');
      if (authUser.department) setDepartment(authUser.department);
      if (authUser.requestedRole) setRequestedRole(authUser.requestedRole);
    }
  }, [authUser]);

  const switchMode = (nextMode: AuthPanelMode) => {
    setMode(nextMode);
    setInfoMessage(null);
    clearAuthError();
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setSubmitting(true);
    setInfoMessage(null);
    clearAuthError();
    try {
      await signInWithEmail(email, password, rememberMe);
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim() || !password) return;
    setSubmitting(true);
    setInfoMessage(null);
    clearAuthError();
    try {
      await signUpWithEmail({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        department,
        requestedRole,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    setInfoMessage(null);
    clearAuthError();
    try {
      const ok = await resetPasswordWithEmail(email);
      if (ok) {
        setInfoMessage(
          'تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني في حال كان الحساب مسجلاً.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setSubmitting(true);
    setInfoMessage(null);
    clearAuthError();
    try {
      await signInWithGoogle();
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegistrationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setSubmitting(true);
    setSavedNotice(null);
    const ok = await submitRegistrationRequest({
      fullName: fullName.trim(),
      department,
      requestedRole,
    });
    setSubmitting(false);
    if (ok) {
      setSavedNotice(
        'تم حفظ وتحديث بيانات طلب التسجيل بنجاح. بانتظار اعتماد مدير النظام وتعيين الدور الوظيفي.'
      );
    }
  };

  if (authStatus === 'loading') {
    return (
      <div className="min-h-screen bg-[#f2f5f7] flex items-center justify-center p-6 font-['Tajawal',sans-serif]">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-md w-full text-center space-y-3 shadow-sm">
          <div className="text-3xl font-bold text-[#0D5C4D]">وَصْل</div>
          <div className="w-10 h-10 mx-auto rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center text-[#0D5C4D]">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h1 className="text-base font-bold text-slate-900">
            نظام إدارة الإحالات الطبية
          </h1>
          <p className="text-sm text-slate-600">
            جارٍ التحقق من استقرار الجلسة وتحميل صلاحيات الوصول...
          </p>
        </div>
      </div>
    );
  }

  if (authStatus === 'unauthenticated') {
    return (
      <div className="min-h-screen bg-[#f2f5f7] flex items-center justify-center p-4 sm:p-8 font-['Tajawal',sans-serif]">
        <div className="w-full max-w-[940px] min-h-[560px] bg-white rounded-2xl shadow-[0_14px_40px_rgba(11,59,75,0.1)] border border-slate-200/80 overflow-hidden grid grid-cols-1 md:grid-cols-2">
          {/* Right Panel in RTL: Deep Teal Medical Welcome Panel */}
          <div className="hidden md:flex relative bg-gradient-to-br from-[#064a52] via-[#0b3b4b] to-[#052935] text-white p-10 flex-col items-center justify-center text-center overflow-hidden">
            {/* Subtle top-left vector medical heart + ECG motif */}
            <svg
              aria-hidden="true"
              viewBox="0 0 180 120"
              className="absolute top-5 left-5 w-40 h-28 text-teal-200/15 pointer-events-none"
              fill="none"
            >
              <path
                d="M62 24c-13 0-24 10-24 23 0 24 38 47 38 47s38-23 38-47c0-13-11-23-24-23-7 0-12 3-14 7-2-4-7-7-14-7z"
                stroke="currentColor"
                strokeWidth="4.5"
              />
              <path
                d="M16 58h36l9-18 11 32 10-20 8 6h26"
                stroke="currentColor"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M148 22v24M136 34h24"
                stroke="currentColor"
                strokeWidth="5"
                strokeLinecap="round"
              />
            </svg>

            {/* Subtle organic corner arc */}
            <div
              aria-hidden="true"
              className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-teal-400/10 pointer-events-none"
            />

            {/* Subtle bottom-left hospital building vector */}
            <svg
              aria-hidden="true"
              viewBox="0 0 220 120"
              className="absolute bottom-3 left-5 w-48 h-28 text-teal-200/15 pointer-events-none"
              fill="currentColor"
            >
              <rect x="65" y="22" width="90" height="90" rx="6" />
              <rect x="28" y="48" width="42" height="64" rx="4" />
              <rect x="150" y="48" width="42" height="64" rx="4" />
              <rect x="105" y="34" width="10" height="22" rx="2" fill="#063b43" />
              <rect x="99" y="40" width="22" height="10" rx="2" fill="#063b43" />
              <rect x="97" y="84" width="26" height="28" rx="3" fill="#063b43" />
            </svg>

            <div className="relative z-10 max-w-xs space-y-4">
              <div className="space-y-1.5">
                <h2 className="text-2xl font-bold text-white leading-snug text-balance">
                  نظام إدارة الإحالات الطبية
                </h2>
                <p className="text-base font-bold text-[#7ad3c8]">
                  منظومة الرعاية المترابطة
                </p>
              </div>

              <div className="pt-2 text-2xl sm:text-[1.75rem] font-bold text-white leading-relaxed">
                قرار أسرع.
                <br />
                رعاية أقرب.
              </div>

              <div className="w-14 h-1 bg-[#4dc2b5]/80 mx-auto rounded-full" />

              <p className="text-sm text-[#c5dce2] leading-relaxed">
                منصة موحّدة لتنسيق الإحالات الطبية بين الأقسام والمنشآت، بوضوح أكبر
                ومسار آمن لكل حالة.
              </p>
            </div>
          </div>

          {/* Left Panel in RTL: Clean White Authentication Form */}
          <div className="bg-white p-7 sm:p-11 flex flex-col justify-center">
            <div className="w-full max-w-[340px] mx-auto space-y-6">
              {/* Brand & Mode Header */}
              <div className="text-center space-y-2">
                <div className="text-4xl font-bold text-[#0D5C4D] tracking-tight">
                  وَصْل
                </div>
                <h1 className="text-2xl font-bold text-slate-900">
                  {mode === 'signin'
                    ? 'تسجيل الدخول'
                    : mode === 'signup'
                    ? 'إنشاء حساب جديد'
                    : 'استعادة كلمة المرور'}
                </h1>
                <p className="text-sm text-slate-500">
                  {mode === 'signin'
                    ? 'مرحباً بك، يرجى إدخال بياناتك للوصول إلى حسابك.'
                    : mode === 'signup'
                    ? 'أدخل بياناتك الوظيفية لإرسال طلب الاعتماد لمدير النظام.'
                    : 'أدخل بريدك الإلكتروني لإرسال رابط إعادة تعيين كلمة المرور.'}
                </p>
              </div>

              {authError && (
                <div className="bg-red-50 border border-red-200 text-red-800 px-3.5 py-2.5 rounded-xl text-xs leading-relaxed text-center">
                  {authError}
                </div>
              )}

              {infoMessage && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3.5 py-2.5 rounded-xl text-xs leading-relaxed text-center">
                  {infoMessage}
                </div>
              )}

              {/* Mode 1: Sign In */}
              {mode === 'signin' && (
                <form onSubmit={handleEmailSignIn} className="space-y-4">
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      dir="auto"
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="البريد الإلكتروني"
                      aria-label="البريد الإلكتروني"
                      className="w-full pr-10 pl-4 py-3 bg-[#f0f3f5] border border-transparent focus:border-[#0D5C4D] focus:bg-white rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors"
                    />
                  </div>

                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      dir="auto"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="كلمة المرور"
                      aria-label="كلمة المرور"
                      className="w-full pr-10 pl-10 py-3 bg-[#f0f3f5] border border-transparent focus:border-[#0D5C4D] focus:bg-white rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 accent-[#0D5C4D]"
                      />
                      <span>تذكرني</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="font-medium text-[#0D5C4D] hover:underline"
                    >
                      نسيت كلمة المرور؟
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 px-4 bg-[#0D5C4D] hover:bg-[#094a3e] disabled:opacity-60 text-white text-sm font-bold rounded-xl transition-colors cursor-pointer"
                  >
                    {submitting ? 'جارٍ تسجيل الدخول...' : 'تسجيل الدخول'}
                  </button>

                  <div className="relative flex items-center py-1">
                    <div className="flex-grow border-t border-slate-200" />
                    <span className="shrink-0 px-3 text-xs text-slate-400">أو</span>
                    <div className="flex-grow border-t border-slate-200" />
                  </div>

                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={submitting}
                    className="w-full py-2.5 px-4 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 text-slate-800 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                      />
                    </svg>
                    <span>الدخول عبر حساب Google المؤسسي</span>
                  </button>

                  <div className="pt-1 text-center text-xs text-slate-600">
                    <span>ليس لديك حساب؟ </span>
                    <button
                      type="button"
                      onClick={() => switchMode('signup')}
                      className="font-bold text-[#0D5C4D] hover:underline"
                    >
                      إنشاء حساب
                    </button>
                  </div>
                </form>
              )}

              {/* Mode 2: Sign Up */}
              {mode === 'signup' && (
                <form onSubmit={handleEmailSignUp} className="space-y-3.5">
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="الاسم الكامل للممارس / الموظف"
                      className="w-full pr-10 pl-4 py-2.5 bg-[#f0f3f5] border border-transparent focus:border-[#0D5C4D] focus:bg-white rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors"
                    />
                  </div>

                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      dir="auto"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="البريد الإلكتروني المؤسسي"
                      className="w-full pr-10 pl-4 py-2.5 bg-[#f0f3f5] border border-transparent focus:border-[#0D5C4D] focus:bg-white rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors"
                    />
                  </div>

                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      dir="auto"
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="كلمة المرور (6 أحرف على الأقل)"
                      className="w-full pr-10 pl-10 py-2.5 bg-[#f0f3f5] border border-transparent focus:border-[#0D5C4D] focus:bg-white rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <select
                      required
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      aria-label="القسم"
                      className="w-full px-3 py-2.5 bg-[#f0f3f5] border border-transparent focus:border-[#0D5C4D] focus:bg-white rounded-xl text-xs text-slate-800 focus:outline-none"
                    >
                      <option value="">{state.departments.length ? 'اختر القسم' : 'لا توجد أقسام مهيأة'}</option>
                      {state.departments.map((dept) => (
                        <option key={dept.code} value={dept.nameAr}>
                          {dept.nameAr}
                        </option>
                      ))}
                    </select>
                    <select
                      value={requestedRole}
                      onChange={(e) => setRequestedRole(e.target.value as RoleId)}
                      aria-label="الدور الوظيفي المطلوب"
                      className="w-full px-3 py-2.5 bg-[#f0f3f5] border border-transparent focus:border-[#0D5C4D] focus:bg-white rounded-xl text-xs text-slate-800 focus:outline-none"
                    >
                      {ROLE_OPTIONS.map((rid) => (
                        <option key={rid} value={rid}>
                          {DEFAULT_ROLES[rid].nameAr}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 px-4 bg-[#0D5C4D] hover:bg-[#094a3e] disabled:opacity-60 text-white text-sm font-bold rounded-xl transition-colors cursor-pointer"
                  >
                    {submitting ? 'جارٍ إنشاء الحساب...' : 'إرسال طلب إنشاء الحساب'}
                  </button>

                  <div className="pt-1 text-center text-xs text-slate-600">
                    <span>لديك حساب بالفعل؟ </span>
                    <button
                      type="button"
                      onClick={() => switchMode('signin')}
                      className="font-bold text-[#0D5C4D] hover:underline"
                    >
                      تسجيل الدخول
                    </button>
                  </div>
                </form>
              )}

              {/* Mode 3: Forgot Password */}
              {mode === 'forgot' && (
                <form onSubmit={handleForgotPassword} className="space-y-4">
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      dir="auto"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="البريد الإلكتروني المسجّل"
                      aria-label="البريد الإلكتروني المسجّل"
                      className="w-full pr-10 pl-4 py-3 bg-[#f0f3f5] border border-transparent focus:border-[#0D5C4D] focus:bg-white rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 px-4 bg-[#0D5C4D] hover:bg-[#094a3e] disabled:opacity-60 text-white text-sm font-bold rounded-xl transition-colors cursor-pointer"
                  >
                    {submitting ? 'جارٍ الإرسال...' : 'إرسال رابط استعادة كلمة المرور'}
                  </button>

                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => switchMode('signin')}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D5C4D] hover:underline"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>العودة إلى تسجيل الدخول</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (authStatus === 'pending') {
    return (
      <div className="min-h-screen bg-[#f2f5f7] flex items-center justify-center p-4 sm:p-6 font-['Tajawal',sans-serif]">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm max-w-xl w-full overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-bold text-slate-900">
                  طلب التسجيل قيد مراجعة مدير النظام
                </h1>
                <p className="text-xs text-slate-500 font-mono mt-0.5">
                  {authUser?.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={signOutUser}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>تسجيل الخروج</span>
            </button>
          </div>

          <form onSubmit={handleRegistrationSubmit} className="p-6 space-y-4">
            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 text-xs text-amber-900 leading-relaxed">
              حسابك مسجّل بنجاح، ولكنه بانتظار الاعتماد النهائي وتحديد الصلاحيات من
              مدير النظام. يمكنك استكمال بياناتك الوظيفية أدناه لتسريع الاعتماد.
            </div>

            {savedNotice && (
              <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{savedNotice}</span>
              </div>
            )}

            {authError && (
              <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-xl text-xs">
                {authError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  الاسم الكامل للممارس / الموظف *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="مثال: د. سارة بنت فهد القحطاني"
                  className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 focus:outline-none focus:border-[#0D5C4D]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  القسم / الإدارة
                </label>
                <select
                  required
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 bg-white focus:outline-none focus:border-[#0D5C4D]"
                >
                  <option value="">{state.departments.length ? 'اختر القسم' : 'لا توجد أقسام مهيأة'}</option>
                  {state.departments.map((dept) => (
                    <option key={dept.code} value={dept.nameAr}>
                      {dept.nameAr}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  الدور الوظيفي المطلوب
                </label>
                <select
                  value={requestedRole}
                  onChange={(e) => setRequestedRole(e.target.value as RoleId)}
                  className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 bg-white focus:outline-none focus:border-[#0D5C4D]"
                >
                  {ROLE_OPTIONS.map((rid) => (
                    <option key={rid} value={rid}>
                      {DEFAULT_ROLES[rid].nameAr}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[#0D5C4D] hover:bg-[#094a3e] disabled:opacity-60 rounded-xl transition-colors"
              >
                {submitting ? 'جارٍ الإرسال...' : 'إرسال / تحديث بيانات طلب التسجيل'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // Rejected or Inactive account
  return (
    <div className="min-h-screen bg-[#f2f5f7] flex items-center justify-center p-4 sm:p-6 font-['Tajawal',sans-serif]">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm max-w-md w-full p-6 text-center space-y-4">
        <div className="w-11 h-11 mx-auto rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center justify-center">
          <XCircle className="w-6 h-6" />
        </div>
        <h1 className="text-base font-bold text-slate-900">
          {authStatus === 'rejected'
            ? 'لم يتم اعتماد طلب التسجيل'
            : 'الحساب موقوف مؤقتاً'}
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          {authStatus === 'rejected'
            ? 'تم رفض طلب الانضمام لهذا الحساب من قبل مدير النظام. يرجى مراجعة إدارة تقنية المعلومات أو المدير الطبي.'
            : 'تم تعطيل صلاحية الدخول لهذا الحساب من إعدادات إدارة النظام. يرجى التواصل مع مدير النظام لإعادة التفعيل.'}
        </p>
        <div className="text-xs font-mono text-slate-500">{authUser?.email}</div>
        <button
          type="button"
          onClick={signOutUser}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0D5C4D] hover:bg-[#094a3e] rounded-xl"
        >
          <LogOut className="w-4 h-4" />
          <span>تسجيل الخروج والعودة</span>
        </button>
      </div>
    </div>
  );
};
