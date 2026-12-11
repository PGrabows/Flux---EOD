import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import DocumentRejectDialog from '../components/DocumentRejectDialog.vue'

let wrapper: VueWrapper<InstanceType<typeof DocumentRejectDialog>> | undefined

function mountDialog(props: { open?: boolean; pending?: boolean } = {}) {
  wrapper = mount(DocumentRejectDialog, {
    props: {
      open: props.open ?? true,
      pending: props.pending ?? false,
      documentNumber: 'DOC-2026-00183',
      'onUpdate:open': (value: boolean) => wrapper!.setProps({ open: value }),
    },
    attachTo: document.body,
  })
  return wrapper
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

const dialog = () => {
  const element = document.body.querySelector<HTMLElement>('[role="dialog"]')
  return element ? new DOMWrapper(element) : null
}
const buttonByText = (label: string) =>
  dialog()!
    .findAll('button')
    .find((button) => button.text() === label)!

describe('DocumentRejectDialog', () => {
  it('ma tytuł, opis i pole z etykietą „Powód odrzucenia”', async () => {
    mountDialog()
    await flushPromises()

    const view = dialog()!
    expect(view.text()).toContain('Odrzuć dokument')
    expect(view.text()).toContain('DOC-2026-00183')
    const textarea = view.get('textarea')
    expect(view.get(`label[for="${textarea.attributes('id')}"]`).text()).toBe('Powód odrzucenia')
    expect(textarea.attributes('maxlength')).toBe('1000')
  })

  it('puste lub same spacje – komunikat i brak zdarzenia confirm', async () => {
    const w = mountDialog()
    await flushPromises()

    await dialog()!.get('textarea').setValue('   ')
    await dialog()!.get('form').trigger('submit')

    await vi.waitFor(() =>
      expect(dialog()!.get('[role="alert"]').text()).toBe('Podaj powód odrzucenia'),
    )
    expect(w.emitted('confirm')).toBeUndefined()
  })

  it('emituje przycięty powód i zostaje otwarty (zamyka go rodzic)', async () => {
    const w = mountDialog()
    await flushPromises()

    await dialog()!.get('textarea').setValue('  Zła kwota  ')
    await dialog()!.get('form').trigger('submit')

    await vi.waitFor(() => expect(w.emitted('confirm')).toEqual([['Zła kwota']]))
    expect(dialog()).not.toBeNull()
  })

  it('podczas odrzucania blokuje przyciski i nie pozwala zamknąć dialogu', async () => {
    const w = mountDialog({ pending: true })
    await flushPromises()

    expect(buttonByText('Anuluj').attributes('disabled')).toBeDefined()
    expect(buttonByText('Odrzuć dokument').attributes('disabled')).toBeDefined()
    expect(dialog()!.get('textarea').attributes('readonly')).toBeDefined()

    await dialog()!.trigger('keydown', { key: 'Escape' })
    await flushPromises()
    expect(w.emitted('update:open')).toBeUndefined()
    expect(dialog()).not.toBeNull()
  })

  it('„Anuluj” zamyka dialog, a ponowne otwarcie czyści formularz', async () => {
    const w = mountDialog()
    await flushPromises()

    await dialog()!.get('textarea').setValue('Szkic')
    await buttonByText('Anuluj').trigger('click')
    await flushPromises()
    expect(w.emitted('update:open')).toEqual([[false]])
    expect(dialog()).toBeNull()

    await w.setProps({ open: true })
    await flushPromises()
    expect((dialog()!.get('textarea').element as HTMLTextAreaElement).value).toBe('')
  })
})
