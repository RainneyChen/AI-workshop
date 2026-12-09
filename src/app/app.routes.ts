import { Routes } from '@angular/router';
import { MainLayoutComponent } from './presentation/layouts/main-layout/main-layout.component';

export const routes: Routes = [
  {
    path: '',
    component: MainLayoutComponent,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'roster' },
      {
        path: 'roster',
        loadComponent: () =>
          import('./presentation/pages/roster-calendar/roster-calendar-page.component').then(
            (m) => m.RosterCalendarPageComponent,
          ),
      },
      {
        path: 'swap/new',
        loadComponent: () =>
          import('./presentation/pages/swap-request/swap-request-page.component').then(
            (m) => m.SwapRequestPageComponent,
          ),
      },
      {
        path: 'swaps',
        loadComponent: () =>
          import('./presentation/pages/swap-list/swap-list-page.component').then((m) => m.SwapListPageComponent),
      },
      {
        path: 'statistics',
        loadComponent: () =>
          import('./presentation/pages/statistics/statistics-page.component').then((m) => m.StatisticsPageComponent),
      },
      {
        path: 'consistency',
        loadComponent: () =>
          import('./presentation/pages/consistency/consistency-page.component').then((m) => m.ConsistencyPageComponent),
      },
      {
        path: 'audit',
        loadComponent: () =>
          import('./presentation/pages/audit/audit-page.component').then((m) => m.AuditPageComponent),
      },
    ],
  },
];
