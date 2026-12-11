import { describe, expect, it } from 'vitest'

import rawBudgets from '@/features/budgets/mocks/budgets.json'
import { budgetDataSchema } from '@/features/budgets/schemas'
import rawDetails from '@/features/documents/mocks/document-details.json'
import rawDocuments from '@/features/documents/mocks/documents.json'
import { documentListSchema } from '@/features/documents/schemas'
import rawMyCenter from '@/features/my-center/mocks/my-center.json'
import { myCenterDataSchema } from '@/features/my-center/schemas'

/**
 * Dane demo kilku feature'ów opisują te same dokumenty. Źródłem prawdy jest lista dokumentów:
 * powiązania (`documentId`) muszą się z nią zgadzać, a dokumenty spoza listy nie mogą
 * udawać dokumentów z listy (ten sam numer albo tytuł).
 */
const documents = documentListSchema.parse(rawDocuments)
const byId = new Map(documents.map((doc) => [doc.id, doc]))
const listNumbers = new Set(documents.map((doc) => doc.number))
const listTitles = new Set(documents.map((doc) => doc.title))
const details = rawDetails as { id: string; finance: { budget: { code: string } | null } | null }[]

const budgets = budgetDataSchema.parse(rawBudgets).budgets
const myCenterItems = myCenterDataSchema.parse(rawMyCenter).items

describe('spójność danych demo z listą dokumentów', () => {
  it('dokumenty budżetów z documentId odpowiadają dokumentom z listy', () => {
    for (const budget of budgets) {
      for (const row of budget.documents.filter((doc) => doc.documentId)) {
        const doc = byId.get(row.documentId!)
        expect(doc, row.documentId!).toBeDefined()
        expect(row.title).toBe(doc!.title)
        expect(row.reference).toBe(doc!.number)
        expect(row.contractor).toBe(doc!.contractor?.name)
        expect(row.grossAmount).toBe(doc!.value?.amount)
        const budgetCode = details.find((d) => d.id === doc!.id)?.finance?.budget?.code
        expect(budgetCode, row.documentId!).toBe(budget.code)
      }
    }
  })

  it('każdy dokument z listy przypisany do budżetu jest w wierszach tego budżetu', () => {
    for (const record of details.filter((d) => d.finance?.budget)) {
      const budget = budgets.find((b) => b.code === record.finance!.budget!.code)
      expect(budget, record.id).toBeDefined()
      expect(budget!.documents.map((doc) => doc.documentId)).toContain(record.id)
    }
  })

  it('dokumenty budżetów spoza listy nie kolidują z numerami ani tytułami z listy', () => {
    for (const row of budgets.flatMap((budget) => budget.documents)) {
      if (row.documentId) continue
      expect(listNumbers.has(row.reference), row.reference).toBe(false)
      expect(listTitles.has(row.title), row.title).toBe(false)
      expect(listTitles.has(`Faktura ${row.reference}`), row.reference).toBe(false)
    }
  })

  it('sprawy Mojego centrum z documentId odpowiadają dokumentom z listy', () => {
    for (const item of myCenterItems.filter((it) => it.documentId)) {
      const doc = byId.get(item.documentId!)
      expect(doc, item.documentId!).toBeDefined()
      expect(item.documentNumber).toBe(doc!.number)
      expect(item.title).toBe(doc!.title)
      if (item.amount !== undefined) expect(item.amount).toBe(doc!.value?.amount)
    }
  })

  it('sprawy Mojego centrum bez documentId wskazują numery spoza listy', () => {
    for (const item of myCenterItems.filter((it) => !it.documentId)) {
      expect(listNumbers.has(item.documentNumber), item.documentNumber).toBe(false)
      expect(listTitles.has(item.title), item.title).toBe(false)
    }
  })

  it('ten sam numer dokumentu spoza listy oznacza w budżetach i Moim centrum ten sam dokument', () => {
    const titles = new Map<string, string>()
    const rows = [
      ...budgets.flatMap((b) => b.documents.map((d) => [d.reference, d.title] as const)),
      ...myCenterItems.map((it) => [it.documentNumber, it.title] as const),
    ].filter(([number]) => number.startsWith('DOC-') && !listNumbers.has(number))
    for (const [number, title] of rows) {
      expect(titles.get(number) ?? title, number).toBe(title)
      titles.set(number, title)
    }
  })
})
