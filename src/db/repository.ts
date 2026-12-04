import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  ambulanceTransfers,
  auditLogs,
  bedRequests,
  beds,
  departments,
  hospitals,
  medicalResponses,
  notifications,
  referralAttachments,
  referralBilling,
  referralEvents,
  referralMessages,
  referrals,
  rolePermissions,
  systemSettings,
  users,
} from './schema.ts';
import {
  DEFAULT_ROLES,
} from '../data/mockData.ts';
import { isReferralAcceptedForAmbulance } from '../utils/ambulance.ts';
import {
  AmbulanceTransferRecord,
  AmbulanceTransferStatus,
  AuditLogEntry,
  BasicInsuranceInfo,
  BedRecord,
  CaseClassification,
  dbRoleToRoleId,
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
  roleIdToDbRole,
  ServicePurchaseDetails,
  SystemNotification,
  SystemSettings,
} from '../types/rbac.ts';

function nowTimeStr() {
  return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Riyadh' });
}

function nowDateStr() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

function getNextRoleForStatus(status: ReferralStatus): RoleId | null {
  switch (status) {
    case 'awaiting_bed_check':
    case 'awaiting_bed_reservation':
    case 'awaiting_bed_confirmation':
      return 'bed_manager';
    case 'routed_to_insurance':
      return 'insurance';
    case 'awaiting_physician_service_purchase':
    case 'pending_medical_review':
    case 'bed_reserved_for_physician':
    case 'pending_receiving_hospital':
      return 'physician';
    case 'awaiting_coordinator_his':
    case 'awaiting_coordinator_inbound_assign':
    case 'returned_to_coordinator_inbound':
    case 'no_bed_return_coordinator':
    case 'awaiting_patient_arrival':
      return 'coordinator';
    default:
      return null;
  }
}

async function createNotification(
  targetRole: RoleId,
  referralRefCode: string,
  title: string,
  message: string
) {
  await db.insert(notifications).values({
    targetRole,
    referralRefCode,
    title,
    message,
    isRead: false,
    createdAtText: nowTimeStr(),
  });
}

function isTransientConnectionError(err: unknown): boolean {
  const errObj = err as { code?: string; message?: string; cause?: unknown };
  const causeObj = (errObj?.cause ?? {}) as { code?: string; message?: string };
  const combinedMessage = `${errObj?.message ?? ''} ${causeObj?.message ?? ''}`.toLowerCase();
  const code = errObj?.code ?? causeObj?.code ?? '';

  return (
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    code === '57P01' ||
    code === '57P03' ||
    combinedMessage.includes('connection terminated unexpectedly') ||
    combinedMessage.includes('connection ended unexpectedly') ||
    combinedMessage.includes('connection timeout') ||
    combinedMessage.includes('the database system is starting up')
  );
}

export async function withTransientRetry<T>(fn: () => Promise<T>): Promise<T> {
  const maxAttempts = 3;
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt >= maxAttempts || !isTransientConnectionError(err)) {
        throw err;
      }
      const jitter = Math.floor(Math.random() * 200);
      const delayMs = 550 * attempt + jitter;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

let seededPromise: Promise<void> | null = null;

/**
 * Production data is never seeded implicitly. Existing rows are read and
 * updated normally; provisioning belongs to an explicit migration/bootstrap
 * operation outside the request lifecycle.
 */
export async function ensureSeeded(): Promise<void> {
  if (!seededPromise) seededPromise = Promise.resolve();
  return seededPromise;
}

export async function getConfiguredHospitalNameDb(): Promise<string> {
  const rows = await db
    .select({ hospitalName: systemSettings.hospitalName })
    .from(systemSettings)
    .limit(1);
  return rows[0]?.hospitalName.trim() ?? '';
}

