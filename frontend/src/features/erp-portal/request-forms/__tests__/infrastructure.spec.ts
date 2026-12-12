import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { z } from 'zod'

import { countErpWorkdays } from '../../utils/workdays'
import { ERP_REQUEST_NUMBER_PREFIXES, saveErpRequestDraft, submitErpRequest } from '../api'
import ErpFileDropzone from '../components/ErpFileDropzone.vue'
import ErpFormChips from '../components/ErpFormChips.vue'
import ErpFormDateInput from '../components/ErpFormDateInput.vue'
import ErpFormField from '../components/ErpFormField.vue'
import ErpFormSection from '../components/ErpFormSection.vue'
import ErpFormSelect from '../components/ErpFormSelect.vue'
import ErpInfoCard from '../components/ErpInfoCard.vue'
import ErpProcessSteps from '../components/ErpProcessSteps.vue'
import {
  addErpUploadFiles,
  describeErpUploadRejection,
  ERP_UPLOAD_MAX_FILES,
  erpUploadFilesSchema,
  formatErpFileSize,
  getErpUploadRejection,
} from '../utils/files'
import { erpFormDictionarySchema } from '../schemas'
import { createErpServerClock, toErpLocalDay } from '../utils/clock'
import { toErpFormOptions } from '../utils/options'
import { erpUnlessIssuesIn } from '../utils/schema'
import { toErpFormStatus } from '../utils/status'
import { createErpOwnStep, toErpProcessSteps } from '../utils/steps'
import { formatErpCharCount } from '../utils/text'

function file(name: string, size = 1024, type = '') {
  const result = new File(['x'], name, { type, lastModified: 1 })
  Object.defineProperty(result, 'size', { value: size })
  return result
}

let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

describe('countErpWorkdays', () => {
  const holidays = [{ from: '2026-12-25', to: '2026-12-26' }]

  it('liczy dni robocze bez weekendów i świąt (zakres włącznie)', () => {
    expect(countErpWorkdays('2026-12-03', '2026-12-09')).toBe(5)
    expect(countErpWorkdays('2026-12-03', '2026-12-03')).toBe(1)
    expect(countErpWorkdays('2026-12-05', '2026-12-06')).toBe(0)
    expect(countErpWorkdays('2026-12-21', '2026-12-31', holidays)).toBe(8)
  })

  it('niepełny, odwrócony albo zbyt długi zakres → null', () => {
    expect(countErpWorkdays('', '2026-12-09')).toBeNull()
    expect(countErpWorkdays('2026-12-09', '2026-12-03')).toBeNull()
    expect(countErpWorkdays('2026-01-01', '2027-01-02')).toBeNull()
    expect(countErpWorkdays('2026-01-01', '2027-01-01')).toBe(262)
    expect(countErpWorkdays('2026-13-01', '2026-12-01')).toBeNull()
  })
})

