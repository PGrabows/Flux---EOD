import { mount } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'vue-sonner'

import { http } from '@/api/http'
import LoginForm from '@/features/auth/components/LoginForm.vue'
import { createMockSession } from '@/features/auth/mocks/session'
import { useSessionStore } from '@/features/auth/stores/session'
import { apiError } from '@/test/http'

vi.mock('vue-sonner', () => ({
  toast: Object.assign(vi.fn(), {
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  }),
}))

function mountForm() {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  return mount(LoginForm, {
    global: { plugins: [[VueQueryPlugin, { queryClient }]] },
  })
}

async function fillAndSubmit(wrapper: ReturnType<typeof mountForm>) {
  await wrapper.get('#login-username').setValue('akowalska')
  await wrapper.get('#login-password').setValue('tajne-haslo')
  await wrapper.get('form').trigger('submit')
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('LoginForm', () => {
  it('pokazuje błędy walidacji przy pustym formularzu', async () => {
    const post = vi.spyOn(http, 'post')
    const wrapper = mountForm()

    await wrapper.get('form').trigger('submit')

    // VeeValidate waliduje asynchronicznie, więc czekamy na wyrenderowanie błędów.
    await vi.waitFor(() => expect(wrapper.find('#login-username-error').exists()).toBe(true))
    expect(wrapper.get('#login-username-error').text()).toBe('Wpisz login.')
    expect(wrapper.get('#login-password-error').text()).toBe('Wpisz hasło.')
    expect(wrapper.get('#login-username').attributes('aria-invalid')).toBe('true')
    expect(post).not.toHaveBeenCalled()
  })

  it.each([
    ['login > 64 znaki', 'a'.repeat(65), 'tajne', '#login-username-error', 'najwyżej 64 znaki'],
    ['hasło > 1024 znaki', 'jan.kowalski', 'x'.repeat(1025), '#login-password-error', '1024'],
  ])('waliduje %s bez wysyłania żądania', async (_label, user, pass, errorId, message) => {
    const post = vi.spyOn(http, 'post')
    const wrapper = mountForm()

    await wrapper.get('#login-username').setValue(user)
    await wrapper.get('#login-password').setValue(pass)
    await wrapper.get('form').trigger('submit')

    await vi.waitFor(() => expect(wrapper.find(errorId).exists()).toBe(true))
    expect(wrapper.get(errorId).text()).toContain(message)
    expect(post).not.toHaveBeenCalled()
  })

  it('login 64 znaki po obcięciu spacji jest dopuszczalny', async () => {
    const post = vi.spyOn(http, 'post').mockResolvedValueOnce({ data: createMockSession() })
    const wrapper = mountForm()

    await wrapper.get('#login-username').setValue(`  ${'a'.repeat(64)}  `)
    await wrapper.get('#login-password').setValue('tajne')
    await wrapper.get('form').trigger('submit')

    await vi.waitFor(() => expect(post).toHaveBeenCalledOnce())
  })

  it.each([
    ['403 csrf_failed', 403, 'csrf_failed', 'względów bezpieczeństwa'],
    ['422 validation_error', 422, 'validation_error', 'niepoprawny format'],
  ])('pokazuje osobny komunikat dla %s', async (_label, status, code, text) => {
    vi.spyOn(http, 'post').mockRejectedValueOnce(apiError(status, code))
    const wrapper = mountForm()

    await fillAndSubmit(wrapper)

    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Nie udało się zalogować',
        expect.objectContaining({ description: expect.stringContaining(text) }),
      ),
    )
    expect(toast.error).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ description: expect.stringContaining('niedostępny') }),
    )
  })

  it('nie pokazuje „Zapamiętaj mnie” (backend ignoruje remember – D1)', () => {
    const wrapper = mountForm()
    expect(wrapper.find('#login-remember').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Zapamiętaj mnie')
  })

  it('wysyła dane logowania, zapisuje sesję i emituje success', async () => {
    const session = useSessionStore()
    session.clear()
    const response = { ...createMockSession(), csrfToken: 'csrf-123' }
    const post = vi.spyOn(http, 'post').mockResolvedValueOnce({ data: response })
    const wrapper = mountForm()

    await fillAndSubmit(wrapper)

    await vi.waitFor(() => expect(wrapper.emitted('success')).toHaveLength(1))
    expect(post).toHaveBeenCalledWith('/auth/login', {
      username: 'akowalska',
      password: 'tajne-haslo',
    })
    expect(session.isAuthenticated).toBe(true)
    expect(session.user?.fullName).toBe('Jan Kowalski')
  })

  it('nieprawidłowa odpowiedź serwera → błąd „serwer niedostępny”', async () => {
    vi.spyOn(http, 'post').mockResolvedValueOnce({ data: { token: 'x' } })
    const wrapper = mountForm()

    await fillAndSubmit(wrapper)

    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Nie udało się zalogować',
        expect.objectContaining({ description: expect.stringContaining('niedostępny') }),
      ),
    )
    expect(wrapper.emitted('success')).toBeUndefined()
  })

  it('oznacza pola i pokazuje toast przy błędnych danych (401)', async () => {
    vi.spyOn(http, 'post').mockRejectedValueOnce(apiError(401, 'invalid_credentials'))
    const wrapper = mountForm()

    await fillAndSubmit(wrapper)

    await vi.waitFor(() => expect(wrapper.get('form').attributes('data-state')).toBe('error'))
    expect(wrapper.get('#login-username').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('#login-password').attributes('aria-invalid')).toBe('true')
    expect((wrapper.get('#login-password').element as HTMLInputElement).value).toBe('')
    expect(toast.error).toHaveBeenCalledWith('Nie udało się zalogować', expect.any(Object))
    expect(wrapper.emitted('success')).toBeUndefined()
  })

  it.each([
    ['429 too_many_requests', 429, 'too_many_requests', '900', '15 min'],
    ['423 account_temporarily_locked', 423, 'account_temporarily_locked', '300', '5 min'],
  ])('blokuje formularz z odliczaniem (%s)', async (_label, status, code, retryAfter, text) => {
    vi.spyOn(http, 'post').mockRejectedValueOnce(
      apiError(status, code, { 'retry-after': retryAfter }),
    )
    const wrapper = mountForm()

    await fillAndSubmit(wrapper)

    await vi.waitFor(() => expect(wrapper.get('form').attributes('data-state')).toBe('locked'))
    expect(wrapper.get('fieldset').attributes('disabled')).toBeDefined()
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    expect(toast.warning).toHaveBeenCalledWith(
      'Zbyt wiele prób logowania',
      expect.objectContaining({ description: expect.stringContaining(text) }),
    )
  })

  it.each([
    [
      '423 account_locked',
      423,
      'account_locked',
      'Konto zablokowane – skontaktuj się z administratorem.',
    ],
    [
      '403 account_inactive',
      403,
      'account_inactive',
      'Konto nieaktywne. Skontaktuj się z administratorem.',
    ],
  ])('pokazuje komunikat bez odliczania (%s)', async (_label, status, code, description) => {
    vi.spyOn(http, 'post').mockRejectedValueOnce(apiError(status, code))
    const wrapper = mountForm()

    await fillAndSubmit(wrapper)

    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Nie udało się zalogować',
        expect.objectContaining({ description }),
      ),
    )
    expect(wrapper.get('form').attributes('data-state')).toBe('default')
    expect(wrapper.get('fieldset').attributes('disabled')).toBeUndefined()
    expect((wrapper.get('#login-password').element as HTMLInputElement).value).toBe('')
    expect(toast.warning).not.toHaveBeenCalled()
  })

  it('przełącza widoczność hasła', async () => {
    const wrapper = mountForm()
    const toggle = wrapper.get('button[aria-label="Pokaż hasło"]')

    await toggle.trigger('click')

    expect(wrapper.get('#login-password').attributes('type')).toBe('text')
    expect(wrapper.find('button[aria-label="Ukryj hasło"]').exists()).toBe(true)
  })
})