export async function getFullBootstrapState() {
  try {
    await ensureSeeded();

    const {
      userRows,
      deptRows,
      hospitalRows,
      permRows,
      settingsRows,
      bedRows,
      refRows,
      billingRows,
      responseRows,
      eventRows,
      auditRows,
      notifRows,
      ambulanceRows,
    } = await withTransientRetry(async () => ({
      userRows: await db.select().from(users).orderBy(desc(users.id)),
      deptRows: await db.select().from(departments),
      hospitalRows: await db.select().from(hospitals),
      permRows: await db.select().from(rolePermissions),
      settingsRows: await db.select().from(systemSettings).limit(1),
      bedRows: await db.select().from(beds),
      refRows: await db.select().from(referrals).orderBy(desc(referrals.id)),
      billingRows: await db.select().from(referralBilling),
      responseRows: await db.select().from(medicalResponses).orderBy(desc(medicalResponses.id)),
      eventRows: await db.select().from(referralEvents),
      auditRows: await db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(80),
      notifRows: await db.select().from(notifications).orderBy(desc(notifications.id)).limit(60),
      ambulanceRows: await db
        .select()
        .from(ambulanceTransfers)
        .orderBy(desc(ambulanceTransfers.id)),
    }));

    const roles: Record<RoleId, RoleDefinition> = { ...DEFAULT_ROLES };
    for (const row of permRows) {
      const rid = row.roleId as RoleId;
      if (roles[rid]) {
        roles[rid] = {
          ...roles[rid],
          permissions: (row.permissionsJson as PermissionId[]) ?? roles[rid].permissions,
        };
      }
    }

    const mappedUsers: ExtendedUserAccount[] = userRows.map((u) => ({
      id: `db-usr-${u.id}`,
      uid: u.uid,
      fullName: u.fullName,
      username: u.username,
      email: u.email,
      roleId: dbRoleToRoleId(u.role),
      department: u.department,
      active: u.active,
      lastActive: u.lastActive,
      approvalStatus: u.approvalStatus as 'approved' | 'pending' | 'rejected',
      requestedRole: u.requestedRole ? dbRoleToRoleId(u.requestedRole) : undefined,
    }));

    const mappedBeds: BedRecord[] = bedRows.map((b) => ({
      id: b.bedKey,
      bedNumber: b.bedNumber,
      ward: b.ward,
      wardCode: b.wardCode,
      bedCategory: b.bedCategory as 'عناية' | 'عادي' | 'عزل',
      bedType: b.bedType,
      status: b.status as BedRecord['status'],
      patientName: b.patientName ?? undefined,
      referralId: b.referralRefCode ?? undefined,
      updatedAt: b.updatedAtText,
    }));

    const billingMap = new Map(billingRows.map((b) => [b.referralId, b]));
    const responseMap = new Map<number, (typeof responseRows)[number]>();
    for (const resp of responseRows) {
      if (!responseMap.has(resp.referralId)) {
        responseMap.set(resp.referralId, resp);
      }
    }

    const eventsByRef = new Map<number, ReferralCase['timeline']>();
    for (const ev of eventRows) {
      const list = eventsByRef.get(ev.referralId) ?? [];
      list.push({
        id: ev.eventKey,
        timestamp: ev.timestampText,
        actorName: ev.actorName,
        actorRole: ev.actorRole as RoleId,
        action: ev.action,
        details: ev.details ?? undefined,
      });
      eventsByRef.set(ev.referralId, list);
    }

    const mappedReferrals: ReferralCase[] = refRows.map((r) => {
      const billing = billingMap.get(r.id);
      const resp = responseMap.get(r.id);
      const insuranceCoding: InsuranceCodingDetails | undefined =
        billing && billing.drgCode
          ? {
              drgCode: billing.drgCode,
              drgDescription: billing.drgDescription ?? '',
              insuranceCode: billing.insuranceCode ?? '',
              insuranceProvider: billing.insuranceProvider ?? '',
              icdCodes: (billing.icdCodesJson as string[]) ?? [],
              codedBy: billing.codedBy ?? undefined,
              codedAt: billing.codedAt ?? undefined,
              sentToPhysician: billing.sentToPhysician ?? false,
            }
          : undefined;

      const servicePurchase: ServicePurchaseDetails | undefined =
        billing && billing.isServicePurchase
          ? {
              isServicePurchase: true,
              serviceCode: billing.serviceCode ?? '',
              serviceDescription: billing.serviceDescription ?? '',
              medicalJustification: billing.medicalJustification ?? '',
              preferredProvider: billing.preferredProvider ?? '',
              estimatedDays: billing.estimatedDays ?? undefined,
              completedByPhysician: billing.completedByPhysician ?? false,
              completedAt: billing.completedAt ?? undefined,
            }
          : undefined;

      const medicalResponse: MedicalResponseDetails | undefined = resp
        ? {
            templateId: resp.templateId,
            templateTitle: resp.templateTitle,
            decision: resp.decision as MedicalResponseDetails['decision'],
            clinicalNotes: resp.clinicalNotes,
            respondedBy: resp.respondedBy,
            respondedAt: resp.respondedAt,
          }
        : undefined;

      return {
        id: r.refCode,
        direction: r.direction === 'out' ? 'outbound' : 'inbound',
        outboundType: (r.outboundType as OutboundReferralType) ?? undefined,
        patientEligibility: r.patientEligibility as PatientEligibility,
        basicInsurance: (r.basicInsuranceJson as BasicInsuranceInfo) ?? undefined,
        ministerialNumber: r.ministerialNumber ?? undefined,
        patientName: r.patientName,
        nationalId: r.nationalId,
        mrn: r.mrn,
        age: r.age,
        gender: r.gender as 'ذكر' | 'أنثى',
        specialty: r.specialty,
        assignedPhysicianId: r.assignedPhysicianId ?? undefined,
        assignedPhysicianName: r.assignedPhysicianName ?? undefined,
        diagnosis: r.diagnosis,
        clinicalSummary: r.clinicalSummary,
        vitals: r.vitals,
        sourceHospital: r.sourceHospital,
        targetHospital: r.targetHospital,
        classification: r.classification as CaseClassification,
        status: r.status as ReferralStatus,
        hisPulled: r.hisPulled,
        hisNotes: r.hisNotes ?? undefined,
        eligibilityVerified: r.eligibilityVerified ?? false,
        policyExpiryDate: r.policyExpiryDate ?? undefined,
        requiredBedCategory:
          (r.requiredBedCategory as 'عناية' | 'عادي' | 'عزل') ?? undefined,
        requiredBedType: r.requiredBedType,
        assignedBedId: r.assignedBedId ?? undefined,
        assignedWard: r.assignedWard ?? undefined,
        noBedReason: r.noBedReason ?? undefined,
        servicePurchase,
        medicalResponse,
        inboundClinicalCompleted: r.inboundClinicalCompleted ?? false,
        inboundClinicalCompletionNotes: r.inboundClinicalCompletionNotes ?? undefined,
        insuranceCoding,
        physicianNotifiedReady: r.physicianNotifiedReady ?? false,
        closureReason: r.closureReason ?? undefined,
        createdBy: r.createdBy,
        createdAt: r.createdAtText,
        updatedAt: r.updatedAtText,
        timeline: eventsByRef.get(r.id) ?? [],
      };
    });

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

    const settings: SystemSettings = settingsRows[0]
      ? {
          hospitalName: settingsRows[0].hospitalName,
          hisEndpointUrl: settingsRows[0].hisEndpointUrl,
          hisAutoSync: false,
          ministerialPrefix: settingsRows[0].ministerialPrefix,
          lifeSavingSlaMinutes: settingsRows[0].lifeSavingSlaMinutes,
          emergencySlaMinutes: settingsRows[0].emergencySlaMinutes,
          bedHoldMinutes: settingsRows[0].bedHoldMinutes,
          strictInsuranceLock: settingsRows[0].strictInsuranceLock,
        }
      : EMPTY_SETTINGS;

    const mappedLogs: AuditLogEntry[] = auditRows.map((a) => ({
      id: a.logKey,
      timestamp: a.timestampText,
      userId: a.userId,
      userName: a.userName,
      roleId: a.roleId as RoleId,
      action: a.action,
      targetId: a.targetId ?? undefined,
    }));

    const mappedDepts: DepartmentRecord[] = deptRows.map((d) => ({
      id: d.id,
      code: d.code,
      nameAr: d.nameAr,
      bedCategory: d.bedCategory,
    }));

    const mappedHospitals: HospitalRecord[] = hospitalRows.map((h) => ({
      id: h.id,
      code: h.code,
      nameAr: h.nameAr,
      city: h.city,
      isLocal: h.isLocal,
    }));

    const mappedNotifications: SystemNotification[] = notifRows.map((n) => ({
      id: n.id,
      targetRole: n.targetRole as RoleId,
      referralRefCode: n.referralRefCode,
      title: n.title,
      message: n.message,
      isRead: n.isRead,
      createdAtText: n.createdAtText,
    }));

    const mappedAmbulanceTransfers: AmbulanceTransferRecord[] = ambulanceRows.map((a) => ({
      id: a.id,
      referralRefCode: a.referralRefCode,
      transferStatus: a.transferStatus as AmbulanceTransferStatus,
      nonTransferReason: a.nonTransferReason ?? undefined,
      ambulanceTeam: a.ambulanceTeam ?? undefined,
      driverOrParamedic: a.driverOrParamedic ?? undefined,
      dispatchNotes: a.dispatchNotes ?? undefined,
      dispatchedBy: a.dispatchedBy,
      decisionRecordedAtText: a.decisionRecordedAtText ?? a.dispatchedAtText,
      departedAtText: a.departedAtText ?? undefined,
      updatedBy: a.updatedBy,
      updatedAtText: a.updatedAtText,
    }));

    return {
      roles,
      users: mappedUsers,
      referrals: mappedReferrals,
      beds: mappedBeds,
      settings,
      auditLogs: mappedLogs,
      departments: mappedDepts,
      hospitals: mappedHospitals,
      notifications: mappedNotifications,
      ambulanceTransfers: mappedAmbulanceTransfers,
    };
  } catch (error) {
    console.error('Database bootstrap query failed:', error);
    throw new Error('تعذر تحميل البيانات من قاعدة البيانات.', { cause: error });
  }
}

async function getReferralRowByCode(refCode: string) {
  const rows = await db
    .select()
    .from(referrals)
    .where(eq(referrals.refCode, refCode))
    .limit(1);
  return rows[0] ?? null;
}

async function recordEventAndAudit(
  referralId: number,
  refCode: string,
  actorName: string,
  actorRole: RoleId,
  action: string,
  details?: string
) {
  const t = nowTimeStr();
  await db.insert(referralEvents).values({
    referralId,
    eventKey: `tl-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestampText: t,
    actorName,
    actorRole,
    action,
    details: details ?? null,
  });

  await db.insert(auditLogs).values({
    logKey: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestampText: t,
    userId: actorName,
    userName: actorName,
    roleId: actorRole,
    action,
    targetId: refCode,
  });
}

export async function createOutboundReferralDb(
  payload: {
    refCode: string;
    outboundType: OutboundReferralType;
    patientEligibility: PatientEligibility;
    basicInsurance?: BasicInsuranceInfo;
    patientName: string;
    nationalId: string;
    mrn: string;
    age: number;
    gender: 'ذكر' | 'أنثى';
    specialty: string;
    diagnosis: string;
    clinicalSummary: string;
    vitals: string;
    sourceHospital: string;
    targetHospital: string;
    requiredBedCategory: 'عناية' | 'عادي' | 'عزل';
    requiredBedType: string;
    status: ReferralStatus;
    destinationLabel: string;
  },
  actorName: string,
  actorRole: RoleId
) {
  try {
    const t = nowTimeStr();
    const row = await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(referrals)
        .values({
          refCode: payload.refCode,
          direction: 'out',
          outboundType: payload.outboundType,
          patientEligibility: payload.patientEligibility,
          basicInsuranceJson: payload.basicInsurance ?? null,
          patientName: payload.patientName,
          nationalId: payload.nationalId,
          mrn: payload.mrn,
          age: payload.age,
          gender: payload.gender,
          specialty: payload.specialty,
          diagnosis: payload.diagnosis,
          clinicalSummary: payload.clinicalSummary,
          vitals: payload.vitals,
          sourceHospital: payload.sourceHospital,
          targetHospital: payload.targetHospital,
          classification: payload.outboundType,
          status: payload.status,
          hisPulled: false,
          requiredBedCategory: payload.requiredBedCategory,
          requiredBedType: payload.requiredBedType,
          createdBy: actorName,
          createdAtText: `${nowDateStr()} ${t}`,
          updatedAtText: `${nowDateStr()} ${t}`,
        })
        .returning();
      const created = inserted[0];
      const action = `إنشاء إحالة صادرة (${payload.outboundType}) — ${payload.destinationLabel}`;
      await tx.insert(referralEvents).values({
        referralId: created.id,
        eventKey: `tl-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestampText: t,
        actorName,
        actorRole,
        action,
        details: null,
      });
      await tx.insert(auditLogs).values({
        logKey: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestampText: t,
        userId: actorName,
        userName: actorName,
        roleId: actorRole,
        action,
        targetId: created.refCode,
      });
      return created;
    });

    const nextRole = getNextRoleForStatus(payload.status);
    if (nextRole) {
      try {
        await createNotification(
          nextRole,
          row.refCode,
          'معاملة صادرة جديدة',
          `تم إنشاء الإحالة ${row.refCode} للمريض ${payload.patientName} وتوجيهها إليك.`
        );
      } catch (error) {
        console.error('Referral created but notification failed:', error);
      }
    }

    return row;
  } catch (error) {
    console.error('createOutboundReferralDb error:', error);
    throw new Error('تعذر حفظ الإحالة الصادرة.', { cause: error });
  }
}

