import { put } from '@vercel/blob'
import { and, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { randomUUID } from 'node:crypto'
import { db } from '@/lib/db'
import { cases } from '@/lib/db/schema'
import { authorizeFiles } from '@/lib/blob-access'

export async function POST(request: Request) {
  const access = await authorizeFiles(request, 'upload')
  if (access instanceof Response) return access
  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  const caseId = form?.get('caseId')
  if (!(file instanceof File) || typeof caseId !== 'string' || file.size === 0 || file.size > 4 * 1024 * 1024) {
    return NextResponse.json({ error: 'Choose an image up to 4 MiB and a case file.' }, { status: 400 })
  }
  const [record] = await db.select({ id: cases.id }).from(cases).where(and(eq(cases.id, caseId), eq(cases.userId, access.userId))).limit(1)
  if (!record) return NextResponse.json({ error: 'Case not found.' }, { status: 404 })
  const bytes = new Uint8Array(await file.arrayBuffer())
  const type = validFileType(file.type, bytes)
  if (!type) return NextResponse.json({ error: 'Only verified JPEG, PNG, WebP, or PDF files are accepted.' }, { status: 415 })
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80).replace(/^\.+/, '') || 'evidence'
  const pathname = `${access.prefix}case-${caseId}-${randomUUID()}-${safeName}`
  try {
    const blob = await put(pathname, new Blob([bytes], { type }), {
      access: 'private', contentType: type, addRandomSuffix: false, allowOverwrite: false,
    })
    return NextResponse.json({ pathname: blob.pathname, name: safeName, type }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Upload unavailable. Check private Blob storage configuration.' }, { status: 503 })
  }
}

function validFileType(declared: string, bytes: Uint8Array) {
  if (declared === 'image/png' && bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)) return declared
  if (declared === 'image/jpeg' && bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return declared
  if (declared === 'image/webp' && bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return declared
  if (declared === 'application/pdf' && bytes.length >= 5 && String.fromCharCode(...bytes.slice(0, 5)) === '%PDF-') return declared
  return null
}
