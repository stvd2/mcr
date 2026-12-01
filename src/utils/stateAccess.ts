import type {
  AuditLogEntry,
  ExtendedUserAccount,
  ReferralCase,
  RoleId,
  SystemNotification,
  SystemSettings,
} from '../types/rbac.ts';

type BootstrapState = {
  users: ExtendedUserAccount[];
  referrals: ReferralCase[];
  settings: SystemSettings;
  auditLogs: AuditLogEntry[];
  notifications: SystemNotification[];
  [key: string]: unknown;
};

export interface StateAccessActor {
  role: RoleId;
  uid: string;
  fullName: string;
  department: string;
}

const BED_WORKFLOW_STATUSES = new Set<ReferralCase['status']>([
  'awaiting_bed_check',
  'awaiting_bed_reservation',
  'no_bed_return_coordinator',
  'bed_reserved_for_physician',
  'awaiting_bed_confirmation',
  'awaiting_patient_arrival',
  'bed_assigned',
  'closed_internal',
  'transferred',
]);

const INSURANCE_WORKFLOW_STATUSES = new Set<ReferralCase['status']>([
  'routed_to_insurance',
  'awaiting_physician_service_purchase',
]);

const PHYSICIAN_WORKFLOW_STATUSES = new Set<ReferralCase['status']>([
  'pending_medical_review',
  'bed_reserved_for_physician',
  'awaiting_physician_service_purchase',
  'pending_receiving_hospital',
]);

function canAccessReferral(referral: ReferralCase, actor: StateAccessActor): boolean {
  if (actor.role === 'sys_admin' || actor.role === 'medical_director' || actor.role === 'coordinator') {
    return true;
  }

  if (actor.role === 'insurance') {
    return referral.patientEligibility === 'visitor' || INSURANCE_WORKFLOW_STATUSES.has(referral.status);
  }

  if (actor.role === 'bed_manager') {
    return BED_WORKFLOW_STATUSES.has(referral.status);
  }

  if (actor.role === 'physician') {
    const isOwner = referral.createdBy === actor.fullName;
    const isAssigned = referral.assignedPhysicianId === actor.uid || referral.assignedPhysicianName === actor.fullName;
    const matchesDepartment = referral.specialty.includes(actor.department) || actor.department.includes('العناية') || actor.department.includes('القلب');
    const isUnassignedMatchingWorkflow =
      !referral.assignedPhysicianId &&
      matchesDepartment &&
      PHYSICIAN_WORKFLOW_STATUSES.has(referral.status);
    return isOwner || isAssigned || isUnassignedMatchingWorkflow;
  }

  // ambulance_manager receives its intentionally reduced state in server.ts.
  return false;
}

function safeSettingsForNonAdmin(settings: SystemSettings): SystemSettings {
  return {
    hospitalName: settings.hospitalName,
    hisEndpointUrl: '',
    hisAutoSync: false,
    ministerialPrefix: '',
    lifeSavingSlaMinutes: 0,
    emergencySlaMinutes: 0,
    bedHoldMinutes: 0,
    strictInsuranceLock: false,
  };
}

export function filterBootstrapState<T extends BootstrapState>(state: T, actor: StateAccessActor): T {
  if (actor.role === 'sys_admin') return state;

  return {
    ...state,
    users: state.users.filter((user) => user.uid === actor.uid),
    referrals: state.referrals.filter((referral) => canAccessReferral(referral, actor)),
    settings: safeSettingsForNonAdmin(state.settings),
    auditLogs: [],
    notifications: state.notifications.filter((notification) => notification.targetRole === actor.role),
  } as T;
}
