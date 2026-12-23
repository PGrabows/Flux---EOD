import { describe, expect, it, vi } from 'vitest'
import {
  createMemoryHistory,
  createRouter,
  type RouteLocationNormalized,
  type RouteMeta,
} from 'vue-router'

import { navFeatureFlags } from '@/config/features'
import { ERP_REQUEST_FORM_TYPES, erpRequestFormRoute } from '@/features/erp-portal'

import AppLayout from '@/layouts/AppLayout.vue'
import ErpPortalLayout from '@/layouts/ErpPortalLayout.vue'
import { routes, scrollBehavior } from '@/router'
import {
  canAccessRoute,
  canAccessTarget,
  installRouteAccessGuard,
  type RouteAccessContext,
} from '@/router/access'
import { createTestRouter } from '@/test/router'

describe('router', () => {
  it('przekierowuje / na pulpit', async () => {
    const router = await createTestRouter('/')
    expect(router.currentRoute.value.name).toBe('dashboard')
    expect(router.currentRoute.value.path).toBe('/dashboard')
  })

  it('renderuje /login poza AppLayout', async () => {
    const router = await createTestRouter('/login')
    const { matched, name } = router.currentRoute.value
    expect(name).toBe('login')
    expect(matched.some((record) => record.components?.default === AppLayout)).toBe(false)
  })

  it('trasy aplikacji są w AppLayout i mają polskie tytuły', async () => {
    const router = await createTestRouter()
    const expected = {
      '/dashboard': 'Pulpit',
      '/documents': 'Dokumenty',
      '/documents/new': 'Nowy dokument',
      '/documents/doc-00183': 'Szczegóły dokumentu',
      '/documents/doc-00183/edit': 'Edycja dokumentu',
      '/budgets': 'Budżety',
      '/budgets/FIN-2026-01': 'Szczegóły budżetu',
      '/my-center': 'Moje centrum',
      '/processes': 'Procesy',
      '/settings': 'Ustawienia',
    }
    for (const [path, title] of Object.entries(expected)) {
      const resolved = router.resolve(path)
      expect(resolved.name).not.toBe('not-found')
      expect(resolved.meta.title).toBe(title)
      expect(resolved.matched[0]?.components?.default).toBe(AppLayout)
    }
  })

  it('rejestruje szczegóły dokumentu z parametrem id', async () => {
    const router = await createTestRouter('/documents/doc-00183?tab=history')
    expect(router.currentRoute.value.name).toBe('document-details')
    expect(router.currentRoute.value.params.id).toBe('doc-00183')
    expect(router.currentRoute.value.query.tab).toBe('history')
  })

  it('nieznany adres trafia do not-found', async () => {
    const router = await createTestRouter('/nie-ma-takiej-strony')
    expect(router.currentRoute.value.name).toBe('not-found')
  })

  it('przy włączonej fladze budgets rejestruje listę i szczegóły budżetu', async () => {
    expect(navFeatureFlags.budgets).toBe(true)
    const router = await createTestRouter('/budgets')
    expect(router.currentRoute.value.name).toBe('budgets')

    await router.push('/budgets/FIN-2026-01')
    expect(router.currentRoute.value.name).toBe('budget-details')
    expect(router.currentRoute.value.params.code).toBe('FIN-2026-01')
  })

  it('dzieci AppLayout mają meta.requiresAuth, a /login nie', async () => {
    const router = await createTestRouter()
    const layout = routes.find((record) => record.component === AppLayout)
    const childPaths = (layout?.children ?? [])
      .filter((child) => child.name && child.name !== 'not-found')
      .map((child) => `/${child.path}`)

    expect(childPaths.length).toBeGreaterThan(0)
    for (const path of [...childPaths, '/nie-ma-takiej-strony']) {
      const resolved = router.resolve(path)
      expect(resolved.matched[0]?.components?.default, path).toBe(AppLayout)
      expect(resolved.meta.requiresAuth, path).toBe(true)
    }
    expect(router.resolve('/login').meta.requiresAuth).toBeUndefined()
  })
})

