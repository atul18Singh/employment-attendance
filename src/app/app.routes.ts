import {inject} from '@angular/core';
import {CanActivateFn, Router, Routes} from '@angular/router';
import {AuthStore} from './services/auth-store';

const hrOrAdminGuard: CanActivateFn = () => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  if (auth.isHrOrAdmin()) return true;
  return router.parseUrl('/dashboard');
};

const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  if (auth.isAdmin()) return true;
  return router.parseUrl('/dashboard');
};

export const routes: Routes = [
  {path: '', pathMatch: 'full', redirectTo: 'dashboard'},
  {
    path: 'dashboard',
    title: 'Dashboard · Meridian Attendance',
    loadComponent: () => import('./pages/dashboard-page').then((m) => m.DashboardPage),
  },
  {
    path: 'attendance',
    title: 'Attendance Logs · Meridian Attendance',
    loadComponent: () => import('./pages/attendance-page').then((m) => m.AttendancePage),
  },
  {
    path: 'employees',
    title: 'Employees · Meridian Attendance',
    canActivate: [hrOrAdminGuard],
    loadComponent: () => import('./pages/employees-page').then((m) => m.EmployeesPage),
  },
  {
    path: 'leaves',
    title: 'Leave Management · Meridian Attendance',
    loadComponent: () => import('./pages/leaves-page').then((m) => m.LeavesPage),
  },
  {
    path: 'reports',
    title: 'Reports & Export · Meridian Attendance',
    canActivate: [hrOrAdminGuard],
    loadComponent: () => import('./pages/reports-page').then((m) => m.ReportsPage),
  },
  {
    path: 'settings',
    title: 'Organization Settings · Meridian Attendance',
    canActivate: [adminGuard],
    loadComponent: () => import('./pages/settings-page').then((m) => m.SettingsPage),
  },
  {path: '**', redirectTo: 'dashboard'},
];
