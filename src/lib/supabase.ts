import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ktmunleunrjknexjavie.supabase.co'
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt0bXVubGV1bnJqa25leGphdmllIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDk3OTMxMjksImV4cCI6MjA2NTM2OTEyOX0.PJgidlDnN6jKyIZdaL1sfBV0zauKku1yd0TTtghgh3M'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
