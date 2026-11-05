import { Routes } from '@angular/router';
// data: { bare: true } — страница без каркаса (вход, публичный лендинг, сертификат по ссылке): без меню и проверки входа.
import { authGuard, ownerGuard } from './core/auth';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'home' },
  { path: 'login', data: { bare: true }, loadComponent: () => import('./features/login.page').then((m) => m.LoginPage) },
  { path: 'home', canActivate: [authGuard], loadComponent: () => import('./features/home.page').then((m) => m.HomePage) },
  { path: 'settings', canActivate: [authGuard], loadComponent: () => import('./features/settings.page').then((m) => m.SettingsPage) },
  { path: 'team', canActivate: [authGuard, ownerGuard], loadComponent: () => import('./features/team.page').then((m) => m.TeamPage) },
  { path: 'audit', canActivate: [authGuard, ownerGuard], loadComponent: () => import('./features/audit.page').then((m) => m.AuditPage) },
  { path: 'kit', canActivate: [authGuard, ownerGuard], loadComponent: () => import('./features/kit.page').then((m) => m.KitPage) },
  { path: '**', canActivate: [authGuard], loadComponent: () => import('./features/not-found.page').then((m) => m.NotFoundPage) },
];
