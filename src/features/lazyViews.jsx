import { Suspense, lazy } from 'react';
import { ModuleLoading } from '../app/StatusIndicators';

// Only fetch a large legacy presentation when its tab is opened.
// Thin bridges (Ponto, Escala, RH/PDI/Folha) stay synchronous because
// their dedicated workspaces already use lazy imports in the parent.
function createLazyView(load, label) {
  const View = lazy(load);
  function renderView(props) {
    return <Suspense fallback={<ModuleLoading label={label} />}><View {...props} /></Suspense>;
  }
  return renderView;
}

export const renderDashboard = createLazyView(() => import('./dashboardViews.jsx').then(module => ({ default: module.renderDashboard })), 'a visão geral');
export const renderServices = createLazyView(() => import('./servicesViews.jsx').then(module => ({ default: module.renderServices })), 'a central de serviços');
export const renderProductivity = createLazyView(() => import('./productivityViews.jsx').then(module => ({ default: module.renderProductivity })), 'a produtividade');
export const renderAnnouncements = createLazyView(() => import('./communicationViews.jsx').then(module => ({ default: module.renderAnnouncements })), 'os avisos');
export const renderPolls = createLazyView(() => import('./communicationViews.jsx').then(module => ({ default: module.renderPolls })), 'as enquetes');
export const renderDocuments = createLazyView(() => import('./communicationViews.jsx').then(module => ({ default: module.renderDocuments })), 'os documentos');
export const renderSectors = createLazyView(() => import('./communicationViews.jsx').then(module => ({ default: module.renderSectors })), 'os canais');
export const renderCareers = createLazyView(() => import('./careersViews.jsx').then(module => ({ default: module.renderCareers })), 'o banco de talentos');
export const renderTeamManagement = createLazyView(() => import('./teamAdminViews.jsx').then(module => ({ default: module.renderTeamManagement })), 'a gestão de equipe');
