import { del } from '@vercel/blob'
import { NextResponse } from 'next/server'
import { authorizeFiles, ownsPath } from '@/lib/blob-access'

export async function DELETE(request: Request) {
  const access = await authorizeFiles(request, 'delete')
  if (access instanceof Response) return access
  const body = await request.json().catch(() => null)
  if (!ownsPath(access.prefix, body?.pathname)) return new NextResponse('Not found', { status: 404 })
  try {
    await del(body.pathname)
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'File could not be deleted.' }, { status: 500 })
  }
}
