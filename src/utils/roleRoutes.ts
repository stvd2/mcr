import type { WorkspaceRoute } from '../components/Layout';
import { PermissionId } from '../types/rbac';

export const ROLE_ROUTE_PATHS: Record<WorkspaceRoute, string> = {
  director_dashboard: '/medical-director',
  coordinator_hub: '/coordinator',
  physician_desk: '/doctor',
  bed_management: '/beds',
  ambulance_transport: '/ambulance',
  drg_coding: '/drg',
  insurance_coding: '/insurance',
  system_admin: '/system-admin',
};

const ROUTE_ALIASES: Record<string, WorkspaceRoute> = {
  '/medical-director': 'director_dashboard',
  '/medical-director.html': 'director_dashboard',
  '/director': 'director_dashboard',
  '/director.html': 'director_dashboard',
  '/coordinator': 'coordinator_hub',
  '/coordinator.html': 'coordinator_hub',
  '/physician': 'physician_desk',
  '/physician.html': 'physician_desk',
  '/doctor': 'physician_desk',
  '/doctor.html': 'physician_desk',
  '/beds': 'bed_management',
  '/beds.html': 'bed_management',
  '/bed-manager': 'bed_management',
  '/bed-manager.html': 'bed_management',
  '/drg': 'drg_coding',
  '/drg.html': 'drg_coding',
  '/drg-coding': 'drg_coding',
  '/drg-coding.html': 'drg_coding',
  '/insurance': 'insurance_coding',
  '/insurance.html': 'insurance_coding',
  '/manager': 'director_dashboard',
  '/manager.html': 'director_dashboard',
  '/ambulance': 'ambulance_transport',
  '/ambulance.html': 'ambulance_transport',
  '/system-admin': 'system_admin',
  '/system-admin.html': 'system_admin',
  '/admin': 'system_admin',
  '/admin.html': 'system_admin',
};

export function routeFromPath(pathname: string): WorkspaceRoute | null {
  return ROUTE_ALIASES[pathname.replace(/\/$/, '')] ?? null;
}

export function pathForRoute(route: WorkspaceRoute): string {
  return ROLE_ROUTE_PATHS[route];
}

export function routeIsAllowed(route: WorkspaceRoute, hasPermission: (permission: PermissionId) => boolean): boolean {
  switch (route) {
    case 'director_dashboard':
      return hasPermission('view_executive_dashboard');
    case 'coordinator_hub':
      return (
        hasPermission('classify_referrals') ||
        hasPermission('pull_his_data') ||
        hasPermission('issue_ministerial_number') ||
        hasPermission('close_referral')
      );
    case 'physician_desk':
      return (
        hasPermission('create_outbound_referral') ||
        hasPermission('manage_service_purchase') ||
        hasPermission('respond_inbound_medical')
      );
    case 'bed_management':
      return hasPermission('check_and_assign_bed') || hasPermission('route_to_insurance');
    case 'ambulance_transport':
      return (
        hasPermission('view_ambulance_transport') ||
        hasPermission('view_outbound_referrals') ||
        hasPermission('view_inbound_referrals') ||
        hasPermission('close_referral')
      );
    case 'drg_coding':
    case 'insurance_coding':
      return hasPermission('edit_insurance_coding');
    case 'system_admin':
      return hasPermission('manage_system_admin');
    default:
      return false;
  }
}