describe('trasy Portalu ERP', () => {
  const noPermissions = (): RouteAccessContext => ({ flags: { budgets: true }, permissions: [] })

  it('/erp-portal (nazwa erp-portal z sidebara EOD) prowadzi na pierwszą dostępną zakładkę', async () => {
    const router = await createTestRouter('/erp-portal')
    expect(router.currentRoute.value.name).toBe('erp-dashboard')
    expect(router.currentRoute.value.path).toBe('/erp-portal/dashboard')

    await router.push('/documents')
    await router.push({ name: 'erp-portal' })
    expect(router.currentRoute.value.name).toBe('erp-dashboard')
  })

  it('bez erp:dashboard:view wejście do portalu prowadzi na pierwszą dostępną zakładkę', async () => {
    const router = await createTestRouter('/erp-portal?x=1', noPermissions)
    expect(router.currentRoute.value.name).toBe('erp-requests')
    expect(router.currentRoute.value.fullPath).toBe('/erp-portal/requests?x=1')
  })

  it('trasy portalu są w leniwym ErpPortalLayout, z tytułami i requiresAuth', async () => {
    const router = await createTestRouter()
    const expected = {
      '/erp-portal/dashboard': ['erp-dashboard', 'Pulpit'],
      '/erp-portal/requests': ['erp-requests', 'Wnioski'],
      '/erp-portal/absences': ['erp-absences', 'Nieobecności'],
      '/erp-portal/work-time': ['erp-work-time', 'Czas pracy'],
      '/erp-portal/payroll': ['erp-payroll', 'Wynagrodzenia'],
      '/erp-portal/profile': ['erp-profile', 'Moje dane'],
      '/erp-portal/settings': ['erp-settings', 'Ustawienia'],
      '/erp-portal/help': ['erp-help', 'Pomoc i dokumentacja'],
    }
    for (const [path, [name, title]] of Object.entries(expected)) {
      // Po nawigacji leniwy komponent layoutu jest już rozwiązany w rekordzie trasy.
      await router.push(path)
      const route = router.currentRoute.value
      expect(route.name, path).toBe(name)
      expect(route.meta.title, path).toBe(title)
      expect(route.meta.requiresAuth, path).toBe(true)
      expect(route.matched[0]?.components?.default, path).toBe(ErpPortalLayout)
    }
  })

  it('zakładki portalu mają własne, leniwie ładowane widoki (nie PlaceholderView)', async () => {
    const router = await createTestRouter()
    const expected = {
      '/erp-portal/dashboard': 'ErpDashboardView',
      '/erp-portal/requests': 'ErpRequestsView',
      '/erp-portal/requests/new': 'ErpRequestNewView',
      '/erp-portal/absences': 'ErpAbsencesView',
      '/erp-portal/work-time': 'ErpWorkTimeView',
      '/erp-portal/payroll': 'ErpPayrollView',
      '/erp-portal/profile': 'ErpProfileView',
    }
    for (const [path, viewName] of Object.entries(expected)) {
      await router.push(path)
      const record = router.currentRoute.value.matched.at(-1)
      const component = record?.components?.default as { __name?: string } | undefined
      expect(component?.__name, path).toBe(viewName)
      // Rekord trasy przechowuje funkcję importu – widok jest w osobnym chunku.
      const raw = routes
        .find((r) => r.path === '/erp-portal')
        ?.children?.find((child) => `/erp-portal/${child.path}` === path)
      expect(typeof raw?.component, path).toBe('function')
    }
  })

  it('layout portalu jest ładowany leniwie (osobny chunk)', () => {
    const portal = routes.find((record) => record.path === '/erp-portal')
    expect(typeof portal?.component).toBe('function')
    expect(portal?.component).not.toBe(ErpPortalLayout)
  })

  it('nieznany adres w portalu trafia do not-found w ErpPortalLayout', async () => {
    const router = await createTestRouter('/erp-portal/xyz')
    const route = router.currentRoute.value
    expect(route.name).toBe('erp-not-found')
    expect(route.fullPath).toBe('/erp-portal/xyz')
    expect(route.matched[0]?.components?.default).toBe(ErpPortalLayout)
  })

  it('domyślny kontekst (mock użytkownika) przepuszcza wszystkie trasy portalu', async () => {
    const router = await createTestRouter('/erp-portal/dashboard')
    for (const path of ['/erp-portal/absences', '/erp-portal/work-time', '/erp-portal/settings']) {
      await router.push(path)
      expect(router.currentRoute.value.name, path).toBe(router.resolve(path).name)
    }
  })

  it('bez uprawnienia trasa portalu renderuje not-found portalu bez zmiany adresu', async () => {
    const router = await createTestRouter('/dashboard', noPermissions)
    for (const path of ['/erp-portal/settings', '/erp-portal/DASHBOARD?x=1#a']) {
      await router.push(path)
      const route = router.currentRoute.value
      expect(route.name, path).toBe('erp-not-found')
      expect(route.fullPath, path).toBe(path)
      expect(route.matched[0]?.components?.default, path).toBe(ErpPortalLayout)
    }
    await router.push('/erp-portal/requests')
    expect(router.currentRoute.value.name).toBe('erp-requests')
  })
})

