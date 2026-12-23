import type { AxiosResponse } from 'axios'
import { vi } from 'vitest'

import { http } from '@/api/http'

import { countByStatus, filterDocuments, sortDocuments } from '../utils/documentList'
import type { DocumentFilters, DocumentListItem } from '../types'

/** Id z `makeDocument` (`doc-00012`) jako UUID, bo takie zwraca serwer. */
export function toUuid(id: string): string {
  return `00000000-0000-4000-8000-${id.replace(/\D/g, '').padStart(12, '0')}`
}

type Person = DocumentListItem['author']

const toApiPerson = (person: Person) =>
  person && {
    id: person.name,
    name: person.name,
    department: person.department && { id: 'dep', name: person.department },
  }

/** Wiersz listy w kształcie odpowiedzi `/api/documents`. */
export function toApiDocument(document: DocumentListItem) {
  return {
    ...document,
    id: toUuid(document.id),
    modifiedAt: `${document.modifiedAt}+00:00`,
    author: toApiPerson(document.author),
    recipient: toApiPerson(document.recipient),
  }
}

/**
 * Zastępuje `http.get` serwerem list działającym na podanych dokumentach: odczytuje parametry
 * zapytania tak jak `ListDocumentsQuery` w backendzie. Zwraca adresy kolejnych żądań.
 */
export function mockDocumentsServer(source: { documents: readonly DocumentListItem[] }) {
  const requests: string[] = []
  const get = vi.spyOn(http, 'get').mockImplementation(async (url, config) => {
    const params = (config?.params ?? new URLSearchParams()) as URLSearchParams
    const query = params.toString()
    requests.push(query ? `${url}?${query}` : url)
    return { data: respond(url, params) } as AxiosResponse
  })

  function respond(url: string, params: URLSearchParams) {
    if (url === '/documents/facets') {
      const people = source.documents.flatMap(({ recipient }) =>
        recipient ? [recipient.name] : [],
      )
      return {
        total: source.documents.length,
        statuses: countByStatus(source.documents),
        recipients: [...new Set(people)].sort().map((name) => ({ id: name, name })),
      }
    }
    const number = (name: string) => (params.has(name) ? Number(params.get(name)) : null)
    const recipientId = params.get('recipientId')
    const matching = sortDocuments(
      filterDocuments(source.documents, {
        query: params.get('q') ?? '',
        statuses: params.getAll('status'),
        type: params.get('type'),
        subtype: params.get('subtype'),
        registeredFrom: params.get('registeredFrom'),
        registeredTo: params.get('registeredTo'),
        recipient: recipientId ? { id: recipientId, name: recipientId } : null,
        contractorQuery: params.get('contractor') ?? '',
        currency: params.get('currency'),
        valueMin: number('valueMin'),
        valueMax: number('valueMax'),
      } as DocumentFilters),
      params.get('order') === 'asc' ? 'asc' : 'desc',
    )
    const limit = Number(params.get('limit'))
    const offset = Number(params.get('offset') ?? 0)
    return {
      items: matching.slice(offset, offset + limit).map(toApiDocument),
      total: matching.length,
      limit,
      offset,
    }
  }

  return { requests, get }
}
