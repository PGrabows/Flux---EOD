import type { RouteLocationRaw } from 'vue-router'
import type { z } from 'zod'

import type { ErpRequestFormType, ErpTone } from '../types'
import type {
  requestCatalogDataSchema,
  requestCatalogItemSchema,
  requestProcessActorSchema,
  requestProcessKindSchema,
  requestProcessSchema,
  requestProcessSlaSchema,
} from './schemas'

export type RequestCatalogData = z.infer<typeof requestCatalogDataSchema>
export type RequestCatalogItem = z.infer<typeof requestCatalogItemSchema>
export type RequestProcess = z.infer<typeof requestProcessSchema>
export type RequestProcessKind = z.infer<typeof requestProcessKindSchema>
export type RequestProcessActor = z.infer<typeof requestProcessActorSchema>
export type RequestProcessSla = z.infer<typeof requestProcessSlaSchema>

/** Grupa katalogu (nagłówek z licznikiem nad siatką kart). */
export type RequestCatalogGroupId = 'leave' | 'hr' | 'bhp-ideabox'

/** Chip filtra katalogu („Wszystkie”, „Urlopy”, „Kadry”, „BHP”, „IdeaBox”). */
export type RequestCatalogFilter = 'all' | 'leave' | 'hr' | 'bhp' | 'ideabox'

/** Karta rodzaju wniosku gotowa do wyświetlenia. */
export interface RequestCatalogCard {
  type: ErpRequestFormType
  title: string
  description: string
  /** „Akceptacja: przełożony · ok. 1 dzień”. */
  processLabel: string
  tone: ErpTone
  to: RouteLocationRaw
}

/** Grupa kart (tylko niepuste – po filtrowaniu). */
export interface RequestCatalogGroup {
  id: RequestCatalogGroupId
  title: string
  cards: RequestCatalogCard[]
}
