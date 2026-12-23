import { VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import 'vue-sonner/style.css'
import './style.css'

import App from '@/App.vue'
import { queryClient } from '@/api/queryClient'
import { installSessionExpiryHandler } from '@/features/auth'
import { router } from '@/router'

// 401 `session_expired` z API w trakcie pracy → ekran logowania z komunikatem.
installSessionExpiryHandler(router)

createApp(App).use(createPinia()).use(router).use(VueQueryPlugin, { queryClient }).mount('#app')
