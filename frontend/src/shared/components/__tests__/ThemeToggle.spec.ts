import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import ThemeToggle from '@/shared/components/ThemeToggle.vue'

afterEach(() => {
  localStorage.clear()
  document.documentElement.classList.remove('dark')
})

describe('ThemeToggle', () => {
  it('przekazuje klasę do przycisku wyzwalającego menu', () => {
    const wrapper = mount(ThemeToggle, { props: { class: 'size-7' } })
    const button = wrapper.get('button[aria-label="Zmień motyw"]')

    expect(button.classes()).toContain('size-7')
    wrapper.unmount()
  })

  it('stosuje zapisany motyw ciemny jako klasę .dark na <html>', async () => {
    localStorage.setItem('fluxis-theme', 'dark')
    const wrapper = mount(ThemeToggle)
    await wrapper.vm.$nextTick()

    expect(document.documentElement.classList.contains('dark')).toBe(true)
    wrapper.unmount()
  })
})
