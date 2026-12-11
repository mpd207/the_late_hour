import { NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { boards } from '@/lib/db/schema'

async function ownerId() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user?.id ?? null
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const userId = await ownerId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await context.params
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid board data.' }, { status: 400 })
  const update: Record<string, unknown> = { updatedAt: new Date() }
  if (typeof body.title === 'string' && body.title.trim().length <= 120) update.title = body.title.trim()
  if (Array.isArray(body.nodes) && body.nodes.length <= 250 && JSON.stringify(body.nodes).length <= 900_000) update.nodes = body.nodes
  if (Array.isArray(body.edges) && body.edges.length <= 500 && JSON.stringify(body.edges).length <= 300_000) update.edges = body.edges
  const [board] = await db.update(boards).set(update).where(and(eq(boards.id, id), eq(boards.userId, userId))).returning()
  if (!board) return NextResponse.json({ error: 'Board not found.' }, { status: 404 })
  return NextResponse.json(board)
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const userId = await ownerId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await context.params
  const [deleted] = await db.delete(boards).where(and(eq(boards.id, id), eq(boards.userId, userId))).returning({ id: boards.id })
  if (!deleted) return NextResponse.json({ error: 'Board not found.' }, { status: 404 })
  return NextResponse.json({ success: true })
}