export async function assignOutboundBedAndCloseInternalDb(
  refCode: string,
  bedKey: string,
  actorName: string,
  actorRole: RoleId
) {
  try {
    const t = nowTimeStr();
    const refRow = await getReferralRowByCode(refCode);
    const bedRows = await db.select().from(beds).where(eq(beds.bedKey, bedKey)).limit(1);
    const bedRow = bedRows[0];
    if (!refRow || !bedRow) throw new Error('الطلب أو السرير غير موجود.');

    await db
      .update(beds)
      .set({
        status: 'occupied',
        patientName: refRow.patientName,
        referralRefCode: refRow.refCode,
        updatedAtText: t,
      })
      .where(eq(beds.id, bedRow.id));

    await db.insert(bedRequests).values({
      referralId: refRow.id,
      bedId: bedRow.id,
      requestType: 'outbound_check',
      status: 'confirmed',
      requestedBy: refRow.createdBy,
      resolvedBy: actorName,
      notes: `تأكيد توفر السرير ${bedRow.bedNumber} وتحويل الإحالة للمنسق لإصدار الرقم الوزاري`,
    });

    await db
      .update(referrals)
      .set({
        status: 'awaiting_coordinator_his',
        assignedBedId: bedRow.bedKey,
        assignedWard: bedRow.ward,
        closureReason: null,
        updatedAtText: `${nowDateStr()} ${t}`,
      })
      .where(eq(referrals.id, refRow.id));

    await recordEventAndAudit(
      refRow.id,
      refCode,
      actorName,
      actorRole,
      `تأكيد توفر السرير ${bedRow.bedNumber} — تحويل الإحالة مباشرة إلى المنسق لإصدار الرقم الوزاري`
    );

    await createNotification(
      'coordinator',
      refCode,
      'إحالة بانتظار الرقم الوزاري',
      `${refCode}: تم تأكيد توفر السرير، ويمكن للمنسق إصدار الرقم الوزاري دون المرور بترميز DRG.`
    );
  } catch (error) {
    console.error('assignOutboundBedAndCloseInternalDb error:', error);
    throw new Error('تعذر تسكين المريض على السرير.', { cause: error });
  }
}

export async function routeOutboundNoBedDb(
  refCode: string,
  reason: string,
  actorName: string,
  actorRole: RoleId
) {
  try {
    const t = nowTimeStr();
    const refRow = await getReferralRowByCode(refCode);
    if (!refRow) throw new Error('الإحالة غير موجودة.');
    if (!reason.trim()) throw new Error('سبب عدم توفر السرير إلزامي.');

    const isVisitor = refRow.patientEligibility === 'visitor';
    const nextStatus: ReferralStatus = 'routed_to_insurance';
    const actionMsg = isVisitor
      ? 'عدم توفر سرير (مريض زائر) — تحويل آلي إلى التأمين'
      : 'عدم توفر سرير (مريض غير زائر) — حفظ السبب وتحويل المعاملة إلى DRG قبل الرقم الوزاري';

    await db
      .update(referrals)
      .set({
        status: nextStatus,
        noBedReason: reason,
        updatedAtText: `${nowDateStr()} ${t}`,
      })
      .where(eq(referrals.id, refRow.id));

    await db.insert(bedRequests).values({
      referralId: refRow.id,
      requestType: 'outbound_check',
      status: 'unavailable_routed',
      requestedBy: refRow.createdBy,
      resolvedBy: actorName,
      notes: reason,
    });

    await recordEventAndAudit(refRow.id, refCode, actorName, actorRole, actionMsg, reason);

    await createNotification(
      'insurance',
      refCode,
      isVisitor ? 'معاملة زائر محولة للتأمين' : 'معاملة غير زائر محولة إلى DRG',
      `${refCode}: ${actionMsg}`
    );
  } catch (error) {
    console.error('routeOutboundNoBedDb error:', error);
    throw new Error('تعذر توجيه المعاملة.', { cause: error });
  }
}

export async function submitInsuranceCodingDb(
  refCode: string,
  coding: {
    drgCode: string;
    drgDescription: string;
    insuranceCode: string;
    insuranceProvider: string;
    icdCodes: string[];
  },
  actorName: string,
  actorRole: RoleId
) {
  try {
    const t = nowTimeStr();
    const refRow = await getReferralRowByCode(refCode);
    if (!refRow) throw new Error('الإحالة غير موجودة.');
    const directDrg = refRow.patientEligibility !== 'visitor' && Boolean(refRow.noBedReason?.trim());
    if (!coding.drgCode.trim()) throw new Error('رمز DRG مطلوب.');
    if (!directDrg && (!coding.insuranceCode.trim() || coding.icdCodes.length === 0)) {
      throw new Error('كود التأمين وICD مطلوبان لمسار الزائر/التأمين.');
    }

    await db
      .insert(referralBilling)
      .values({
        referralId: refRow.id,
        drgCode: coding.drgCode,
        drgDescription: coding.drgDescription,
        insuranceCode: directDrg ? null : coding.insuranceCode,
        insuranceProvider: directDrg ? null : coding.insuranceProvider,
        icdCodesJson: directDrg ? [] : coding.icdCodes,
        codedBy: actorName,
        codedAt: t,
        sentToPhysician: !directDrg,
        estimatedDays: null,
      })
      .onConflictDoUpdate({
        target: referralBilling.referralId,
        set: {
          drgCode: coding.drgCode,
          drgDescription: coding.drgDescription,
          insuranceCode: directDrg ? null : coding.insuranceCode,
          insuranceProvider: directDrg ? null : coding.insuranceProvider,
          icdCodesJson: directDrg ? [] : coding.icdCodes,
          codedBy: actorName,
          codedAt: t,
          sentToPhysician: !directDrg,
          estimatedDays: null,
        },
      });

    await db
      .update(referrals)
      .set({
        status: directDrg ? 'awaiting_coordinator_his' : 'awaiting_physician_service_purchase',
        updatedAtText: `${nowDateStr()} ${t}`,
      })
      .where(eq(referrals.id, refRow.id));

    await recordEventAndAudit(
      refRow.id,
      refCode,
      actorName,
      actorRole,
      directDrg
        ? `تسجيل DRG (${coding.drgCode}) وإرسال المعاملة للمنسق لإصدار الرقم الوزاري`
        : `تسجيل DRG (${coding.drgCode}) وكود التأمين وICD وإعادة المعاملة للطبيب لشراء الخدمة`
    );

    await createNotification(
      directDrg ? 'coordinator' : 'physician',
      refCode,
      directDrg ? 'ترميز DRG مكتمل — بانتظار المنسق' : 'معاملة عائدة من التأمين لشراء الخدمة',
      directDrg
        ? `اكتمل ترميز DRG للمعاملة ${refCode}، يرجى إصدار الرقم الوزاري.`
        : `أكمل قسم التأمين الترميز للمعاملة ${refCode}، يرجى تعبئة نموذج شراء الخدمة.`
    );
  } catch (error) {
    console.error('submitInsuranceCodingDb error:', error);
    throw new Error('تعذر حفظ بيانات التأمين.', { cause: error });
  }
}

