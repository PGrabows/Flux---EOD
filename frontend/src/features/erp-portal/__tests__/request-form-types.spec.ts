import { describe, expect, it } from 'vitest'

import { createTestRouter } from '@/test/router'

import { erpRequestFormRoute } from '../constants'
import {
  ERP_REQUEST_FORM_TYPES,
  isErpRequestFormType,
  parseRequestFormVariant,
} from '../request-form-types'

describe('rodzaje i warianty formularzy wniosków', () => {
  it('rozpoznaje znane rodzaje', () => {
    expect(ERP_REQUEST_FORM_TYPES.every(isErpRequestFormType)).toBe(true)
    expect(isErpRequestFormType('generic')).toBe(false)
    expect(isErpRequestFormType(['leave'])).toBe(false)
  })

  it('parsuje `?variant=` tylko dla rodzajów z wariantami, z fallbackiem na null', () => {
    expect(parseRequestFormVariant('certificate', 'salary')).toBe('salary')
    expect(parseRequestFormVariant('certificate', 'employment')).toBe('employment')
    expect(parseRequestFormVariant('certificate', 'bonus')).toBeNull()
    expect(parseRequestFormVariant('certificate', ['salary'])).toBeNull()
    expect(parseRequestFormVariant('certificate', undefined)).toBeNull()
    expect(parseRequestFormVariant('leave', 'salary')).toBeNull()
  })

  it('erpRequestFormRoute: wariant w query tylko gdy podany', async () => {
    const router = await createTestRouter('/erp-portal/requests')
    expect(router.resolve(erpRequestFormRoute('leave')).fullPath).toBe(
      '/erp-portal/requests/new/leave',
    )
    expect(router.resolve(erpRequestFormRoute('certificate')).fullPath).toBe(
      '/erp-portal/requests/new/certificate',
    )
    expect(router.resolve(erpRequestFormRoute('certificate', { variant: 'salary' })).fullPath).toBe(
      '/erp-portal/requests/new/certificate?variant=salary',
    )
    // @ts-expect-error – rodzaj bez wariantów nie przyjmuje `variant`.
    erpRequestFormRoute('leave', { variant: 'salary' })
    // @ts-expect-error – nieznany wariant zaświadczenia.
    erpRequestFormRoute('certificate', { variant: 'bonus' })
  })
})