describe('Nowy wniosek i przewijanie', () => {
  it('`erp-request-new` to katalog rodzajów wniosków i podświetla zakładkę Wnioski', async () => {
    const router = await createTestRouter('/erp-portal/requests/new')
    const route = router.currentRoute.value
    expect(route.name).toBe('erp-request-new')
    expect(route.meta.title).toBe('Nowy wniosek')
    expect(route.meta.erpTab).toBe('erp-requests')
    expect(router.resolve({ name: 'erp-request-new' }).fullPath).toBe('/erp-portal/requests/new')
  })

  it('`erp-request-form` przyjmuje każdy rodzaj formularza i podświetla zakładkę Wnioski', async () => {
    const router = await createTestRouter('/erp-portal/requests/new/leave')
    for (const type of ERP_REQUEST_FORM_TYPES) {
      await router.push(erpRequestFormRoute(type))
      const route = router.currentRoute.value
      expect(route.name, type).toBe('erp-request-form')
      expect(route.params.type, type).toBe(type)
      expect(route.meta.erpTab, type).toBe('erp-requests')
      expect(route.fullPath, type).toBe(`/erp-portal/requests/new/${type}`)
      const component = route.matched.at(-1)?.components?.default as { __name?: string }
      expect(component.__name, type).toBe('ErpRequestFormView')
    }
    expect(router.resolve(erpRequestFormRoute('certificate', { variant: 'salary' })).fullPath).toBe(
      '/erp-portal/requests/new/certificate?variant=salary',
    )
  })

  it('rodzaje formularzy to bezpieczne segmenty wzorca ścieżki (małe litery, łączniki)', () => {
    for (const type of ERP_REQUEST_FORM_TYPES) {
      expect(type).toMatch(/^[a-z]+(-[a-z]+)*$/)
    }
  })

  it('formularz rozróżnia wielkość liter; końcowy ukośnik prowadzi do tego samego formularza', async () => {
    const upper = await createTestRouter('/erp-portal/requests/new/LEAVE')
    expect(upper.currentRoute.value.name).toBe('erp-not-found')

    const slash = await createTestRouter('/erp-portal/requests/new/leave/')
    expect(slash.currentRoute.value.name).toBe('erp-request-form')
    expect(slash.currentRoute.value.params.type).toBe('leave')
  })

  it('nieznany rodzaj formularza trafia do not-found portalu', async () => {
    for (const path of [
      '/erp-portal/requests/new/xyz',
      '/erp-portal/requests/new/generic',
      '/erp-portal/requests/new/leave/extra',
    ]) {
      const router = await createTestRouter(path)
      const route = router.currentRoute.value
      expect(route.name, path).toBe('erp-not-found')
      expect(route.fullPath, path).toBe(path)
      expect(route.matched[0]?.components?.default, path).toBe(ErpPortalLayout)
    }
  })

  it('wejście do portalu nie przekierowuje na „Nowy wniosek”', async () => {
    const router = await createTestRouter('/erp-portal')
    expect(router.currentRoute.value.name).toBe('erp-dashboard')
  })

  it('scrollBehavior: zapamiętana pozycja → kotwica → początek strony', async () => {
    const router = await createTestRouter('/erp-portal/work-time')
    // `resolve` zwraca lokalizację o tym samym kształcie co znormalizowana (name może być null).
    const at = (path: string) => router.resolve(path) as RouteLocationNormalized
    const from = router.currentRoute.value
    const saved = { left: 0, top: 480 }
    expect(scrollBehavior(at('/erp-portal/work-time#ewidencja'), from, saved)).toEqual(saved)
    expect(scrollBehavior(at('/erp-portal/work-time#ewidencja'), from, null)).toEqual({
      el: '#ewidencja',
      top: 24,
      behavior: 'smooth',
    })
    expect(scrollBehavior(at('/erp-portal/payroll'), from, null)).toEqual({ top: 0 })
  })
})

