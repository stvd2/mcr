export type RoleId =
  | 'medical_director'
  | 'coordinator'
  | 'physician'
  | 'bed_manager'
  | 'insurance'
  | 'ambulance_manager'
  | 'sys_admin';

export type PermissionId =
  | 'view_executive_dashboard'
  | 'view_outbound_referrals'
  | 'view_inbound_referrals'
  | 'create_outbound_referral'
  | 'manage_service_purchase'
  | 'respond_inbound_medical'
  | 'classify_referrals'
  | 'pull_his_data'
  | 'issue_ministerial_number'
  | 'close_referral'
  | 'check_and_assign_bed'
  | 'route_to_insurance'
  | 'edit_insurance_coding'
  | 'view_ambulance_transport'
  | 'manage_ambulance_transfers'
  | 'manage_system_admin';

export interface RoleDefinition {
  id: RoleId;
  nameAr: string;
  shortDescAr: string;
  defaultRoute: string;
  permissions: PermissionId[];
}

export interface PermissionDefinition {
  id: PermissionId;
  labelAr: string;
  categoryAr: string;
  descriptionAr: string;
}

export interface UserAccount {
  id: string;
  fullName: string;
  username: string;
  email: string;
  roleId: RoleId;
  department: string;
  active: boolean;
  lastActive: string;
}

export type ReferralDirection = 'outbound' | 'inbound';

// Outbound Referral Types requested in Phase 2
export type OutboundReferralType = 'inpatient' | 'emergency' | 'life_saving' | 'outpatient';

// Patient Eligibility Types requested in Phase 2
export type PatientEligibility = 'eligible' | 'visitor' | 'unknown_identity';

export type CaseClassification =
  | 'life_saving'
  | 'emergency'
  | 'inpatient'
  | 'outpatient'
  | 'urgent'
  | 'routine'
  | 'service_purchase';

export type ReferralStatus =
  | 'awaiting_coordinator_inbound_assign' // Inbound Step 1: Coordinator receives, classifies specialty & assigns physician
  | 'pending_medical_review' // Inbound Step 2: Physician reviews with approved templates
  | 'returned_to_coordinator_inbound' // Inbound Step 2: Declined or missing info returned to Coordinator
  | 'awaiting_bed_reservation' // Inbound Step 3: Accepted inbound -> Bed Management checks & reserves bed
  | 'no_bed_return_coordinator' // Inbound Step 3: No bed available -> returned to Coordinator to apologize
  | 'bed_reserved_for_physician' // Inbound Step 3->4: Bed reserved provisionally, returned to Physician to complete clinical procedures
  | 'awaiting_bed_confirmation' // Inbound Step 4: Physician completed clinical procedures -> Bed Management confirms actual placement
  | 'awaiting_patient_arrival' // Inbound Step 4: Actual bed placement confirmed -> Coordinator tracks arrival & closes
  | 'awaiting_bed_check' // Outbound Step 2: Inpatient/Emergency routed directly to Bed Management
  | 'routed_to_insurance' // Visitor insurance OR non-visitor no-bed direct DRG queue
  | 'awaiting_physician_service_purchase' // Outbound Step 4: Insurance coded DRG/ICD -> returned to Physician for Service Purchase
  | 'awaiting_coordinator_his' // Outbound Step 2/3/4/5: Routed to Coordinator for HIS pull, eligibility expiry check & ministerial issuance
  | 'pending_receiving_hospital' // Outbound Step 5: Ministerial number entered, Physician notified, awaiting receiving hospital acceptance
  | 'bed_assigned' // Placed on bed
  | 'transferred' // Transferred
  | 'closed_internal' // Outbound Step 3: Bed available -> placed & closed internally
  | 'closed' // Final closed
  | 'declined_medical'; // Declined medically

export interface BasicInsuranceInfo {
  providerName: string;
  policyNumber: string;
  expiryDate: string;
  coverageNotes?: string;
}

export interface HISPatientData {
  mrn: string;
  nationalId: string;
  patientName: string;
  age: number;
  gender: 'ذكر' | 'أنثى';
  bloodType: string;
  vitals: string;
  allergies: string;
  hisSyncedAt: string;
  insuranceEligibility: string;
  policyExpiryDate: string;
}

export interface ServicePurchaseDetails {
  isServicePurchase: boolean;
  serviceCode: string;
  serviceDescription: string;
  medicalJustification: string;
  preferredProvider: string;
  estimatedDays?: number;
  completedByPhysician: boolean;
  completedAt?: string;
}

export type MedicalDecisionType =
  | 'accepted'
  | 'accepted_with_notes'
  | 'declined'
  | 'more_info_needed'
  | 'emergency_evaluation';

export interface MedicalResponseDetails {
  templateId: string;
  templateTitle: string;
  decision: MedicalDecisionType;
  clinicalNotes: string;
  respondedBy: string;
  respondedAt: string;
}

