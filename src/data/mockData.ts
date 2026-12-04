import {
  ApprovedResponseTemplate,
  AuditLogEntry,
  BedRecord,
  DepartmentRecord,
  HISPatientData,
  PermissionDefinition,
  ReferralCase,
  RoleDefinition,
  RoleId,
  UserAccount,
} from '../types/rbac';

/**
 * No operational department catalogue is assumed in the client.
 * Department choices must come from configured database records.
 */
export const FALLBACK_DEPARTMENTS: DepartmentRecord[] = [];

export const PERMISSION_DEFINITIONS: PermissionDefinition[] = [
  {
    id: 'view_executive_dashboard',
    labelAr: 'لوحة التحكم التنفيذية والرسوم البيانية',
    categoryAr: 'القيادة والمراقبة',
    descriptionAr: 'عرض الإحصائيات الحية للصادر والوارد والمنقول وحالة الأسرّة المتبقية.',
  },
  {
    id: 'view_outbound_referrals',
    labelAr: 'الوصول لمسار الإحالات الصادرة',
    categoryAr: 'مسارات الإحالة',
    descriptionAr: 'الاطلاع على طلبات الإحالة الصادرة ومتابعة حالتها.',
  },
  {
    id: 'view_inbound_referrals',
    labelAr: 'الوصول لمسار الإحالات الواردة',
    categoryAr: 'مسارات الإحالة',
    descriptionAr: 'الاطلاع على طلبات الإحالة الواردة للمستشفى.',
  },
  {
    id: 'create_outbound_referral',
    labelAr: 'إنشاء الإحالات الصادرة وإدخال بياناتها',
    categoryAr: 'الإجراءات السريرية',
    descriptionAr: 'فتح طلبات إحالة صادرة وإدخال بيانات المريض والتخصص وسبب الإحالة، مع التفاصيل الطبية الإضافية للحالات الزائرة.',
  },
  {
    id: 'manage_service_purchase',
    labelAr: 'تعبئة وإتمام إجراءات شراء الخدمة',
    categoryAr: 'الإجراءات السريرية',
    descriptionAr: 'تعبئة واعتماد نموذج شراء الخدمة بعد ترميز التأمين.',
  },
  {
    id: 'respond_inbound_medical',
    labelAr: 'الرد على الإحالات الواردة بالنماذج المعتمدة',
    categoryAr: 'الإجراءات السريرية',
    descriptionAr: 'اتخاذ القرار السريري واستكمال الإجراءات بعد حجز السرير.',
  },
  {
    id: 'classify_referrals',
    labelAr: 'تصنيف الحالات وتعيين الطبيب المختص',
    categoryAr: 'التنسيق الوزاري',
    descriptionAr: 'استقبال الإحالات الواردة، تصنيف التخصص وتعيين الطبيب المختص.',
  },
  {
    id: 'pull_his_data',
    labelAr: 'سحب واستكمال البيانات والتحقق من الوثيقة',
    categoryAr: 'التنسيق الوزاري',
    descriptionAr: 'سحب بيانات HIS والتحقق من الأهلية وتاريخ انتهاء الوثيقة.',
  },
  {
    id: 'issue_ministerial_number',
    labelAr: 'إصدار وإدخال الرقم الوزاري للإحالة',
    categoryAr: 'التنسيق الوزاري',
    descriptionAr: 'إصدار الإحالة في المنصة الوزارية وإشعار الطبيب.',
  },
  {
    id: 'close_referral',
    labelAr: 'متابعة الوصول وإغلاق الطلبات',
    categoryAr: 'التنسيق الوزاري',
    descriptionAr: 'متابعة وصول المريض أو الاعتذار وإغلاق الإحالة نهائياً.',
  },
  {
    id: 'check_and_assign_bed',
    labelAr: 'التحقق من السرير والحجز والتسكين',
    categoryAr: 'إدارة الأسرّة',
    descriptionAr: 'تسكين الحالات الصادرة داخلياً أو حجز السرير مبدئياً وتأكيده للوارد.',
  },
  {
    id: 'route_to_insurance',
    labelAr: 'تحويل المعاملة عند عدم توفر السرير',
    categoryAr: 'إدارة الأسرّة',
    descriptionAr: 'التحويل التلقائي للمنسق (مؤهل) أو التأمين (زائر) أو الإعادة للمنسق للاعتذار.',
  },
  {
    id: 'edit_insurance_coding',
    labelAr: 'تسجيل DRG وأكواد التأمين ورموز ICD فقط',
    categoryAr: 'التأمين والترميز',
    descriptionAr: 'تسجيل DRG وأكواد التأمين وICD وإعادة المعاملة للطبيب.',
  },
  {
    id: 'view_ambulance_transport',
    labelAr: 'الوصول إلى الإحالات المقبولة للنقل الإسعافي',
    categoryAr: 'النقل الإسعافي',
    descriptionAr: 'عرض الإحالات المقبولة وسجلات النقل المرتبطة بها فقط.',
  },
  {
    id: 'manage_ambulance_transfers',
    labelAr: 'تسجيل وتحديث بيانات النقل الإسعافي',
    categoryAr: 'النقل الإسعافي',
    descriptionAr: 'تحديث حالة النقل والفرقة أو المركبة والمسعف والملاحظات للإحالات المقبولة.',
  },
  {
    id: 'manage_system_admin',
    labelAr: 'إدارة الحسابات والصلاحيات والإعدادات التقنية',
    categoryAr: 'إدارة النظام',
    descriptionAr: 'التحكم الكامل في المستخدمين ومصفوفة الصلاحيات وإعدادات التكامل.',
  },
];

