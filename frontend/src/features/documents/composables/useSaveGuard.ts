import { useEventListener } from '@vueuse/core'
import { onBeforeRouteLeave } from 'vue-router'

/** Pyta przed opuszczeniem strony, gdy trwa zapis albo wysyłanie plików. */
export function useSaveGuard(isBusy: () => boolean) {
  onBeforeRouteLeave((to) => {
    // Wygasła sesja: przekierowania na logowanie nie zatrzymujemy.
    if (!isBusy() || to.name === 'login') return true
    return window.confirm('Trwa zapisywanie dokumentu. Przerwać i opuścić stronę?')
  })

  useEventListener(window, 'beforeunload', (event: BeforeUnloadEvent) => {
    if (!isBusy()) return
    event.preventDefault()
    // Starsze przeglądarki wymagają ustawienia `returnValue`.
    event.returnValue = ''
  })
}
