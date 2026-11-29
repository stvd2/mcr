import React, { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthScreen } from './components/auth/AuthScreen';
import { Layout, WorkspaceRoute } from './components/Layout';
import { MedicalDirectorDashboard } from './components/dashboards/MedicalDirectorDashboard';
import { CoordinatorWorkspace } from './components/workspaces/CoordinatorWorkspace';
import { PhysicianWorkspace } from './components/workspaces/PhysicianWorkspace';
import { BedManagementWorkspace } from './components/workspaces/BedManagementWorkspace';
import { AmbulanceWorkspace } from './components/workspaces/AmbulanceWorkspace';
import { InsuranceWorkspace } from './components/workspaces/InsuranceWorkspace';
import { SysAdminWorkspace } from './components/workspaces/SysAdminWorkspace';

const WorkspaceRouter: React.FC = () => {
  const { authStatus, activeRole, hasPermission } = useApp();
  const [currentRoute, setCurrentRoute] = useState<WorkspaceRoute>(
    () => activeRole.defaultRoute as WorkspaceRoute
  );

  useEffect(() => {
    if (authStatus === 'approved') {
      setCurrentRoute(activeRole.defaultRoute as WorkspaceRoute);
    }
  }, [authStatus, activeRole.defaultRoute]);

  if (authStatus !== 'approved') {
    return <AuthScreen />;
  }

  const renderRoute = () => {
    switch (currentRoute) {
      case 'director_dashboard':
        return hasPermission('view_executive_dashboard') ? (
          <MedicalDirectorDashboard />
        ) : (
          <UnauthorizedNotice />
        );
      case 'coordinator_hub':
        return hasPermission('classify_referrals') ||
          hasPermission('pull_his_data') ||
          hasPermission('issue_ministerial_number') ||
          hasPermission('close_referral') ? (
          <CoordinatorWorkspace />
        ) : (
          <UnauthorizedNotice />
        );
      case 'physician_desk':
        return hasPermission('create_outbound_referral') ||
          hasPermission('manage_service_purchase') ||
          hasPermission('respond_inbound_medical') ? (
          <PhysicianWorkspace />
        ) : (
          <UnauthorizedNotice />
        );
      case 'bed_management':
        return hasPermission('check_and_assign_bed') ||
          hasPermission('route_to_insurance') ? (
          <BedManagementWorkspace />
        ) : (
          <UnauthorizedNotice />
        );
      case 'ambulance_transport':
        return hasPermission('view_ambulance_transport') ||
          hasPermission('view_outbound_referrals') ||
          hasPermission('view_inbound_referrals') ||
          hasPermission('close_referral') ? (
          <AmbulanceWorkspace />
        ) : (
          <UnauthorizedNotice />
        );
      case 'insurance_coding':
        return hasPermission('edit_insurance_coding') ? (
          <InsuranceWorkspace />
        ) : (
          <UnauthorizedNotice />
        );
      case 'system_admin':
        return hasPermission('manage_system_admin') ? (
          <SysAdminWorkspace />
        ) : (
          <UnauthorizedNotice />
        );
      default:
        return <UnauthorizedNotice />;
    }
  };

  return (
    <Layout currentRoute={currentRoute} onNavigate={setCurrentRoute}>
      {renderRoute()}
    </Layout>
  );
};

const UnauthorizedNotice: React.FC = () => (
  <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-2">
    <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
    <h2 className="text-base font-semibold text-slate-900">
      لا توجد صلاحية مفعّلة لعرض هذه الواجهة
    </h2>
    <p className="text-sm text-slate-500">
      يمكن لمدير النظام تعديل صلاحيات هذا الدور من مصفوفة الصلاحيات.
    </p>
  </div>
);

export default function App() {
  return (
    <AppProvider>
      <WorkspaceRouter />
    </AppProvider>
  );
}
