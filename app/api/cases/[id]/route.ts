import { NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { cases } from '@/lib/db/schema'

async function ownerId() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user?.id ?? null
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const userId = await ownerId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await context.params
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid case data.' }, { status: 400 })
  const update: Record<string, unknown> = { updatedAt: new Date() }
  if (typeof body.title === 'string' && body.title.trim() && body.title.length <= 180) update.title = body.title.trim()
  if (typeof body.caseNumber === 'string' && body.caseNumber.length <= 60) update.caseNumber = body.caseNumber.trim()
  if (typeof body.status === 'string' && ['open', 'unsolved', 'solved', 'cold'].includes(body.status)) update.status = body.status
  if (typeof body.incidentDate === 'string' && body.incidentDate.length <= 32 || body.incidentDate === null) update.incidentDate = body.incidentDate
  if (typeof body.location === 'string' && body.location.length <= 180) update.location = body.location.trim()
  if (typeof body.category === 'string' && body.category.length <= 100) update.category = body.category.trim()
  if (typeof body.archived === 'boolean') update.archived = body.archived
  if (body.data && typeof body.data === 'object') update.data = sanitizeDetails(body.data)
  const [record] = await db.update(cases).set(update).where(and(eq(cases.id, id), eq(cases.userId, userId))).returning()
  if (!record) return NextResponse.json({ error: 'Case not found.' }, { status: 404 })
  return NextResponse.json(record)
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const userId = await ownerId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await context.params
  const [deleted] = await db.delete(cases).where(and(eq(cases.id, id), eq(cases.userId, userId))).returning({ id: cases.id })
  if (!deleted) return NextResponse.json({ error: 'Case not found.' }, { status: 404 })
  return NextResponse.json({ success: true })
}

function sanitizeDetails(value: Record<string, unknown>) {
  const text = (key: string, max: number) => typeof value[key] === 'string' ? (value[key] as string).slice(0, max).trim() : ''
  const arr = (key: string, limit: number) => Array.isArray(value[key]) ? (value[key] as unknown[]).slice(0, limit) : []
  return {
    summary: text('summary', 10000), victim: text('victim', 240), investigation: text('investigation', 10000),
    theories: text('theories', 10000), notes: text('notes', 10000), chronology: arr('chronology', 100),
    persons: arr('persons', 100), evidence: arr('evidence', 100), sources: arr('sources', 100),
    relatedCases: arr('relatedCases', 100), keywords: arr('keywords', 40), images: arr('images', 30),
  }
}
