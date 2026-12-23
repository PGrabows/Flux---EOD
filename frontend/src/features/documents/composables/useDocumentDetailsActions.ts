import { useQueryClient } from '@tanstack/vue-query'
import { computed, ref, type MaybeRefOrGetter, toValue } from 'vue'
import { toast } from 'vue-sonner'

import { isDemoMode } from '@/config/demo'
import type { Permission } from '@/config/permissions'
import { useCurrentUser } from '@/features/auth/composables/useCurrentUser'
import { downloadBlob } from '@/lib/download'

import {
  attachmentPreviewUrl,
  documentDetailsQueryKey,
  fetchAttachmentFile,
  useAddDocumentCommentMutation,
  useApproveDocumentMutation,
  useRejectDocumentMutation,
} from '../api/documentDetails'
import { DocumentActionError } from '../errors'
import type { DocumentAttachment, DocumentDetails } from '../types'
import { canDecide, getCurrentStep } from '../utils/workflow'

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof DocumentActionError ? error.message : fallback
}

/**
 * Akcje widoku szczegółów dokumentu: widoczność przycisków i obsługa wyników (toasty).
 *
 * Uprawnienia zalogowanego użytkownika służą wyłącznie UX – serwer sprawdza uprawnienia,
 * dostęp do dokumentu i to, czy użytkownik jest osobą decyzyjną bieżącego etapu.
 */
export function useDocumentDetailsActions(
  document: MaybeRefOrGetter<DocumentDetails | null | undefined>,
) {
  const { user } = useCurrentUser()
  const has = (permission: Permission) => user.value.permissions.includes(permission)

  const isDemo = isDemoMode()
  const queryClient = useQueryClient()

  const approveMutation = useApproveDocumentMutation()
  const rejectMutation = useRejectDocumentMutation()
  const commentMutation = useAddDocumentCommentMutation()

  const isDecisionOpen = computed(() => {
    const current = toValue(document)
    return current ? canDecide(current) : false
  })

  const canDownload = computed(() => has('documents:download'))
  /** Dane demo nie mają plików do pokazania. */
  const canPreview = computed(() => !isDemo && has('documents:preview'))
  const canViewHistory = computed(() => has('workflow:history:view'))
  /** Komentarze nie mają jeszcze backendu. */
  const canComment = isDemo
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

  function previewUrl(attachment: DocumentAttachment): string {
    return attachmentPreviewUrl(toValue(document)?.id ?? '', attachment.id)
  }

  /** Id załączników, które są właśnie pobierane (blokada podwójnego kliknięcia). */
  const downloading = ref<readonly string[]>([])

  async function downloadAttachment(attachment: DocumentAttachment): Promise<void> {
    if (isDemo) {
      toast.info('Pobieranie załączników jest niedostępne w wersji demonstracyjnej.')
      return
    }
    const current = toValue(document)
    if (!current || downloading.value.includes(attachment.id)) return
    downloading.value = [...downloading.value, attachment.id]
    try {
      downloadBlob(await fetchAttachmentFile(current.id, attachment), attachment.fileName)
    } catch {
      toast.error(`Nie udało się pobrać pliku ${attachment.fileName}.`)
      // Plik mógł zniknąć albo sesja wygasła – odświeżenie szczegółów pokaże aktualny stan.
      await queryClient.invalidateQueries({ queryKey: documentDetailsQueryKey(current.id) })
    } finally {
      downloading.value = downloading.value.filter((id) => id !== attachment.id)
    }
  }

  return {
    canDownload,
    canPreview,
    canViewHistory,
    canComment,
    canApprove,
    canReject,
    isActing,
    isRejecting: rejectMutation.isPending,
    currentStepId,
    approve,
    reject,
    addComment,
    previewUrl,
    downloading,
    downloadAttachment,
  }
}