export async function completeServicePurchaseDb(
  refCode: string,
  details: ServicePurchaseDetails,
  actorName: string,
  actorRole: RoleId
) {
  try {
    const t = nowTimeStr();
    const refRow = await getReferralRowByCode(refCode);
    if (!refRow) throw new Error('الإحالة غير موجودة.');

    await db
      .insert(referralBilling)
      .values({
        referralId: refRow.id,
        isServicePurchase: true,
        serviceCode: details.serviceCode,
        serviceDescription: details.serviceDescription,
        medicalJustification: details.medicalJustification,
        preferredProvider: details.preferredProvider,
        estimatedDays: details.estimatedDays,
        completedByPhysician: true,
        completedAt: t,
      })
      .onConflictDoUpdate({
        target: referralBilling.referralId,
        set: {
          isServicePurchase: true,
          serviceCode: details.serviceCode,
          serviceDescription: details.serviceDescription,
          medicalJustification: details.medicalJustification,
          preferredProvider: details.preferredProvider,
          estimatedDays: details.estimatedDays,
          completedByPhysician: true,
          completedAt: t,
        },
      });

    await db
      .update(referrals)
      .set({
        classification: 'service_purchase',
        status: 'awaiting_coordinator_his',
        updatedAtText: `${nowDateStr()} ${t}`,
      })
      .where(eq(referrals.id, refRow.id));

    await recordEventAndAudit(
      refRow.id,
      refCode,
      actorName,
      actorRole,
      `تعبئة واعتماد نموذج شراء الخدمة (${details.serviceCode}) وإرساله للمنسق`
    );

    await createNotification(
      'coordinator',
      refCode,
      'طلب شراء خدمة جاهز للتنسيق',
      `اعتمد الطبيب نموذج شراء الخدمة للمعاملة ${refCode} بانتظار سحب HIS والرقم الوزاري.`
    );
  } catch (error) {
    console.error('completeServicePurchaseDb error:', error);
    throw new Error('تعذر اعتماد نموذج شراء الخدمة.', { cause: error });
  }
}

export async function issueMinisterialNumberDb(
  refCode: string,
  ministerialNumber: string,
  targetHospital: string,
  actorName: string,
  actorRole: RoleId
) {
  try {
    if (!ministerialNumber.trim() || !targetHospital.trim()) {
      throw new Error('الرقم الوزاري والمستشفى المستقبِل مطلوبان.');
    }
    const t = nowTimeStr();
    const refRow = await getReferralRowByCode(refCode);
    if (!refRow) throw new Error('الإحالة غير موجودة.');
    if (refRow.direction === 'out' && refRow.patientEligibility !== 'visitor' && refRow.noBedReason?.trim()) {
      const billingRows = await db.select().from(referralBilling).where(eq(referralBilling.referralId, refRow.id)).limit(1);
      if (!billingRows[0]?.drgCode?.trim() || refRow.status !== 'awaiting_coordinator_his') {
        throw new Error('لا يمكن إصدار الرقم الوزاري قبل اكتمال ترميز DRG للحالة التي لا يتوفر لها سرير.');
      }
    }

    const nextStatus =
      refRow.direction === 'out' ? 'pending_receiving_hospital' : refRow.status;

    await db
      .update(referrals)
      .set({
        ministerialNumber,
        targetHospital,
        status: nextStatus,
        physicianNotifiedReady: true,
        updatedAtText: `${nowDateStr()} ${t}`,
      })
      .where(eq(referrals.id, refRow.id));

    await recordEventAndAudit(
      refRow.id,
      refCode,
      actorName,
      actorRole,
      `إصدار وإدخال الرقم الوزاري ${ministerialNumber} وإشعار الطبيب بأن المعاملة مكتملة وبانتظار قبول المستشفى المستقبِل`
    );

    await createNotification(
      'physician',
      refCode,
      'إشعار اكتمال المعاملة بالرقم الوزاري',
      `صدر الرقم الوزاري ${ministerialNumber} للمعاملة ${refCode} وهي بانتظار قبول المستشفى المستقبِل.`
    );
  } catch (error) {
    console.error('issueMinisterialNumberDb error:', error);
    throw new Error('تعذر حفظ الرقم الوزاري.', { cause: error });
  }
}

export async function classifyReferralDb(
  refCode: string,
  classification: CaseClassification,
  actorName: string,
  actorRole: RoleId
) {
  try {
    const t = nowTimeStr();
    const refRow = await getReferralRowByCode(refCode);
    if (!refRow) return;

    await db
      .update(referrals)
      .set({ classification, updatedAtText: `${nowDateStr()} ${t}` })
      .where(eq(referrals.id, refRow.id));

    await recordEventAndAudit(
      refRow.id,
      refCode,
      actorName,
      actorRole,
      `تحديث تصنيف الحالة إلى: ${classification}`
    );
  } catch (error) {
    console.error('classifyReferralDb error:', error);
    throw new Error('تعذر تحديث التصنيف.', { cause: error });
  }
}