describe('załączniki – walidacja', () => {
  it('dozwolone typy i rozmiar do 25 MB', () => {
    expect(getErpUploadRejection(file('akt.PDF', 1000, 'application/pdf'))).toBeNull()
    expect(getErpUploadRejection(file('zdjecie.jpeg', 1000, 'image/jpeg'))).toBeNull()
    expect(getErpUploadRejection(file('plan.xlsx', 1000))).toBeNull()
    expect(getErpUploadRejection(file('virus.exe', 1000))).toBe('type')
    expect(getErpUploadRejection(file('bez-rozszerzenia', 1000))).toBe('type')
    // Rozszerzenie nie zgadza się z typem MIME zgłoszonym przez przeglądarkę.
    expect(getErpUploadRejection(file('skan.pdf', 1000, 'text/html'))).toBe('type')
    expect(getErpUploadRejection(file('pusty.pdf', 0))).toBe('empty')
    expect(getErpUploadRejection(file('duzy.pdf', 25 * 1024 * 1024))).toBeNull()
    expect(getErpUploadRejection(file('za-duzy.pdf', 25 * 1024 * 1024 + 1))).toBe('size')
  })

  it('dodawanie: odrzuca niedozwolone, duplikaty i ponad limit', () => {
    const a = file('a.pdf')
    const { files, rejected } = addErpUploadFiles(
      [a],
      [file('a.pdf'), file('b.png'), file('c.exe')],
    )
    expect(files.map((f) => f.name)).toEqual(['a.pdf', 'b.png'])
    expect(rejected).toEqual([
      { name: 'a.pdf', reason: 'duplicate' },
      { name: 'c.exe', reason: 'type' },
    ])
    expect(describeErpUploadRejection(rejected[1]!)).toBe(
      'c.exe – niedozwolony typ pliku (dozwolone: PDF, DOCX, XLSX, JPG, PNG)',
    )

    const many = Array.from({ length: ERP_UPLOAD_MAX_FILES + 1 }, (_, i) => file(`${i}.pdf`))
    const limited = addErpUploadFiles([], many)
    expect(limited.files).toHaveLength(ERP_UPLOAD_MAX_FILES)
    expect(limited.rejected).toEqual([{ name: '10.pdf', reason: 'limit' }])
  })

  it('typ ogólny (octet-stream, zip) jak brak typu – decyduje rozszerzenie; aliasy MIME', () => {
    for (const generic of ['application/octet-stream', 'application/zip']) {
      expect(getErpUploadRejection(file('umowa.docx', 1000, generic))).toBeNull()
      expect(getErpUploadRejection(file('plan.xlsx', 1000, generic))).toBeNull()
      expect(getErpUploadRejection(file('virus.exe', 1000, generic))).toBe('type')
    }
    expect(getErpUploadRejection(file('foto.jpg', 1000, 'image/jpg'))).toBeNull()
    expect(getErpUploadRejection(file('foto.jpeg', 1000, 'image/pjpeg'))).toBeNull()
    expect(getErpUploadRejection(file('akt.pdf', 1000, 'application/x-pdf'))).toBeNull()
    // Alias nie zmienia rozszerzenia – JPEG z nazwą .pdf nadal odrzucony.
    expect(getErpUploadRejection(file('akt.pdf', 1000, 'image/jpg'))).toBe('type')
  })

  it('rozmiar pliku i schemat pola', () => {
    expect(formatErpFileSize(820 * 1024)).toBe('820 KB')
    expect(formatErpFileSize(2.44 * 1024 * 1024)).toBe('2,4 MB')
    expect(erpUploadFilesSchema.safeParse([file('a.pdf')]).success).toBe(true)
    expect(erpUploadFilesSchema.safeParse([file('a.exe')]).success).toBe(false)
  })
})

describe('wspólne helpery formularzy', () => {
  it('słownik { id, label } → opcje; unikalne id', () => {
    const items = [
      { id: 'hall-a', label: 'Hala A' },
      { id: 'hall-b', label: 'Hala B' },
    ]
    expect(toErpFormOptions(items)).toEqual([
      { value: 'hall-a', label: 'Hala A' },
      { value: 'hall-b', label: 'Hala B' },
    ])
    expect(erpFormDictionarySchema(10).safeParse(items).success).toBe(true)
    expect(erpFormDictionarySchema(10).safeParse([items[0], items[0]]).success).toBe(false)
    expect(erpFormDictionarySchema(10).safeParse([]).success).toBe(false)
    expect(erpFormDictionarySchema(10, undefined, 0).safeParse([]).success).toBe(true)
  })

  it('kroki procesu: działanie pracownika + kroki z serwera (rola opcjonalna)', () => {
    expect(
      toErpProcessSteps({ action: 'zgłoszenie alertu', submitLabel: 'Wyślij alert' }, [
        { actor: 'Inspektor BHP', role: 'powiadomienie', description: 'natychmiast' },
        { actor: 'Działania naprawcze' },
      ]),
    ).toEqual([
      { title: 'Ty — zgłoszenie alertu', description: 'po kliknięciu „Wyślij alert”' },
      { title: 'Inspektor BHP — powiadomienie', description: 'natychmiast' },
      { title: 'Działania naprawcze', description: undefined },
    ])
  })

  it('erpUnlessIssuesIn: reguła pomijana przy błędzie wskazanych pól', () => {
    const schema = z
      .object({ from: z.string().min(1, 'Podaj od'), to: z.string().min(1, 'Podaj do') })
      .refine((value) => value.to >= value.from, {
        message: 'Odwrócony zakres',
        path: ['to'],
        when: erpUnlessIssuesIn('from', 'to'),
      })
    const messages = (value: object) =>
      schema.safeParse(value).error?.issues.map((issue) => issue.message) ?? []
    expect(messages({ from: '', to: '' })).toEqual(['Podaj od', 'Podaj do'])
    expect(messages({ from: 'b', to: 'a' })).toEqual(['Odwrócony zakres'])
    expect(messages({ from: 'a', to: 'b' })).toEqual([])
  })

  it('stan danych formularza z zapytania', () => {
    const query = (data: unknown, isError: boolean) => ({ data: ref(data), isError: ref(isError) })
    expect(toErpFormStatus(query(undefined, false))).toBe('pending')
    expect(toErpFormStatus(query(undefined, true))).toBe('error')
    expect(toErpFormStatus(query({}, true))).toBe('success')
  })

  it('zegar serwera: asOf + czas od pobrania na zegarze klienta', () => {
    let client = 1_000_000
    const clock = createErpServerClock('2026-11-12T14:30:00', 1_000_000, () => client)
    expect(clock()).toEqual(new Date(2026, 10, 12, 14, 30))
    client += 5 * 60_000
    expect(clock()).toEqual(new Date(2026, 10, 12, 14, 35))
    // Cofnięty zegar klienta nie cofa „teraz”.
    client = 0
    expect(clock()).toEqual(new Date(2026, 10, 12, 14, 30))
    expect(toErpLocalDay(new Date(2026, 10, 12, 23, 59))).toBe('2026-11-12')
  })

  it('licznik znaków liczy po przycięciu spacji (jak walidacja)', () => {
    expect(formatErpCharCount('', 100)).toBe('0/100')
    expect(formatErpCharCount('  Pomysł  ', 100)).toBe('6/100')
  })
})

