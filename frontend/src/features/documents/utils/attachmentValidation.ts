import { ATTACHMENT_TYPE_LABELS } from '../constants'
import {
  attachmentMimeTypeSchema,
  documentAttachmentSchema,
  MAX_ATTACHMENT_SIZE_BYTES,
} from '../schemas'
import type { AttachmentMimeType } from '../types'

/*
 * Wstępna walidacja plików po stronie klienta (UX). Nazwa, typ i rozmiar pliku to dane
 * niezaufane – serwer i tak sprawdza rzeczywisty content-type, rozmiar i ścieżkę zapisu.
 */

/** Dozwolone rozszerzenia dla każdego typu MIME. */
const EXTENSIONS: Record<AttachmentMimeType, readonly string[]> = {
  'application/pdf': ['.pdf'],
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
}

/** Wartość atrybutu `accept` pola pliku. */
export const ATTACHMENT_ACCEPT = Object.entries(EXTENSIONS)
  .flatMap(([mime, extensions]) => [mime, ...extensions])
  .join(',')

const MAX_SIZE_MB = MAX_ATTACHMENT_SIZE_BYTES / 1024 / 1024
const FORMATS = Object.values(ATTACHMENT_TYPE_LABELS).join(', ')

/** Podpowiedź w strefie upuszczania, np. „PDF, PNG, JPG · maks. 16 MB na plik”. */
export const ATTACHMENT_HINT = `${FORMATS} · maks. ${MAX_SIZE_MB} MB na plik`

export type AttachmentValidationResult =
  { ok: true; mimeType: AttachmentMimeType } | { ok: false; message: string }

/** Sprawdza nazwę, typ (MIME i rozszerzenie muszą się zgadzać) oraz rozmiar pliku. */
export function validateAttachmentFile(
  file: Pick<File, 'name' | 'type' | 'size'>,
): AttachmentValidationResult {
  if (!documentAttachmentSchema.shape.fileName.safeParse(file.name).success) {
    return { ok: false, message: 'Niepoprawna nazwa pliku.' }
  }
  const mime = attachmentMimeTypeSchema.safeParse(file.type)
  const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
  if (!mime.success || !EXTENSIONS[mime.data].includes(extension)) {
    return { ok: false, message: `Nieobsługiwany format pliku (dozwolone: ${FORMATS}).` }
  }
  if (file.size <= 0) return { ok: false, message: 'Plik jest pusty.' }
  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    return { ok: false, message: `Plik przekracza ${MAX_SIZE_MB} MB.` }
  }
  return { ok: true, mimeType: mime.data }
}