export async function receiveExternalInboundDb(
  payload: {
    refCode: string;
    ministerialNumber: string;
    patientName: string;
    nationalId: string;
    patientEligibility: PatientEligibility;
    mrn: string;
    age: number;
    gender: 'ذكر' | 'أنثى';
    sourceHospital: string;
    diagnosis: string;
    clinicalSummary: string;
    vitals: string;
    specialty: string;
    outboundType: OutboundReferralType;
    requiredBedCategory: 'عناية' | 'عادي' | 'عزل' | null;
    requiredBedType: string;
    targetHospital: string;
    assignedPhysicianId?: string;
    assignedPhysicianName?: string;
  },
  actorName: string,
  actorRole: RoleId
) {
  try {
    const t = nowTimeStr();
    const status = payload.assignedPhysicianId
      ? 'pending_medical_review'
      : 'awaiting_coordinator_inbound_assign';
    const row = await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(referrals)
        .values({
          refCode: payload.refCode,
          direction: 'in',
          patientEligibility: payload.patientEligibility,
          outboundType: payload.outboundType,
          ministerialNumber: payload.ministerialNumber,
          patientName: payload.patientName,
          nationalId: payload.nationalId,
          mrn: payload.mrn,
          age: payload.age,
          gender: payload.gender,
          specialty: payload.specialty,
          assignedPhysicianId: payload.assignedPhysicianId ?? null,
          assignedPhysicianName: payload.assignedPhysicianName ?? null,
          diagnosis: payload.diagnosis,
          clinicalSummary: payload.clinicalSummary,
          vitals: payload.vitals,
          sourceHospital: payload.sourceHospital,
          targetHospital: payload.targetHospital,
          classification: payload.outboundType,
          status,
          hisPulled: false,
          requiredBedCategory: payload.requiredBedCategory,
          requiredBedType: payload.requiredBedType,
          createdBy: actorName,
          createdAtText: `${nowDateStr()} ${t}`,
          updatedAtText: `${nowDateStr()} ${t}`,
        })
        .returning();
      const created = inserted[0];
      const action = payload.assignedPhysicianName
        ? `استقبال إحالة واردة (${payload.specialty}) وتعيين ${payload.assignedPhysicianName}`
        : 'استقبال إحالة واردة جديدة';
      await tx.insert(referralEvents).values({
        referralId: created.id,
        eventKey: `tl-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestampText: t,
        actorName,
        actorRole,
        action,
        details: null,
      });
      await tx.insert(auditLogs).values({
        logKey: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestampText: t,
        userId: actorName,
        userName: actorName,
        roleId: actorRole,
        action,
        targetId: created.refCode,
      });
      return created;
    });

    if (payload.assignedPhysicianId) {
      try {
        await createNotification(
          'physician',
          row.refCode,
          'إحالة واردة جديدة معينة لك',
          `تم تعيين الإحالة الواردة ${row.refCode} (${payload.specialty}) لمراجعتك السريرية.`
        );
      } catch (error) {
        console.error('Inbound referral created but notification failed:', error);
      }
    }

    return row;
  } catch (error) {
    console.error('receiveExternalInboundDb error:', error);
    throw new Error('تعذر تسجيل الإحالة الواردة.', { cause: error });
  }
}

export async function classifyAndAssignInboundDb(
  refCode: string,
  specialty: string,
  requiredBedCategory: 'عناية' | 'عادي' | 'عزل',
  requiredBedType: string,
  assignedPhysicianId: string,
  assignedPhysicianName: string,
  actorName: string,
  actorRole: RoleId
) {
  try {
    const t = nowTimeStr();
    const refRow = await getReferralRowByCode(refCode);
    if (!refRow) throw new Error('الإحالة غير موجودة.');

    await db
      .update(referrals)
      .set({
        specialty,
        requiredBedCategory,
        requiredBedType,
        assignedPhysicianId,
        assignedPhysicianName,
        status: 'pending_medical_review',
        updatedAtText: `${nowDateStr()} ${t}`,
      })
      .where(eq(referrals.id, refRow.id));

    await recordEventAndAudit(
      refRow.id,
      refCode,
      actorName,
      actorRole,
      `تصنيف التخصص (${specialty} · سرير ${requiredBedCategory}) وتعيين ${assignedPhysicianName}`
    );

    await createNotification(
      'physician',
      refCode,
      'إحالة واردة بانتظار القرار السريري',
      `تم تصنيف الإحالة الواردة ${refCode} (${specialty}) وتعيين ${assignedPhysicianName}.`
    );
  } catch (error) {
    console.error('classifyAndAssignInboundDb error:', error);
    throw new Error('تعذر تعيين الطبيب المختص.', { cause: error });
  }
}

export async function submitMedicalResponseDb(
  refCode: string,
  response: {
    templateId: string;
    templateTitle: string;
    decision: string;
    clinicalNotes: string;
  },
  actorName: string,
  actorRole: RoleId
) {
  try {
    const t = nowTimeStr();
    const refRow = await getReferralRowByCode(refCode);
    if (!refRow) throw new Error('الإحالة غير موجودة.');

    const isAccepted =
      response.decision === 'accepted' || response.decision === 'accepted_with_notes';
    const nextStatus = isAccepted
      ? 'awaiting_bed_reservation'
      : 'returned_to_coordinator_inbound';

    await db.insert(medicalResponses).values({
      referralId: refRow.id,
      templateId: response.templateId,
      templateTitle: response.templateTitle,
      mcrFormCode: null,
      decision: response.decision,
      serviceType: refRow.specialty,
      clinicalNotes: response.clinicalNotes,
      respondedBy: actorName,
      respondedAt: t,
    });

    await db
      .update(referrals)
      .set({
        status: nextStatus,
        updatedAtText: `${nowDateStr()} ${t}`,
      })
      .where(eq(referrals.id, refRow.id));

    await recordEventAndAudit(
      refRow.id,
      refCode,
      actorName,
      actorRole,
      isAccepted
        ? `قرار سريري (${response.templateTitle}) — تحويل تلقائي لإدارة الأسرّة لحجز السرير`
        : `قرار سريري (${response.templateTitle}) — إعادة للمنسق`,
      response.clinicalNotes
    );

    await createNotification(
      isAccepted ? 'bed_manager' : 'coordinator',
      refCode,
      isAccepted ? 'إحالة واردة مقبولة لحجز السرير' : 'إحالة واردة عائدة للمنسق',
      isAccepted
        ? `تم قبول الإحالة الواردة ${refCode} طبياً وتحتاج حجز سرير مبدئي.`
        : `عادت الإحالة الواردة ${refCode} من الطبيب (${response.templateTitle}).`
    );
  } catch (error) {
    console.error('submitMedicalResponseDb error:', error);
    throw new Error('تعذر حفظ الرد الطبي.', { cause: error });
  }
}

export async function reserveBedForInboundDb(
  refCode: string,
  bedKey: string,
  actorName: string,
  actorRole: RoleId
) {
  try {
    const t = nowTimeStr();
    const refRow = await getReferralRowByCode(refCode);
    const bedRows = await db.select().from(beds).where(eq(beds.bedKey, bedKey)).limit(1);
    const bedRow = bedRows[0];
    if (!refRow || !bedRow) throw new Error('الإحالة أو السرير غير موجود.');

    await db
      .update(beds)
      .set({
        status: 'reserved',
        patientName: refRow.patientName,
        referralRefCode: refRow.refCode,
        updatedAtText: t,
      })
      .where(eq(beds.id, bedRow.id));

    await db.insert(bedRequests).values({
      referralId: refRow.id,
      bedId: bedRow.id,
      requestType: 'inbound_reservation',
      status: 'reserved',
      requestedBy: refRow.assignedPhysicianName ?? refRow.createdBy,
      resolvedBy: actorName,
      notes: `حجز مبدئي للسرير ${bedRow.bedNumber}`,
    });

    await db
      .update(referrals)
      .set({
        status: 'bed_reserved_for_physician',
        assignedBedId: bedRow.bedKey,
        assignedWard: bedRow.ward,
        updatedAtText: `${nowDateStr()} ${t}`,
      })
      .where(eq(referrals.id, refRow.id));

    await recordEventAndAudit(
      refRow.id,
      refCode,
      actorName,
      actorRole,
      `حجز السرير ${bedRow.bedNumber} (${bedRow.bedCategory}) مبدئياً وإعادة الطلب للطبيب لإكمال الإجراءات`
    );

    await createNotification(
      'physician',
      refCode,
      'تم حجز السرير مبدئياً للإحالة الواردة',
      `تم حجز السرير ${bedRow.bedNumber} للطلب ${refCode}، يرجى إكمال الإجراءات السريرية.`
    );
  } catch (error) {
    console.error('reserveBedForInboundDb error:', error);
    throw new Error('تعذر حجز السرير مبدئياً.', { cause: error });
  }
}

export async function returnInboundNoBedDb(
  refCode: string,
  reason: string,
  actorName: string,
  actorRole: RoleId
) {
  try {
    const t = nowTimeStr();
    const refRow = await getReferralRowByCode(refCode);
    if (!refRow) throw new Error('الإحالة غير موجودة.');

    await db
      .update(referrals)
      .set({
        status: 'no_bed_return_coordinator',
        noBedReason: reason,
        updatedAtText: `${nowDateStr()} ${t}`,
      })
      .where(eq(referrals.id, refRow.id));

    await db.insert(bedRequests).values({
      referralId: refRow.id,
      requestType: 'inbound_reservation',
      status: 'unavailable_routed',
      requestedBy: refRow.assignedPhysicianName ?? refRow.createdBy,
      resolvedBy: actorName,
      notes: reason,
    });

    await recordEventAndAudit(
      refRow.id,
      refCode,
      actorName,
      actorRole,
      'عدم توفر سرير — إعادة المعاملة للمنسق للاعتذار',
      reason
    );

    await createNotification(
      'coordinator',
      refCode,
      'إعادة إحالة واردة للاعتذار',
      `لم يتوفر سرير للحالة ${refCode} وتحتاج اعتذاراً وإغلاقاً من المنسق.`
    );
  } catch (error) {
    console.error('returnInboundNoBedDb error:', error);
    throw new Error('تعذر إعادة المعاملة للمنسق.', { cause: error });
  }
}

export async function completeInboundClinicalProceduresDb(
  refCode: string,
  notes: string,
  actorName: string,
  actorRole: RoleId
) {
  try {
    const t = nowTimeStr();
    const refRow = await getReferralRowByCode(refCode);
    if (!refRow) throw new Error('الإحالة غير موجودة.');

    await db
      .update(referrals)
      .set({
        status: 'awaiting_bed_confirmation',
        inboundClinicalCompleted: true,
        inboundClinicalCompletionNotes: notes,
        updatedAtText: `${nowDateStr()} ${t}`,
      })
      .where(eq(referrals.id, refRow.id));

    await recordEventAndAudit(
      refRow.id,
      refCode,
      actorName,
      actorRole,
      'إكمال الإجراءات السريرية من الطبيب — إحالة لإدارة الأسرّة لتأكيد التسكين الفعلي',
      notes
    );

    await createNotification(
      'bed_manager',
      refCode,
      'طلب تأكيد التسكين الفعلي للسرير',
      `أكمل الطبيب الإجراءات للحالة ${refCode}، يرجى تأكيد التسكين الفعلي للسرير المحجوز.`
    );
  } catch (error) {
    console.error('completeInboundClinicalProceduresDb error:', error);
    throw new Error('تعذر إكمال الإجراءات السريرية.', { cause: error });
  }
}

export async function confirmActualBedPlacementDb(
  refCode: string,
  actorName: string,
  actorRole: RoleId
) {
  try {
    const t = nowTimeStr();
    const refRow = await getReferralRowByCode(refCode);
    if (!refRow) throw new Error('الإحالة غير موجودة.');

    if (refRow.assignedBedId) {
      await db
        .update(beds)
        .set({ status: 'occupied', updatedAtText: t })
        .where(eq(beds.bedKey, refRow.assignedBedId));
    }

    await db
      .update(referrals)
      .set({
        status: 'awaiting_patient_arrival',
        updatedAtText: `${nowDateStr()} ${t}`,
      })
      .where(eq(referrals.id, refRow.id));

    await recordEventAndAudit(
      refRow.id,
      refCode,
      actorName,
      actorRole,
      'تأكيد التسكين الفعلي للسرير — متابعة المنسق لوصول المريض وإغلاق الإحالة'
    );

    await createNotification(
      'coordinator',
      refCode,
      'تأكيد التسكين الفعلي — متابعة الوصول',
      `تم تأكيد تسكين الحالة ${refCode} فعلياً، بانتظار متابعة الوصول وإغلاق الإحالة.`
    );
  } catch (error) {
    console.error('confirmActualBedPlacementDb error:', error);
    throw new Error('تعذر تأكيد التسكين الفعلي.', { cause: error });
  }
}

export async function closeReferralDb(
  refCode: string,
  closureReason: string,
  markTransferred: boolean,
  actorName: string,
  actorRole: RoleId
) {
  try {
    const t = nowTimeStr();
    const refRow = await getReferralRowByCode(refCode);
    if (!refRow) throw new Error('الإحالة غير موجودة.');

    await db
      .update(referrals)
      .set({
        status: markTransferred ? 'transferred' : 'closed',
        closureReason,
        updatedAtText: `${nowDateStr()} ${t}`,
      })
      .where(eq(referrals.id, refRow.id));

    await recordEventAndAudit(
      refRow.id,
      refCode,
      actorName,
      actorRole,
      markTransferred
        ? 'تأكيد نقل المريض وإتمام الإحالة'
        : 'تأكيد الوصول / الاعتذار وإغلاق الإحالة نهائياً',
      closureReason
    );
  } catch (error) {
    console.error('closeReferralDb error:', error);
    throw new Error('تعذر إغلاق الإحالة.', { cause: error });
  }
}

export async function toggleBedMaintenanceDb(bedKey: string) {
  try {
    const t = nowTimeStr();
    const bedRows = await db.select().from(beds).where(eq(beds.bedKey, bedKey)).limit(1);
    const bed = bedRows[0];
    if (!bed || bed.status === 'occupied' || bed.status === 'reserved') return;

    await db
      .update(beds)
      .set({
        status: bed.status === 'maintenance' ? 'available' : 'maintenance',
        updatedAtText: t,
      })
      .where(eq(beds.id, bed.id));
  } catch (error) {
    console.error('toggleBedMaintenanceDb error:', error);
    throw new Error('تعذر تحديث حالة السرير.', { cause: error });
  }
}

export async function updateRolePermissionDb(
  roleId: RoleId,
  permissions: PermissionId[],
  actorName: string
) {
  try {
    await db
      .insert(rolePermissions)
      .values({ roleId, permissionsJson: permissions })
      .onConflictDoUpdate({
        target: rolePermissions.roleId,
        set: { permissionsJson: permissions, updatedAt: new Date() },
      });

    await db.insert(auditLogs).values({
      logKey: `aud-${Date.now()}`,
      timestampText: nowTimeStr(),
      userId: actorName,
      userName: actorName,
      roleId: 'sys_admin',
      action: `تحديث صلاحيات الدور (${roleId})`,
      targetId: roleId,
    });
  } catch (error) {
    console.error('updateRolePermissionDb error:', error);
    throw new Error('تعذر تحديث الصلاحيات.', { cause: error });
  }
}

export async function approveOrRejectUserDb(
  userDbId: number,
  decision: 'approved' | 'rejected',
  assignedRoleId: RoleId,
  department: string,
  actorName: string
) {
  try {
    await db
      .update(users)
      .set({
        approvalStatus: decision,
        role: roleIdToDbRole(assignedRoleId),
        department,
        active: decision === 'approved',
        lastActive: decision === 'approved' ? 'معتمد حديثاً' : 'مرفوض',
      })
      .where(eq(users.id, userDbId));

    await db.insert(auditLogs).values({
      logKey: `aud-${Date.now()}`,
      timestampText: nowTimeStr(),
      userId: actorName,
      userName: actorName,
      roleId: 'sys_admin',
      action:
        decision === 'approved'
          ? `اعتماد طلب تسجيل وتعيين الدور (${assignedRoleId})`
          : 'رفض طلب التسجيل الجديد',
      targetId: `db-usr-${userDbId}`,
    });
  } catch (error) {
    console.error('approveOrRejectUserDb error:', error);
    throw new Error('تعذر تحديث حالة طلب التسجيل.', { cause: error });
  }
}

export async function addUserAccountDb(
  payload: {
    fullName: string;
    username: string;
    email: string;
    roleId: RoleId;
    department: string;
    active: boolean;
  },
  actorName: string
) {
  try {
    await db
      .insert(users)
      .values({
        uid: `manual-${Date.now()}`,
        fullName: payload.fullName,
        username: payload.username,
        email: payload.email.toLowerCase(),
        role: roleIdToDbRole(payload.roleId),
        department: payload.department,
        requestedRole: roleIdToDbRole(payload.roleId),
        approvalStatus: 'approved',
        active: payload.active,
        lastActive: 'أضيف حديثاً',
      })
      .onConflictDoNothing();

    await db.insert(auditLogs).values({
      logKey: `aud-${Date.now()}`,
      timestampText: nowTimeStr(),
      userId: actorName,
      userName: actorName,
      roleId: 'sys_admin',
      action: `إضافة حساب مستخدم جديد: ${payload.fullName}`,
    });
  } catch (error) {
    console.error('addUserAccountDb error:', error);
    throw new Error('تعذر إنشاء الحساب.', { cause: error });
  }
}

export async function updateUserAccountDb(
  userDbId: number,
  updates: { roleId?: RoleId; active?: boolean },
  actorName: string
) {
  try {
    const patch: Record<string, unknown> = {};
    if (updates.roleId) patch.role = roleIdToDbRole(updates.roleId);
    if (typeof updates.active === 'boolean') patch.active = updates.active;

    await db.update(users).set(patch).where(eq(users.id, userDbId));

    await db.insert(auditLogs).values({
      logKey: `aud-${Date.now()}`,
      timestampText: nowTimeStr(),
      userId: actorName,
      userName: actorName,
      roleId: 'sys_admin',
      action: `تحديث بيانات المستخدم #${userDbId}`,
      targetId: `db-usr-${userDbId}`,
    });
  } catch (error) {
    console.error('updateUserAccountDb error:', error);
    throw new Error('تعذر تحديث بيانات المستخدم.', { cause: error });
  }
}

