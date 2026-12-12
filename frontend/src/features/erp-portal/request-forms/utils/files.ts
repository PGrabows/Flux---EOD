import { z } from 'zod'

import { formatPlAmount } from '@/lib/format'

/*
 * Załączniki formularzy wniosków (Figma: „PDF, DOCX, XLSX, JPG, PNG · maks. 25 MB na plik”).
 * Kontrola po stronie klienta to tylko UX – serwer sprawdza rozmiar, rzeczywisty typ treści
 * i nazwę pliku (dane niezaufane).
 */

/** Dozwolone rozszerzenia → typy MIME (pusty lub ogólny `file.type` – decyduje rozszerzenie). */
export const ERP_UPLOAD_TYPES = {
  pdf: ['application/pdf'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  png: ['image/png'],
} as const satisfies Record<string, readonly string[]>

export const ERP_UPLOAD_MAX_FILE_BYTES = 25 * 1024 * 1024
export const ERP_UPLOAD_MAX_FILES = 10

/** Wartość `accept` pola pliku (podpowiedź okna wyboru – nie zastępuje walidacji). */
export const ERP_UPLOAD_ACCEPT = Object.entries(ERP_UPLOAD_TYPES)
  .flatMap(([extension, mimes]) => [`.${extension}`, ...mimes])
  .filter((value, index, all) => all.indexOf(value) === index)
  .join(',')

export const ERP_UPLOAD_HINT = 'PDF, DOCX, XLSX, JPG, PNG · maks. 25 MB na plik'

export type ErpUploadRejection = 'type' | 'size' | 'empty' | 'duplicate' | 'limit'

export interface ErpUploadRejected {
  name: string
  reason: ErpUploadRejection
}

const REJECTION_MESSAGES: Record<ErpUploadRejection, string> = {
  type: 'niedozwolony typ pliku (dozwolone: PDF, DOCX, XLSX, JPG, PNG)',
  size: 'plik większy niż 25 MB',
  empty: 'pusty plik',
  duplicate: 'plik już dodany',
  limit: `można dodać najwyżej ${ERP_UPLOAD_MAX_FILES} plików`,
}

/** „raport.exe – niedozwolony typ pliku (…)”. */
export function describeErpUploadRejection(rejected: ErpUploadRejected): string {
  return `${rejected.name} – ${REJECTION_MESSAGES[rejected.reason]}`
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
}

/**
 * Typy ogólne – przeglądarka/system nie rozpoznał pliku (np. DOCX/XLSX to archiwa ZIP, część
 * systemów zgłasza je jako `application/zip`). Traktowane jak brak typu – decyduje rozszerzenie.
 */
const GENERIC_MIME_TYPES: ReadonlySet<string> = new Set([
  'application/octet-stream',
  'application/zip',
  'application/x-zip-compressed',
])

/** Niestandardowe nazwy typów spotykane w przeglądarkach i systemach → typ kanoniczny. */
const MIME_ALIASES: Readonly<Record<string, string>> = {
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'application/x-pdf': 'application/pdf',
}

/** Typ MIME pliku do porównania (`''` – brak albo typ ogólny). */
function normalizedMimeOf(file: File): string {
  const type = file.type.trim().toLowerCase()
  if (!type || GENERIC_MIME_TYPES.has(type)) return ''
  return MIME_ALIASES[type] ?? type
}

/** Powód odrzucenia pojedynczego pliku albo `null` (plik dozwolony). */
export function getErpUploadRejection(
  file: File,
): Exclude<ErpUploadRejection, 'duplicate' | 'limit'> | null {
  const extension = extensionOf(file.name)
  if (!(extension in ERP_UPLOAD_TYPES)) return 'type'
  const mimes: readonly string[] = ERP_UPLOAD_TYPES[extension as keyof typeof ERP_UPLOAD_TYPES]
  const mime = normalizedMimeOf(file)
  if (mime && !mimes.includes(mime)) return 'type'
  if (file.size === 0) return 'empty'
  if (file.size > ERP_UPLOAD_MAX_FILE_BYTES) return 'size'
  return null
}

const fileKey = (file: File) => `${file.name}/${file.size}/${file.lastModified}`

/**
 * Dołącza nowe pliki do listy: odrzuca niedozwolone, duplikaty (nazwa, rozmiar, data) i ponad
 * limit liczby plików. Zwraca nową listę i odrzucone pliki z powodem.
 */
export function addErpUploadFiles(
  current: readonly File[],
  incoming: Iterable<File>,
): { files: File[]; rejected: ErpUploadRejected[] } {
  const files = [...current]
  const keys = new Set(files.map(fileKey))
  const rejected: ErpUploadRejected[] = []
  for (const file of incoming) {
    const reason =
      getErpUploadRejection(file) ??
      (keys.has(fileKey(file)) ? 'duplicate' : null) ??
      (files.length >= ERP_UPLOAD_MAX_FILES ? 'limit' : null)
    if (reason) {
      rejected.push({ name: file.name, reason })
      continue
    }
    files.push(file)
    keys.add(fileKey(file))
  }
  return { files, rejected }
}

/** Rozmiar pliku: „820 KB”, „2,4 MB”. */
export function formatErpFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${formatPlAmount(Math.round((bytes / (1024 * 1024)) * 10) / 10)} MB`
}

/** Schemat pola załączników w formularzu (lista plików po walidacji strefy uploadu). */
export const erpUploadFilesSchema = z
  .array(z.instanceof(File))
  .max(ERP_UPLOAD_MAX_FILES, `Można dodać najwyżej ${ERP_UPLOAD_MAX_FILES} plików`)
  .refine((files) => files.every((file) => getErpUploadRejection(file) === null), {
    message: 'Usuń niedozwolone pliki',
  })