export interface InsuranceCodingDetails {
  drgCode: string;
  drgDescription: string;
  insuranceCode: string;
  insuranceProvider: string;
  icdCodes: string[];
  codedBy?: string;
  codedAt?: string;
  sentToPhysician?: boolean;
}

export interface ReferralTimelineEvent {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: RoleId;
  action: string;
  details?: string;
}

export interface ReferralNotification {
  id: string;
  targetRole: RoleId;
  message: string;
  createdAt: string;
  read: boolean;
}

export interface ReferralCase {
  id: string;
  direction: ReferralDirection;
  outboundType?: OutboundReferralType;
  patientEligibility: PatientEligibility;
  basicInsurance?: BasicInsuranceInfo;
  ministerialNumber?: string;
  patientName: string;
  nationalId: string;
  mrn: string;
  age: number;
  gender: 'ذكر' | 'أنثى';
  specialty: string;
  assignedPhysicianId?: string;
  assignedPhysicianName?: string;
  diagnosis: string;
  clinicalSummary: string;
  vitals: string;
  sourceHospital: string;
  targetHospital: string;
  classification: CaseClassification;
  status: ReferralStatus;
  hisPulled: boolean;
  hisNotes?: string;
  eligibilityVerified?: boolean;
  policyExpiryDate?: string;
  requiredBedCategory?: 'عناية' | 'عادي' | 'عزل';
  requiredBedType: string;
  assignedBedId?: string;
  assignedWard?: string;
  noBedReason?: string;
  servicePurchase?: ServicePurchaseDetails;
  medicalResponse?: MedicalResponseDetails;
  inboundClinicalCompleted?: boolean;
  inboundClinicalCompletionNotes?: string;
  insuranceCoding?: InsuranceCodingDetails;
  physicianNotifiedReady?: boolean;
  closureReason?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  timeline: ReferralTimelineEvent[];
}

export type BedStatus = 'available' | 'occupied' | 'reserved' | 'maintenance';

export interface BedRecord {
  id: string;
  bedNumber: string;
  ward: string;
  wardCode: string;
  bedCategory: 'عناية' | 'عادي' | 'عزل';
  bedType: string;
  status: BedStatus;
  patientName?: string;
  referralId?: string;
  updatedAt: string;
}

export interface ApprovedResponseTemplate {
  id: string;
  title: string;
  decisionType: MedicalDecisionType;
  bodyText: string;
}

export interface SystemSettings {
  hospitalName: string;
  hisEndpointUrl: string;
  hisAutoSync: boolean;
  ministerialPrefix: string;
  lifeSavingSlaMinutes: number;
  emergencySlaMinutes: number;
  bedHoldMinutes: number;
  strictInsuranceLock: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  roleId: RoleId;
  action: string;
  targetId?: string;
}

export type DbRoleName =
  | 'admin'
  | 'medical_director'
  | 'coordinator'
  | 'doctor'
  | 'beds'
  | 'insurance'
  | 'ambulance_manager';

export function roleIdToDbRole(roleId: RoleId): DbRoleName {
  switch (roleId) {
    case 'sys_admin':
      return 'admin';
    case 'physician':
      return 'doctor';
    case 'bed_manager':
      return 'beds';
    default:
      return roleId;
  }
}

export function dbRoleToRoleId(dbRole: string): RoleId {
  switch (dbRole) {
    case 'admin':
      return 'sys_admin';
    case 'doctor':
      return 'physician';
    case 'beds':
      return 'bed_manager';
    case 'medical_director':
    case 'coordinator':
    case 'insurance':
    case 'ambulance_manager':
      return dbRole;
    default:
      return 'physician';
  }
}

export interface DepartmentRecord {
  id: number;
  code: string;
  nameAr: string;
  bedCategory: string;
}

export interface HospitalRecord {
  id: number;
  code: string;
  nameAr: string;
  city: string;
  isLocal: boolean;
}

export interface ReferralChatMessage {
  id: number;
  referralRefCode: string;
  senderUid: string;
  senderName: string;
  senderRole: RoleId;
  specialtyScope: string;
  messageText: string;
  createdAtText: string;
}

export interface ReferralAttachmentItem {
  id: number;
  referralRefCode: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadedBy: string;
  uploadedRole: RoleId;
  createdAtText: string;
}

export interface SystemNotification {
  id: number;
  targetRole: RoleId;
  referralRefCode: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAtText: string;
}

export interface ExtendedUserAccount extends UserAccount {
  uid?: string;
  approvalStatus?: 'approved' | 'pending' | 'rejected';
  requestedRole?: RoleId;
}

export type AmbulanceTransferStatus = 'pending' | 'transferred' | 'not_transferred';

export interface AmbulanceTransferRecord {
  id: number;
  referralRefCode: string;
  transferStatus: AmbulanceTransferStatus;
  nonTransferReason?: string;
  ambulanceTeam?: string;
  driverOrParamedic?: string;
  dispatchNotes?: string;
  dispatchedBy: string;
  decisionRecordedAtText: string;
  departedAtText?: string;
  updatedBy: string;
  updatedAtText: string;
}