describe('wejście do układu bez dostępnych zakładek (meta.landing)', () => {
  // Wszystkie trasy portalu ERP bez uprawnień są dziś dostępne (TODO(RBAC)), więc scenariusz
  // „brak jakiejkolwiek zakładki” sprawdzamy na minimalnej tablicy tras o tej samej budowie.
  const View = { render: () => null }
  function createLandingRouter() {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'dashboard', component: View },
        {
          path: '/erp-portal',
          component: View,
          meta: { notFoundRoute: 'erp-not-found' },
          children: [
            { path: '', name: 'erp-portal', component: View, meta: { landing: true } },
            {
              path: 'dashboard',
              name: 'erp-dashboard',
              component: View,
              meta: { erpTab: 'erp-dashboard', permission: 'erp:dashboard:view' },
            },
            { path: 'help', name: 'erp-help', component: View },
            { path: ':pathMatch(.*)*', name: 'erp-not-found', component: View },
          ],
        },
      ],
    })
    installRouteAccessGuard(router, () => ({ flags: { budgets: true }, permissions: [] }))
    return router
  }

  it('guard kieruje na not-found portalu bez zmiany adresu', async () => {
    const router = createLandingRouter()
    await router.push('/')
    await router.push('/erp-portal')
    expect(router.currentRoute.value.name).toBe('erp-not-found')
    expect(router.currentRoute.value.fullPath).toBe('/erp-portal')
  })

  it('canAccessTarget: wejście niedostępne, gdy żadna zakładka nie jest dostępna', () => {
    const router = createLandingRouter()
    const none: RouteAccessContext = { flags: { budgets: true }, permissions: [] }
    expect(canAccessTarget(router, { name: 'erp-portal' }, none)).toBe(false)
    expect(canAccessTarget(router, { name: 'erp-help' }, none)).toBe(true)
    expect(
      canAccessTarget(
        router,
        { name: 'erp-portal' },
        { ...none, permissions: ['erp:dashboard:view'] },
      ),
    ).toBe(true)
  })
})

