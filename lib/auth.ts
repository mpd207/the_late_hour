import { betterAuth } from 'better-auth'
import { pool } from '@/lib/db'
import { resolveBaseURL, resolveTrustedOrigins } from '@/lib/auth-origin'

export const auth = betterAuth({
  database: pool,
  baseURL: resolveBaseURL(),
  emailAndPassword: { enabled: true, autoSignIn: true },
  trustedOrigins: resolveTrustedOrigins(),
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
  ...(process.env.NODE_ENV === 'development'
    ? { advanced: { defaultCookieAttributes: { sameSite: 'none' as const, secure: true } } }
    : {}),
})
