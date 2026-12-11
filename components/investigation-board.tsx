'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  addEdge, Background, Controls, Handle, MiniMap, Position, ReactFlow, ReactFlowProvider,
  useEdgesState, useNodesState, useReactFlow, type Connection, type Edge, type Node,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Plus, Save, Trash2 } from 'lucide-react'

type BoardRecord = { id: string; title: string; nodes: Node[]; edges: Edge[] }
type CaseRecord = { id: string; title: string; caseNumber: string; data?: { images?: { pathname: string; name: string; type: string }[] } }

function NoteNode({ id, data }: { id: string; data: Record<string, unknown> }) {
  const { updateNodeData, deleteElements } = useReactFlow()
  return <div className="board-note"><Handle type="target" position={Position.Left} aria-label="Connection input" /><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}><small>{String(data.kind || 'Evidence note')}</small><button type="button" aria-label="Delete this board card" onClick={(event) => { event.stopPropagation(); void deleteElements({ nodes: [{ id }] }) }} style={{ border: 0, padding: 0, color: 'var(--blood)', background: 'transparent' }}><Trash2 size={13} /></button></div>{typeof data.imagePath === 'string' && <img src={`/api/file?pathname=${encodeURIComponent(data.imagePath)}`} alt={String(data.label || 'Evidence photograph')} style={{ width: '100%', maxHeight: 120, objectFit: 'cover', marginBottom: 6 }} />}<input aria-label={`Edit ${String(data.kind || 'evidence note')}`} value={String(data.label || '')} maxLength={300} onChange={(event) => updateNodeData(id, { label: event.target.value })} style={{ width: '100%', border: 0, borderBottom: '1px solid rgb(56 41 31 / 35%)', outline: 0, background: 'transparent', color: 'var(--ink)' }} /><Handle type="source" position={Position.Right} aria-label="Connection output" /></div>
}

const nodeTypes = { paperNote: NoteNode }

