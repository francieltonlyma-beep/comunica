import { lazy } from 'react';

// Large presentation components load only when mounted by the workspace.
export const DashboardView = lazy(() => import('./dashboardViews.jsx').then(module => ({ default: module.DashboardView })));
export const ServicesView = lazy(() => import('./servicesViews.jsx').then(module => ({ default: module.ServicesView })));
export const ProductivityView = lazy(() => import('./productivityViews.jsx').then(module => ({ default: module.ProductivityView })));
export const AnnouncementsView = lazy(() => import('./communicationViews.jsx').then(module => ({ default: module.AnnouncementsView })));
export const PollsView = lazy(() => import('./communicationViews.jsx').then(module => ({ default: module.PollsView })));
export const DocumentsView = lazy(() => import('./communicationViews.jsx').then(module => ({ default: module.DocumentsView })));
export const SectorsView = lazy(() => import('./communicationViews.jsx').then(module => ({ default: module.SectorsView })));
export const CareersView = lazy(() => import('./careersViews.jsx').then(module => ({ default: module.CareersView })));
export const TeamManagementView = lazy(() => import('./teamAdminViews.jsx').then(module => ({ default: module.TeamManagementView })));
