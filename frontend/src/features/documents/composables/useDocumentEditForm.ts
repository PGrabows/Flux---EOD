import { useQueryClient } from '@tanstack/vue-query'
import { computed, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'

import { getApiErrorCode } from '@/api/errors'

import {
  type DocumentFormDictionaries,
  fetchDocumentFormDictionaries,
  documentFormDictionariesQueryKey,
  useDocumentFormDictionariesQuery,
} from '../api/documentCreate'
import { documentDetailsQueryKey, documentHistoryQueryKey } from '../api/documentDetails'
import { fetchEditableDocument, updateDocument } from '../api/documentEdit'
import { documentsQueryKey } from '../api/documents'
import type { EditableDocument } from '../apiSchemas'
import { CURRENCY_OPTIONS, DOCUMENT_SUBTYPE_LABELS, DOCUMENT_TYPE_LABELS } from '../constants'
import type { DocumentFormFieldName, DocumentFormValues } from '../documentFormSchema'
import type { DocumentDetails, DocumentSubtype, DocumentType } from '../types'
import type { AttachmentDraft } from '../utils/documentCreate'
import {
  getChangedPayload,
  mergeFormValues,
  toDocumentPayload,
  toFormValues,
} from '../utils/documentForm'
import { type FileOperation, useAttachmentQueue } from './useAttachmentQueue'
import { useDocumentForm } from './useDocumentForm'
import { useSaveGuard } from './useSaveGuard'

export interface EditConflict {
  /** Pola zmienione przez obie osoby, z wartością zapisaną na serwerze. */
  fields: { label: string; saved: string }[]
}

/**
 * Edycja zapisanego dokumentu: `PATCH` tylko ze zmienionymi polami, potem operacje na plikach.
 * Gdy ktoś zapisał dokument w międzyczasie, wpis użytkownika zostaje w formularzu, a pozostałe
 * pola dostają aktualne wartości – użytkownik sprawdza je i zapisuje ponownie.
 */
export function useDocumentEditForm({
  document,
  dictionaries,
  onInvalid,
  onConflict,
}: {
  document: EditableDocument
  /** Wczytane przed otwarciem formularza – etykiety kontrahentów są wartościami pól. */
  dictionaries: DocumentFormDictionaries
  onInvalid?: () => void
  onConflict?: () => void
}) {
  const queryClient = useQueryClient()
  const router = useRouter()

  const dictionariesQuery = useDocumentFormDictionariesQuery()
  const original = shallowRef(document)
  const savedValues = shallowRef(toFormValues(document, dictionaries.contractors))
  const form = useDocumentForm({
    dictionaries: computed(() => dictionariesQuery.data.value ?? dictionaries),
    initialValues: savedValues.value,
    original,
  })
  const { attachments, handleSubmit, setValues, values } = form

  const existingFiles = computed(() => original.value.attachments)
  const removedFiles = ref<string[]>([])
  const replacedFiles = ref<Record<string, AttachmentDraft>>({})

  const queue = useAttachmentQueue()
  const isSaving = ref(false)
  /** Dane zapisane – formularza nie da się już zmienić; mogą trwać operacje na plikach. */
  const isSaved = ref(false)
  const conflict = shallowRef<EditConflict | null>(null)
  useSaveGuard(() => isSaving.value || queue.isRunning.value)

  function displayValue(field: DocumentFormFieldName, value: string): string {
    if (value === '') return '(puste)'
    if (field === 'type') return DOCUMENT_TYPE_LABELS[value as DocumentType]
    if (field === 'subtype') return DOCUMENT_SUBTYPE_LABELS[value as DocumentSubtype]
    if (field === 'recipient') {
      return form.recipients.value.find(({ id }) => id === value)?.name ?? value
    }
    if (field === 'vatRate') return `${value}%`
    return CURRENCY_OPTIONS.find((option) => option.value === value)?.label ?? value
  }

  async function mergeNewerVersion() {
    const [fresh, freshDictionaries] = await Promise.all([
      fetchEditableDocument(document.id),
      queryClient.fetchQuery({
        queryKey: documentFormDictionariesQueryKey,
        queryFn: () => fetchDocumentFormDictionaries(),
      }),
    ])
    if (!fresh) {
      toast.error('Dokument nie jest już dostępny.')
      return
    }
    if (!fresh.allowedActions.includes('edit')) {
      toast.error('Dokumentu nie można już edytować w obecnym stanie.')
      return
    }
    const freshValues = toFormValues(fresh, freshDictionaries.contractors)
    const merged = mergeFormValues(savedValues.value, { ...values }, freshValues)
    original.value = fresh
    savedValues.value = freshValues
    setValues(merged.values)
    // Plików usuniętych przez kogoś innego nie da się już usunąć ani zamienić.
    const fileIds = new Set(fresh.attachments.map(({ id }) => id))
    removedFiles.value = removedFiles.value.filter((id) => fileIds.has(id))
    replacedFiles.value = Object.fromEntries(
      Object.entries(replacedFiles.value).filter(([id]) => fileIds.has(id)),
    )
    conflict.value = {
      fields: merged.conflicts.map((field) => ({
        label: form.fieldLabel(field),
        saved: displayValue(field, freshValues[field]),
      })),
    }
    onConflict?.()
  }

  async function onSaveError(error: unknown) {
    const code = getApiErrorCode(error)
    if (code === 'stale_version') {
      try {
        await mergeNewerVersion()
      } catch {
        toast.error(
          'Ktoś zmienił dokument, ale nie udało się wczytać nowej wersji. Zapisz ponownie.',
        )
      }
    } else if (code === 'invalid_state') {
      toast.error('Dokumentu nie można już edytować w obecnym stanie.')
    } else if (['not_found', 'permission_denied'].includes(code ?? '')) {
      toast.error('Dokument nie jest już dostępny albo nie masz uprawnień do jego edycji.')
    } else if (form.showServerErrors(error)) {
      toast.error('Popraw zaznaczone pola.')
      onInvalid?.()
    } else toast.error('Nie udało się zapisać zmian. Spróbuj ponownie.')
  }

  function getFileOperations(): FileOperation[] {
    const operations: FileOperation[] = attachments.value.map(({ id, fileName, file }) => ({
      id,
      kind: 'add',
      fileName,
      file,
    }))
    for (const { id, fileName } of existingFiles.value) {
      const replacement = replacedFiles.value[id]
      if (removedFiles.value.includes(id)) {
        operations.push({ id, kind: 'delete', fileName, attachmentId: id })
      } else if (replacement) {
        operations.push({
          id,
          kind: 'replace',
          fileName: replacement.fileName,
          file: replacement.file,
          attachmentId: id,
        })
      }
    }
    return operations
  }

  /** Zapis zmienionych pól; bez zmian – aktualne szczegóły bez żądania `PATCH`. */
  async function saveFields(formValues: DocumentFormValues): Promise<DocumentDetails | null> {
    const contractors = form.contractors.value
    const changes = getChangedPayload(
      toDocumentPayload(savedValues.value, contractors, original.value),
      toDocumentPayload(formValues, contractors, original.value),
    )
    if (Object.keys(changes).length === 0) return null
    const details = await updateDocument(document.id, original.value.rowVersion, changes)
    queryClient.setQueryData(documentDetailsQueryKey(document.id), details)
    void queryClient.invalidateQueries({ queryKey: documentsQueryKey })
    void queryClient.invalidateQueries({ queryKey: documentHistoryQueryKey(document.id) })
    return details
  }

  async function goToDetails() {
    await router.push({ name: 'document-details', params: { id: document.id } })
  }

  const submit = handleSubmit(async (formValues) => {
    let details: DocumentDetails | null
    try {
      details = await saveFields(formValues)
    } catch (error) {
      await onSaveError(error)
      return
    }
    isSaved.value = true
    const operations = getFileOperations()
    if (operations.length > 0) {
      if (!(await queue.start(details ?? original.value, operations))) return
    }
    isSaving.value = false
    if (details || operations.length > 0) toast.success('Zapisano zmiany.')
    else toast.info('Nie było zmian do zapisania.')
    await goToDetails()
  }, onInvalid)

  async function save() {
    if (isSaving.value || isSaved.value) return
    isSaving.value = true
    conflict.value = null
    try {
      await submit()
    } finally {
      isSaving.value = false
    }
  }

  async function retryFiles() {
    if (!(await queue.retry())) return
    toast.success('Zapisano zmiany.')
    await goToDetails()
  }

  return {
    ...form,
    original,
    existingFiles,
    removedFiles,
    replacedFiles,
    conflict,
    save,
    isSaving,
    isSaved,
    queue,
    retryFiles,
    goToDetails,
  }
}
