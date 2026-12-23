import { isAxiosError } from 'axios'

import { getApiErrorCode, isUnknownOutcome } from '@/api/errors'
import { http } from '@/api/http'

import { apiDocumentDetailsSchema } from '../apiSchemas'
import type { DocumentDetails } from '../types'

interface UploadOptions {
  signal?: AbortSignal
  /** Wysłana część pliku, 0–1. */
  onProgress?: (fraction: number) => void
}

async function sendFile(url: string, file: File, { signal, onProgress }: UploadOptions) {
  const body = new FormData()
  body.append('file', file)
  const { data } = await http.post<unknown>(url, body, {
    signal,
    onUploadProgress: ({ progress }) => onProgress?.(progress ?? 0),
  })
  return apiDocumentDetailsSchema.parse(data)
}

/** Dodaje plik; zwraca aktualne szczegóły dokumentu. */
export function uploadAttachment(
  documentId: string,
  file: File,
  options: UploadOptions = {},
): Promise<DocumentDetails> {
  return sendFile(`/documents/${documentId}/attachments`, file, options)
}

/** Nowa wersja istniejącego pliku. */
export function replaceAttachment(
  documentId: string,
  attachmentId: string,
  file: File,
  options: UploadOptions = {},
): Promise<DocumentDetails> {
  return sendFile(`/documents/${documentId}/attachments/${attachmentId}/versions`, file, options)
}

export async function deleteAttachment(
  documentId: string,
  attachmentId: string,
  signal?: AbortSignal,
): Promise<DocumentDetails> {
  const { data } = await http.delete<unknown>(
    `/documents/${documentId}/attachments/${attachmentId}`,
    { signal },
  )
  return apiDocumentDetailsSchema.parse(data)
}

export interface FileFailure {
  message: string
  /** Kolejne pliki też by się nie udały – nie ma sensu ich wysyłać. */
  stopsQueue: boolean
}

export function describeFileFailure(error: unknown): FileFailure {
  const stop = (message: string): FileFailure => ({ message, stopsQueue: true })
  const skip = (message: string): FileFailure => ({ message, stopsQueue: false })
  if (!isAxiosError(error)) return skip('Nie udało się zapisać pliku.')
  if (isUnknownOutcome(error)) return stop('Połączenie zostało przerwane.')
  const code = getApiErrorCode(error)
  if (code === 'upload_limit_reached') {
    return stop('Osiągnięto dzienny limit wysyłania plików. Spróbuj ponownie później.')
  }
  if (code === 'invalid_state') {
    return stop('Dokument ma już maksymalną liczbę plików albo nie można go teraz edytować.')
  }
  switch (error.response?.status) {
    case 401:
      return stop('Sesja wygasła. Zaloguj się ponownie.')
    case 403:
    case 404:
      return stop('Dokument lub plik jest niedostępny albo nie masz do niego uprawnień.')
    case 413:
      return skip('Plik jest za duży.')
    case 422:
      return skip('Zawartość pliku nie odpowiada formatowi PDF, PNG lub JPG.')
    case 507:
      return stop('Na serwerze brakuje miejsca. Skontaktuj się z administratorem.')
    default:
      return skip('Nie udało się zapisać pliku.')
  }
}
