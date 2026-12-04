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
import {
  pathForRoute,
  routeFromPath,
  routeIsAllowed,
} from './utils/roleRoutes';

const WorkspaceRouter: React.FC = () => {
  const { authStatus, activeRole, hasPermission } = useApp();
  const [requestedRoute, setRequestedRoute] = useState<WorkspaceRoute | null>(() =>
    routeFromPath(window.location.pathname)
  );
  const defaultRoute = activeRole.defaultRoute as WorkspaceRoute;
  const currentRoute = requestedRoute ?? defaultRoute;

  useEffect(() => {
    const onPopState = () => setRequestedRoute(routeFromPath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (authStatus !== 'approved') return;
    if (!requestedRoute) {
      window.history.replaceState({}, '', pathForRoute(defaultRoute));
      setRequestedRoute(defaultRoute);
    }
  }, [authStatus, defaultRoute, requestedRoute]);

  if (authStatus !== 'approved') {
    return <AuthScreen />;
  }

  const navigateTo = (route: WorkspaceRoute) => {
    const nextPath = pathForRoute(route);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRequestedRoute(route);
  };

  const allowed = routeIsAllowed(currentRoute, hasPermission);
  if (!allowed) {
    return (
      <UnauthorizedPage
        requestedRoute={currentRoute}
        onBack={() => navigateTo(defaultRoute)}
      />
    );
  }

  const renderRoute = () => {
    switch (currentRoute) {
      case 'director_dashboard':
        return <MedicalDirectorDashboard />;
      case 'coordinator_hub':
        return <CoordinatorWorkspace />;
      case 'physician_desk':
        return <PhysicianWorkspace />;
      case 'bed_management':
        return <BedManagementWorkspace />;
      case 'ambulance_transport':
        return <AmbulanceWorkspace />;
      case 'drg_coding':
      case 'insurance_coding':
        return <InsuranceWorkspace />;
      case 'system_admin':
        return <SysAdminWorkspace />;
      default:
        return <UnauthorizedPage requestedRoute={currentRoute} onBack={() => navigateTo(defaultRoute)} />;
    }
  };

  return (
    <Layout currentRoute={currentRoute} onNavigate={navigateTo}>
      {renderRoute()}
    </Layout>
  );
};

const UnauthorizedPage: React.FC<{
  requestedRoute: WorkspaceRoute;
  onBack: () => void;
}> = ({ requestedRoute, onBack }) => (
  <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6" dir="rtl">
    <section className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4 shadow-sm">
      <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto" />
      <h1 className="text-lg font-semibold text-slate-900">لا تملك صلاحية فتح هذه الصفحة</h1>
      <p className="text-sm text-slate-600">
        الرابط المطلوب ({requestedRoute}) مخصص لدور وظيفي آخر. ستبقى صفحات التأمين ومدير النظام
        محمية بنفس الصلاحيات الحالية.
      </p>
      <button
        type="button"
        onClick={onBack}
        className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md"
      >
        العودة إلى صفحتي
      </button>
    </section>
  </main>
);

export default function App() {
  return (
    <AppProvider>
      <WorkspaceRouter />
    </AppProvider>
  );
}
