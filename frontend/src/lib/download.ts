/** Zapisuje dane jako plik na dysku użytkownika (link z atrybutem `download`). */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  document.body.append(link)
  link.click()
  link.remove()
  // Safari czyta adres dopiero po kliknięciu – natychmiastowe zwolnienie przerywa pobieranie.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/**
 * Pobranie tekstu jako pliku (np. zestawienie CSV) po stronie klienta. BOM – żeby Excel
 * rozpoznał UTF-8 (polskie znaki).
 */
export function downloadTextFile(content: string, fileName: string, mimeType = 'text/csv'): void {
  downloadBlob(new Blob(['﻿', content], { type: `${mimeType};charset=utf-8` }), fileName)
}
