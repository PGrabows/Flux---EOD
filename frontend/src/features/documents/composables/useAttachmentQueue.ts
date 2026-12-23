import { useQueryClient } from '@tanstack/vue-query'
import { computed, onScopeDispose, readonly, ref } from 'vue'

import { getApiErrorCode, isUnknownOutcome } from '@/api/errors'

import {
  deleteAttachment,
  describeFileFailure,
  replaceAttachment,
  uploadAttachment,
} from '../api/attachments'
import {
  documentDetailsQueryKey,
  documentHistoryQueryKey,
  fetchDocumentDetails,
} from '../api/documentDetails'
import { documentsQueryKey } from '../api/documents'
import type { DocumentDetails } from '../types'

export type FileOperation =
  | { id: string; kind: 'add'; fileName: string; file: File }
  | { id: string; kind: 'replace'; fileName: string; file: File; attachmentId: string }
  | { id: string; kind: 'delete'; fileName: string; attachmentId: string }

export interface FileTask {
  operation: FileOperation
  status: 'waiting' | 'running' | 'done' | 'failed'
  /** Wysłana część pliku, 0–1. */
  progress: number
  error?: string
  /** Serwer mógł zapisać plik mimo błędu – sprawdzamy to przed ponowieniem. */
  isUncertain?: boolean
}

const MAX_CONFLICT_RETRIES = 2

/**
 * Operacje na plikach zapisanego dokumentu, jedna po drugiej: każda podnosi wersję dokumentu,
 * więc równoległe kończyłyby się konfliktem. Nieudane można ponowić bez wysyłania pozostałych.
 */
export function useAttachmentQueue() {
  const queryClient = useQueryClient()
  const tasks = ref<FileTask[]>([])
  const isRunning = ref(false)
  const hasFailed = computed(() => tasks.value.some((task) => task.status === 'failed'))

  const abort = new AbortController()
  onScopeDispose(() => abort.abort())

  let documentId = ''
  /** Id załączników znanych przed bieżącą operacją – do rozpoznania pliku zapisanego mimo błędu. */
  let knownIds = new Set<string>()

  function onDetails(details: DocumentDetails) {
    knownIds = new Set(details.attachments.map(({ id }) => id))
    queryClient.setQueryData(documentDetailsQueryKey(details.id), details)
  }

  async function perform(task: FileTask): Promise<void> {
    const { operation } = task
    const options = {
      signal: abort.signal,
      onProgress: (fraction: number) => {
        task.progress = fraction
      },
    }
    if (operation.kind === 'delete') {
      try {
        onDetails(await deleteAttachment(documentId, operation.attachmentId, abort.signal))
      } catch (error) {
        // Plik już usunięto (np. poprzednia próba bez odpowiedzi) – cel osiągnięty.
        const details =
          getApiErrorCode(error) === 'not_found' ? await fetchDocumentDetails(documentId) : null
        if (!details) throw error
        onDetails(details)
      }
      return
    }
    if (operation.kind === 'replace') {
      onDetails(
        await replaceAttachment(documentId, operation.attachmentId, operation.file, options),
      )
      return
    }
    if (task.isUncertain) {
      const details = await fetchDocumentDetails(documentId, abort.signal)
      const isSaved = details?.attachments.some(
        ({ id, fileName, sizeBytes }) =>
          !knownIds.has(id) &&
          fileName === operation.fileName.normalize('NFC') &&
          sizeBytes === operation.file.size,
      )
      if (details && isSaved) {
        onDetails(details)
        return
      }
      task.isUncertain = false
    }
    onDetails(await uploadAttachment(documentId, operation.file, options))
  }

  /** `true`, gdy kolejka może iść dalej. */
  async function runTask(task: FileTask): Promise<boolean> {
    task.status = 'running'
    task.error = undefined
    for (let attempt = 0; ; attempt += 1) {
      task.progress = 0
      try {
        await perform(task)
        task.status = 'done'
        return true
      } catch (error) {
        // Ktoś zmienił dokument w trakcie wysyłania – plik niczego nie nadpisuje, więc ponawiamy.
        if (getApiErrorCode(error) === 'stale_version' && attempt < MAX_CONFLICT_RETRIES) continue
        const { message, stopsQueue } = describeFileFailure(error)
        task.status = 'failed'
        task.error = message
        task.isUncertain ||= isUnknownOutcome(error)
        return !stopsQueue
      }
    }
  }

  async function run(pending: FileTask[]): Promise<boolean> {
    isRunning.value = true
    for (const task of pending) task.status = 'waiting'
    let canContinue = true
    for (const task of pending) {
      if (abort.signal.aborted) break
      if (canContinue) canContinue = await runTask(task)
      else Object.assign(task, { status: 'failed', error: 'Nie wysłano.' })
    }
    isRunning.value = false
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: documentsQueryKey }),
      queryClient.invalidateQueries({ queryKey: documentHistoryQueryKey(documentId) }),
    ])
    return !abort.signal.aborted && !hasFailed.value
  }

  /** `true`, gdy wszystkie operacje się udały. Usunięcia idą pierwsze, żeby zwolnić limit plików. */
  function start(
    details: { id: string; attachments: readonly { id: string }[] },
    operations: readonly FileOperation[],
  ) {
    documentId = details.id
    knownIds = new Set(details.attachments.map(({ id }) => id))
    const order = { delete: 0, replace: 1, add: 2 }
    tasks.value = [...operations]
      .sort((a, b) => order[a.kind] - order[b.kind])
      .map((operation) => ({ operation, status: 'waiting', progress: 0 }))
    return run(tasks.value)
  }

  function retry(): Promise<boolean> {
    if (isRunning.value) return Promise.resolve(false)
    return run(tasks.value.filter((task) => task.status === 'failed'))
  }

  return { tasks: readonly(tasks), isRunning: readonly(isRunning), hasFailed, start, retry }
}
