import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { toast } from 'vue-sonner'

import type { Permission } from '@/config/permissions'
import { useCurrentUser } from '@/features/auth/composables/useCurrentUser'

import {
  useAddDocumentCommentMutation,
  useApproveDocumentMutation,
  useRejectDocumentMutation,
} from '../api/documentDetails'
import { DocumentActionError } from '../errors'
import type { DocumentDetails } from '../types'
import { canDecide, getCurrentStep } from '../utils/workflow'

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof DocumentActionError ? error.message : fallback
}

/**
 * Akcje widoku szczegółów dokumentu: widoczność przycisków i obsługa wyników (toasty).
 *
 * Uprawnienia z mocka użytkownika służą wyłącznie UX – serwer sprawdza uprawnienia,
 * dostęp do dokumentu i to, czy użytkownik jest osobą decyzyjną bieżącego etapu.
 */
export function useDocumentDetailsActions(
  document: MaybeRefOrGetter<DocumentDetails | null | undefined>,
) {
  const { user } = useCurrentUser()
  const has = (permission: Permission) => user.value.permissions.includes(permission)

  const approveMutation = useApproveDocumentMutation()
  const rejectMutation = useRejectDocumentMutation()
  const commentMutation = useAddDocumentCommentMutation()

  const isDecisionOpen = computed(() => {
    const current = toValue(document)
    return current ? canDecide(current) : false
  })

  const canDownload = computed(() => has('documents:download'))
  const canApprove = computed(() => has('workflow:approve') && isDecisionOpen.value)
  const canReject = computed(() => has('workflow:reject') && isDecisionOpen.value)

  const isActing = computed(
    () =>
      approveMutation.isPending.value ||
      rejectMutation.isPending.value ||
      commentMutation.isPending.value,
  )

  /** Bieżący etap widziany w UI – serwer odrzuci decyzję, jeśli etap już się zmienił. */
  const currentStepId = computed(() => {
    const current = toValue(document)
    return current ? getCurrentStep(current.workflow)?.id : undefined
  })

  /** `true` po udanej akceptacji. */
  async function approve(): Promise<boolean> {
    const current = toValue(document)
    const stepId = currentStepId.value
    if (!current || !stepId || isActing.value) return false
    try {
      await approveMutation.mutateAsync({ id: current.id, stepId })
      toast.success('Dokument został zaakceptowany.')
      return true
    } catch (error) {
      toast.error(errorMessage(error, 'Nie udało się zaakceptować dokumentu.'))
      return false
    }
  }

  /**
   * `true` po udanym odrzuceniu (dialog można zamknąć). `stepId` – etap widoczny w chwili
   * otwarcia dialogu.
   */
  async function reject(reason: string, stepId: string | undefined): Promise<boolean> {
    const current = toValue(document)
    if (!current || !stepId || isActing.value) return false
    try {
      await rejectMutation.mutateAsync({ id: current.id, stepId, reason })
      toast.success('Dokument został odrzucony.')
      return true
    } catch (error) {
      toast.error(errorMessage(error, 'Nie udało się odrzucić dokumentu.'))
      return false
    }
  }

  /** Odrzuca obietnicę przy błędzie – formularz zachowuje wtedy treść. */
  async function addComment(body: string): Promise<void> {
    const current = toValue(document)
    if (!current) throw new DocumentActionError('not-found')
    // Inna akcja w toku – przycisk wysyłania jest wtedy zablokowany; treść zostaje w polu.
    if (isActing.value) throw new DocumentActionError('invalid-state')
    try {
      await commentMutation.mutateAsync({ id: current.id, body })
      toast.success('Dodano komentarz.')
    } catch (error) {
      toast.error(errorMessage(error, 'Nie udało się dodać komentarza.'))
      throw error
    }
  }

  // TODO(Faza 3): pobieranie przez autoryzowany endpoint (`GET /documents/:id/file`,
  // `GET /documents/:id/attachments/:attachmentId`) z prywatnego storage.
  function download(): void {
    toast.info('Pobieranie dokumentu jest niedostępne w wersji demonstracyjnej.')
  }

  function downloadAttachment(): void {
    toast.info('Pobieranie załączników jest niedostępne w wersji demonstracyjnej.')
  }

  return {
    canDownload,
    canApprove,
    canReject,
    isActing,
    isRejecting: rejectMutation.isPending,
    currentStepId,
    approve,
    reject,
    addComment,
    download,
    downloadAttachment,
  }
}
