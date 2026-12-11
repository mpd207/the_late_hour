import { get } from '@vercel/blob'
import { NextRequest, NextResponse } from 'next/server'
import { authorizeFiles, ownsPath } from '@/lib/blob-access'

export async function GET(request: NextRequest) {
  const access = await authorizeFiles(request, 'read')
  if (access instanceof Response) return access
  const pathname = request.nextUrl.searchParams.get('pathname')
  if (!ownsPath(access.prefix, pathname)) return new NextResponse('Not found', { status: 404 })
  try {
    const result = await get(pathname, { access: 'private', ifNoneMatch: request.headers.get('if-none-match') ?? undefined })
    if (!result) return new NextResponse('Not found', { status: 404 })
    if (result.statusCode === 304) return new NextResponse(null, { status: 304, headers: { ETag: result.blob.etag, 'Cache-Control': 'private, no-cache' } })
    const headers = new Headers({ 'Content-Type': result.blob.contentType, 'X-Content-Type-Options': 'nosniff', ETag: result.blob.etag, 'Cache-Control': 'private, no-cache' })
    if (!result.blob.contentType.startsWith('image/')) headers.set('Content-Disposition', `attachment; filename="${pathname.split('/').pop()}"`)
    return new NextResponse(result.stream, { headers })
  } catch {
    return NextResponse.json({ error: 'Unable to read private file.' }, { status: 404 })
  }
}
