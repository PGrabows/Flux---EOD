import {
  createRouter,
  createWebHashHistory,
  createWebHistory,
  type RouterHistory,
  type RouteRecordRaw,
} from 'vue-router'

import { isDemoMode } from '@/config/demo'

import AppLayout from '@/layouts/AppLayout.vue'
import ErpPortalLayout from '@/layouts/ErpPortalLayout.vue'

import { installRouteAccessGuard } from './access'
import type { AppRouteName } from './types'

const PlaceholderView = () => import('@/views/PlaceholderView.vue')

function placeholderRoute(
  path: string,
  name: AppRouteName,
  title: string,
  meta: RouteRecordRaw['meta'] = {},
): RouteRecordRaw {
  return { path, name, component: PlaceholderView, meta: { title, ...meta } }
}

export const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login' satisfies AppRouteName,
    component: () => import('@/views/LoginView.vue'),
    meta: { title: 'Logowanie' },
  },
  {
    // Portal ERP – własny układ (nagłówek z zakładkami, bez sidebara EOD).
    path: '/erp-portal',
    component: ErpPortalLayout,
    meta: { requiresAuth: true },
    children: [
      // `erp-portal` – nazwa używana przez link w sidebarze EOD; prowadzi na pulpit portalu.
      { path: '', name: 'erp-portal' satisfies AppRouteName, redirect: { name: 'erp-dashboard' } },
      placeholderRoute('dashboard', 'erp-dashboard', 'Pulpit', {
        permission: 'erp:dashboard:view',
      }),
      // TODO(RBAC): brak jednoznacznego uprawnienia dla wniosków w RBAC Matrix.
      placeholderRoute('requests', 'erp-requests', 'Wnioski'),
      placeholderRoute('absences', 'erp-absences', 'Nieobecności', {
        permission: 'erp:leave:view',
      }),
      placeholderRoute('work-time', 'erp-work-time', 'Czas pracy', {
        permission: 'erp:work-hours:view',
      }),
      // TODO(RBAC): brak uprawnień dla wynagrodzeń, danych własnych i pomocy w RBAC Matrix.
      placeholderRoute('payroll', 'erp-payroll', 'Wynagrodzenia'),
      placeholderRoute('profile', 'erp-profile', 'Moje dane'),
      placeholderRoute('settings', 'erp-settings', 'Ustawienia', {
        permission: 'erp:settings:manage',
      }),
      placeholderRoute('help', 'erp-help', 'Pomoc i dokumentacja'),
    ],
  },
  {
    path: '/',
    component: AppLayout,
    // Tylko znacznik – bez guarda (patrz `RouteMeta.requiresAuth` w ./types).
    meta: { requiresAuth: true },
    children: [
      { path: '', redirect: { name: 'dashboard' satisfies AppRouteName } },
      placeholderRoute('dashboard', 'dashboard', 'Pulpit'),
      {
        path: 'documents',
        name: 'documents' satisfies AppRouteName,
        component: () => import('@/views/DocumentsView.vue'),
        meta: { title: 'Dokumenty', permission: 'documents:view' },
      },
      {
        // Przed `documents/:id`; brak uprawnienia → „Nie znaleziono” (guard UX, serwer i tak
        // sprawdza uprawnienia przy rejestracji).
        path: 'documents/new',
        name: 'document-new' satisfies AppRouteName,
        component: () => import('@/views/DocumentCreateView.vue'),
        meta: { title: 'Nowy dokument', permission: 'documents:upload' },
      },
      {
        // Podstrona `/documents/…` – w sidebarze nadal podświetla się „Dokumenty”.
        // Dostęp do konkretnego dokumentu i tak sprawdza serwer (404/403 → „Nie znaleziono”).
        path: 'documents/:id',
        name: 'document-details' satisfies AppRouteName,
        component: () => import('@/views/DocumentDetailsView.vue'),
        props: true,
        meta: { title: 'Szczegóły dokumentu', permission: 'documents:view' },
      },
      // TODO(RBAC): brak uprawnienia dla budżetów w RBAC Matrix i `@/config/permissions` –
      // po dopisaniu (np. `budgets:view`) dodać `meta.permission` do obu tras budżetów.
      {
        path: 'budgets',
        name: 'budgets' satisfies AppRouteName,
        component: () => import('@/views/BudgetsView.vue'),
        meta: { title: 'Budżety', feature: 'budgets' },
      },
      {
        // Podstrona `/budgets/…` – w sidebarze nadal podświetla się „Budżety”.
        path: 'budgets/:code',
        name: 'budget-details' satisfies AppRouteName,
        component: () => import('@/views/BudgetDetailsView.vue'),
        props: true,
        meta: { title: 'Szczegóły budżetu', feature: 'budgets' },
      },
      {
        path: 'my-center',
        name: 'my-center' satisfies AppRouteName,
        component: () => import('@/views/MyCenterView.vue'),
        meta: { title: 'Moje centrum' },
      },
      // TODO(RBAC): brak uprawnienia do podglądu definicji procesów w RBAC Matrix
      // i `@/config/permissions` – po dopisaniu (np. `processes:view`) dodać `meta.permission`.
      {
        path: 'processes',
        name: 'processes' satisfies AppRouteName,
        component: () => import('@/views/ProcessesView.vue'),
        meta: { title: 'Procesy' },
      },
      placeholderRoute('settings', 'settings', 'Ustawienia'),
      {
        path: ':pathMatch(.*)*',
        name: 'not-found' satisfies AppRouteName,
        component: () => import('@/views/NotFoundView.vue'),
        meta: { title: 'Nie znaleziono strony' },
      },
    ],
  },
]

/**
 * Build demo trafia jako pliki statyczne na serwer bez reguły „wszystko na index.html”,
 * więc używa adresów z `#` (odświeżenie `/app/#/documents` nie da 404).
 */
export function createAppHistory(): RouterHistory {
  return isDemoMode() ? createWebHashHistory() : createWebHistory(import.meta.env.BASE_URL)
}

export const router = createRouter({
  history: createAppHistory(),
  routes,
})

installRouteAccessGuard(router)
