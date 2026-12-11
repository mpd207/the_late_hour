import 'server-only'

function exactOrigin(value: string | undefined) {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.origin
  } catch {
    return null
  }
}

export function resolveBaseURL() {
  return process.env.BETTER_AUTH_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` :
      process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : process.env.V0_RUNTIME_URL)
}

export function resolveTrustedOrigins() {
  const configured = (process.env.BETTER_AUTH_TRUSTED_ORIGINS || '').split(',').map((value) => exactOrigin(value.trim())).filter((value): value is string => Boolean(value))
  const development = process.env.NODE_ENV === 'development'
    ? ['http://localhost:3000', process.env.V0_RUNTIME_URL, process.env.V0_DEV_APP_URL, process.env.V0_BUILD_URL, process.env.V0_SANDBOX_URL].map(exactOrigin).filter((value): value is string => Boolean(value))
    : []
  const production = process.env.NODE_ENV === 'production'
    ? [process.env.VERCEL_URL && `https://${process.env.VERCEL_URL}`, process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`].map(exactOrigin).filter((value): value is string => Boolean(value))
    : []
  const canonical = exactOrigin(resolveBaseURL())
  return [...new Set([...configured, ...development, ...production, ...(canonical ? [canonical] : [])])]
}

export async function isTrustedAppOrigin(request: Request) {
  const origin = request.headers.get('origin')
  return Boolean(origin && origin !== 'null' && resolveTrustedOrigins().includes(origin))
}
