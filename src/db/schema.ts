import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// 1. Users (supporting admin, medical_director, coordinator, doctor, beds, insurance, ambulance_manager + registration approval status)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  fullName: text('full_name').notNull(),
  username: text('username').notNull(),
  email: text('email').notNull().unique(),
  role: text('role').notNull().default('doctor'), // 'admin' | 'medical_director' | 'coordinator' | 'doctor' | 'beds' | 'insurance' | 'ambulance_manager'
  department: text('department').notNull().default('القسم الطبي'),
  requestedRole: text('requested_role'),
  approvalStatus: text('approval_status').notNull().default('approved'), // 'approved' | 'pending' | 'rejected'
  active: boolean('active').notNull().default(true),
  lastActive: text('last_active').notNull().default('نشط الآن'),
  createdAt: timestamp('created_at').defaultNow(),
});

// 2. Departments
export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  nameAr: text('name_ar').notNull(),
  bedCategory: text('bed_category').notNull(), // 'عناية' | 'عادي' | 'عزل'
  createdAt: timestamp('created_at').defaultNow(),
});

// 3. Hospitals
export const hospitals = pgTable('hospitals', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  nameAr: text('name_ar').notNull(),
  city: text('city').notNull(),
  isLocal: boolean('is_local').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
});

// 4. Referrals (direction: 'out' | 'in', referralType, patientEligibility, policyExpiryDate, ministerialNumber, status)
export const referrals = pgTable('referrals', {
  id: serial('id').primaryKey(),
  refCode: text('ref_code').notNull().unique(),
  direction: text('direction').notNull(), // 'out' | 'in'
  outboundType: text('outbound_type'), // 'inpatient' | 'emergency' | 'life_saving' | 'outpatient'
  patientEligibility: text('patient_eligibility').notNull().default('eligible'), // 'eligible' | 'visitor' | 'unknown_identity'
  basicInsuranceJson: jsonb('basic_insurance_json'),
  ministerialNumber: text('ministerial_number'),
  patientName: text('patient_name').notNull(),
  nationalId: text('national_id').notNull(),
  mrn: text('mrn').notNull(),
  age: integer('age').notNull().default(40),
  gender: text('gender').notNull().default('ذكر'),
  specialty: text('specialty').notNull(),
  assignedPhysicianId: text('assigned_physician_id'),
  assignedPhysicianName: text('assigned_physician_name'),
  diagnosis: text('diagnosis').notNull(),
  clinicalSummary: text('clinical_summary').notNull(),
  vitals: text('vitals').notNull(),
  sourceHospital: text('source_hospital').notNull(),
  targetHospital: text('target_hospital').notNull(),
  classification: text('classification').notNull(),
  status: text('status').notNull(),
  hisPulled: boolean('his_pulled').notNull().default(false),
  hisNotes: text('his_notes'),
  eligibilityVerified: boolean('eligibility_verified').default(false),
  policyExpiryDate: text('policy_expiry_date'),
  requiredBedCategory: text('required_bed_category'),
  requiredBedType: text('required_bed_type').notNull(),
  assignedBedId: text('assigned_bed_id'),
  assignedWard: text('assigned_ward'),
  noBedReason: text('no_bed_reason'),
  inboundClinicalCompleted: boolean('inbound_clinical_completed').default(false),
  inboundClinicalCompletionNotes: text('inbound_clinical_completion_notes'),
  physicianNotifiedReady: boolean('physician_notified_ready').default(false),
  closureReason: text('closure_reason'),
  createdBy: text('created_by').notNull(),
  createdAtText: text('created_at_text').notNull(),
  updatedAtText: text('updated_at_text').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// 5. Referral Billing & Insurance (DRG, Insurance Code, ICD, and Service Purchase Form)
export const referralBilling = pgTable('referral_billing', {
  id: serial('id').primaryKey(),
  referralId: integer('referral_id')
    .references(() => referrals.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  drgCode: text('drg_code'),
  drgDescription: text('drg_description'),
  insuranceCode: text('insurance_code'),
  insuranceProvider: text('insurance_provider'),
  icdCodesJson: jsonb('icd_codes_json'),
  codedBy: text('coded_by'),
  codedAt: text('coded_at'),
  sentToPhysician: boolean('sent_to_physician').default(false),
  isServicePurchase: boolean('is_service_purchase').default(false),
  serviceCode: text('service_code'),
  serviceDescription: text('service_description'),
  medicalJustification: text('medical_justification'),
  preferredProvider: text('preferred_provider'),
  estimatedDays: integer('estimated_days').default(0),
  completedByPhysician: boolean('completed_by_physician').default(false),
  completedAt: text('completed_at'),
});

// 6. Medical Responses (Physician decisions, response text, service type, MCR20290 print templates)
export const medicalResponses = pgTable('medical_responses', {
  id: serial('id').primaryKey(),
  referralId: integer('referral_id')
    .references(() => referrals.id, { onDelete: 'cascade' })
    .notNull(),
  templateId: text('template_id').notNull(),
  templateTitle: text('template_title').notNull(),
  mcrFormCode: text('mcr_form_code').notNull().default('MCR20290'),
  decision: text('decision').notNull(),
  serviceType: text('service_type').notNull().default('قبول سريري'),
  clinicalNotes: text('clinical_notes').notNull(),
  respondedBy: text('responded_by').notNull(),
  respondedAt: text('responded_at').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// 7. Beds & Bed Requests
export const beds = pgTable('beds', {
  id: serial('id').primaryKey(),
  bedKey: text('bed_key').notNull().unique(),
  bedNumber: text('bed_number').notNull(),
  departmentId: integer('department_id').references(() => departments.id),
  ward: text('ward').notNull(),
  wardCode: text('ward_code').notNull(),
  bedCategory: text('bed_category').notNull(),
  bedType: text('bed_type').notNull(),
  status: text('status').notNull().default('available'), // 'available' | 'occupied' | 'reserved' | 'maintenance'
  patientName: text('patient_name'),
  referralRefCode: text('referral_ref_code'),
  updatedAtText: text('updated_at_text').notNull(),
});

export const bedRequests = pgTable('bed_requests', {
  id: serial('id').primaryKey(),
  referralId: integer('referral_id')
    .references(() => referrals.id, { onDelete: 'cascade' })
    .notNull(),
  bedId: integer('bed_id').references(() => beds.id),
  requestType: text('request_type').notNull(), // 'outbound_check' | 'inbound_reservation'
  status: text('status').notNull(), // 'pending' | 'reserved' | 'confirmed' | 'unavailable_routed'
  requestedBy: text('requested_by').notNull(),
  resolvedBy: text('resolved_by'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
});

// 8. Referral Events & Audit Logs
export const referralEvents = pgTable('referral_events', {
  id: serial('id').primaryKey(),
  referralId: integer('referral_id')
    .references(() => referrals.id, { onDelete: 'cascade' })
    .notNull(),
  eventKey: text('event_key').notNull(),
  timestampText: text('timestamp_text').notNull(),
  actorName: text('actor_name').notNull(),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  details: text('details'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  logKey: text('log_key').notNull(),
  timestampText: text('timestamp_text').notNull(),
  userId: text('user_id').notNull(),
  userName: text('user_name').notNull(),
  roleId: text('role_id').notNull(),
  action: text('action').notNull(),
  targetId: text('target_id'),
  createdAt: timestamp('created_at').defaultNow(),
});

// 9. Role Permissions & System Settings
export const rolePermissions = pgTable('role_permissions', {
  roleId: text('role_id').primaryKey(),
  permissionsJson: jsonb('permissions_json').notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const systemSettings = pgTable('system_settings', {
  id: serial('id').primaryKey(),
  hospitalName: text('hospital_name').notNull(),
  hisEndpointUrl: text('his_endpoint_url').notNull(),
  hisAutoSync: boolean('his_auto_sync').notNull().default(true),
  ministerialPrefix: text('ministerial_prefix').notNull().default('MOH-2026'),
  lifeSavingSlaMinutes: integer('life_saving_sla_minutes').notNull().default(15),
  emergencySlaMinutes: integer('emergency_sla_minutes').notNull().default(45),
  bedHoldMinutes: integer('bed_hold_minutes').notNull().default(90),
  strictInsuranceLock: boolean('strict_insurance_lock').notNull().default(true),
});

// 10. Restricted Referral Chat & Medical Attachments & Notifications
export const referralMessages = pgTable('referral_messages', {
  id: serial('id').primaryKey(),
  referralId: integer('referral_id')
    .references(() => referrals.id, { onDelete: 'cascade' })
    .notNull(),
  senderUid: text('sender_uid').notNull(),
  senderName: text('sender_name').notNull(),
  senderRole: text('sender_role').notNull(),
  specialtyScope: text('specialty_scope').notNull(),
  messageText: text('message_text').notNull(),
  createdAtText: text('created_at_text').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const referralAttachments = pgTable('referral_attachments', {
  id: serial('id').primaryKey(),
  referralId: integer('referral_id')
    .references(() => referrals.id, { onDelete: 'cascade' })
    .notNull(),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  fileSizeBytes: integer('file_size_bytes').notNull(),
  storagePath: text('storage_path').notNull(),
  fileDataBase64: text('file_data_base64').notNull(),
  uploadedBy: text('uploaded_by').notNull(),
  uploadedRole: text('uploaded_role').notNull(),
  createdAtText: text('created_at_text').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  targetRole: text('target_role').notNull(),
  referralRefCode: text('referral_ref_code').notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  createdAtText: text('created_at_text').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// 11. Ambulance Transfers (النقل الإسعافي للإحالات المقبولة)
export const ambulanceTransfers = pgTable('ambulance_transfers', {
  id: serial('id').primaryKey(),
  referralId: integer('referral_id')
    .references(() => referrals.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  referralRefCode: text('referral_ref_code').notNull().unique(),
  transferStatus: text('transfer_status').notNull().default('pending'), // 'pending' | 'transferred' | 'not_transferred'
  nonTransferReason: text('non_transfer_reason'),
  ambulanceTeam: text('ambulance_team'),
  driverOrParamedic: text('driver_or_paramedic'),
  dispatchNotes: text('dispatch_notes'),
  dispatchedBy: text('dispatched_by').notNull(),
  dispatchedAtText: text('dispatched_at_text').notNull(), // legacy alias retained for existing databases; equals decision time
  decisionRecordedAtText: text('decision_recorded_at_text').notNull(),
  departedAtText: text('departed_at_text'),
  updatedBy: text('updated_by').notNull(),
  updatedAtText: text('updated_at_text').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// Drizzle Relations
export const referralsRelations = relations(referrals, ({ one, many }) => ({
  billing: one(referralBilling, {
    fields: [referrals.id],
    references: [referralBilling.referralId],
  }),
  ambulanceTransfer: one(ambulanceTransfers, {
    fields: [referrals.id],
    references: [ambulanceTransfers.referralId],
  }),
  responses: many(medicalResponses),
  events: many(referralEvents),
  bedRequests: many(bedRequests),
  messages: many(referralMessages),
  attachments: many(referralAttachments),
}));

export const ambulanceTransfersRelations = relations(ambulanceTransfers, ({ one }) => ({
  referral: one(referrals, {
    fields: [ambulanceTransfers.referralId],
    references: [referrals.id],
  }),
}));

export const referralBillingRelations = relations(referralBilling, ({ one }) => ({
  referral: one(referrals, {
    fields: [referralBilling.referralId],
    references: [referrals.id],
  }),
}));

export const medicalResponsesRelations = relations(medicalResponses, ({ one }) => ({
  referral: one(referrals, {
    fields: [medicalResponses.referralId],
    references: [referrals.id],
  }),
}));

export const referralEventsRelations = relations(referralEvents, ({ one }) => ({
  referral: one(referrals, {
    fields: [referralEvents.referralId],
    references: [referrals.id],
  }),
}));

export const referralMessagesRelations = relations(referralMessages, ({ one }) => ({
  referral: one(referrals, {
    fields: [referralMessages.referralId],
    references: [referrals.id],
  }),
}));

export const referralAttachmentsRelations = relations(referralAttachments, ({ one }) => ({
  referral: one(referrals, {
    fields: [referralAttachments.referralId],
    references: [referrals.id],
  }),
}));
