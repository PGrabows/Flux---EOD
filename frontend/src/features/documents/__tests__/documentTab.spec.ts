import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'

import { createTestRouter } from '@/test/router'

import { useDocumentTab } from '../composables/useDocumentTab'
import { parseDocumentTab } from '../utils/documentDetails'

describe('parseDocumentTab', () => {
  it.each(['info', 'finance', 'attachments', 'comments', 'history'] as const)(
    'akceptuje „%s”',
    (tab) => {
      expect(parseDocumentTab(tab)).toBe(tab)
    },
  )

  it.each([undefined, null, '', 'INFO', 'unknown', ['history'], 42])(
    'nieznana wartość %j daje zakładkę „info”',
    (value) => {
      expect(parseDocumentTab(value)).toBe('info')
    },
  )
})

describe('useDocumentTab', () => {
  async function setup(path: string) {
    const router = await createTestRouter(path)
    let tab!: ReturnType<typeof useDocumentTab>
    const Probe = defineComponent({
      setup() {
        tab = useDocumentTab()
        return () => h('span', tab.value)
      },
    })
    const wrapper = mount(Probe, { global: { plugins: [router] } })
    return { router, wrapper, tab: () => tab }
  }

  it('czyta zakładkę z ?tab=, a nieznaną traktuje jak „info”', async () => {
    expect((await setup('/documents/doc-00183?tab=history')).tab().value).toBe('history')
    expect((await setup('/documents/doc-00183?tab=foo')).tab().value).toBe('info')
  })

  it('zmiana zakładki podmienia wpis historii i zachowuje inne parametry', async () => {
    const { router, tab, wrapper } = await setup('/documents/doc-00183?from=list')
    const push = vi.spyOn(router, 'push')
    const replace = vi.spyOn(router, 'replace')

    tab().value = 'comments'
    await flushPromises()

    expect(replace).toHaveBeenCalledTimes(1)
    expect(push).not.toHaveBeenCalled()

    expect(router.currentRoute.value.query).toEqual({ from: 'list', tab: 'comments' })
    expect(router.currentRoute.value.path).toBe('/documents/doc-00183')
    expect(wrapper.text()).toBe('comments')
  })
})
