'use client'

import { useMemo, useState } from 'react'
import useSWR from 'swr'
import { ArrowUpRight, BookOpen, CalendarDays, Clock3, FilePlus2, LayoutGrid, List, LogOut, Network, Plus, Search } from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import { CaseEditor, CaseFile, type CaseRecord } from '@/components/case-file'
import { InvestigationBoard } from '@/components/investigation-board'
import type { Edge, Node } from '@xyflow/react'

type BoardRecord = { id: string; title: string; nodes: Node[]; edges: Edge[] }
type View = 'desk' | 'files' | 'timeline' | 'board'

const fetcher = async (path: string) => {
  const response = await fetch(path)
  if (!response.ok) throw new Error('The archive could not be reached.')
  return response.json()
}

function CaseSlip({ record, onOpen }: { record: CaseRecord; onOpen: () => void }) {
  const date = record.incidentDate ? record.incidentDate.slice(0, 4) : 'n.d.'
  return (
    <article className="case-slip">
      <div className="case-slip-top"><span className="case-number">FILE NO. {record.caseNumber}</span><span className="status-stamp">{record.status === 'cold' ? 'Cold' : record.status === 'solved' ? 'Closed' : record.status === 'unsolved' ? 'Unsolved' : 'Open'}</span></div>
      <h3>{record.title}</h3>
      <p className="case-victim">{record.data?.victim ? `Subject: ${record.data.victim}` : 'Subject unrecorded'}</p>
      <div className="case-slip-meta"><span>{date} · {record.location || 'Location unlisted'}</span><span>{record.category || 'Unclassified'}</span></div>
      <button className="case-slip-button" aria-label={`Open ${record.title}, case ${record.caseNumber}`} onClick={onOpen} type="button">Open case file</button>
    </article>
  )
}