describe('mock API formularzy', () => {
  it('złożenie: kolejny numer z prefiksem rodzaju, status „do akceptacji”', async () => {
    const first = await submitErpRequest({ type: 'ideabox', values: {} })
    const second = await submitErpRequest({ type: 'ideabox', values: {} })
    expect(first.number).toMatch(/^IDEA-2026-\d{5}$/)
    expect(Number(second.number.slice(-5))).toBe(Number(first.number.slice(-5)) + 1)
    expect(first.status).toBe('awaiting-approval')
    expect((await submitErpRequest({ type: 'bhp-alert', values: {} })).number).toMatch(/^BHP-/)
    expect(ERP_REQUEST_NUMBER_PREFIXES.leave).toBe('WNI')
  })

  it('wersja robocza: nowe id albo nadpisanie istniejącej', async () => {
    const draft = await saveErpRequestDraft({ type: 'leave', values: {} })
    expect(draft.savedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/)
    const again = await saveErpRequestDraft({ type: 'leave', values: {}, draftId: draft.id })
    expect(again.id).toBe(draft.id)
  })
})

describe('klocki formularza', () => {
  it('ErpFormField: etykieta z *, „· opcjonalnie”, „· auto”; błąd powiązany z kontrolką', () => {
    wrapper = mount({
      components: { ErpFormField },
      template: `
        <ErpFormField v-slot="{ id, invalid, describedby }" label="Zastępca" required error="Wybierz zastępcę">
          <input :id="id" :aria-invalid="invalid" :aria-describedby="describedby" />
        </ErpFormField>
        <ErpFormField label="Uwagi" optional v-slot="{ id }"><textarea :id="id" /></ErpFormField>
        <ErpFormField label="Liczba dni roboczych" auto v-slot="{ id }"><output :id="id" /></ErpFormField>`,
    })
    const labels = wrapper.findAll('label')
    expect(labels.map((label) => label.text().replace(/\s+/g, ' '))).toEqual([
      'Zastępca *',
      'Uwagi · opcjonalnie',
      'Liczba dni roboczych · auto',
    ])
    const input = wrapper.get('input')
    expect(labels[0]!.attributes('for')).toBe(input.attributes('id'))
    expect(input.attributes('aria-invalid')).toBe('true')
    expect(wrapper.get(`#${input.attributes('aria-describedby')}`).text()).toBe('Wybierz zastępcę')
    expect(wrapper.findAll('textarea')[0]!.attributes('aria-invalid')).toBeUndefined()
  })

  it('ErpFormSection: tytuł i dopisek po prawej', () => {
    wrapper = mount(ErpFormSection, {
      props: { title: 'Dokument potwierdzający', aside: 'opcjonalnie' },
      slots: { default: '<p>treść</p>' },
    })
    expect(wrapper.get('h2').text()).toBe('Dokument potwierdzający')
    expect(wrapper.get('[data-testid="erp-form-section-aside"]').text()).toBe('opcjonalnie')
    expect(wrapper.text()).toContain('treść')
  })

  it('ErpFormSelect: placeholder, opcje po otwarciu, wybór emituje wartość i blur', async () => {
    const value = ref('')
    wrapper = mount(
      {
        components: { ErpFormSelect },
        setup: () => ({
          value,
          options: [
            { value: 'a', label: 'Hala A' },
            { value: 'b', label: 'Hala B' },
          ],
        }),
        template: `<ErpFormSelect id="sel" v-model="value" :options="options"
          placeholder="Wybierz obszar" aria-invalid="true" />`,
      },
      { attachTo: document.body },
    )
    const trigger = wrapper.get('[data-testid="erp-form-select"]')
    expect(trigger.attributes('id')).toBe('sel')
    expect(trigger.attributes('aria-invalid')).toBe('true')
    expect(trigger.text()).toBe('Wybierz obszar')

    await trigger.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    const options = Array.from(document.body.querySelectorAll<HTMLElement>('[role="option"]'))
    expect(options.map((option) => option.textContent?.trim())).toEqual(['Hala A', 'Hala B'])

    wrapper.findComponent(ErpFormSelect).vm.$emit('update:modelValue', 'b')
    await flushPromises()
    expect(value.value).toBe('b')
    expect(wrapper.get('[data-testid="erp-form-select"]').text()).toBe('Hala B')
  })

  it('ErpFormChips: chipy z „×”, zablokowane bez „×”, dodawanie z listy', async () => {
    const value = ref(['zakupy', 'finanse'])
    wrapper = mount(
      {
        components: { ErpFormChips },
        setup: () => ({
          value,
          options: [
            { value: 'zakupy', label: 'Dział zakupów' },
            { value: 'finanse', label: 'Finanse' },
            { value: 'akceptujacy', label: 'Osoby akceptujące' },
          ],
        }),
        template: `<ErpFormChips id="chips" v-model="value" :options="options"
          add-label="Dodaj osobę lub zespół" :locked="['zakupy']" />`,
      },
      { attachTo: document.body },
    )
    const chips = () => wrapper!.findAll('[data-testid="erp-form-chip"]')
    expect(chips().map((chip) => chip.find('span').text())).toEqual(['Dział zakupów', 'Finanse'])
    expect(chips()[0]!.find('button').exists()).toBe(false)
    expect(wrapper.get('[data-testid="erp-form-chips-add"]').text()).toBe(
      '+ Dodaj osobę lub zespół',
    )
    expect(wrapper.get('[data-testid="erp-form-chips-add"]').attributes('id')).toBe('chips')

    await wrapper.get('button[aria-label="Usuń: Finanse"]').trigger('click')
    expect(value.value).toEqual(['zakupy'])

    await wrapper.get('[data-testid="erp-form-chips-add"]').trigger('keydown', { key: 'Enter' })
    await flushPromises()
    const items = Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'))
    expect(items.map((item) => item.textContent?.trim())).toEqual(['Finanse', 'Osoby akceptujące'])
    items[1]!.click()
    await flushPromises()
    expect(value.value).toEqual(['zakupy', 'akceptujacy'])
  })

  it('ErpFileDropzone: wybór i upuszczenie plików, odrzucone z komunikatem, usuwanie', async () => {
    const value = ref<File[]>([])
    wrapper = mount(
      {
        components: { ErpFileDropzone },
        setup: () => ({ value }),
        template: '<ErpFileDropzone v-model="value" />',
      },
      { attachTo: document.body },
    )
    expect(wrapper.text()).toContain('Przeciągnij i upuść pliki tutaj')
    expect(wrapper.text()).toContain('PDF, DOCX, XLSX, JPG, PNG · maks. 25 MB na plik')

    const input = wrapper.get<HTMLInputElement>('[data-testid="erp-file-input"]')
    Object.defineProperty(input.element, 'files', {
      value: [file('skan.pdf', 2.4 * 1024 * 1024), file('virus.exe')],
      configurable: true,
    })
    await input.trigger('change')
    expect(value.value.map((f) => f.name)).toEqual(['skan.pdf'])
    expect(wrapper.get('[data-testid="erp-file-rejected"]').text()).toContain('virus.exe')
    expect(wrapper.get('[data-testid="erp-file-item"]').text()).toContain('2,4 MB')

    const drop = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [file('zdjecie.png')] } })
    wrapper.get('[data-testid="erp-file-dropzone"]').element.dispatchEvent(drop)
    await flushPromises()
    expect(value.value.map((f) => f.name)).toEqual(['skan.pdf', 'zdjecie.png'])
    expect(wrapper.find('[data-testid="erp-file-rejected"]').exists()).toBe(false)

    await wrapper.get('button[aria-label="Usuń plik skan.pdf"]').trigger('click')
    expect(value.value.map((f) => f.name)).toEqual(['zdjecie.png'])
  })

  it('ErpProcessSteps i ErpInfoCard', () => {
    wrapper = mount({
      components: { ErpProcessSteps, ErpInfoCard },
      setup: () => ({
        steps: [
          createErpOwnStep('zgłoszenie pomysłu', 'Wyślij pomysł'),
          { title: 'Koordynator IdeaBox — wstępna ocena', description: 'ok. 5 dni roboczych' },
        ],
      }),
      template: `
        <ErpProcessSteps title="Jak oceniamy pomysły" :steps="steps" />
        <ErpInfoCard :paragraphs="['Pierwszy akapit.', 'Drugi akapit.']" />`,
    })
    const steps = wrapper.findAll('[data-testid="erp-process-step"]')
    expect(wrapper.findAll('h2').map((title) => title.text())).toEqual([
      'Jak oceniamy pomysły',
      'Dobrze wiedzieć',
    ])
    expect(steps[0]!.attributes('aria-current')).toBe('step')
    expect(steps[0]!.text()).toBe('1Ty — zgłoszenie pomysłupo kliknięciu „Wyślij pomysł”')
    expect(steps[1]!.attributes('aria-current')).toBeUndefined()
    expect(
      wrapper
        .get('[data-testid="erp-info-card"]')
        .findAll('p')
        .map((p) => p.text()),
    ).toEqual(['Pierwszy akapit.', 'Drugi akapit.'])
  })

  it('ErpFormField: podpowiedź i błąd łączone w aria-describedby; ukryta etykieta', () => {
    wrapper = mount({
      components: { ErpFormField },
      template: `
        <ErpFormField v-slot="{ id, labelId, invalid, describedby }" label="Tytuł" required
          hint="0/100" error="Podaj tytuł">
          <input :id="id" :data-label="labelId" :aria-invalid="invalid" :aria-describedby="describedby" />
        </ErpFormField>
        <ErpFormField v-slot="{ id, describedby }" label="Dokument" label-hidden hint="Podpowiedź"
          hint-placement="above">
          <input :id="id" :aria-describedby="describedby" />
        </ErpFormField>`,
    })
    const [first, second] = wrapper.findAll('input')
    const ids = first!.attributes('aria-describedby')!.split(' ')
    expect(ids.map((id) => wrapper!.get(`#${id}`).text())).toEqual(['0/100', 'Podaj tytuł'])
    expect(wrapper.get(`#${first!.attributes('data-label')}`).text()).toContain('Tytuł')

    const hidden = wrapper.findAll('label')[1]!
    expect(hidden.classes()).toContain('sr-only')
    // Podpowiedź nad kontrolką: przed polem w DOM.
    const field = wrapper.findAll('[data-testid="erp-form-field"]')[1]!
    expect(field.element.children[1]!.textContent?.trim()).toBe('Podpowiedź')
    expect(wrapper.get(`#${second!.attributes('aria-describedby')}`).text()).toBe('Podpowiedź')
  })

  it('ErpFormSection: dopisek „opcjonalnie” i własna treść w slocie aside', () => {
    wrapper = mount({
      components: { ErpFormSection },
      template: `
        <ErpFormSection title="Zdjęcia" optional />
        <ErpFormSection title="Priorytet"><template #aside><button>jak poważne?</button></template></ErpFormSection>`,
    })
    expect(wrapper.get('[data-testid="erp-form-section-aside"]').text()).toBe('opcjonalnie')
    expect(wrapper.findAll('section')[1]!.get('button').text()).toBe('jak poważne?')
  })

  it('ErpFormDateInput: max domyślnie 9999-12-31, własny max', () => {
    wrapper = mount({
      components: { ErpFormDateInput },
      template: `
        <ErpFormDateInput model-value="" name="a" />
        <ErpFormDateInput model-value="" name="b" max="2026-11-12" min="2025-11-12" />`,
    })
    const [a, b] = wrapper.findAll('input')
    expect(a!.attributes('max')).toBe('9999-12-31')
    expect(b!.attributes('max')).toBe('2026-11-12')
    expect(b!.attributes('min')).toBe('2025-11-12')
  })

  it('ErpFormSelect: lista niemodalna – nie blokuje kliknięć poza nią ani przewijania', async () => {
    wrapper = mount(
      {
        components: { ErpFormSelect },
        setup: () => ({ value: ref(''), options: [{ value: 'a', label: 'Hala A' }] }),
        template: '<ErpFormSelect v-model="value" :options="options" />',
      },
      { attachTo: document.body },
    )
    await wrapper.get('[data-testid="erp-form-select"]').trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(document.querySelector('[role="listbox"]')).not.toBeNull()
    expect(document.body.style.pointerEvents).not.toBe('none')
    expect(document.body.style.overflow).not.toBe('hidden')
  })

  it('ErpFormChips: lista niemodalna, nazwa z etykietą pola, cel „×” ≥ 24 px, fokus po usunięciu', async () => {
    const value = ref(['a', 'b', 'c'])
    wrapper = mount(
      {
        components: { ErpFormChips },
        setup: () => ({
          value,
          options: [
            { value: 'a', label: 'Anna' },
            { value: 'b', label: 'Bartek' },
            { value: 'c', label: 'Celina' },
            { value: 'd', label: 'Dawid' },
          ],
        }),
        template: `<span id="lbl">Kto brał udział</span>
          <ErpFormChips v-model="value" :options="options" labelledby="lbl" add-label="Dodaj osobę" />`,
      },
      { attachTo: document.body },
    )
    const add = wrapper.get('[data-testid="erp-form-chips-add"]')
    const name = add
      .attributes('aria-labelledby')!
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent)
    expect(name).toEqual(['Kto brał udział', 'Dodaj osobę'])
    // Niewidoczne rozszerzenie celu: 16 px + 2 × 4 px.
    expect(wrapper.get('button[aria-label="Usuń: Anna"]').classes()).toEqual(
      expect.arrayContaining(['size-4', 'after:-inset-1', 'after:absolute']),
    )

    await wrapper.get('button[aria-label="Usuń: Bartek"]').trigger('click')
    await flushPromises()
    expect(value.value).toEqual(['a', 'c'])
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Usuń: Celina')
    await wrapper.get('button[aria-label="Usuń: Celina"]').trigger('click')
    await flushPromises()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Usuń: Anna')
    await wrapper.get('button[aria-label="Usuń: Anna"]').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(add.element)

    await add.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(document.querySelector('[role="menu"]')).not.toBeNull()
    expect(document.body.style.pointerEvents).not.toBe('none')
  })

  it('ErpFileDropzone: błąd pola, nazwa z etykietą, fokus po usunięciu pliku', async () => {
    const value = ref<File[]>([file('a.pdf'), file('b.pdf'), file('c.pdf')])
    const error = ref<string | undefined>('Dołącz dokument')
    wrapper = mount(
      {
        components: { ErpFileDropzone },
        setup: () => ({ value, error }),
        template: `<span id="lbl">Dokument potwierdzający</span>
          <ErpFileDropzone v-model="value" :error="error" labelledby="lbl" aria-describedby="ext" />`,
      },
      { attachTo: document.body },
    )
    const pick = wrapper.get('[data-testid="erp-file-pick"]')
    expect(pick.attributes('aria-invalid')).toBe('true')
    const described = pick.attributes('aria-describedby')!.split(' ')
    expect(described).toContain('ext')
    expect(document.getElementById(described.at(-1)!)?.textContent?.trim()).toBe('Dołącz dokument')
    expect(wrapper.get('[data-testid="erp-form-error"]').text()).toBe('Dołącz dokument')
    expect(
      pick
        .attributes('aria-labelledby')!
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent),
    ).toEqual(['Dokument potwierdzający', 'Wybierz pliki'])

    error.value = undefined
    await flushPromises()
    expect(pick.attributes('aria-invalid')).toBeUndefined()
    expect(wrapper.find('[data-testid="erp-form-error"]').exists()).toBe(false)

    await wrapper.get('button[aria-label="Usuń plik b.pdf"]').trigger('click')
    await flushPromises()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Usuń plik c.pdf')
    await wrapper.get('button[aria-label="Usuń plik c.pdf"]').trigger('click')
    await flushPromises()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Usuń plik a.pdf')
    await wrapper.get('button[aria-label="Usuń plik a.pdf"]').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(pick.element)
  })
})
