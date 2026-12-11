import { NextResponse } from 'next/server'
import { randomUUID } from 'node:crypto'
import { desc, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { cases } from '@/lib/db/schema'

async function ownerId() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user?.id ?? null
}

export async function GET() {
  const userId = await ownerId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const records = await db.select().from(cases).where(eq(cases.userId, userId)).orderBy(desc(cases.updatedAt))
  return NextResponse.json(records)
}

export async function POST(request: Request) {
  const userId = await ownerId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null)
  if (!body || typeof body.title !== 'string' || !body.title.trim() || body.title.length > 180) {
    return NextResponse.json({ error: 'A case title is required.' }, { status: 400 })
  }
  const status = ['open', 'unsolved', 'solved', 'cold'].includes(body.status) ? body.status : 'open'
  const id = randomUUID()
  const caseNumber = typeof body.caseNumber === 'string' && body.caseNumber.trim().length > 0 && body.caseNumber.trim().length <= 60 ? body.caseNumber.trim() : `LH-${new Date().getFullYear()}-${id.slice(0, 8).toUpperCase()}`
  const details = {
    summary: clean(body.summary, 10000), victim: clean(body.victim, 240),
    chronology: Array.isArray(body.chronology) ? body.chronology.slice(0, 100) : [],
    investigation: clean(body.investigation, 10000), persons: Array.isArray(body.persons) ? body.persons.slice(0, 100) : [],
    evidence: Array.isArray(body.evidence) ? body.evidence.slice(0, 100) : [], theories: clean(body.theories, 10000),
    notes: clean(body.notes, 10000), sources: Array.isArray(body.sources) ? body.sources.slice(0, 100) : [],
    relatedCases: Array.isArray(body.relatedCases) ? body.relatedCases.slice(0, 100) : [],
    keywords: Array.isArray(body.keywords) ? body.keywords.slice(0, 40).map((item: unknown) => clean(item, 60)) : [],
    images: [],
  }
  const [record] = await db.insert(cases).values({
    id, userId, caseNumber, title: body.title.trim(), status,
    incidentDate: typeof body.incidentDate === 'string' && body.incidentDate.length <= 32 ? body.incidentDate : null,
    location: clean(body.location, 180), category: clean(body.category, 100), archived: body.archived === true, data: details,
  }).returning()
  return NextResponse.json(record, { status: 201 })
}

function clean(value: unknown, maxLength: number) {
  return typeof value === 'string' ? value.slice(0, maxLength).trim() : ''
}
