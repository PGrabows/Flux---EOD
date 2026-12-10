import { describe, expect, it } from 'vitest'

import { ERP_REQUEST_FORM_TYPES } from '../../request-form-types'
import { ERP_REQUEST_FORMS, getErpRequestForm } from '../registry'

describe('rejestr formularzy wniosków', () => {
  it('ma wpis z nazwą dla każdego rodzaju (i tylko dla nich)', () => {
    expect(Object.keys(ERP_REQUEST_FORMS).sort()).toEqual([...ERP_REQUEST_FORM_TYPES].sort())
    for (const type of ERP_REQUEST_FORM_TYPES) {
      expect(getErpRequestForm(type).label.length, type).toBeGreaterThan(0)
    }
  })

  it('nazwy formularzy z katalogu i spoza niego', () => {
    expect(getErpRequestForm('leave').label).toBe('Wniosek urlopowy')
    expect(getErpRequestForm('work-time-correction').label).toBe('Korekta czasu pracy')
  })
})
