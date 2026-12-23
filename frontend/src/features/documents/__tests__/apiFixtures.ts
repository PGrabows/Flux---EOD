import { toApiDocument } from './documentsServer'
import { makeDocument } from './fixtures'

export const DOCUMENT_ID = '3f1c2a54-7b1e-4c57-9a55-0d6f5f1c2b01'
const PDF_ID = '3f1c2a54-7b1e-4c57-9a55-0d6f5f1c2b02'
const IMAGE_ID = '3f1c2a54-7b1e-4c57-9a55-0d6f5f1c2b03'

export function apiAttachment(kind: 'pdf' | 'image') {
  const isPdf = kind === 'pdf'
  return {
    id: isPdf ? PDF_ID : IMAGE_ID,
    fileName: isPdf ? 'Faktura.pdf' : 'Skan.png',
    mimeType: isPdf ? 'application/pdf' : 'image/png',
    sizeBytes: 2048,
    version: 1,
    uploadedBy: 'Jan Testowy',
    uploadedAt: '2026-10-28T10:00:00+00:00',
  }
}

/** Odpowiedź `GET /api/documents/{id}` – pola można nadpisać. */
export function apiDetails(overrides: Record<string, unknown> = {}) {
  return {
    ...toApiDocument(
      makeDocument({
        title: 'Faktura testowa',
        type: 'invoice',
        subtype: 'vat',
        number: 'DOC-2026-00001',
      }),
    ),
    id: DOCUMENT_ID,
    registeredAt: '2026-10-28',
    createdAt: '2026-10-27T23:30:00+00:00',
    description: 'Opis dokumentu',
    archiveNumber: null,
    externalNumber: 'FV/10/2026/0457',
    documentDate: '2026-10-20',
    finance: {
      currency: 'PLN',
      netAmount: 100.01,
      vatRate: 23,
      vatAmount: 23,
      grossAmount: 123.01,
      paymentDueDate: '2026-11-10',
      poCode: 'PO-2026-0312',
      poAmount: 200.02,
      budgetCode: 'FIN-2026-01',
      budgetNote: 'Pilne',
    },
    parties: [{ role: 'seller', contractorId: 'c1', name: 'Nexora Sp. z o.o.', nip: null }],
    attachments: [apiAttachment('pdf'), apiAttachment('image')],
    rowVersion: 3,
    allowedActions: ['edit'],
    ...overrides,
  }
}