export const DEFAULT_ROLES: Record<RoleId, RoleDefinition> = {
  medical_director: {
    id: 'medical_director',
    nameAr: 'المدير الطبي',
    shortDescAr: 'إعداد مسارات المستشفيات ومتابعة الإحالات ومؤشرات الأسرّة وتأكيد إشعارات النقل ضمن نطاق الصلاحيات.',
    defaultRoute: 'director_dashboard',
    permissions: [
      'view_executive_dashboard',
      'view_outbound_referrals',
      'view_inbound_referrals',
    ],
  },
  coordinator: {
    id: 'coordinator',
    nameAr: 'المنسق',
    shortDescAr: 'حلقة الوصل المركزية: استقبال الطلبات المكتملة، إصدار رقم الوزارة المعتمد، ومتابعة التنسيق مع الجهات الخارجية حتى الإغلاق.',
    defaultRoute: 'coordinator_hub',
    permissions: [
      'view_outbound_referrals',
      'view_inbound_referrals',
      'classify_referrals',
      'pull_his_data',
      'issue_ministerial_number',
      'close_referral',
      'view_ambulance_transport',
      'manage_ambulance_transfers',
    ],
  },
  physician: {
    id: 'physician',
    nameAr: 'الطبيب',
    shortDescAr: 'تسجيل بيانات المريض الأساسية والتخصص وسبب الإحالة، وإضافة التفاصيل الطبية للزائر، ثم تعبئة نموذج شراء الخدمة عند اعتذار المستشفيات الحكومية.',
    defaultRoute: 'physician_desk',
    permissions: [
      'view_outbound_referrals',
      'view_inbound_referrals',
      'create_outbound_referral',
      'manage_service_purchase',
      'respond_inbound_medical',
    ],
  },
  bed_manager: {
    id: 'bed_manager',
    nameAr: 'إدارة الأسرّة',
    shortDescAr: 'الاختصاص الحصري بحالات الطوارئ والتنويم: مراجعة توفر الأسرة، تأكيد القبول أو تسجيل الرفض لبدء مسار شراء الخدمة.',
    defaultRoute: 'bed_management',
    permissions: [
      'view_outbound_referrals',
      'view_inbound_referrals',
      'check_and_assign_bed',
      'route_to_insurance',
    ],
  },
  insurance: {
    id: 'insurance',
    nameAr: 'ترميز DRG والتأمين',
    shortDescAr: 'مراجعة الملخص السريري وتسجيل رمز DRG وأكواد التأمين وICD ثم إعادة المعاملة للطبيب عند انطباق ذلك.',
    defaultRoute: 'drg_coding',
    permissions: ['edit_insurance_coding'],
  },
  ambulance_manager: {
    id: 'ambulance_manager',
    nameAr: 'النقل الإسعافي',
    shortDescAr: 'متابعة الحالات المؤهلة والمفعّلة للنقل الإسعافي وتوثيق بدء النقل أو عدمه والتسليم.',
    defaultRoute: 'ambulance_transport',
    permissions: ['view_ambulance_transport', 'manage_ambulance_transfers'],
  },
  sys_admin: {
    id: 'sys_admin',
    nameAr: 'مدير النظام',
    shortDescAr: 'الصلاحيات الكاملة لإدارة الحسابات والصلاحيات والإعدادات التقنية للنظام.',
    defaultRoute: 'system_admin',
    permissions: [
      'view_executive_dashboard',
      'view_outbound_referrals',
      'view_inbound_referrals',
      'create_outbound_referral',
      'manage_service_purchase',
      'respond_inbound_medical',
      'classify_referrals',
      'pull_his_data',
      'issue_ministerial_number',
      'close_referral',
      'check_and_assign_bed',
      'route_to_insurance',
      'edit_insurance_coding',
      'view_ambulance_transport',
      'manage_ambulance_transfers',
      'manage_system_admin',
    ],
  },
};