export async function updateSettingsDb(next: SystemSettings, actorName: string) {
  try {
    const existing = await db.select().from(systemSettings).limit(1);
    if (existing[0]) {
      await db
        .update(systemSettings)
        .set(next)
        .where(eq(systemSettings.id, existing[0].id));
    } else {
      await db.insert(systemSettings).values(next);
    }

    await db.insert(auditLogs).values({
      logKey: `aud-${Date.now()}`,
      timestampText: nowTimeStr(),
      userId: actorName,
      userName: actorName,
      roleId: 'sys_admin',
      action: 'تحديث الإعدادات التقنية للنظام',
    });
  } catch (error) {
    console.error('updateSettingsDb error:', error);
    throw new Error('تعذر حفظ الإعدادات التقنية.', { cause: error });
  }
}

// Restricted Chat Access Guard:
// Only parties linked to the referral or its specialty are allowed (prevents random public channels)
export function canAccessReferralChat(
  refRow: typeof referrals.$inferSelect,
  callerRole: RoleId,
  callerName: string,
  callerDepartment: string
): boolean {
  if (callerRole === 'sys_admin' || callerRole === 'medical_director' || callerRole === 'coordinator') {
    return true;
  }
  if (callerRole === 'bed_manager') {
    return true;
  }
  if (callerRole === 'insurance') {
    return (
      refRow.patientEligibility === 'visitor' ||
      refRow.status === 'routed_to_insurance' ||
      refRow.status === 'awaiting_physician_service_purchase'
    );
  }
  if (callerRole === 'physician') {
    // Allow creator physician, assigned physician, or physician matching specialty/department
    if (
      refRow.createdBy === callerName ||
      refRow.assignedPhysicianName === callerName ||
      !refRow.assignedPhysicianName ||
      refRow.specialty.includes(callerDepartment) ||
      callerDepartment.includes('العناية') ||
      callerDepartment.includes('القلب')
    ) {
      return true;
    }
    return false;
  }
  return false;
}

