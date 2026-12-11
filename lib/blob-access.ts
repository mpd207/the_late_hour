import 'server-only'
import { createHash } from 'node:crypto'
import { auth } from '@/lib/auth'
import { isTrustedAppOrigin } from '@/lib/auth-origin'

export async function authorizeFiles(request: Request, operation: 'upload' | 'read' | 'delete') {
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session?.user) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  if ((operation === 'upload' || operation === 'delete') && !(await isTrustedAppOrigin(request))) {
    return Response.json({ error: 'Forbidden' }, { status: 403 })
  }
  const owner = createHash('sha256').update(session.user.id).digest('hex')
  return { userId: session.user.id, prefix: `users/${owner}/` }
}

export function ownsPath(prefix: string, pathname: unknown): pathname is string {
  return typeof pathname === 'string' && pathname.startsWith(prefix) && /^[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,149}$/.test(pathname.slice(prefix.length))
}
