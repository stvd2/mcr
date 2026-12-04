import 'dotenv/config';
import express from 'express';
import path from 'path';
import { eq } from 'drizzle-orm';
import { AuthRequest, requireApproved, requireAuth } from './src/middleware/auth.ts';
import {
  firebaseAdminConfigError,
  firebaseAdminProjectId,
} from './src/lib/firebase-admin.ts';
import { db } from './src/db/index.ts';
import { users } from './src/db/schema.ts';
import { isReferralAcceptedForAmbulance } from './src/utils/ambulance.ts';
import {
  addReferralAttachmentDb,
  addUserAccountDb,
  approveOrRejectUserDb,
  assignOutboundBedAndCloseInternalDb,
  canAccessReferralChat,
  checkReferralAccessDb,
  classifyAndAssignInboundDb,
  classifyReferralDb,
  closeReferralDb,
  completeInboundClinicalProceduresDb,
  completeServicePurchaseDb,
  confirmActualBedPlacementDb,
  createOutboundReferralDb,
  getAttachmentWithReferralDb,
  getConfiguredHospitalNameDb,
  getFullBootstrapState,
  getReferralMessagesAndAttachmentsDb,
  hasRolePermissionDb,
  issueMinisterialNumberDb,
  markNotificationsReadDb,
  postReferralMessageDb,
  receiveExternalInboundDb,
  reserveBedForInboundDb,
  returnInboundNoBedDb,
  routeOutboundNoBedDb,
  submitInsuranceCodingDb,
  submitMedicalResponseDb,
  toggleBedMaintenanceDb,
  updateRolePermissionDb,
  updateSettingsDb,
  updateUserAccountDb,
  upsertAmbulanceTransferDb,
} from './src/db/repository.ts';
import { filterBootstrapState } from './src/utils/stateAccess.ts';
import {
  AmbulanceTransferStatus,
  CaseClassification,
  dbRoleToRoleId,
  OutboundReferralType,
  PatientEligibility,
  PermissionId,
  ReferralStatus,
  RoleId,
  roleIdToDbRole,
} from './src/types/rbac.ts';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'text/plain',
]);

const ALLOWED_OUTBOUND_TYPES = new Set<OutboundReferralType>([
  'inpatient',
  'emergency',
  'life_saving',
  'outpatient',
]);

const ALLOWED_ELIGIBILITIES = new Set<PatientEligibility>([
  'eligible',
  'visitor',
  'unknown_identity',
]);

const ALLOWED_BED_CATEGORIES = new Set<'عناية' | 'عادي' | 'عزل'>([
  'عناية',
  'عادي',
  'عزل',
]);

const ALLOWED_GENDERS = new Set<'ذكر' | 'أنثى'>(['ذكر', 'أنثى']);

const ALLOWED_ROLE_IDS = new Set<RoleId>([
  'medical_director',
  'coordinator',
  'physician',
  'bed_manager',
  'insurance',
  'ambulance_manager',
  'sys_admin',
]);

const ALLOWED_CLASSIFICATIONS = new Set<CaseClassification>([
  'life_saving',
  'emergency',
  'inpatient',
  'outpatient',
  'urgent',
  'routine',
  'service_purchase',
]);

const ALLOWED_MEDICAL_DECISIONS = new Set([
  'accepted',
  'accepted_with_notes',
  'more_info_needed',
  'declined',
]);

const ALLOWED_AMBULANCE_STATUSES = new Set<AmbulanceTransferStatus>([
  'pending',
  'transferred',
  'not_transferred',
]);

const ATTACHMENT_EXTENSIONS: Record<string, string[]> = {
  'application/pdf': ['.pdf'],
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/jpg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
  'text/plain': ['.txt'],
};

function sanitizeAttachmentFileName(fileName: string): string {
  const baseName = fileName.replace(/\\/g, '/').split('/').pop() ?? '';
  const cleaned = baseName
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[^a-zA-Z0-9._\-\u0600-\u06ff ]/g, '_')
    .trim()
    .slice(0, 120);
  return cleaned || 'medical-attachment';
}

function decodeAttachmentBase64(value: unknown): Buffer | null {
  if (typeof value !== 'string') return null;
  const normalized = value.replace(/\s/g, '');
  if (!normalized || normalized.length % 4 === 1 || !/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
    return null;
  }
  const decoded = Buffer.from(normalized, 'base64');
  return decoded.length > 0 ? decoded : null;
}