describe('guard dostępu do tras (UX)', () => {
  const allowAll = (): RouteAccessContext => ({
    flags: { budgets: true },
    permissions: ['documents:view'],
  })

  it('przy wyłączonej fladze budgets trasy budżetów renderują not-found bez zmiany adresu', async () => {
    const router = await createTestRouter('/dashboard', () => ({
      ...allowAll(),
      flags: { budgets: false },
    }))
    for (const path of ['/budgets', '/budgets/FIN-2026-01?x=1']) {
      await router.push(path)
      expect(router.currentRoute.value.name, path).toBe('not-found')
      expect(router.currentRoute.value.fullPath, path).toBe(path)
    }
    // Trasy są rejestrowane zawsze – o dostępie decyduje guard.
    expect(router.hasRoute('budgets')).toBe(true)
    expect(router.hasRoute('budget-details')).toBe(true)
  })

  it('bez documents:view lista i szczegóły dokumentu renderują not-found', async () => {
    const router = await createTestRouter('/dashboard', () => ({ ...allowAll(), permissions: [] }))
    for (const path of ['/documents', '/documents/doc-00183?tab=history#top']) {
      await router.push(path)
      expect(router.currentRoute.value.name, path).toBe('not-found')
      expect(router.currentRoute.value.fullPath, path).toBe(path)
    }
    await router.push('/my-center')
    expect(router.currentRoute.value.name).toBe('my-center')
  })

  it('/documents/new wymaga documents:upload (inaczej not-found bez zmiany adresu)', async () => {
    const router = await createTestRouter('/dashboard', allowAll)
    await router.push('/documents/new')
    expect(router.currentRoute.value.name).toBe('not-found')
    expect(router.currentRoute.value.fullPath).toBe('/documents/new')

    const uploader = await createTestRouter('/documents/new', () => ({
      ...allowAll(),
      permissions: ['documents:view', 'documents:upload'],
    }))
    expect(uploader.currentRoute.value.name).toBe('document-new')
  })

  it('edycja dokumentu wymaga documents:edit', async () => {
    const router = await createTestRouter('/documents/doc-00183/edit', allowAll)
    expect(router.currentRoute.value.name).toBe('not-found')

    const editor = await createTestRouter('/documents/doc-00183/edit', () => ({
      ...allowAll(),
      permissions: ['documents:view', 'documents:edit'],
    }))
    expect(editor.currentRoute.value.name).toBe('document-edit')
  })

  it('z uprawnieniem i flagą przepuszcza trasy', async () => {
    const router = await createTestRouter('/documents/doc-00183', allowAll)
    expect(router.currentRoute.value.name).toBe('document-details')
    await router.push('/budgets/FIN-2026-01')
    expect(router.currentRoute.value.name).toBe('budget-details')
  })

  it('canAccessRoute sprawdza wszystkie dopasowane rekordy', () => {
    const route = (meta: RouteMeta[]) => ({ matched: meta.map((m) => ({ meta: m })) }) as never
    const ctx = allowAll()
    expect(
      canAccessRoute(route([{ requiresAuth: true }, { permission: 'documents:view' }]), ctx),
    ).toBe(true)
    expect(canAccessRoute(route([{ permission: 'audit:view' }, {}]), ctx)).toBe(false)
    expect(
      canAccessRoute(route([{}, { feature: 'budgets' }]), { ...ctx, flags: { budgets: false } }),
    ).toBe(false)
  })

  it('domyślny kontekst (mock użytkownika) przepuszcza dokumenty i budżety', async () => {
    const router = await createTestRouter('/documents')
    expect(router.currentRoute.value.name).toBe('documents')
    await router.push('/documents/new')
    expect(router.currentRoute.value.name).toBe('document-new')
    await router.push('/budgets')
    expect(router.currentRoute.value.name).toBe('budgets')
  })
})

describe('createAppHistory', () => {
  it('poza trybem demo używa adresów bez #', async () => {
    const { createAppHistory } = await import('@/router')
    expect(createAppHistory().createHref('/documents')).not.toContain('#')
  })

  it('w trybie demo używa adresów z # (statyczny hosting bez fallbacku)', async () => {
    vi.stubEnv('VITE_DEMO_MODE', 'true')
    const { createAppHistory } = await import('@/router')
    expect(createAppHistory().createHref('/documents')).toBe('#/documents')
  })
})
