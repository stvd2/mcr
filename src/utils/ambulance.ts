import type { ReferralCase } from '../types/rbac';

export function isReferralAcceptedForAmbulance(
  ref: Pick<ReferralCase, 'direction' | 'status' | 'medicalResponse'>
): boolean {
  if (
    ref.status === 'closed' ||
    ref.status === 'closed_internal' ||
    ref.status === 'declined_medical' ||
    ref.status === 'no_bed_return_coordinator' ||
    ref.status === 'returned_to_coordinator_inbound'
  ) {
    return false;
  }

  if (ref.direction === 'inbound') {
    return (
      ref.medicalResponse?.decision === 'accepted' ||
      ref.medicalResponse?.decision === 'accepted_with_notes' ||
      ref.status === 'awaiting_bed_reservation' ||
      ref.status === 'bed_reserved_for_physician' ||
      ref.status === 'awaiting_bed_confirmation' ||
      ref.status === 'awaiting_patient_arrival' ||
      ref.status === 'transferred'
    );
  }

  return ref.status === 'pending_receiving_hospital' || ref.status === 'transferred';
}
