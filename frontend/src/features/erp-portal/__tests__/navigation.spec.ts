import { describe, expect, it } from 'vitest'

import { createTestRouter } from '@/test/router'

import { erpNavTabs, erpUserMenuLinks } from '../navigation'

describe('nawigacja Portalu ERP', () => {
  it('każdy cel zakładki i linku menu rozwiązuje się na istniejącą trasę portalu', async () => {
    const router = await createTestRouter()
    for (const item of [...erpNavTabs, ...erpUserMenuLinks]) {
      const resolved = router.resolve(item.to)
      expect(resolved.name, item.id).toBe(item.to.name)
      expect(resolved.path.startsWith('/erp-portal/'), item.id).toBe(true)
    }
  })

  it('trasy zakładek podświetlają własną zakładkę, a menu – żadną (stan None)', async () => {
    const router = await createTestRouter()
    for (const tab of erpNavTabs) {
      expect(router.resolve(tab.to).meta.erpTab, tab.id).toBe(tab.to.name)
    }
    for (const link of erpUserMenuLinks) {
      expect(router.resolve(link.to).meta.erpTab, link.id).toBeUndefined()
    }
  })

  it('kolejność zakładek odpowiada kolejności tras (wybór wejścia do portalu)', async () => {
    const router = await createTestRouter()
    const portal = router
      .getRoutes()
      .find((record) => record.path === '/erp-portal' && !record.name)!
    // Trasy zakładek podświetlają same siebie (podstrony, np. `erp-request-new`, – rodzica).
    const tabRoutes = portal.children
      .filter((child) => child.meta?.erpTab && child.meta.erpTab === child.name)
      .map((c) => c.name)

    expect(tabRoutes).toEqual(erpNavTabs.map((tab) => tab.to.name))
  })
})
