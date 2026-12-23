import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { toast } from 'vue-sonner'

import { approveDocument, STALE_STEP_MESSAGE } from '@/features/documents/api/documentDetails'
import { resetDocumentMockStore } from '@/features/documents/mocks/documentStore'
import { documentDetailsSchema } from '@/features/documents/schemas'
import { NBSP } from '@/lib/format'
import { createTestRouter } from '@/test/router'
import DocumentDetailsView from '@/views/DocumentDetailsView.vue'

vi.mock('vue-sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  }),
}))

/** Nadpisanie uprawnień mocka użytkownika (null – domyślne uprawnienia SysAdmina). */
const permissionsOverride = vi.hoisted(() => ({ value: null as string[] | null }))

vi.mock('@/features/auth/composables/useCurrentUser', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/auth/composables/useCurrentUser')>()
  return {
    useCurrentUser: () => {
      const { user } = actual.useCurrentUser()
      return {
        user: computed(() =>
          permissionsOverride.value
            ? { ...user.value, permissions: permissionsOverride.value }
            : user.value,
        ),
      }
    },
  }
})

/** Flaga budżetów – nadpisywana w teście z wyłączoną funkcją. */
const featureFlags = vi.hoisted(() => ({ budgets: true }))
vi.mock('@/config/features', () => ({ navFeatureFlags: featureFlags }))

const text = (value: string) => value.replaceAll(NBSP, ' ').replace(/\s+/g, ' ').trim()

/** Teksty węzłów tekstowych elementu rozdzielone spacją (`text()` skleja sąsiednie elementy). */
function words(wrapper: { element: Element }): string {
  const walker = document.createTreeWalker(wrapper.element, NodeFilter.SHOW_TEXT)
  const parts: string[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const value = text(node.textContent ?? '')
    if (value) parts.push(value)
  }
  return parts.join(' ')
}

let wrapper: VueWrapper | undefined

let queryClient: QueryClient

async function mountView(id: string, query = '') {
  const router = await createTestRouter(`/documents/${id}${query}`)
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  wrapper = mount(DocumentDetailsView, {
    props: { id },
    attachTo: document.body,
    global: { plugins: [router, [VueQueryPlugin, { queryClient }]] },
  })
  await flushPromises()
  return { w: wrapper, router }
}

