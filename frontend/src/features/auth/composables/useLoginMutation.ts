import { useMutation } from '@tanstack/vue-query'

import { login } from '../api/auth'
import { useSessionStore } from '../stores/session'

/** Logowanie – po sukcesie zapisuje sesję (użytkownik, uprawnienia, token CSRF) w magazynie. */
export function useLoginMutation() {
  const session = useSessionStore()
  return useMutation({
    mutationFn: login,
    onSuccess: (data) => session.setSession(data),
  })
}
