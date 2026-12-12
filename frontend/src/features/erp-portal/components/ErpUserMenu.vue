<script setup lang="ts">
import { computed } from 'vue'

import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { getInitials } from '@/lib/utils'

import type { ErpNavItem, ErpPortalUser } from '../types'

const props = defineProps<{
  user: ErpPortalUser
  /** Linki menu (już przefiltrowane wg uprawnień). */
  links: readonly ErpNavItem[]
}>()

const emit = defineEmits<{ logout: [] }>()

const initials = computed(() => getInitials(props.user.displayName))
const triggerLabel = computed(() => `Menu użytkownika: ${props.user.displayName}`)

// Styl pozycji z Figmy; stan podświetlenia (hover/klawiatura) = --eod-neutral.
const ITEM_CLASS =
  'rounded-(--eod-radius-xs) px-2.5 py-[9px] text-[13px] leading-4 font-medium text-eod-foreground focus:bg-eod-neutral focus:text-eod-foreground'
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger
      :aria-label="triggerLabel"
      data-testid="erp-user-menu-trigger"
      class="flex shrink-0 items-center gap-2.5 rounded-(--eod-radius-sm) text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Avatar class="size-9">
        <AvatarFallback
          class="bg-eod-primary-soft text-xs font-semibold text-eod-primary-text"
          aria-hidden="true"
        >
          {{ initials }}
        </AvatarFallback>
      </Avatar>
      <span class="hidden min-w-0 flex-col gap-0.5 sm:flex" aria-hidden="true">
        <span class="truncate text-[13px] leading-4 font-semibold text-eod-foreground">
          {{ user.displayName }}
        </span>
        <span class="truncate text-[11px] leading-[13px] text-eod-muted-foreground">
          {{ user.roleLabel }}
        </span>
      </span>
    </DropdownMenuTrigger>

    <DropdownMenuContent
      align="end"
      data-testid="erp-user-menu"
      class="flex w-[248px] flex-col gap-0.5 rounded-(--eod-radius-md) border border-eod-border bg-eod-surface p-2 text-eod-foreground shadow-[0_8px_12px_rgba(0,0,0,0.12)] ring-0 dark:shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
    >
      <DropdownMenuLabel class="flex flex-col gap-0.5 px-2.5 pt-2 pb-2.5">
        <span class="truncate text-[13px] leading-4 font-semibold text-eod-foreground">
          {{ user.displayName }}
        </span>
        <span
          v-if="user.email"
          class="truncate text-xs leading-4 font-normal text-eod-muted-foreground"
        >
          {{ user.email }}
        </span>
      </DropdownMenuLabel>

      <DropdownMenuSeparator class="mx-0 my-0 bg-eod-border" />

      <DropdownMenuItem v-for="link in links" :key="link.id" as-child :class="ITEM_CLASS">
        <RouterLink :to="link.to">{{ link.label }}</RouterLink>
      </DropdownMenuItem>

      <DropdownMenuSeparator v-if="links.length > 0" class="mx-0 my-0 bg-eod-border" />

      <!--
        Kolor z Figmy (#b91c1c) przez --eod-destructive-text: wariant `destructive` prymitywu
        daje --destructive (#dc2626) i czerwone tło podświetlenia, niezgodne z Figmą.
      -->
      <DropdownMenuItem
        :class="[ITEM_CLASS, 'text-eod-destructive-text focus:text-eod-destructive-text']"
        @select="emit('logout')"
      >
        Wyloguj
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