// Widok na danych demo (`build:demo`); ścieżkę z API sprawdza DocumentDetailsApi.spec.ts.
beforeEach(() => {
  vi.stubEnv('VITE_DEMO_MODE', 'true')
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
  permissionsOverride.value = null
  featureFlags.budgets = true
  resetDocumentMockStore()
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

const button = (w: VueWrapper, label: string) =>
  w.findAll('button').find((item) => text(item.text()) === label)

/** Reka UI renderuje kontenery wszystkich zakładek – treść ma tylko aktywny. */
const panel = (w: VueWrapper) => w.get('[role="tabpanel"][data-state="active"]')

async function selectTab(w: VueWrapper, tab: string) {
  // Reka UI aktywuje zakładkę lewym przyciskiem myszy (mousedown).
  await w.get(`[data-testid="document-tab-${tab}"]`).trigger('mousedown', { button: 0 })
  await flushPromises()
}

const dialog = () => {
  const element = document.body.querySelector<HTMLElement>('[role="dialog"]')
  return element ? new DOMWrapper(element) : null
}

describe('DocumentDetailsView – doc-00183 (Figma)', () => {
  it('pokazuje nagłówek, okruszki, akcje i przebieg obiegu', async () => {
    const { w } = await mountView('doc-00183')

    expect(w.get('h1').text()).toBe('Faktura FV/10/2026/0457')
    const breadcrumb = w.get('nav[aria-label="Ścieżka nawigacji"]')
    expect(breadcrumb.get('a').attributes('href')).toBe('/documents')
    expect(breadcrumb.get('a').text()).toBe('Dokumenty')
    expect(breadcrumb.get('[aria-current="page"]').text()).toBe('DOC-2026-00183')
    expect(w.text()).toContain('Faktura')
    expect(w.text()).toContain('W akceptacji')
    expect(text(w.text())).toContain('Zarejestrowano 27 paź 2026, 09:15')
    expect(button(w, 'Pobierz')).toBeDefined()
    expect(button(w, 'Odrzuć')).toBeDefined()
    expect(button(w, 'Zaakceptuj')).toBeDefined()

    expect(w.text()).toContain('Przebieg obiegu dokumentu')
    expect(w.text()).toContain('Etap 4 z 6')
    const steps = w.findAll('[data-testid="workflow-step"]')
    expect(steps.map((step) => step.attributes('data-state'))).toEqual([
      'completed',
      'completed',
      'completed',
      'current',
      'pending',
      'pending',
    ])
    expect(w.findAll('[data-testid="workflow-step-meta"]').map((meta) => meta.text())).toEqual([
      '27 paź, 09:15',
      '27 paź, 11:40',
      '28 paź, 08:52',
      'W toku od 28 paź',
      'Oczekuje',
      'Oczekuje',
    ])
    expect(steps[3]!.attributes('aria-current')).toBe('step')
    expect(text(steps[3]!.text())).toContain('Etap 4: Akceptacja dyrektora (w toku)')
    expect(steps[4]!.text()).toContain('Dział księgowości')
  })

  it('zakładka Informacje (domyślna) pokazuje dane z Figmy', async () => {
    const { w } = await mountView('doc-00183')

    const tabs = w.findAll('[role="tab"]')
    expect(tabs.map((tab) => text(tab.text()))).toEqual([
      'Informacje',
      'Dane finansowe',
      'Załączniki 3(3)',
      'Komentarze 2(2)',
      'Historia 5(5)',
    ])
    expect(tabs[0]!.attributes('aria-selected')).toBe('true')

    const info = panel(w)
    const fields = info
      .findAll('dt')
      .map((dt, index) => [dt.text(), info.findAll('dd')[index]!.text()])
    expect(fields).toEqual([
      ['Rodzaj dokumentu', 'Faktura'],
      ['Podtyp', 'Faktura kosztowa'],
      ['Data rejestracji', '27 paź 2026, 09:15'],
      ['Numer dokumentu', 'DOC-2026-00183'],
      ['Numer archiwalny', 'ARCH/2026/FK/00457'],
      ['Odbiorca (w firmie)', 'Michał Zawadzki, Dział IT'],
    ])
    expect(info.get('[data-testid="document-description"]').text()).toBe(
      'Faktura za licencje oprogramowania oraz wsparcie techniczne na IV kwartał 2026. Dotyczy zamówienia PO-2026-0312. Płatność przelewem w terminie 14 dni od daty wystawienia.',
    )
    expect(info.findAll('[data-testid="document-party"]').map(words)).toEqual([
      'NE Nexora Sp. z o.o. NIP 521-345-67-84 Sprzedawca',
      'FL Fluxis Sp. z o.o. NIP 583-100-20-33 Nabywca',
    ])
  })

  it('?tab=finance otwiera Dane finansowe z linkiem do budżetu', async () => {
    const { w } = await mountView('doc-00183', '?tab=finance')

    const finance = panel(w)
    const fields = finance
      .findAll('dt')
      .map((dt, index) => [dt.text(), text(finance.findAll('dd')[index]!.text())])
    expect(fields).toEqual([
      ['Wartość netto', '18 450,00'],
      ['VAT 23%', '4 243,50'],
      ['Wartość brutto', '22 693,50'],
      ['Waluta', 'PLN'],
      ['Numer PO', 'PO-2026-0312'],
      ['Wartość PO', '24 000,00 PLN'],
      ['Pozostało z PO', '1 306,50 PLN'],
      ['Termin płatności', '10 lis 2026'],
      ['Budżet', 'FIN-2026-01 · Oprogramowanie i licencje'],
      ['Pozostało po zaksięgowaniu', '38 056,50 PLN'],
      ['Szczegóły budżetu', 'Zobacz budżet →'],
    ])
    expect(finance.get('a').attributes('href')).toBe('/budgets/FIN-2026-01')
  })

  it('kliknięcie zakładki podmienia ?tab= w adresie', async () => {
    const { w, router } = await mountView('doc-00183')
    const replace = vi.spyOn(router, 'replace')

    await selectTab(w, 'history')

    expect(router.currentRoute.value.query.tab).toBe('history')
    expect(replace).toHaveBeenCalled()
    expect(w.get('[data-testid="document-tab-history"]').attributes('aria-selected')).toBe('true')
    expect(panel(w).findAll('[data-testid="document-history-entry"]')).toHaveLength(5)
  })

  it('nieznana zakładka w adresie pokazuje Informacje', async () => {
    const { w } = await mountView('doc-00183', '?tab=nieznana')
    expect(w.get('[data-testid="document-tab-info"]').attributes('aria-selected')).toBe('true')
  })

  it('zakładka Załączniki – lista plików i pobieranie w wersji demo', async () => {
    const { w } = await mountView('doc-00183', '?tab=attachments')

    const rows = panel(w).findAll('[data-testid="document-attachment"]')
    expect(rows.map(words)).toEqual([
      'FV_10_2026_0457.pdf PDF · 248 KB · Piotr Nowak, 27 paź 2026',
      'Zamowienie_PO-2026-0312.pdf PDF · 132 KB · Piotr Nowak, 27 paź 2026',
      'Protokol_odbioru.pdf PDF · 96 KB · Michał Zawadzki, 27 paź 2026',
    ])

    await w.get('button[aria-label="Pobierz FV_10_2026_0457.pdf"]').trigger('click')
    expect(toast.info).toHaveBeenCalledWith(
      'Pobieranie załączników jest niedostępne w wersji demonstracyjnej.',
    )
  })

  it('zakładka Historia – wpisy od najnowszego z wyróżnionym pierwszym', async () => {
    const { w } = await mountView('doc-00183', '?tab=history')

    const entries = panel(w).findAll('[data-testid="document-history-entry"]')
    expect(entries.map(words)).toEqual([
      'Przekazano do akceptacji dyrektora Anna Kowalska · 28 paź, 08:52',
      'Zaakceptowano (HoD) Anna Kowalska · 28 paź, 08:52',
      'Dodano załącznik Protokol_odbioru.pdf Michał Zawadzki · 27 paź, 12:10',
      'Zmieniono opis dokumentu Michał Zawadzki · 27 paź, 11:40',
      'Zarejestrowano dokument Piotr Nowak · 27 paź, 09:15',
    ])
    expect(entries[0]!.get('span[aria-hidden="true"]').classes()).toContain('bg-eod-primary')
    expect(entries[1]!.get('span[aria-hidden="true"]').classes()).toContain('bg-eod-disabled')
  })

  it('„Pobierz” pokazuje informację o wersji demonstracyjnej', async () => {
    const { w } = await mountView('doc-00183')
    await button(w, 'Pobierz')!.trigger('click')
    expect(toast.info).toHaveBeenCalledWith(
      'Pobieranie dokumentu jest niedostępne w wersji demonstracyjnej.',
    )
  })
})

describe('DocumentDetailsView – akcje', () => {
  it('„Zaakceptuj” przesuwa obieg do kolejnego etapu', async () => {
    const { w } = await mountView('doc-00183')

    await button(w, 'Zaakceptuj')!.trigger('click')
    await flushPromises()

    expect(toast.success).toHaveBeenCalledWith('Dokument został zaakceptowany.')
    expect(w.text()).toContain('Etap 5 z 6')
    expect(w.findAll('[data-testid="workflow-step"]')[4]!.attributes('aria-current')).toBe('step')
    expect(text(w.get('[data-testid="document-tab-history"]').text())).toBe('Historia 7(7)')
    expect(w.text()).toContain('W akceptacji')
  })

  it('„Odrzuć” wymaga powodu, a po odrzuceniu dokument ma status Odrzucony', async () => {
    const { w } = await mountView('doc-00183')

    await button(w, 'Odrzuć')!.trigger('click')
    await flushPromises()
    const rejectDialog = dialog()!
    expect(rejectDialog.text()).toContain('Odrzuć dokument')
    expect(rejectDialog.text()).toContain('DOC-2026-00183')

    await rejectDialog.get('form').trigger('submit')
    // VeeValidate waliduje asynchronicznie.
    await vi.waitFor(() => expect(dialog()!.find('[role="alert"]').exists()).toBe(true))
    expect(dialog()!.get('[role="alert"]').text()).toBe('Podaj powód odrzucenia')
    expect(dialog()!.get('textarea').attributes('aria-invalid')).toBe('true')
    expect(toast.success).not.toHaveBeenCalled()

    await dialog()!.get('textarea').setValue('Kwota niezgodna z zamówieniem.')
    await dialog()!.get('form').trigger('submit')
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Dokument został odrzucony.'))
    await flushPromises()

    expect(dialog()).toBeNull()
    expect(w.text()).toContain('Odrzucony')
    expect(button(w, 'Zaakceptuj')).toBeUndefined()
    expect(button(w, 'Odrzuć')).toBeUndefined()
    expect(w.findAll('[data-testid="workflow-step"]')[3]!.attributes('data-state')).toBe('rejected')

    await selectTab(w, 'history')
    expect(panel(w).get('[data-testid="document-history-note"]').text()).toBe(
      'Kwota niezgodna z zamówieniem.',
    )
  })

  it('„Anuluj” zamyka dialog bez odrzucenia', async () => {
    const { w } = await mountView('doc-00183')

    await button(w, 'Odrzuć')!.trigger('click')
    await flushPromises()
    const cancel = dialog()!
      .findAll('button')
      .find((item) => item.text() === 'Anuluj')
    await cancel!.trigger('click')
    await flushPromises()

    expect(dialog()).toBeNull()
    expect(w.text()).toContain('W akceptacji')
  })

  it('komentarz – walidacja, dodanie i wyczyszczenie pola', async () => {
    const { w } = await mountView('doc-00183', '?tab=comments')

    const comments = () => panel(w).findAll('[data-testid="document-comment"]')
    expect(comments().map(words)).toEqual([
      'MW Marta Wiśniewska 28 paź, 10:05 Proszę o potwierdzenie zgodności kwoty z zamówieniem PO-2026-0312.',
      'PN Piotr Nowak 28 paź, 10:30 Kwota zgodna z PO, protokół odbioru dołączony w załącznikach.',
    ])
    const input = panel(w).get('input')
    expect(input.attributes('placeholder')).toBe('Dodaj komentarz…')
    expect(
      panel(w)
        .get(`label[for="${input.attributes('id')}"]`)
        .text(),
    ).toBe('Treść komentarza')

    await panel(w).get('form').trigger('submit')
    await vi.waitFor(() => expect(panel(w).text()).toContain('Wpisz treść komentarza'))
    expect(input.attributes('aria-invalid')).toBe('true')

    await input.setValue('  Potwierdzam zgodność.  ')
    expect(panel(w).get('button[aria-label="Wyślij komentarz"]').attributes('type')).toBe('submit')
    await panel(w).get('form').trigger('submit')
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Dodano komentarz.'))
    await flushPromises()

    expect(comments()).toHaveLength(3)
    expect(words(comments()[2]!)).toContain('JK Jan Kowalski')
    expect(text(comments()[2]!.text())).toContain('Potwierdzam zgodność.')
    expect((panel(w).get('input').element as HTMLInputElement).value).toBe('')
    expect(text(w.get('[data-testid="document-tab-comments"]').text())).toBe('Komentarze 3(3)')
    expect(text(w.get('[data-testid="document-tab-history"]').text())).toBe('Historia 6(6)')
  })

  it('przy błędzie zapisu komentarz zostaje w polu', async () => {
    const { w } = await mountView('doc-00183', '?tab=comments')
    vi.spyOn(documentDetailsSchema, 'parse').mockImplementationOnce(() => {
      throw new Error('boom')
    })

    await panel(w).get('input').setValue('Treść')
    await panel(w).get('form').trigger('submit')
    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Nie udało się dodać komentarza.'),
    )
    await flushPromises()

    expect((panel(w).get('input').element as HTMLInputElement).value).toBe('Treść')
    expect(panel(w).findAll('[data-testid="document-comment"]')).toHaveLength(2)
  })

  it('bez uprawnień ukrywa akcje (tylko UX – decyduje serwer)', async () => {
    permissionsOverride.value = ['documents:view']
    const { w } = await mountView('doc-00183', '?tab=attachments')

    expect(w.find('[data-testid="document-actions"]').exists()).toBe(false)
    expect(w.find('button[aria-label^="Pobierz "]').exists()).toBe(false)
    expect(panel(w).findAll('[data-testid="document-attachment"]')).toHaveLength(3)
  })
})

describe('DocumentDetailsView – inne dokumenty i stany', () => {
  it('doc-00179 (wersja robocza) – bez decyzji i bez danych finansowych', async () => {
    const { w } = await mountView('doc-00179', '?tab=finance')

    expect(w.get('h1').text()).toBe('Regulamin pracy – wersja 4.2')
    expect(button(w, 'Pobierz')).toBeDefined()
    expect(button(w, 'Zaakceptuj')).toBeUndefined()
    expect(button(w, 'Odrzuć')).toBeUndefined()
    expect(panel(w).text()).toBe('Ten dokument nie zawiera danych finansowych.')
  })

  it('doc-00184 (umowa) – dane finansowe bez PO, budżetu i linku', async () => {
    const { w } = await mountView('doc-00184', '?tab=finance')

    expect(text(panel(w).get('[data-testid="finance-gross"]').text())).toBe('48 000,00')
    expect(panel(w).find('[data-testid="finance-budget"]').exists()).toBe(false)
    expect(panel(w).find('[data-testid="finance-order"]').exists()).toBe(false)
    expect(panel(w).find('a').exists()).toBe(false)
    expect(panel(w).text()).not.toContain('Zobacz budżet')
  })

  it('ujemne „Pozostało po zaksięgowaniu” jest wyróżnione', async () => {
    const { w } = await mountView('doc-00124', '?tab=finance')
    const remaining = panel(w).get('[data-testid="finance-budget-remaining"]')
    expect(text(remaining.text())).toBe('−1 340,00 PLN')
    expect(remaining.classes()).toContain('text-eod-status-rejected-foreground')
  })

  it('id wielkimi literami działa jak kanoniczne', async () => {
    const { w } = await mountView('DOC-00183')
    expect(w.get('h1').text()).toBe('Faktura FV/10/2026/0457')
  })

  it('nieznany dokument pokazuje stan „nie znaleziono” z linkiem do listy', async () => {
    const { w } = await mountView('doc-99999')

    expect(w.find('[data-testid="document-not-found"]').exists()).toBe(true)
    expect(w.get('h1').text()).toBe('Nie znaleziono dokumentu')
    const back = w.findAll('a').find((a) => a.text() === 'Wróć do listy dokumentów')
    expect(back!.attributes('href')).toBe('/documents')
  })

  it('przy błędzie pokazuje komunikat i pozwala ponowić', async () => {
    vi.spyOn(documentDetailsSchema, 'safeParse').mockImplementationOnce(() => {
      throw new Error('boom')
    })
    const { w } = await mountView('doc-00183')

    expect(w.get('[role="alert"]').text()).toContain('Nie udało się wczytać szczegółów dokumentu.')
    expect(w.get('h1.sr-only').text()).toBe('Szczegóły dokumentu')

    await button(w, 'Spróbuj ponownie')!.trigger('click')
    await flushPromises()
    expect(w.get('h1').text()).toBe('Faktura FV/10/2026/0457')
  })

  it('podczas wczytywania pokazuje szkielet', async () => {
    const router = await createTestRouter('/documents/doc-00183')
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    wrapper = mount(DocumentDetailsView, {
      props: { id: 'doc-00183' },
      global: { plugins: [router, [VueQueryPlugin, { queryClient }]] },
    })

    const loading = wrapper.get('[data-testid="document-details-loading"]')
    expect(loading.attributes('aria-busy')).toBe('true')
    await flushPromises()
    expect(wrapper.find('[data-testid="document-details-loading"]').exists()).toBe(false)
  })
})

describe('DocumentDetailsView – poprawki po review', () => {
  it('zmiana dokumentu zamyka dialog odrzucenia i czyści szkic komentarza', async () => {
    const { w } = await mountView('doc-00183', '?tab=comments')
    await panel(w).get('input').setValue('Szkic do 183')
    await button(w, 'Odrzuć')!.trigger('click')
    await flushPromises()
    expect(dialog()).not.toBeNull()

    await w.setProps({ id: 'doc-00184' })
    await flushPromises()

    expect(w.get('h1').text()).toBe('Umowa o świadczenie usług – Nexora')
    expect(dialog()).toBeNull()
    expect((panel(w).get('input').element as HTMLInputElement).value).toBe('')
  })

  it('podwójne kliknięcie „Zaakceptuj” zatwierdza tylko jeden etap', async () => {
    const { w } = await mountView('doc-00183')
    const approve = button(w, 'Zaakceptuj')!

    await Promise.all([approve.trigger('click'), approve.trigger('click')])
    await flushPromises()

    expect(toast.success).toHaveBeenCalledTimes(1)
    expect(w.text()).toContain('Etap 5 z 6')
    expect(
      w.findAll('[data-testid="workflow-step"]').map((step) => step.attributes('data-state')),
    ).toEqual(['completed', 'completed', 'completed', 'completed', 'current', 'pending'])
  })

  it('konflikt (invalid-state) – toast błędu i odświeżenie szczegółów', async () => {
    const { w } = await mountView('doc-00183')
    // Ktoś inny zatwierdził etap w międzyczasie – UI wciąż pokazuje etap 4.
    await approveDocument({ id: 'doc-00183', stepId: 'step-4' })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

    await button(w, 'Zaakceptuj')!.trigger('click')
    await flushPromises()

    expect(toast.error).toHaveBeenCalledWith(STALE_STEP_MESSAGE)
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ['documents', 'details', 'doc-00183'],
    })
    expect(w.text()).toContain('Etap 5 z 6')
  })

  it('akcja invaliduje listę dokumentów', async () => {
    const { w } = await mountView('doc-00183')
    queryClient.setQueryData(['documents', 'list'], [])

    await button(w, 'Zaakceptuj')!.trigger('click')
    await flushPromises()

    expect(queryClient.getQueryState(['documents', 'list'])?.isInvalidated).toBe(true)
  })

  it('ostatnia akceptacja – status „Zaakceptowany” i fokus na tytule', async () => {
    const { w } = await mountView('doc-00183')

    await button(w, 'Zaakceptuj')!.trigger('click')
    await flushPromises()
    await button(w, 'Zaakceptuj')!.trigger('click')
    await flushPromises()

    expect(w.text()).toContain('Zaakceptowany')
    expect(w.text()).toContain('Etap 6 z 6')
    expect(button(w, 'Zaakceptuj')).toBeUndefined()
    expect(document.activeElement).toBe(w.get('h1').element)
  })

  it('po odrzuceniu fokus trafia na tytuł', async () => {
    const { w } = await mountView('doc-00183')

    await button(w, 'Odrzuć')!.trigger('click')
    await flushPromises()
    await dialog()!.get('textarea').setValue('Powód')
    await dialog()!.get('form').trigger('submit')
    await vi.waitFor(() => expect(dialog()).toBeNull())
    await flushPromises()

    expect(document.activeElement).toBe(w.get('h1').element)
  })

  it('wysyłanie komentarza jest zablokowane podczas innej akcji', async () => {
    const { w } = await mountView('doc-00183', '?tab=comments')
    const send = () => panel(w).get('button[aria-label="Wyślij komentarz"]')
    expect(send().attributes('disabled')).toBeUndefined()

    const approving = button(w, 'Zaakceptuj')!.trigger('click')
    await w.vm.$nextTick()
    expect(send().attributes('disabled')).toBeDefined()
    await approving
    await flushPromises()
    expect(send().attributes('disabled')).toBeUndefined()
  })

  it('przy wyłączonej fladze budżetów pokazuje sam kod budżetu', async () => {
    featureFlags.budgets = false
    const { w } = await mountView('doc-00183', '?tab=finance')

    const budget = panel(w).get('[data-testid="finance-budget"]')
    expect(budget.find('a').exists()).toBe(false)
    expect(budget.text()).not.toContain('Zobacz budżet')
    expect(budget.findAll('dd').at(-1)!.text()).toBe('FIN-2026-01')
  })

  it('powtórzony parametr ?tab= pokazuje Informacje', async () => {
    const { w } = await mountView('doc-00183', '?tab=finance&tab=history')
    expect(w.get('[data-testid="document-tab-info"]').attributes('aria-selected')).toBe('true')
  })

  it.each([
    ['doc-00162', 'Zaakceptowany', 'Etap 6 z 6', 'current'],
    ['doc-00155', 'Zrealizowany', 'Etap 5 z 5', 'completed'],
    ['doc-00138', 'Odrzucony', 'Etap 5 z 6', 'rejected'],
  ])('%s – status „%s”, %s, bez przycisków decyzji', async (id, status, progress, state) => {
    const { w } = await mountView(id)

    expect(w.text()).toContain(status)
    expect(w.text()).toContain(progress)
    expect(button(w, 'Zaakceptuj')).toBeUndefined()
    expect(button(w, 'Odrzuć')).toBeUndefined()
    expect(button(w, 'Pobierz')).toBeDefined()
    const states = w.findAll('[data-testid="workflow-step"]').map((s) => s.attributes('data-state'))
    expect(states).toContain(state)
  })
})