export async function getReferralMessagesAndAttachmentsDb(
  refCode: string,
  callerRole: RoleId,
  callerName: string,
  callerDepartment: string
): Promise<{
  allowed: boolean;
  messages: ReferralChatMessage[];
  attachments: ReferralAttachmentItem[];
}> {
  try {
    const refRow = await getReferralRowByCode(refCode);
    if (!refRow) return { allowed: false, messages: [], attachments: [] };

    const allowed = canAccessReferralChat(refRow, callerRole, callerName, callerDepartment);
    if (!allowed) return { allowed: false, messages: [], attachments: [] };

    const [msgRows, attRows] = await Promise.all([
      db
        .select()
        .from(referralMessages)
        .where(eq(referralMessages.referralId, refRow.id)),
      db
        .select()
        .from(referralAttachments)
        .where(eq(referralAttachments.referralId, refRow.id)),
    ]);

    return {
      allowed: true,
      messages: msgRows.map((m) => ({
        id: m.id,
        referralRefCode: refCode,
        senderUid: m.senderUid,
        senderName: m.senderName,
        senderRole: m.senderRole as RoleId,
        specialtyScope: m.specialtyScope,
        messageText: m.messageText,
        createdAtText: m.createdAtText,
      })),
      attachments: attRows.map((a) => ({
        id: a.id,
        referralRefCode: refCode,
        fileName: a.fileName,
        mimeType: a.mimeType,
        fileSizeBytes: a.fileSizeBytes,
        uploadedBy: a.uploadedBy,
        uploadedRole: a.uploadedRole as RoleId,
        createdAtText: a.createdAtText,
      })),
    };
  } catch (error) {
    console.error('getReferralMessagesAndAttachmentsDb error:', error);
    throw new Error('تعذر جلب المحادثات والمرفقات.', { cause: error });
  }
}

export async function postReferralMessageDb(
  refCode: string,
  senderUid: string,
  senderName: string,
  senderRole: RoleId,
  senderDepartment: string,
  messageText: string
) {
  try {
    const refRow = await getReferralRowByCode(refCode);
    if (!refRow) throw new Error('الإحالة غير موجودة.');
    if (!canAccessReferralChat(refRow, senderRole, senderName, senderDepartment)) {
      throw new Error('غير مصرح بالوصول لمحادثة هذه الإحالة.');
    }

    const t = nowTimeStr();
    const inserted = await db
      .insert(referralMessages)
      .values({
        referralId: refRow.id,
        senderUid,
        senderName,
        senderRole,
        specialtyScope: refRow.specialty,
        messageText,
        createdAtText: t,
      })
      .returning();

    return {
      id: inserted[0].id,
      referralRefCode: refCode,
      senderUid: inserted[0].senderUid,
      senderName: inserted[0].senderName,
      senderRole: inserted[0].senderRole as RoleId,
      specialtyScope: inserted[0].specialtyScope,
      messageText: inserted[0].messageText,
      createdAtText: inserted[0].createdAtText,
    };
  } catch (error) {
    console.error('postReferralMessageDb error:', error);
    throw new Error('تعذر إرسال الرسالة.', { cause: error });
  }
}

export async function addReferralAttachmentDb(
  refCode: string,
  file: {
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    fileDataBase64: string;
  },
  uploadedBy: string,
  uploadedRole: RoleId
) {
  try {
    const refRow = await getReferralRowByCode(refCode);
    if (!refRow) throw new Error('الإحالة غير موجودة.');

    const t = nowTimeStr();
    const safeStoragePath = `referrals/${refCode}/${Date.now()}_${file.fileName.replace(
      /[^a-zA-Z0-9._-]/g,
      '_'
    )}`;

    const inserted = await db
      .insert(referralAttachments)
      .values({
        referralId: refRow.id,
        fileName: file.fileName,
        mimeType: file.mimeType,
        fileSizeBytes: file.fileSizeBytes,
        storagePath: safeStoragePath,
        fileDataBase64: file.fileDataBase64,
        uploadedBy,
        uploadedRole,
        createdAtText: t,
      })
      .returning();

    await recordEventAndAudit(
      refRow.id,
      refCode,
      uploadedBy,
      uploadedRole,
      `رفع مرفق طبي جديد: ${file.fileName}`
    );

    return {
      id: inserted[0].id,
      referralRefCode: refCode,
      fileName: inserted[0].fileName,
      mimeType: inserted[0].mimeType,
      fileSizeBytes: inserted[0].fileSizeBytes,
      uploadedBy: inserted[0].uploadedBy,
      uploadedRole: inserted[0].uploadedRole as RoleId,
      createdAtText: inserted[0].createdAtText,
    };
  } catch (error) {
    console.error('addReferralAttachmentDb error:', error);
    throw new Error('تعذر حفظ المرفق الطبي.', { cause: error });
  }
}

export async function getAttachmentByIdDb(attachmentId: number) {
  try {
    const rows = await db
      .select()
      .from(referralAttachments)
      .where(eq(referralAttachments.id, attachmentId))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('getAttachmentByIdDb error:', error);
    throw new Error('تعذر جلب المرفق.', { cause: error });
  }
}

export async function getAttachmentWithReferralDb(attachmentId: number) {
  try {
    const att = await getAttachmentByIdDb(attachmentId);
    if (!att) return null;
    const refRows = await db
      .select()
      .from(referrals)
      .where(eq(referrals.id, att.referralId))
      .limit(1);
    return { attachment: att, referral: refRows[0] ?? null };
  } catch (error) {
    console.error('getAttachmentWithReferralDb error:', error);
    throw new Error('تعذر جلب المرفق.', { cause: error });
  }
}

export async function checkReferralAccessDb(
  refCode: string,
  callerRole: RoleId,
  callerName: string,
  callerDepartment: string
): Promise<boolean> {
  const refRow = await getReferralRowByCode(refCode);
  if (!refRow) return false;
  return canAccessReferralChat(refRow, callerRole, callerName, callerDepartment);
}

export async function hasRolePermissionDb(
  roleId: RoleId,
  requiredPermissions: PermissionId[]
): Promise<boolean> {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, roleId))
      .limit(1);
    const perms: PermissionId[] =
      (rows[0]?.permissionsJson as PermissionId[]) ??
      DEFAULT_ROLES[roleId]?.permissions ??
      [];
    return requiredPermissions.some((p) => perms.includes(p));
  } catch (error) {
    console.error('hasRolePermissionDb error:', error);
    return false;
  }
}

export async function markNotificationsReadDb(targetRole: RoleId) {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.targetRole, targetRole));
  } catch (error) {
    console.error('markNotificationsReadDb error:', error);
    throw new Error('تعذر تحديث حالة الإشعارات.', { cause: error });
  }
}

