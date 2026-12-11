import { describe, expect, it, vi } from 'vitest'
import type { RouteMeta } from 'vue-router'

import { navFeatureFlags } from '@/config/features'

import AppLayout from '@/layouts/AppLayout.vue'
import { routes } from '@/router'
import { canAccessRoute, type RouteAccessContext } from '@/router/access'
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
      '/budgets': 'Budżety',
      '/budgets/FIN-2026-01': 'Szczegóły budżetu',
      '/my-center': 'Moje centrum',
      '/processes': 'Procesy',
      '/erp-portal': 'Portal ERP',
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
