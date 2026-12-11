import { describe, expect, it } from 'vitest'

import { MAX_ATTACHMENT_SIZE_BYTES } from '../schemas'
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_HINT,
  validateAttachmentFile,
} from '../utils/attachmentValidation'

const file = (name: string, type: string, size = 1024) => ({ name, type, size })

describe('validateAttachmentFile', () => {
  it('przyjmuje PDF, PNG i JPEG (także .jpeg, wielkość liter rozszerzenia bez znaczenia)', () => {
    expect(validateAttachmentFile(file('FV.pdf', 'application/pdf'))).toEqual({
      ok: true,
      mimeType: 'application/pdf',
    })
    expect(validateAttachmentFile(file('skan.PNG', 'image/png')).ok).toBe(true)
    expect(validateAttachmentFile(file('foto.jpeg', 'image/jpeg')).ok).toBe(true)
  })

  it('odrzuca inne formaty i niezgodność typu z rozszerzeniem', () => {
    expect(validateAttachmentFile(file('umowa.docx', 'application/msword'))).toMatchObject({
      ok: false,
    })
    expect(validateAttachmentFile(file('faktura.exe', 'application/pdf')).ok).toBe(false)
    expect(validateAttachmentFile(file('bez-rozszerzenia', 'application/pdf')).ok).toBe(false)
  })

  it('odrzuca pliki puste i większe niż limit', () => {
    expect(validateAttachmentFile(file('a.pdf', 'application/pdf', 0))).toEqual({
      ok: false,
      message: 'Plik jest pusty.',
    })
    expect(
      validateAttachmentFile(file('a.pdf', 'application/pdf', MAX_ATTACHMENT_SIZE_BYTES)).ok,
    ).toBe(true)
    expect(
      validateAttachmentFile(file('a.pdf', 'application/pdf', MAX_ATTACHMENT_SIZE_BYTES + 1)),
    ).toEqual({ ok: false, message: 'Plik przekracza 16 MB.' })
  })

  it('odrzuca nazwy ze ścieżką (dane niezaufane)', () => {
    expect(validateAttachmentFile(file('../etc/a.pdf', 'application/pdf')).ok).toBe(false)
    expect(validateAttachmentFile(file('C:\\a.pdf', 'application/pdf')).ok).toBe(false)
  })

  it('podpowiedź i `accept` wynikają z istniejących stałych', () => {
    expect(ATTACHMENT_HINT).toBe('PDF, PNG, JPG · maks. 16 MB na plik')
    expect(ATTACHMENT_ACCEPT.split(',')).toEqual(
      expect.arrayContaining(['application/pdf', '.pdf', 'image/png', '.png', '.jpg', '.jpeg']),
    )
  })
})