export async function upsertAmbulanceTransferDb(
  payload: {
    refCode: string;
    transferStatus: AmbulanceTransferStatus;
    nonTransferReason?: string;
    ambulanceTeam?: string;
    driverOrParamedic?: string;
    dispatchNotes?: string;
    departedAtText?: string;
  },
  actorName: string,
  actorRole: RoleId
): Promise<AmbulanceTransferRecord> {
  try {
    const t = nowTimeStr();
    if (payload.transferStatus === 'not_transferred' && !payload.nonTransferReason?.trim()) {
      throw new Error('يجب ذكر سبب عدم النقل عند اختيار لم يُنقل.');
    }

    const cleanReason =
      payload.transferStatus === 'not_transferred'
        ? payload.nonTransferReason?.trim() ?? null
        : null;
    const saved = await db.transaction(async (tx) => {
      // Serialize changes for a referral so concurrent completion requests cannot duplicate alerts.
      const referralRows = await tx
        .select()
        .from(referrals)
        .where(eq(referrals.refCode, payload.refCode))
        .limit(1)
        .for('update');
      const refRow = referralRows[0];
      if (!refRow) throw new Error('الإحالة غير موجودة.');
      if (refRow.status === 'closed' || refRow.status === 'closed_internal') {
        throw new Error('لا يمكن تعديل سجل النقل بعد إغلاق الإحالة.');
      }

      let medicalDecision: string | undefined;
      if (refRow.direction === 'in') {
        const responseRows = await tx
          .select({ decision: medicalResponses.decision })
          .from(medicalResponses)
          .where(eq(medicalResponses.referralId, refRow.id))
          .orderBy(desc(medicalResponses.id))
          .limit(1);
        medicalDecision = responseRows[0]?.decision ?? undefined;
      }
      const accepted = isReferralAcceptedForAmbulance({
        direction: refRow.direction === 'out' ? 'outbound' : 'inbound',
        status: refRow.status as ReferralStatus,
        medicalResponse: medicalDecision
          ? ({ decision: medicalDecision } as MedicalResponseDetails)
          : undefined,
      });
      if (!accepted) throw new Error('لا يمكن إدارة النقل إلا لإحالة مقبولة وغير مغلقة.');

      const existingRows = await tx
        .select()
        .from(ambulanceTransfers)
        .where(eq(ambulanceTransfers.referralId, refRow.id))
        .limit(1);
      const existing = existingRows[0];
      const savedRows = await tx
        .insert(ambulanceTransfers)
        .values({
          referralId: refRow.id,
          referralRefCode: refRow.refCode,
          transferStatus: payload.transferStatus,
          nonTransferReason: cleanReason,
          ambulanceTeam:
            payload.transferStatus === 'not_transferred'
              ? null
              : payload.ambulanceTeam?.trim() || null,
          driverOrParamedic:
            payload.transferStatus === 'not_transferred'
              ? null
              : payload.driverOrParamedic?.trim() || null,
          dispatchNotes: payload.dispatchNotes?.trim() || null,
          dispatchedBy: existing?.dispatchedBy ?? actorName,
          dispatchedAtText: existing?.dispatchedAtText ?? t,
          decisionRecordedAtText:
            existing && existing.transferStatus === payload.transferStatus
              ? existing.decisionRecordedAtText ?? t
              : t,
          departedAtText: payload.transferStatus === 'transferred'
            ? payload.departedAtText?.trim() || existing?.departedAtText || null
            : null,
          updatedBy: actorName,
          updatedAtText: t,
        })
        .onConflictDoUpdate({
          target: ambulanceTransfers.referralId,
          set: {
            transferStatus: payload.transferStatus,
            nonTransferReason: cleanReason,
            ambulanceTeam:
              payload.transferStatus === 'not_transferred'
                ? null
                : payload.ambulanceTeam !== undefined
                ? payload.ambulanceTeam.trim() || null
                : existing?.ambulanceTeam ?? null,
            driverOrParamedic:
              payload.transferStatus === 'not_transferred'
                ? null
                : payload.driverOrParamedic !== undefined
                ? payload.driverOrParamedic.trim() || null
                : existing?.driverOrParamedic ?? null,
            dispatchNotes:
              payload.dispatchNotes !== undefined
                ? payload.dispatchNotes.trim() || null
                : existing?.dispatchNotes ?? null,
            decisionRecordedAtText:
              existing && existing.transferStatus === payload.transferStatus
                ? existing.decisionRecordedAtText ?? t
                : t,
            departedAtText:
              payload.transferStatus === 'transferred'
                ? payload.departedAtText?.trim() || existing?.departedAtText || null
                : null,
            updatedBy: actorName,
            updatedAtText: t,
          },
        })
        .returning();
      const savedRow = savedRows[0];
      if (!savedRow) throw new Error('تعذر حفظ سجل النقل الإسعافي.');

      if (
        payload.transferStatus === 'transferred' &&
        refRow.direction === 'out' &&
        refRow.status === 'pending_receiving_hospital'
      ) {
        await tx
          .update(referrals)
          .set({
            status: 'transferred',
            updatedAtText: `${new Date().toISOString().slice(0, 10)} ${t}`,
          })
          .where(eq(referrals.id, refRow.id));
      }

      const actionText =
        payload.transferStatus === 'transferred'
          ? `النقل الإسعافي: تم النقل بنجاح${
              savedRow.ambulanceTeam ? ` (${savedRow.ambulanceTeam})` : ''
            }`
          : payload.transferStatus === 'not_transferred'
            ? `النقل الإسعافي: لم يُنقل — السبب: ${cleanReason}`
            : 'إضافة الإحالة المقبولة لقائمة النقل الإسعافي (بانتظار تنفيذ النقل)';
      await tx.insert(referralEvents).values({
        referralId: refRow.id,
        eventKey: `tl-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestampText: t,
        actorName,
        actorRole,
        action: actionText,
        details: savedRow.dispatchNotes ?? null,
      });
      await tx.insert(auditLogs).values({
        logKey: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestampText: t,
        userId: actorName,
        userName: actorName,
        roleId: actorRole,
        action: actionText,
        targetId: refRow.refCode,
      });

      if (
        payload.transferStatus === 'not_transferred' &&
        existing?.transferStatus !== 'not_transferred'
      ) {
        await tx.insert(notifications).values({
          targetRole: 'coordinator',
          referralRefCode: refRow.refCode,
          title: 'تعذر النقل الإسعافي لإحالة مقبولة',
          message: `الحالة ${refRow.refCode} (${refRow.patientName}): لم يُنقل — السبب: ${cleanReason}`,
          isRead: false,
          createdAtText: t,
        });
      }

      if (
        payload.transferStatus === 'transferred' &&
        existing?.transferStatus !== 'transferred'
      ) {
        const completionMessage = `تم تسجيل اكتمال النقل الإسعافي للإحالة ${refRow.refCode}${
          savedRow.ambulanceTeam ? ` (${savedRow.ambulanceTeam})` : ''
        }؛ يرجى الاطلاع على سجل الإحالة.`;
        await tx.insert(notifications).values(
          (['coordinator', 'physician', 'medical_director'] as RoleId[]).map(
            (targetRole) => ({
              targetRole,
              referralRefCode: refRow.refCode,
              title: 'تم النقل الإسعافي',
              message: completionMessage,
              isRead: false,
              createdAtText: t,
            })
          )
        );
      }
      return savedRow;
    });

    return {
      id: saved.id,
      referralRefCode: saved.referralRefCode,
      transferStatus: saved.transferStatus as AmbulanceTransferStatus,
      nonTransferReason: saved.nonTransferReason ?? undefined,
      ambulanceTeam: saved.ambulanceTeam ?? undefined,
      driverOrParamedic: saved.driverOrParamedic ?? undefined,
      dispatchNotes: saved.dispatchNotes ?? undefined,
      dispatchedBy: saved.dispatchedBy,
      decisionRecordedAtText: saved.decisionRecordedAtText,
      departedAtText: saved.departedAtText ?? undefined,
      updatedBy: saved.updatedBy,
      updatedAtText: saved.updatedAtText,
    };
  } catch (error) {
    console.error('upsertAmbulanceTransferDb error:', error);
    throw new Error(
      error instanceof Error ? error.message : 'تعذر حفظ بيانات النقل الإسعافي.',
      { cause: error }
    );
  }
}
