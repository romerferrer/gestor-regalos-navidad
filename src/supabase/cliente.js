import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const clavePublica = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !clavePublica) {
  throw new Error(
    'Faltan las variables de entorno de Supabase. Revisa el archivo .env del proyecto.',
  )
}

export const supabase = createClient(url, clavePublica, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})