export function ArchiveDesk({ investigator }: { investigator: string }) {
  const { data: cases = [], error: caseError, isLoading: casesLoading, mutate: refreshCases } = useSWR<CaseRecord[]>('/api/cases', fetcher)
  const { data: boards = [], mutate: refreshBoards } = useSWR<BoardRecord[]>('/api/boards', fetcher)
  const [view, setView] = useState<View>('desk')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [decadeFilter, setDecadeFilter] = useState('all')
  const [historicalFilter, setHistoricalFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [countryFilter, setCountryFilter] = useState('all')
  const [layout, setLayout] = useState<'cards' | 'list'>('cards')
  const [editorFor, setEditorFor] = useState<CaseRecord | null | undefined>(undefined)
  const [activeCase, setActiveCase] = useState<CaseRecord | null>(null)
  const [actionError, setActionError] = useState('')

  const activeCases = useMemo(() => cases.filter((record) => !record.archived), [cases])
  const featuredCase = activeCases.find((record) => record.status === 'unsolved' || record.status === 'cold')
  const unsolvedCount = cases.filter((record) => record.status === 'unsolved' || record.status === 'cold' || record.status === 'open').length
  const categories = Array.from(new Set(cases.map((record) => record.category).filter(Boolean))).sort()
  const decades = Array.from(new Set(cases.map((record) => record.incidentDate?.slice(0, 3)).filter(Boolean))).sort()
  const countries = Array.from(new Set(cases.map((record) => record.location.split(',').at(-1)?.trim()).filter(Boolean))).sort()
  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase()
    return cases.filter((record) => {
      const searchCorpus = `${record.caseNumber} ${record.title} ${record.location} ${record.category} ${record.status} ${record.incidentDate || ''} ${JSON.stringify(record.data || {})}`.toLocaleLowerCase()
      const year = record.incidentDate?.slice(0, 3) || ''
      const country = record.location.split(',').at(-1)?.trim() || ''
      return (!normalized || searchCorpus.includes(normalized)) &&
        (statusFilter === 'all' || record.status === statusFilter) &&
        (decadeFilter === 'all' || year === decadeFilter) &&
        (historicalFilter === 'all' || Number(record.incidentDate?.slice(0, 4) || '9999') < 2000) &&
        (categoryFilter === 'all' || record.category === categoryFilter) &&
        (countryFilter === 'all' || country === countryFilter)
    })
  }, [cases, query, statusFilter, decadeFilter, historicalFilter, categoryFilter, countryFilter])

  async function saveCase(values: Record<string, unknown>, images: { pathname: string; name: string; type: string }[], files: File[]) {
    setActionError('')
    const { summary, victim, chronology, investigation, persons, evidence, theories, notes, sources, relatedCases, keywords, ...recordFields } = values
    const details = { summary, victim, chronology, investigation, persons, evidence, theories, notes, sources, relatedCases, keywords, images }
    const response = editorFor?.id
      ? await fetch(`/api/cases/${editorFor.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...recordFields, data: details }) })
      : await fetch('/api/cases', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(recordFields) })
    if (!response.ok) throw new Error('The case record could not be saved. Check the required details and try again.')
    let saved: CaseRecord = await response.json()
    if (!editorFor?.id) {
      const firstPatch = await fetch(`/api/cases/${saved.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: details }) })
      if (firstPatch.ok) saved = await firstPatch.json()
      setEditorFor(saved)
    }
    const newlyUploaded: { pathname: string; name: string; type: string }[] = []
    for (const file of files) {
      const form = new FormData()
      form.set('file', file)
      form.set('caseId', saved.id)
      const upload = await fetch('/api/upload', { method: 'POST', body: form })
      if (!upload.ok) {
        for (const image of newlyUploaded) await fetch('/api/file/delete', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pathname: image.pathname }) })
        throw new Error('The case was saved, but an image could not be uploaded. You may try adding the image again.')
      }
      newlyUploaded.push(await upload.json())
    }
    const previous = editorFor?.data?.images || []
    const removed = previous.filter((image) => !images.some((entry) => entry.pathname === image.pathname))
    const finalImages = [...images, ...newlyUploaded]
    if (newlyUploaded.length || removed.length) {
      const attach = await fetch(`/api/cases/${saved.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { ...details, images: finalImages } }) })
      if (!attach.ok) throw new Error('The case record saved, but the attachment list did not update.')
      for (const image of removed) await fetch('/api/file/delete', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pathname: image.pathname }) })
    }
    await refreshCases()
    setEditorFor(undefined)
    setActiveCase(null)
  }

  async function deleteCase(record: CaseRecord) {
    if (!window.confirm(`Permanently destroy case file ${record.caseNumber} — ${record.title}? This cannot be undone.`)) return
    const response = await fetch(`/api/cases/${record.id}`, { method: 'DELETE' })
    if (!response.ok) { setActionError('The case could not be deleted.'); return }
    await Promise.all((record.data?.images || []).map((image) => fetch('/api/file/delete', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pathname: image.pathname }) })))
    setActiveCase(null)
    await refreshCases()
  }

  async function createBoard(): Promise<BoardRecord | undefined> {
    const response = await fetch('/api/boards', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: `Investigation board ${boards.length + 1}` }) })
    if (!response.ok) return undefined
    const board = await response.json()
    await refreshBoards()
    return board
  }

  async function signOut() {
    await authClient.signOut()
    window.location.assign('/sign-in')
  }

  const displayed = view === 'desk' ? activeCases.slice(0, 6) : filtered
  const heading = view === 'desk' ? 'Recently opened files' : view === 'files' ? 'The case index' : view === 'timeline' ? 'Chronology of cases' : 'The investigation wall'

  return (
    <main className="desk">
      <div className="archive-shell">
        <header className="topbar">
          <a className="brand" href="/" aria-label="The Late Hour home"><span className="brand-mark">LH</span><span>The Late Hour · Private Archive</span></a>
          <nav className="topnav" aria-label="Archive sections">
            <button className={view === 'files' || view === 'desk' ? 'active' : ''} onClick={() => setView('files')} type="button"><BookOpen size={14} /> Files</button>
            <button className={view === 'timeline' ? 'active' : ''} onClick={() => setView('timeline')} type="button"><CalendarDays size={14} /> Timeline</button>
            <button className={view === 'board' ? 'active' : ''} onClick={() => setView('board')} type="button"><Network size={14} /> Board</button>
            <button onClick={signOut} type="button" aria-label="Sign out"><LogOut size={15} /></button>
          </nav>
        </header>

        {(view === 'desk' || view === 'files') && <>
          <section className="hero">
            <div><span className="kicker">Reading room · Investigator {investigator}</span><h1>{view === 'desk' ? 'The Criminal Archive' : 'The Case Index'}</h1><p>A private record of investigations, unresolved questions, and the details that refuse to fade.</p></div>
            <div className="archive-stats" aria-label="Archive statistics"><div><span className="stat-value">{cases.length}</span><span className="stat-label">Files held</span></div><div><span className="stat-value">{unsolvedCount}</span><span className="stat-label">Open inquiries</span></div><div><span className="stat-value">{categories.length}</span><span className="stat-label">Classifications</span></div></div>
          </section>
          <section className="toolbar" aria-label="Search and filter cases">
            <label className="search-box"><Search size={18} /><span className="sr-only">Search case files</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search names, places, dates, evidence…" /></label>
            <select aria-label="Filter by case status" className="select-control" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Every status</option><option value="open">Active</option><option value="unsolved">Unsolved</option><option value="cold">Cold cases</option><option value="solved">Solved</option></select>
            <select aria-label="Filter by decade" className="select-control" value={decadeFilter} onChange={(event) => setDecadeFilter(event.target.value)}><option value="all">Every decade</option>{decades.map((decade) => <option key={decade} value={decade}>{decade}0s</option>)}</select>
            <select aria-label="Filter historical cases" className="select-control" value={historicalFilter} onChange={(event) => setHistoricalFilter(event.target.value)}><option value="all">Any period</option><option value="historical">Before 2000</option></select>
            <select aria-label="Filter by crime category" className="select-control" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="all">All categories</option>{categories.map((category) => <option key={category} value={category}>{category}</option>)}</select>
            <select aria-label="Filter by country or region" className="select-control" value={countryFilter} onChange={(event) => setCountryFilter(event.target.value)}><option value="all">All locations</option>{countries.map((country) => <option key={country} value={country}>{country}</option>)}</select>
            <button className="action-button" onClick={() => { setEditorFor(null); setActiveCase(null) }} type="button"><FilePlus2 size={15} /> Add case</button>
          </section>
          {caseError && <p className="auth-error" role="alert">The case files could not be loaded. Try refreshing the page.</p>}
          <div className="archive-layout">
            <aside className="side-index" aria-label="Browse by category"><h2>Classifications</h2><button className={categoryFilter === 'all' ? 'selected' : ''} onClick={() => setCategoryFilter('all')} type="button">All case files <span>{cases.length}</span></button>{categories.map((category) => <button className={categoryFilter === category ? 'selected' : ''} key={category} onClick={() => setCategoryFilter(category)} type="button">{category}<span>{cases.filter((record) => record.category === category).length}</span></button>)}<button onClick={() => setView('timeline')} type="button"><span>Open chronology</span><Clock3 size={15} /></button><button onClick={() => setView('board')} type="button"><span>Open evidence wall</span><Network size={15} /></button></aside>
            <section aria-label={heading}>
              <div className="section-heading"><h2>{heading}</h2><div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><span>{view === 'desk' ? `Showing ${displayed.length} recent` : `${filtered.length} records`}</span>{view === 'files' && <div style={{ display: 'flex', gap: 6 }}><button className="quiet-link" aria-label="Card layout" aria-pressed={layout === 'cards'} onClick={() => setLayout('cards')} type="button"><LayoutGrid size={16} /></button><button className="quiet-link" aria-label="Index layout" aria-pressed={layout === 'list'} onClick={() => setLayout('list')} type="button"><List size={16} /></button></div>}</div></div>
              {casesLoading ? <p className="type-label" role="status">Consulting the index…</p> : (view === 'desk' || layout === 'cards') ? displayed.length ? <div className="case-grid">{displayed.map((record) => <CaseSlip key={record.id} record={record} onOpen={() => setActiveCase(record)} />)}</div> : <div className="empty-paper"><p>{view === 'desk' ? 'No case files have been entered yet.' : 'No case files match these filters.'}</p>{view === 'desk' && <button className="action-button" onClick={() => setEditorFor(null)} type="button"><Plus size={14} /> Open the first file</button>}</div> : <div>{filtered.map((record) => <div className="list-row" key={record.id}><span className="mono">{record.caseNumber}</span><button onClick={() => setActiveCase(record)} type="button">{record.title}</button><span>{record.location || 'Location unknown'} · {record.category || 'Unclassified'}</span><span className="mono">{record.status.toUpperCase()}</span></div>)}</div>}
              {view === 'desk' && featuredCase && <article className="featured-record"><div><span className="type-label">Featured inquiry · {featuredCase.caseNumber}</span><h3>{featuredCase.title}</h3><p>{featuredCase.data?.summary || 'A file awaiting further examination.'}</p></div><button className="action-button outline" onClick={() => setActiveCase(featuredCase)} type="button">Open featured file <ArrowUpRight size={14} /></button></article>}
              {view === 'desk' && activeCases.length > 6 && <button className="quiet-link" onClick={() => setView('files')} type="button" style={{ marginTop: 20 }}>Open complete index <ArrowUpRight size={14} /></button>}
            </section>
          </div>
        </>}

        {view === 'timeline' && <>
          <section className="hero"><div><span className="kicker">Chronological record</span><h1>Events in time.</h1><p>Known incidents, unsteady dates, and the threads connecting one file to another.</p></div><div className="archive-stats"><div><span className="stat-value">{filtered.length}</span><span className="stat-label">Timeline entries</span></div><button className="action-button outline" onClick={() => setView('files')} type="button"><BookOpen size={14} /> Search files</button></div></section>
          <section className="toolbar"><label className="search-box"><Search size={18} /><span className="sr-only">Search timeline cases</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a name, place, year…" /></label><select aria-label="Timeline status filter" className="select-control" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Every status</option><option value="unsolved">Unsolved</option><option value="cold">Cold cases</option><option value="solved">Solved</option></select><select aria-label="Timeline category filter" className="select-control" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="all">All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select><select aria-label="Timeline location filter" className="select-control" value={countryFilter} onChange={(event) => setCountryFilter(event.target.value)}><option value="all">All locations</option>{countries.map((item) => <option key={item}>{item}</option>)}</select></section>
          <div className="timeline-line" aria-label="Cases in chronological order">{[...filtered].sort((a, b) => (a.incidentDate || '9999').localeCompare(b.incidentDate || '9999')).map((record) => <article className="timeline-entry" key={record.id}><time>{record.incidentDate ? `${record.incidentDate.slice(0, 4)} · ${record.incidentDate}` : 'Date unknown'}</time><h2 style={{ margin: '3px 0', fontSize: 25, fontWeight: 500 }}>{record.title}</h2><p style={{ margin: 0 }}>{record.caseNumber} · {record.location || 'Location not recorded'} · {record.status}</p><button className="quiet-link" onClick={() => setActiveCase(record)} type="button">Open file <ArrowUpRight size={13} /></button></article>)}</div>
        </>}

        {view === 'board' && <>
          <section className="hero"><div><span className="kicker">Connecting what is known</span><h1>The investigation wall.</h1><p>Arrange the paper, mark the people, and draw a line where the evidence leads.</p></div><div className="archive-stats"><div><span className="stat-value">{boards.length}</span><span className="stat-label">Saved boards</span></div><div><span className="stat-value">{cases.length}</span><span className="stat-label">Linked files</span></div></div></section>
          <InvestigationBoard boards={boards} cases={cases} onCreate={createBoard} onMutate={() => { void refreshBoards(); void refreshCases() }} />
        </>}
        {actionError && <p className="auth-error" role="alert">{actionError}</p>}
        <footer className="footer-note">Private working archive · The Late Hour · Handle all records with care</footer>
      </div>
      {activeCase && <CaseFile record={cases.find((record) => record.id === activeCase.id) || activeCase} onClose={() => setActiveCase(null)} onEdit={() => { setEditorFor(activeCase); setActiveCase(null) }} />}
      {editorFor !== undefined && <CaseEditor record={editorFor || undefined} onClose={() => setEditorFor(undefined)} onSave={saveCase} />}
    </main>
  )
}