export function InvestigationBoard({ boards, cases, onCreate, onMutate }: {
  boards: BoardRecord[]
  cases: CaseRecord[]
  onCreate: () => Promise<BoardRecord | undefined>
  onMutate: () => void
}) {
  const [selectedId, setSelectedId] = useState(boards[0]?.id || '')
  const [notice, setNotice] = useState('')
  const [attachmentCaseId, setAttachmentCaseId] = useState('')
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const selected = boards.find((board) => board.id === selectedId) || boards[0]
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(selected?.nodes || [])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(selected?.edges || [])
  const [boardTitle, setBoardTitle] = useState(selected?.title || '')

  useEffect(() => {
    setSelectedId((current) => boards.some((board) => board.id === current) ? current : boards[0]?.id || '')
  }, [boards])

  useEffect(() => {
    if (!selected) return
    setNodes(selected.nodes || [])
    setEdges(selected.edges || [])
    setBoardTitle(selected.title)
  }, [selectedId])

  const onConnect = useCallback((connection: Connection) => setEdges((current) => addEdge({ ...connection, animated: false, style: { stroke: '#783b32', strokeWidth: 2 } }, current)), [setEdges])

  async function persist() {
    if (!selected) return
    const response = await fetch(`/api/boards/${selected.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: boardTitle, nodes, edges }),
    })
    if (!response.ok) { setNotice('The board could not be saved.'); return }
    setNotice('Board saved to the archive.')
    onMutate()
    window.setTimeout(() => setNotice(''), 2500)
  }

  function addNode(kind: string, label: string, caseId?: string, imagePath?: string) {
    const id = crypto.randomUUID()
    setNodes((current) => [...current, {
      id, type: 'paperNote', position: { x: 90 + (current.length % 4) * 220, y: 70 + Math.floor(current.length / 4) * 140 },
      data: { kind, label, ...(caseId ? { caseId } : {}), ...(imagePath ? { imagePath } : {}) },
    }])
  }

  async function uploadEvidence() {
    const record = cases.find((item) => item.id === attachmentCaseId)
    if (!record || !attachmentFile) return
    setUploading(true)
    const form = new FormData()
    form.set('file', attachmentFile)
    form.set('caseId', record.id)
    const response = await fetch('/api/upload', { method: 'POST', body: form })
    if (!response.ok) { setNotice('The attachment could not be uploaded.'); setUploading(false); return }
    const image = await response.json()
    const patched = await fetch(`/api/cases/${record.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: { ...(record.data || {}), images: [...(record.data?.images || []), image] } }),
    })
    if (!patched.ok) {
      await fetch('/api/file/delete', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pathname: image.pathname }) })
      setNotice('The case file could not be updated with this attachment.')
      setUploading(false)
      return
    }
    addNode(image.type.startsWith('image/') ? 'Evidence photograph' : 'Supporting document', image.name, record.id, image.type.startsWith('image/') ? image.pathname : undefined)
    setAttachmentFile(null)
    setNotice('Attachment added to this board and case file.')
    setUploading(false)
    onMutate()
    window.setTimeout(() => setNotice(''), 2500)
  }

  async function newBoard() {
    const board = await onCreate()
    if (board) setSelectedId(board.id)
  }

  async function deleteBoard() {
    if (!selected || !window.confirm(`Permanently delete “${selected.title}”?`)) return
    const response = await fetch(`/api/boards/${selected.id}`, { method: 'DELETE' })
    if (!response.ok) { setNotice('The board could not be deleted.'); return }
    setSelectedId('')
    onMutate()
  }

  const nodeCount = useMemo(() => nodes.length, [nodes.length])

  return (
    <section aria-label="Investigation board">
      <div className="board-actions">
        <label className="sr-only" htmlFor="board-select">Select an investigation board</label>
        <select id="board-select" className="select-control" value={selected?.id || ''} onChange={(event) => setSelectedId(event.target.value)}>
          {!boards.length && <option value="">No saved boards</option>}
          {boards.map((board) => <option key={board.id} value={board.id}>{board.title}</option>)}
        </select>
        <button className="action-button outline" onClick={newBoard} type="button"><Plus size={15} /> New board</button>
        {selected && <button className="action-button outline" onClick={deleteBoard} type="button"><Trash2 size={15} /> Delete board</button>}
        {selected && <label className="sr-only" htmlFor="board-title">Board title</label>}
        {selected && <input id="board-title" className="select-control" value={boardTitle} maxLength={120} onChange={(event) => setBoardTitle(event.target.value)} />}
        {selected && <button className="action-button" onClick={persist} type="button"><Save size={15} /> Save layout</button>}
        {notice && <span role="status" className="type-label">{notice}</span>}
      </div>
      <div className="flow-controls" aria-label="Add an investigation item">
        <button className="action-button outline" onClick={() => addNode('Case file', 'Untitled case')} type="button"><Plus size={14} /> Case card</button>
        <button className="action-button outline" onClick={() => addNode('Person of interest', 'Unknown person')} type="button"><Plus size={14} /> Person</button>
        <button className="action-button outline" onClick={() => addNode('Evidence', 'New evidence')} type="button"><Plus size={14} /> Evidence</button>
        <button className="action-button outline" onClick={() => addNode('Location', 'Unmarked location')} type="button"><Plus size={14} /> Location</button>
        <button className="action-button outline" onClick={() => addNode('Investigator note', 'Working theory')} type="button"><Plus size={14} /> Note</button>
        {cases.length > 0 && <select className="select-control" aria-label="Link a case to the board" defaultValue="" onChange={(event) => { const item = cases.find((entry) => entry.id === event.target.value); if (item) addNode('Linked case · ' + item.caseNumber, item.title, item.id); event.currentTarget.value = '' }}><option value="">Link archived case…</option>{cases.map((item) => <option key={item.id} value={item.id}>{item.caseNumber} · {item.title}</option>)}</select>}
        <label className="sr-only" htmlFor="board-image-case">Case file for attachment</label><select id="board-image-case" className="select-control" value={attachmentCaseId} onChange={(event) => setAttachmentCaseId(event.target.value)}><option value="">Attach to case…</option>{cases.map((item) => <option key={item.id} value={item.id}>{item.caseNumber} · {item.title}</option>)}</select>
        <label className="action-button outline" style={{ position: 'relative', overflow: 'hidden' }}><Plus size={14} /> Choose image or PDF<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" aria-label="Choose image or PDF evidence" onChange={(event) => setAttachmentFile(event.currentTarget.files?.[0] || null)} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} /></label>
        {attachmentFile && <button className="action-button" disabled={!attachmentCaseId || uploading} onClick={uploadEvidence} type="button">{uploading ? 'Attaching…' : `Attach ${attachmentFile.name}`}</button>}
        <span className="type-label">{nodeCount} pinned {nodeCount === 1 ? 'item' : 'items'} · drag to arrange · connect handles to draw lines</span>
      </div>
      <div className="board-frame">
        {selected ? <ReactFlowProvider><ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect} fitView deleteKeyCode={['Backspace', 'Delete']} aria-label="Drag-and-drop evidence board"><Background color="#92754f" gap={24} size={1} /><Controls /><MiniMap nodeColor="#d6c2a0" maskColor="rgba(33,27,23,.6)" /></ReactFlow></ReactFlowProvider> : <div className="empty-paper">Create a board to begin laying out the evidence.</div>}
      </div>
    </section>
  )
}