function attachmentContentMatches(buffer: Buffer, mimeType: string, fileName: string): boolean {
  const normalizedMime = mimeType.toLowerCase();
  const lowerName = fileName.toLowerCase();
  const validExtension = ATTACHMENT_EXTENSIONS[normalizedMime]?.some((extension) =>
    lowerName.endsWith(extension)
  );
  if (!validExtension) return false;

  if (normalizedMime === 'application/pdf') return buffer.subarray(0, 5).toString() === '%PDF-';
  if (normalizedMime === 'image/png') {
    return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (normalizedMime === 'image/jpeg' || normalizedMime === 'image/jpg') {
    return buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  }
  if (normalizedMime === 'image/webp') {
    return buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP';
  }
  return !buffer.includes(0);
}

function computeOutboundInitialRoutingServer(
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

export async function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (req, res) => {
    const requestedFirebaseProjectId =
      typeof req.query.firebaseProjectId === 'string' ? req.query.firebaseProjectId.trim() : '';
    const firebaseProjectMatch =
      Boolean(firebaseAdminProjectId) &&
      !firebaseAdminConfigError &&
      Boolean(requestedFirebaseProjectId) &&
      requestedFirebaseProjectId === firebaseAdminProjectId;

    if (firebaseAdminConfigError || (requestedFirebaseProjectId && !firebaseProjectMatch)) {
      return res.status(503).json({
        ok: false,
        firebaseProjectMatch: false,
        error:
          firebaseAdminConfigError ||
          'إعداد Firebase للواجهة والخادم غير متطابق في بيئة المعاينة.',
      });
    }

    return res.status(200).json({ ok: true, firebaseProjectMatch });
  });

  // 1. Auth Session & Pending Registration Endpoints
  app.get('/api/auth/session', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = req.dbUser!;
      res.json({
        user: {
          id: `db-usr-${dbUser.id}`,
          uid: dbUser.uid,
          fullName: dbUser.fullName,
          username: dbUser.username,
          email: dbUser.email,
          roleId: dbRoleToRoleId(dbUser.role),
          department: dbUser.department,
          approvalStatus: dbUser.approvalStatus,
          requestedRole: dbUser.requestedRole
            ? dbRoleToRoleId(dbUser.requestedRole)
            : undefined,
          active: dbUser.active,
        },
      });
    } catch (error: any) {
      res.status(500).json({ error: error?.message || 'تعذر التحقق من الجلسة.' });
    }
  });

  app.post('/api/auth/register-request', requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = req.dbUser!;
      const { fullName, department, requestedRole } = req.body as {
        fullName?: string;
        department?: string;
        requestedRole?: RoleId;
      };
      const requestedDepartment = department?.trim() ?? '';

      if (!fullName?.trim() || !requestedDepartment || !requestedRole || !ALLOWED_ROLE_IDS.has(requestedRole)) {
        return res.status(400).json({ error: 'يرجى إدخال الاسم والقسم والدور المطلوب.' });
      }

      const mappedRequestedRole = roleIdToDbRole(requestedRole);

      const updated = await db
        .update(users)
        .set({
          fullName: fullName.trim(),
          department: requestedDepartment,
          requestedRole: mappedRequestedRole,
          lastActive: 'بانتظار اعتماد مدير النظام',
        })
        .where(eq(users.id, dbUser.id))
        .returning();

      const u = updated[0];
      res.json({
        user: {
          id: `db-usr-${u.id}`,
          uid: u.uid,
          fullName: u.fullName,
          username: u.username,
          email: u.email,
          roleId: dbRoleToRoleId(u.role),
          department: u.department,
          approvalStatus: u.approvalStatus,
          requestedRole: u.requestedRole ? dbRoleToRoleId(u.requestedRole) : undefined,
          active: u.active,
        },
      });
    } catch (error: any) {
      res.status(500).json({ error: error?.message || 'تعذر تحديث طلب التسجيل.' });
    }
  });

  // Helper to resolve acting actor identity (supports Admin previewing any of the 7 roles while enforcing auth)
  function resolveActor(req: AuthRequest) {
    const dbUser = req.dbUser!;
    const dbRole = dbRoleToRoleId(dbUser.role);
    const headerRole = req.headers['x-acting-role'] as RoleId | undefined;
    const headerName = req.headers['x-acting-name']
      ? decodeURIComponent(String(req.headers['x-acting-name']))
      : undefined;

    const effectiveRole: RoleId =
      dbRole === 'sys_admin' && headerRole ? headerRole : dbRole;
    const effectiveName: string =
      dbRole === 'sys_admin' && headerName ? headerName : dbUser.fullName;

    return {
      effectiveRole,
      effectiveName,
      department: dbUser.department,
      uid: dbUser.uid,
      isAdmin: dbRole === 'sys_admin',
    };
  }

  async function ensurePermission(
    actor: ReturnType<typeof resolveActor>,
    required: PermissionId[],
    res: express.Response
  ): Promise<boolean> {
    const allowed = await hasRolePermissionDb(actor.effectiveRole, required);
    if (!allowed) {
      res.status(403).json({
        error: 'غير مصرح: لا يملك دورك الوظيفي صلاحية تنفيذ هذا الإجراء.',
      });
      return false;
    }
    return true;
  }

  // 2. Full State Bootstrap
  app.get('/api/state', requireAuth, requireApproved, async (req: AuthRequest, res) => {
    try {
      const state = await getFullBootstrapState();
      if (dbRoleToRoleId(req.dbUser!.role) === 'ambulance_manager') {
        const transportReferrals = state.referrals
          .filter(isReferralAcceptedForAmbulance)
          .map((referral) => ({
            id: referral.id,
            direction: referral.direction,
            patientName: referral.patientName,
            mrn: referral.mrn,
            age: referral.age,
            gender: referral.gender,
            ministerialNumber: referral.ministerialNumber,
            diagnosis: referral.diagnosis,
            clinicalSummary: referral.clinicalSummary,
            vitals: referral.vitals,
            sourceHospital: referral.sourceHospital,
            targetHospital: referral.targetHospital,
            status: referral.status,
            medicalResponse: referral.medicalResponse
              ? { decision: referral.medicalResponse.decision }
              : undefined,
          }));
        const eligibleRefCodes = new Set(transportReferrals.map((referral) => referral.id));
        const historicalTransfers = state.ambulanceTransfers.filter(
          (transfer) =>
            transfer.transferStatus === 'transferred' &&
            !eligibleRefCodes.has(transfer.referralRefCode)
        );
        const historicalRefCodes = new Set(
          historicalTransfers.map((transfer) => transfer.referralRefCode)
        );
        const historicalReferrals = state.referrals
          .filter((referral) => historicalRefCodes.has(referral.id))
          .map((referral) => ({
            id: referral.id,
            direction: referral.direction,
            patientName: referral.patientName,
            sourceHospital: referral.sourceHospital,
            targetHospital: referral.targetHospital,
            status: referral.status,
            diagnosis: '',
          }));

        return res.json({
          roles: { ambulance_manager: state.roles.ambulance_manager },
          users: state.users.filter((user) => user.uid === req.dbUser!.uid),
          referrals: [...transportReferrals, ...historicalReferrals],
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
          notifications: state.notifications.filter(
            (notification) => notification.targetRole === 'ambulance_manager'
          ),
          ambulanceTransfers: state.ambulanceTransfers.filter(
            (transfer) =>
              eligibleRefCodes.has(transfer.referralRefCode) ||
              historicalRefCodes.has(transfer.referralRefCode)
          ),
        });
      }
      res.json(
        filterBootstrapState(state, {
          role: dbRoleToRoleId(req.dbUser!.role),
          uid: req.dbUser!.uid,
          fullName: req.dbUser!.fullName,
          department: req.dbUser!.department,
        })
      );
    } catch (error: any) {
      res.status(500).json({ error: error?.message || 'تعذر تحميل بيانات النظام.' });
    }
  });

  // 3. Outbound & Inbound Workflow Mutations
  app.post('/api/referrals/outbound', requireAuth, requireApproved, async (req: AuthRequest, res) => {
    try {
      const actor = resolveActor(req);
      if (!(await ensurePermission(actor, ['create_outbound_referral'], res))) return;

      const body = (req.body ?? {}) as Record<string, unknown>;
      const outboundType = body.outboundType as OutboundReferralType;
      const patientEligibility = body.patientEligibility as PatientEligibility;
      const patientName = String(body.patientName ?? '').trim();
      const nationalId = String(body.nationalId ?? '').trim();
      const mrn = String(body.mrn ?? '').trim();
      const diagnosis = String(body.diagnosis ?? '').trim();
      const clinicalSummary = String(body.clinicalSummary ?? '').trim();
      const sourceHospital = await getConfiguredHospitalNameDb();
      const targetHospital = String(body.targetHospital ?? '').trim();
      const specialty = String(body.specialty ?? '').trim();
      const requiredBedType = String(body.requiredBedType ?? '').trim();
      const gender = body.gender as 'ذكر' | 'أنثى';
      const requiredBedCategory = body.requiredBedCategory as 'عناية' | 'عادي' | 'عزل';
      const ageText = String(body.age ?? '').trim();
      const parsedAge = Number(ageText);

      if (
        !ALLOWED_OUTBOUND_TYPES.has(outboundType) ||
        !ALLOWED_ELIGIBILITIES.has(patientEligibility)
      ) {
        return res.status(400).json({ error: 'نوع الإحالة أو أهلية المريض غير صالحة.' });
      }
      if (!patientName || !nationalId || !mrn || !diagnosis || !sourceHospital ||
          !targetHospital || !specialty || !requiredBedType || !ageText ||
          !ALLOWED_GENDERS.has(gender) ||
          !ALLOWED_BED_CATEGORIES.has(requiredBedCategory) ||
          !Number.isFinite(parsedAge) || parsedAge < 0 || parsedAge > 130 ||
          !/^REF-[A-Za-z0-9_-]{3,24}$/.test(String(body.refCode ?? '').trim())) {
        return res.status(400).json({
          error: 'يرجى إدخال بيانات المريض والتشخيص والمنشأتين والتخصص والسرير دون قيم افتراضية.',
        });
      }

      const rawInsurance = body.basicInsurance as Record<string, unknown> | undefined;
      const basicInsurance =
        patientEligibility === 'visitor' && rawInsurance
          ? {
              providerName: String(rawInsurance.providerName ?? '').trim(),
              policyNumber: String(rawInsurance.policyNumber ?? '').trim(),
              expiryDate: String(rawInsurance.expiryDate ?? '').trim(),
            }
          : undefined;

      if (
        patientEligibility === 'visitor' &&
        (!basicInsurance?.providerName ||
          !basicInsurance?.policyNumber ||
          !basicInsurance?.expiryDate)
      ) {
        return res.status(400).json({
          error:
            'تنبيه إلزامي: المريض غير مؤهل (زائر)، يجب إدخال بيانات التأمين الأساسية قبل الإرسال.',
        });
      }

      // Compute routing authoritatively on the server; ignore any client-supplied status or assignment fields
      const routing = computeOutboundInitialRoutingServer(outboundType, patientEligibility);

      const whitelistedPayload = {
        refCode: String(body.refCode).trim(),
        outboundType,
        patientEligibility,
        basicInsurance,
        patientName,
        nationalId,
        mrn,
        age: Math.round(parsedAge),
        gender,
        specialty,
        diagnosis,
        clinicalSummary,
        vitals: String(body.vitals ?? '').trim(),
        sourceHospital,
        targetHospital,
        requiredBedCategory,
        requiredBedType,
        status: routing.status,
        destinationLabel: routing.destinationLabel,
      };

      const row = await createOutboundReferralDb(
        whitelistedPayload,
        actor.effectiveName,
        actor.effectiveRole
      );
      res.json({ ok: true, refCode: row.refCode, status: routing.status });
    } catch (error: any) {
      res.status(500).json({ error: error?.message || 'تعذر إنشاء الإحالة.' });
    }
  });

  app.post(
    '/api/referrals/:refCode/outbound-assign-bed',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        if (!(await ensurePermission(actor, ['check_and_assign_bed'], res))) return;
        await assignOutboundBedAndCloseInternalDb(
          String(req.params.refCode),
          req.body.bedId,
          actor.effectiveName,
          actor.effectiveRole
        );
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error?.message || 'تعذر تسكين السرير.' });
      }
    }
  );

  app.post(
    '/api/referrals/:refCode/outbound-no-bed',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        if (
          !(await ensurePermission(
            actor,
            ['check_and_assign_bed', 'route_to_insurance'],
            res
          ))
        )
          return;
        await routeOutboundNoBedDb(
          String(req.params.refCode),
          req.body.reason,
          actor.effectiveName,
          actor.effectiveRole
        );
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error?.message || 'تعذر تحويل المعاملة.' });
      }
    }
  );

  app.post(
    '/api/referrals/:refCode/insurance-coding',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        if (!(await ensurePermission(actor, ['edit_insurance_coding'], res))) return;
        const body = (req.body ?? {}) as Record<string, unknown>;
        const drgCode = String(body.drgCode ?? '').trim();
        const drgDescription = String(body.drgDescription ?? '').trim();
        const insuranceCode = String(body.insuranceCode ?? '').trim();
        const insuranceProvider = String(body.insuranceProvider ?? '').trim();
        const icdCodes = Array.isArray(body.icdCodes)
          ? body.icdCodes.map((c) => String(c).trim()).filter(Boolean)
          : [];

        if (!drgCode) {
          return res.status(400).json({ error: 'يرجى إدخال رمز DRG.' });
        }
        await submitInsuranceCodingDb(
          String(req.params.refCode),
          {
            drgCode,
            drgDescription,
            insuranceCode,
            insuranceProvider,
            icdCodes,
          },
          actor.effectiveName,
          actor.effectiveRole
        );
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error?.message || 'تعذر حفظ بيانات التأمين.' });
      }
    }
  );

  app.post(
    '/api/referrals/:refCode/service-purchase',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        if (!(await ensurePermission(actor, ['manage_service_purchase'], res))) return;
        const body = (req.body ?? {}) as Record<string, unknown>;
        const serviceCode = String(body.serviceCode ?? '').trim();
        const serviceDescription = String(body.serviceDescription ?? '').trim();
        const medicalJustification = String(body.medicalJustification ?? '').trim();
        const preferredProvider = String(body.preferredProvider ?? '').trim();
        const parsedDays = Number(body.estimatedDays);
        if (!Number.isFinite(parsedDays) || parsedDays < 1 || parsedDays > 90) {
          return res.status(400).json({ error: 'أدخل مدة تقديرية فعلية من يوم إلى 90 يوماً.' });
        }
        const estimatedDays = Math.round(parsedDays);

        if (!serviceCode || !serviceDescription || !medicalJustification) {
          return res.status(400).json({
            error: 'يرجى إكمال كود الخدمة ووصفها والمسوغ الطبي.',
          });
        }

        await completeServicePurchaseDb(
          String(req.params.refCode),
          {
            isServicePurchase: true,
            serviceCode,
            serviceDescription,
            medicalJustification,
            preferredProvider,
            estimatedDays,
            completedByPhysician: true,
          },
          actor.effectiveName,
          actor.effectiveRole
        );
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error?.message || 'تعذر حفظ نموذج شراء الخدمة.' });
      }
    }
  );

  app.post(
    '/api/referrals/:refCode/pull-his',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      const actor = resolveActor(req);
      if (!(await ensurePermission(actor, ['pull_his_data'], res))) return;
      res.status(503).json({ error: 'تكامل HIS غير موصول؛ لم يتم تعديل بيانات الإحالة.' });
    }
  );

  app.post(
    '/api/referrals/:refCode/issue-ministerial',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        if (!(await ensurePermission(actor, ['issue_ministerial_number'], res))) return;
        const body = (req.body ?? {}) as Record<string, unknown>;
        const ministerialNumber = String(body.ministerialNumber ?? '').trim();
        const targetHospital = String(body.targetHospital ?? '').trim();
        if (!ministerialNumber || !targetHospital) {
          return res.status(400).json({ error: 'يرجى إدخال الرقم الوزاري الصادر والمستشفى المستقبِل.' });
        }
        await issueMinisterialNumberDb(
          String(req.params.refCode),
          ministerialNumber,
          targetHospital,
          actor.effectiveName,
          actor.effectiveRole
        );
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error?.message || 'تعذر إدخال الرقم الوزاري.' });
      }
    }
  );

  app.post(
    '/api/referrals/:refCode/classify',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        if (!(await ensurePermission(actor, ['classify_referrals'], res))) return;
        const classification = req.body?.classification as CaseClassification;
        if (!ALLOWED_CLASSIFICATIONS.has(classification)) {
          return res.status(400).json({ error: 'تصنيف الحالة غير صالح.' });
        }
        await classifyReferralDb(
          String(req.params.refCode),
          classification,
          actor.effectiveName,
          actor.effectiveRole
        );
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error?.message || 'تعذر تحديث التصنيف.' });
      }
    }
  );

  app.post('/api/referrals/inbound', requireAuth, requireApproved, async (req: AuthRequest, res) => {
    try {
      const actor = resolveActor(req);
      if (!(await ensurePermission(actor, ['classify_referrals'], res))) return;

      const body = (req.body ?? {}) as Record<string, unknown>;
      const patientName = String(body.patientName ?? '').trim();
      const diagnosis = String(body.diagnosis ?? '').trim();
      const clinicalSummary = String(body.clinicalSummary ?? '').trim();
      const sourceHospital = String(body.sourceHospital ?? '').trim();
      const ministerialNumber = String(body.ministerialNumber ?? '').trim();
      const targetHospital = await getConfiguredHospitalNameDb();
      const nationalId = String(body.nationalId ?? '').trim();
      const mrn = String(body.mrn ?? '').trim();
      const gender = body.gender as 'ذكر' | 'أنثى';
      const patientEligibility = body.patientEligibility as PatientEligibility;
      const outboundType = body.referralType as OutboundReferralType;
      const rawBedCategory = String(body.requiredBedCategory ?? '').trim();
      const parsedAge = Number(body.age);
      const refCode = String(body.refCode ?? '').trim();
      if (!/^REF-[A-Za-z0-9_-]{3,24}$/.test(refCode) || !patientName || !diagnosis ||
          !sourceHospital || !ministerialNumber || !targetHospital || !String(body.age ?? '').trim() ||
          !ALLOWED_GENDERS.has(gender) || !ALLOWED_ELIGIBILITIES.has(patientEligibility) ||
          !ALLOWED_OUTBOUND_TYPES.has(outboundType) ||
          (rawBedCategory && !ALLOWED_BED_CATEGORIES.has(rawBedCategory as 'عناية' | 'عادي' | 'عزل')) ||
          !Number.isFinite(parsedAge) || parsedAge < 0 || parsedAge > 130 ||
          (patientEligibility !== 'unknown_identity' && !nationalId)) {
        return res.status(400).json({ error: 'بيانات الإحالة ناقصة أو غير صحيحة؛ لم يتم حفظ سجل افتراضي.' });
      }

      const whitelistedInbound = {
        refCode,
        ministerialNumber,
        targetHospital,
        patientName,
        nationalId,
        patientEligibility,
        mrn,
        age: Math.round(parsedAge),
        gender,
        sourceHospital,
        diagnosis,
        clinicalSummary,
        vitals: String(body.vitals ?? '').trim(),
        specialty: String(body.specialty ?? '').trim(),
        outboundType,
        requiredBedCategory: rawBedCategory ? rawBedCategory as 'عناية' | 'عادي' | 'عزل' : null,
        requiredBedType: String(body.requiredBedType ?? '').trim(),
        assignedPhysicianId: undefined,
        assignedPhysicianName: undefined,
      };

      const row = await receiveExternalInboundDb(
        whitelistedInbound,
        actor.effectiveName,
        actor.effectiveRole
      );
      res.json({ ok: true, refCode: row.refCode });
    } catch (error: any) {
      res.status(500).json({ error: error?.message || 'تعذر تسجيل الإحالة الواردة.' });
    }
  });

  app.post(
    '/api/referrals/:refCode/inbound-assign',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        if (!(await ensurePermission(actor, ['classify_referrals'], res))) return;
        const body = (req.body ?? {}) as Record<string, unknown>;
        const specialty = String(body.specialty ?? '').trim();
        const requiredBedCategory = body.requiredBedCategory as 'عناية' | 'عادي' | 'عزل';
        const requiredBedType = String(body.requiredBedType ?? '').trim();
        const assignedPhysicianId = String(body.assignedPhysicianId ?? '').trim();
        const assignedPhysicianName = String(body.assignedPhysicianName ?? '').trim();
        if (!specialty || !ALLOWED_BED_CATEGORIES.has(requiredBedCategory) ||
            !requiredBedType || !assignedPhysicianId || !assignedPhysicianName) {
          return res.status(400).json({ error: 'التخصص والقسم وفئة السرير والطبيب المختص مطلوبة.' });
        }

        const physicianIdMatch = /^db-usr-(\d+)$/.exec(assignedPhysicianId);
        if (!physicianIdMatch) {
          return res.status(400).json({ error: 'حساب الطبيب المختص غير صالح.' });
        }
        const physicianRows = await db
          .select({
            id: users.id,
            fullName: users.fullName,
            role: users.role,
            active: users.active,
            approvalStatus: users.approvalStatus,
          })
          .from(users)
          .where(eq(users.id, Number(physicianIdMatch[1])))
          .limit(1);
        const physician = physicianRows[0];
        if (
          !physician || physician.role !== 'doctor' || !physician.active ||
          physician.approvalStatus !== 'approved' || physician.fullName !== assignedPhysicianName
        ) {
          return res.status(400).json({ error: 'الطبيب المختار غير موجود أو غير مفعّل أو بياناته لا تطابق قاعدة البيانات.' });
        }

        await classifyAndAssignInboundDb(
          String(req.params.refCode),
          specialty,
          requiredBedCategory,
          requiredBedType,
          `db-usr-${physician.id}`,
          physician.fullName,
          actor.effectiveName,
          actor.effectiveRole
        );
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error?.message || 'تعذر تعيين الطبيب المختص.' });
      }
    }
  );

  app.post(
    '/api/referrals/:refCode/medical-response',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        if (!(await ensurePermission(actor, ['respond_inbound_medical'], res))) return;
        const body = (req.body ?? {}) as Record<string, unknown>;
        const decision = String(body.decision ?? '').trim();
        if (!ALLOWED_MEDICAL_DECISIONS.has(decision)) {
          return res.status(400).json({ error: 'قرار الرد الطبي غير صالح.' });
        }
        await submitMedicalResponseDb(
          String(req.params.refCode),
          {
            templateId: String(body.templateId ?? '').trim(),
            templateTitle: String(body.templateTitle ?? '').trim(),
            decision,
            clinicalNotes: String(body.clinicalNotes ?? '').trim(),
          },
          actor.effectiveName,
          actor.effectiveRole
        );
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error?.message || 'تعذر اعتماد الرد السريري.' });
      }
    }
  );

  app.post(
    '/api/referrals/:refCode/reserve-bed',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        if (!(await ensurePermission(actor, ['check_and_assign_bed'], res))) return;
        await reserveBedForInboundDb(
          String(req.params.refCode),
          req.body.bedId,
          actor.effectiveName,
          actor.effectiveRole
        );
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error?.message || 'تعذر حجز السرير.' });
      }
    }
  );

  app.post(
    '/api/referrals/:refCode/inbound-no-bed',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        if (!(await ensurePermission(actor, ['check_and_assign_bed'], res))) return;
        await returnInboundNoBedDb(
          String(req.params.refCode),
          req.body.reason,
          actor.effectiveName,
          actor.effectiveRole
        );
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error?.message || 'تعذر إعادة الإحالة.' });
      }
    }
  );

  app.post(
    '/api/referrals/:refCode/inbound-complete-clinical',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        if (!(await ensurePermission(actor, ['respond_inbound_medical'], res))) return;
        await completeInboundClinicalProceduresDb(
          String(req.params.refCode),
          req.body.notes,
          actor.effectiveName,
          actor.effectiveRole
        );
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error?.message || 'تعذر إكمال الإجراءات السريرية.' });
      }
    }
  );

  app.post(
    '/api/referrals/:refCode/confirm-bed-placement',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        if (!(await ensurePermission(actor, ['check_and_assign_bed'], res))) return;
        await confirmActualBedPlacementDb(
          String(req.params.refCode),
          actor.effectiveName,
          actor.effectiveRole
        );
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error?.message || 'تعذر تأكيد التسكين الفعلي.' });
      }
    }
  );

  app.post(
    '/api/referrals/:refCode/close',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        if (!(await ensurePermission(actor, ['close_referral'], res))) return;
        await closeReferralDb(
          String(req.params.refCode),
          req.body.closureReason,
          Boolean(req.body.markTransferred),
          actor.effectiveName,
          actor.effectiveRole
        );
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error?.message || 'تعذر إغلاق الإحالة.' });
      }
    }
  );

  app.post(
    '/api/beds/:bedKey/toggle-maintenance',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        if (!(await ensurePermission(actor, ['check_and_assign_bed'], res))) return;
        await toggleBedMaintenanceDb(String(req.params.bedKey));
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error?.message || 'تعذر تحديث حالة السرير.' });
      }
    }
  );

  // 3b. Ambulance Transfer Dispatch & Outcome Route (النقل الإسعافي)
  app.post('/api/ambulance-transfers', requireAuth, requireApproved, async (req: AuthRequest, res) => {
    try {
      const actor = resolveActor(req);
      if (!(await ensurePermission(actor, ['manage_ambulance_transfers'], res))) return;

      const body = (req.body ?? {}) as Record<string, unknown>;
      const refCode = String(body.refCode ?? '').trim();
      const transferStatus = String(body.transferStatus ?? 'pending').trim() as AmbulanceTransferStatus;
      const nonTransferReason = String(body.nonTransferReason ?? '').trim();
      const ambulanceTeam = String(body.ambulanceTeam ?? '').trim();
      const driverOrParamedic = String(body.driverOrParamedic ?? '').trim();
      const dispatchNotes = String(body.dispatchNotes ?? '').trim();
      const departedAtText = String(body.departedAtText ?? '').trim();

      if (!refCode || !ALLOWED_AMBULANCE_STATUSES.has(transferStatus)) {
        return res.status(400).json({ error: 'بيانات الإحالة أو حالة النقل الإسعافي غير صالحة.' });
      }

      if (transferStatus === 'not_transferred' && !nonTransferReason) {
        return res.status(400).json({
          error: 'يجب ذكر سبب عدم النقل عند اختيار لم يُنقل.',
        });
      }

      const transfer = await upsertAmbulanceTransferDb(
        {
          refCode,
          transferStatus,
          nonTransferReason: nonTransferReason || undefined,
          ambulanceTeam,
          driverOrParamedic,
          dispatchNotes,
          departedAtText: departedAtText || undefined,
        },
        actor.effectiveName,
        actor.effectiveRole
      );
      res.json({ ok: true, transfer });
    } catch (error: any) {
      res.status(500).json({ error: error?.message || 'تعذر حفظ سجل النقل الإسعافي.' });
    }
  });

  // 4. Restricted Chats, Medical Attachments & Real-Time Notifications
  app.get(
    '/api/referrals/:refCode/communications',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        const result = await getReferralMessagesAndAttachmentsDb(
          String(req.params.refCode),
          actor.effectiveRole,
          actor.effectiveName,
          actor.department
        );
        res.json(result);
      } catch (error: any) {
        res.status(500).json({ error: error?.message || 'تعذر جلب المحادثات والمرفقات.' });
      }
    }
  );

  app.post(
    '/api/referrals/:refCode/messages',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        const messageText = String(req.body.messageText ?? '').trim();
        if (!messageText) {
          return res.status(400).json({ error: 'لا يمكن إرسال رسالة فارغة.' });
        }
        const msg = await postReferralMessageDb(
          String(req.params.refCode),
          actor.uid,
          actor.effectiveName,
          actor.effectiveRole,
          actor.department,
          messageText
        );
        res.json({ message: msg });
      } catch (error: any) {
        res.status(403).json({ error: error?.message || 'غير مصرح بإرسال رسالة في هذه القناة.' });
      }
    }
  );

  app.post(
    '/api/referrals/:refCode/attachments',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        const refCode = String(req.params.refCode);
        const allowed = await checkReferralAccessDb(
          refCode,
          actor.effectiveRole,
          actor.effectiveName,
          actor.department
        );
        if (!allowed) {
          return res.status(403).json({
            error: 'غير مصرح برفع مرفقات لهذه الإحالة لكونها مقيدة بأطرافها فقط.',
          });
        }

        const { fileName, mimeType, fileDataBase64 } = req.body ?? {};
        if (!fileName || !mimeType || !fileDataBase64) {
          return res.status(400).json({ error: 'بيانات المرفق غير مكتملة.' });
        }
        const normalizedMimeType = String(mimeType).toLowerCase();
        if (!ALLOWED_MIME_TYPES.has(normalizedMimeType)) {
          return res.status(400).json({
            error: 'نوع الملف غير مدعوم. يُسمح بملفات PDF والصور الطبية فقط.',
          });
        }
        const safeFileName = sanitizeAttachmentFileName(String(fileName));
        const decodedBuffer = decodeAttachmentBase64(fileDataBase64);
        if (!decodedBuffer || decodedBuffer.length > 5 * 1024 * 1024) {
          return res.status(400).json({ error: 'الحد الأقصى لحجم المرفق 5 ميجابايت.' });
        }
        if (!attachmentContentMatches(decodedBuffer, normalizedMimeType, safeFileName)) {
          return res.status(400).json({
            error: 'محتوى الملف لا يطابق نوعه أو امتداده المعلن.',
          });
        }

        const item = await addReferralAttachmentDb(
          refCode,
          {
            fileName: safeFileName,
            mimeType: normalizedMimeType,
            fileSizeBytes: decodedBuffer.length,
            fileDataBase64: String(fileDataBase64).replace(/\s/g, ''),
          },
          actor.effectiveName,
          actor.effectiveRole
        );
        res.json({ attachment: item });
      } catch (error: any) {
        res.status(500).json({ error: error?.message || 'تعذر رفع المرفق الطبي.' });
      }
    }
  );

  app.get('/api/attachments/:id/download', requireAuth, requireApproved, async (req: AuthRequest, res) => {
    try {
      const actor = resolveActor(req);
      const id = Number(req.params.id);
      const record = await getAttachmentWithReferralDb(id);
      if (!record) return res.status(404).json({ error: 'المرفق غير موجود.' });

      if (
        record.referral &&
        !canAccessReferralChat(
          record.referral,
          actor.effectiveRole,
          actor.effectiveName,
          actor.department
        )
      ) {
        return res.status(403).json({
          error: 'غير مصرح بتنزيل هذا المرفق الطبي.',
        });
      }

      const att = record.attachment;
      const buffer = Buffer.from(att.fileDataBase64, 'base64');
      if (!attachmentContentMatches(buffer, att.mimeType, att.fileName)) {
        return res.status(422).json({ error: 'تم رفض المرفق لأن محتواه لا يطابق بياناته المسجلة.' });
      }
      res.setHeader('Content-Type', att.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename*=UTF-8''${encodeURIComponent(att.fileName)}`
      );
      res.send(buffer);
    } catch (error: any) {
      res.status(500).json({ error: error?.message || 'تعذر تنزيل المرفق.' });
    }
  });

  app.post(
    '/api/notifications/mark-read',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        const requestedRole = req.body?.targetRole as RoleId | undefined;
        const role =
          actor.isAdmin && requestedRole ? requestedRole : actor.effectiveRole;
        await markNotificationsReadDb(role);
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error?.message || 'تعذر تحديث الإشعارات.' });
      }
    }
  );

  // 5. System Admin Routes (Protected by admin role check)
  app.post('/api/admin/permissions', requireAuth, requireApproved, async (req: AuthRequest, res) => {
    try {
      const actor = resolveActor(req);
      if (!actor.isAdmin) {
        return res.status(403).json({ error: 'هذا الإجراء متاح لمدير النظام فقط.' });
      }
      const roleId = req.body?.roleId as RoleId;
      if (!ALLOWED_ROLE_IDS.has(roleId) || !Array.isArray(req.body?.permissions)) {
        return res.status(400).json({ error: 'بيانات الدور أو الصلاحيات غير صالحة.' });
      }
      const permissions = req.body.permissions
        .map((p: unknown) => String(p).trim())
        .filter(Boolean) as PermissionId[];
      await updateRolePermissionDb(roleId, permissions, actor.effectiveName);
      res.json({ ok: true });
    } catch (error: any) {
      res.status(500).json({ error: error?.message || 'تعذر تحديث الصلاحيات.' });
    }
  });

  app.post('/api/admin/users', requireAuth, requireApproved, async (req: AuthRequest, res) => {
    try {
      const actor = resolveActor(req);
      if (!actor.isAdmin) {
        return res.status(403).json({ error: 'هذا الإجراء متاح لمدير النظام فقط.' });
      }
      const body = (req.body ?? {}) as Record<string, unknown>;
      const fullName = String(body.fullName ?? '').trim();
      const username = String(body.username ?? '').trim();
      const email = String(body.email ?? '').trim().toLowerCase();
      const department = String(body.department ?? '').trim() || 'القسم الطبي';
      const roleId = body.roleId as RoleId;

      if (!fullName || !username || !email || !ALLOWED_ROLE_IDS.has(roleId)) {
        return res.status(400).json({ error: 'بيانات المستخدم غير مكتملة أو الدور غير صالح.' });
      }

      await addUserAccountDb(
        {
          fullName,
          username,
          email,
          roleId,
          department,
          active: typeof body.active === 'boolean' ? body.active : true,
        },
        actor.effectiveName
      );
      res.json({ ok: true });
    } catch (error: any) {
      res.status(500).json({ error: error?.message || 'تعذر إضافة المستخدم.' });
    }
  });

  app.patch('/api/admin/users/:id', requireAuth, requireApproved, async (req: AuthRequest, res) => {
    try {
      const actor = resolveActor(req);
      if (!actor.isAdmin) {
        return res.status(403).json({ error: 'هذا الإجراء متاح لمدير النظام فقط.' });
      }
      const rawId = String(req.params.id).replace('db-usr-', '');
      const body = (req.body ?? {}) as Record<string, unknown>;
      const updates: { roleId?: RoleId; active?: boolean } = {};
      if (body.roleId !== undefined) {
        if (!ALLOWED_ROLE_IDS.has(body.roleId as RoleId)) {
          return res.status(400).json({ error: 'الدور الوظيفي غير صالح.' });
        }
        updates.roleId = body.roleId as RoleId;
      }
      if (typeof body.active === 'boolean') {
        updates.active = body.active;
      }
      await updateUserAccountDb(Number(rawId), updates, actor.effectiveName);
      res.json({ ok: true });
    } catch (error: any) {
      res.status(500).json({ error: error?.message || 'تعذر تحديث المستخدم.' });
    }
  });

  app.post(
    '/api/admin/registrations/:id/decision',
    requireAuth,
    requireApproved,
    async (req: AuthRequest, res) => {
      try {
        const actor = resolveActor(req);
        if (!actor.isAdmin) {
          return res.status(403).json({ error: 'هذا الإجراء متاح لمدير النظام فقط.' });
        }
        const rawId = String(req.params.id).replace('db-usr-', '');
        const body = (req.body ?? {}) as Record<string, unknown>;
        const decision = body.decision as 'approved' | 'rejected';
        const roleId = body.roleId as RoleId;
        const department = String(body.department ?? '').trim() || 'القسم الطبي';
        if (
          (decision !== 'approved' && decision !== 'rejected') ||
          !ALLOWED_ROLE_IDS.has(roleId)
        ) {
          return res.status(400).json({ error: 'بيانات القرار أو الدور غير صالحة.' });
        }
        await approveOrRejectUserDb(
          Number(rawId),
          decision,
          roleId,
          department,
          actor.effectiveName
        );
        res.json({ ok: true });
      } catch (error: any) {
        res.status(500).json({ error: error?.message || 'تعذر البت في طلب التسجيل.' });
      }
    }
  );

  app.put('/api/admin/settings', requireAuth, requireApproved, async (req: AuthRequest, res) => {
    try {
      const actor = resolveActor(req);
      if (!actor.isAdmin) {
        return res.status(403).json({ error: 'هذا الإجراء متاح لمدير النظام فقط.' });
      }
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (Boolean(body.hisAutoSync)) {
        return res.status(400).json({ error: 'لا يمكن تفعيل مزامنة HIS قبل إعداد موصل فعلي والتحقق منه.' });
      }
      const whitelistedSettings = {
        hospitalName: String(body.hospitalName ?? '').trim(),
        hisEndpointUrl: String(body.hisEndpointUrl ?? '').trim(),
        hisAutoSync: false,
        ministerialPrefix: String(body.ministerialPrefix ?? '').trim(),
        lifeSavingSlaMinutes: Math.max(1, Number(body.lifeSavingSlaMinutes) || 15),
        emergencySlaMinutes: Math.max(1, Number(body.emergencySlaMinutes) || 30),
        bedHoldMinutes: Math.max(5, Number(body.bedHoldMinutes) || 120),
        strictInsuranceLock: Boolean(body.strictInsuranceLock),
      };
      await updateSettingsDb(whitelistedSettings, actor.effectiveName);
      res.json({ ok: true });
    } catch (error: any) {
      res.status(500).json({ error: error?.message || 'تعذر حفظ الإعدادات.' });
    }
  });

  // Mount Vite in dev, or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  return app;
}

if (!process.env.VERCEL) {
  createApp()
    .then((app) => {
      const PORT = Number(process.env.PORT || 3000);
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`Server listening on http://0.0.0.0:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Server failed to start:', err);
      process.exit(1);
    });
}
