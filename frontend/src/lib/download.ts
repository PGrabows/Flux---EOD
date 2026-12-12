/**
 * Pobranie tekstu jako pliku (np. zestawienie CSV) po stronie klienta. BOM – żeby Excel
 * rozpoznał UTF-8 (polskie znaki).
 */
export function downloadTextFile(content: string, fileName: string, mimeType = 'text/csv'): void {
  const blob = new Blob(['﻿', content], { type: `${mimeType};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