export const INITIAL_USERS: UserAccount[] = [];

export const INITIAL_BEDS: BedRecord[] = [];

export const APPROVED_RESPONSE_TEMPLATES: ApprovedResponseTemplate[] = []; // Populate only from institution-approved templates.

export const HIS_DIRECTORY: Record<string, HISPatientData> = {};

export const DRG_CATALOG: Array<{ code: string; desc: string }> = []; // Load from an authoritative catalog.

export const ICD_CATALOG: Array<{ code: string; desc: string }> = []; // Load from an authoritative catalog.

export const INITIAL_REFERRALS: ReferralCase[] = [];

export const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [];

export const OUTBOUND_TYPE_LABELS: Record<string, string> = {
  inpatient: 'تنويم',
  emergency: 'طارئة',
  life_saving: 'إنقاذ حياة',
  outpatient: 'عيادات',
};

export const ELIGIBILITY_LABELS: Record<string, string> = {
  eligible: 'مؤهل',
  visitor: 'غير مؤهل (زائر)',
  unknown_identity: 'غير مؤهل (مجهول الهوية)',
};

export const CLASSIFICATION_LABELS: Record<string, string> = {
  life_saving: 'إنقاذ حياة',
  emergency: 'طارئة',
  inpatient: 'تنويم',
  outpatient: 'عيادات',
  urgent: 'عاجل',
  routine: 'روتيني',
  service_purchase: 'شراء خدمة',
};

export const STATUS_LABELS: Record<
  string,
  { label: string; tone: 'teal' | 'amber' | 'crimson' | 'emerald' | 'slate' }
> = {
  awaiting_coordinator_inbound_assign: {
    label: 'وارد جديد — بانتظار تصنيف المنسق وتعيين الطبيب',
    tone: 'amber',
  },
  pending_medical_review: {
    label: 'بانتظار القرار السريري للطبيب',
    tone: 'amber',
  },
  returned_to_coordinator_inbound: {
    label: 'مُعاد للمنسق (رفض / طلب نواقص)',
    tone: 'crimson',
  },
  awaiting_bed_reservation: {
    label: 'مقبول طبياً — بانتظار حجز السرير المبدئي',
    tone: 'teal',
  },
  no_bed_return_coordinator: {
    label: 'عدم توفر سرير — مُعاد للمنسق للاعتذار',
    tone: 'crimson',
  },
  bed_reserved_for_physician: {
    label: 'تم حجز السرير مبدئياً — بانتظار إكمال الطبيب',
    tone: 'teal',
  },
  awaiting_bed_confirmation: {
    label: 'اكتمل سريرياً — بانتظار تأكيد التسكين الفعلي',
    tone: 'teal',
  },
  awaiting_patient_arrival: {
    label: 'تم التسكين الفعلي — بانتظار متابعة الوصول والإغلاق',
    tone: 'emerald',
  },
  awaiting_bed_check: {
    label: 'بانتظار فحص الأسرّة (تنويم / طارئة)',
    tone: 'teal',
  },
  routed_to_insurance: {
    label: 'في قسم التأمين (DRG / ICD)',
    tone: 'crimson',
  },
  awaiting_physician_service_purchase: {
    label: 'مُعاد للطبيب — لتعبئة واعتماد شراء الخدمة',
    tone: 'amber',
  },
  awaiting_coordinator_his: {
    label: 'لدى المنسق (سحب HIS / التحقق / الرقم الوزاري)',
    tone: 'amber',
  },
  pending_receiving_hospital: {
    label: 'مكتمل برقم وزاري — بانتظار قبول المستشفى المستقبل',
    tone: 'emerald',
  },
  bed_assigned: { label: 'تم تسكين المريض على السرير', tone: 'emerald' },
  transferred: { label: 'تم النقل', tone: 'emerald' },
  closed_internal: { label: 'مغلق داخلياً (تم التسكين بالسرير)', tone: 'emerald' },
  closed: { label: 'مغلق نهائياً', tone: 'slate' },
  declined_medical: { label: 'معتذر طبياً', tone: 'crimson' },
};

export const WEEKLY_REFERRAL_SERIES: Array<{
  day: string;
  outbound: number;
  inbound: number;
  transferred: number;
}> = [];
