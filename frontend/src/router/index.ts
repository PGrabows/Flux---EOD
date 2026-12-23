import {
  createRouter,
  createWebHashHistory,
  createWebHistory,
  type RouteComponent,
  type RouterHistory,
  type RouterScrollBehavior,
  type RouteRecordRaw,
} from 'vue-router'

import { isDemoMode } from '@/config/demo'
import { installAuthGuard } from '@/features/auth'
import { ERP_REQUEST_FORM_TYPES } from '@/features/erp-portal/request-form-types'

import AppLayout from '@/layouts/AppLayout.vue'

import { installRouteAccessGuard } from './access'
import type { AppRouteName } from './types'

const PlaceholderView = () => import('@/views/PlaceholderView.vue')
const NotFoundView = () => import('@/views/NotFoundView.vue')

// Widoki zakładek Portalu ERP (leniwie – każdy w osobnym chunku).
const ErpDashboardView = () => import('@/views/ErpDashboardView.vue')
const ErpRequestsView = () => import('@/views/ErpRequestsView.vue')
const ErpRequestNewView = () => import('@/views/ErpRequestNewView.vue')
const ErpRequestFormView = () => import('@/views/ErpRequestFormView.vue')
const ErpAbsencesView = () => import('@/views/ErpAbsencesView.vue')
const ErpWorkTimeView = () => import('@/views/ErpWorkTimeView.vue')
const ErpPayrollView = () => import('@/views/ErpPayrollView.vue')
const ErpProfileView = () => import('@/views/ErpProfileView.vue')

function placeholderRoute(
  path: string,
  name: AppRouteName,
  title: string,
  meta: RouteRecordRaw['meta'] = {},
): RouteRecordRaw {
  return { path, name, component: PlaceholderView, meta: { title, ...meta } }
}

/**
 * Trasa zakładki Portalu ERP – podświetla zakładkę o własnej nazwie. Widok ładowany leniwie
 * (osobny chunk na zakładkę).
 */
function erpTabRoute(
  path: string,
  name: AppRouteName,
  title: string,
  component: RouteComponent,
  meta: RouteRecordRaw['meta'] = {},
): RouteRecordRaw {
  return { path, name, component, meta: { title, erpTab: name, ...meta } }
}

export const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login' satisfies AppRouteName,
    component: () => import('@/views/LoginView.vue'),
    meta: { title: 'Logowanie' },
  },
  {
    // Portal ERP – własny układ (nagłówek z zakładkami, bez sidebara EOD), ładowany leniwie.
    path: '/erp-portal',
    component: () => import('@/layouts/ErpPortalLayout.vue'),
    meta: { requiresAuth: true, notFoundRoute: 'erp-not-found' },
    children: [
      // Wejście do portalu (nazwa `erp-portal` – link w sidebarze EOD i logo portalu). Guard
      // przekierowuje na pierwszą dostępną zakładkę (`meta.landing`), a bez żadnej → not-found.
      placeholderRoute('', 'erp-portal', 'Portal ERP', { landing: true }),
      // Zakładki w kolejności z Figmy (`meta.erpTab` – podświetlenie i wybór wejścia).
      erpTabRoute('dashboard', 'erp-dashboard', 'Pulpit', ErpDashboardView, {
        permission: 'erp:dashboard:view',
      }),
      // TODO(RBAC): brak jednoznacznego uprawnienia dla wniosków w RBAC Matrix.
      erpTabRoute('requests', 'erp-requests', 'Wnioski', ErpRequestsView),
      // Nowy wniosek – katalog rodzajów wniosków; podświetla zakładkę „Wnioski”.
      {
        path: 'requests/new',
        name: 'erp-request-new' satisfies AppRouteName,
        component: ErpRequestNewView,
        meta: { title: 'Nowy wniosek', erpTab: 'erp-requests' },
      },
      // Formularz wniosku danego rodzaju (`erpRequestFormRoute`). Wzorzec ścieżki dopuszcza
      // tylko znane rodzaje (z rozróżnieniem wielkości liter) – nieznany `:type` trafia do
      // „Nie znaleziono” portalu.
      {
        path: `requests/new/:type(${ERP_REQUEST_FORM_TYPES.join('|')})`,
        name: 'erp-request-form' satisfies AppRouteName,
        component: ErpRequestFormView,
        sensitive: true,
        meta: { title: 'Nowy wniosek', erpTab: 'erp-requests' },
      },
      erpTabRoute('absences', 'erp-absences', 'Nieobecności', ErpAbsencesView, {
        permission: 'erp:leave:view',
      }),
      erpTabRoute('work-time', 'erp-work-time', 'Czas pracy', ErpWorkTimeView, {
        permission: 'erp:work-hours:view',
      }),
      // TODO(RBAC): brak uprawnień dla wynagrodzeń, danych własnych i pomocy w RBAC Matrix.
      erpTabRoute('payroll', 'erp-payroll', 'Wynagrodzenia', ErpPayrollView),
      erpTabRoute('profile', 'erp-profile', 'Moje dane', ErpProfileView),
      // Ustawienia i Pomoc (menu użytkownika) – bez zakładki (stan „None”).
      placeholderRoute('settings', 'erp-settings', 'Ustawienia', {
        permission: 'erp:settings:manage',
      }),
      placeholderRoute('help', 'erp-help', 'Pomoc i dokumentacja'),
      {
        path: ':pathMatch(.*)*',
        name: 'erp-not-found' satisfies AppRouteName,
        component: NotFoundView,
        meta: { title: 'Nie znaleziono strony' },
      },
    ],
  },
  {
    path: '/',
    component: AppLayout,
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
      {
        // Prawo do edycji konkretnego dokumentu (zakres, status) sprawdza widok i serwer.
        path: 'documents/:id/edit',
        name: 'document-edit' satisfies AppRouteName,
        component: () => import('@/views/DocumentEditView.vue'),
        props: true,
        meta: { title: 'Edycja dokumentu', permission: 'documents:edit' },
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
      placeholderRoute('processes', 'processes', 'Procesy'),
      placeholderRoute('settings', 'settings', 'Ustawienia'),
      {
        path: ':pathMatch(.*)*',
        name: 'not-found' satisfies AppRouteName,
        component: NotFoundView,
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

/**
 * Przewijanie przy nawigacji: powrót/dalej – zapamiętana pozycja; adres z `#kotwicą` (np.
 * „Szczegóły →” do `#ewidencja`) – element kotwicy; pozostałe – początek strony.
 */
export const scrollBehavior: RouterScrollBehavior = (to, _from, savedPosition) => {
  if (savedPosition) return savedPosition
  if (to.hash) return { el: to.hash, top: 24, behavior: 'smooth' }
  return { top: 0 }
}

export const router = createRouter({
  history: createAppHistory(),
  routes,
  scrollBehavior,
})

// Kolejność ma znaczenie: najpierw sesja (`GET /api/auth/me`), potem uprawnienia z sesji.
installAuthGuard(router)
installRouteAccessGuard(router)
