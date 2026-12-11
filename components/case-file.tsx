'use client'

import { FormEvent, useState } from 'react'
import { ArrowLeft, ImagePlus, Pencil, Plus, Trash2, X } from 'lucide-react'
import type { CaseDetails } from '@/lib/db/schema'

export type CaseRecord = {
  id: string
  caseNumber: string
  title: string
  status: string
  incidentDate: string | null
  location: string
  category: string
  archived: boolean
  data: CaseDetails
  createdAt: string
  updatedAt: string
}

type ImageAttachment = { pathname: string; name: string; type: string }

function formatDate(value: string | null) {
  if (!value) return 'Date unknown'
  const date = new Date(`${value.slice(0, 10)}T12:00:00`)
  return Number.isNaN(date.valueOf()) ? value : new Intl.DateTimeFormat('en', { year: 'numeric', month: 'long', day: 'numeric' }).format(date)
}

function trustedSourceUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

export function CaseFile({ record, onClose, onEdit }: { record: CaseRecord; onClose: () => void; onEdit: () => void }) {
  const { data } = record
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <article className="file-sheet" role="dialog" aria-modal="true" aria-labelledby="case-title">
        <div className="file-masthead">
          <div>
            <button className="quiet-link" onClick={onClose} type="button" style={{ color: 'var(--ink)' }}><ArrowLeft size={14} /> Back to index</button>
            <p className="type-label" style={{ color: 'var(--blood)' }}>The Late Hour · Case Record {record.caseNumber}</p>
            <h1 id="case-title">{record.title}</h1>
            <p className="file-subtitle">{data.victim ? `Regarding ${data.victim}` : 'An entry in the private archive'}</p>
          </div>
          <div className="file-stamp">{record.status === 'solved' ? 'Closed' : record.status === 'cold' ? 'Cold case' : record.status === 'unsolved' ? 'Unsolved' : 'Active file'}</div>
        </div>
        <div className="file-facts">
          <div className="file-fact"><small>Incident date</small><strong>{formatDate(record.incidentDate)}</strong></div>
          <div className="file-fact"><small>Location</small><strong>{record.location || 'Not recorded'}</strong></div>
          <div className="file-fact"><small>Classification</small><strong>{record.category || 'Unclassified'}</strong></div>
        </div>
        <section className="document-section"><h2>Case abstract</h2><p>{data.summary || 'No case summary has been recorded.'}</p></section>
        <section className="document-section"><h2>Chronology of events</h2>
          {data.chronology?.length ? <ol className="timeline-line">{data.chronology.map((entry, index) => <li key={`${entry.date}-${index}`} className="timeline-entry"><time>{entry.date || 'Date not recorded'}</time><p>{entry.detail}</p></li>)}</ol> : <p>No chronology entered.</p>}
        </section>
        <section className="document-section"><h2>Investigation history</h2><p>{data.investigation || 'No investigation notes entered.'}</p></section>
        <section className="document-section"><h2>Persons of interest</h2>
          {data.persons?.length ? <ul>{data.persons.map((person, index) => <li key={`${person.name}-${index}`}><strong>{person.name}</strong>{person.role ? ` · ${person.role}` : ''}{person.detail ? ` — ${person.detail}` : ''}</li>)}</ul> : <p>No persons recorded.</p>}
        </section>
        <section className="document-section"><h2>Evidence & forensic record</h2>
          {data.evidence?.length ? <ul>{data.evidence.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul> : <p>No evidence entered.</p>}
        </section>
        <section className="document-section"><h2>Theories & unanswered questions</h2><p>{data.theories || 'No working theories recorded.'}</p></section>
        <section className="document-section"><h2>Investigator&apos;s marginalia</h2><p>{data.notes || 'No private notes.'}</p></section>
        {!!data.images?.length && <section className="document-section"><h2>Photographs & supporting documents</h2><div className="case-grid">{data.images.map((image) => <figure key={image.pathname} style={{ margin: 0 }}><a href={`/api/file?pathname=${encodeURIComponent(image.pathname)}${image.type.startsWith('image/') ? '' : '&download=1'}`} target="_blank" rel="noreferrer">{image.type.startsWith('image/') ? <img src={`/api/file?pathname=${encodeURIComponent(image.pathname)}`} alt={image.name} style={{ width: '100%', maxHeight: 240, objectFit: 'cover', border: '1px solid var(--brass)' }} /> : <span className="type-label">{image.name} · Download</span>}</a><figcaption>{image.name}</figcaption></figure>)}</div></section>}
        {!!data.sources?.length && <section className="document-section"><h2>Source record</h2><ol>{data.sources.map((source, index) => <li key={`${source.label}-${index}`}>{trustedSourceUrl(source.url) ? <a href={trustedSourceUrl(source.url)!} target="_blank" rel="noreferrer">{source.label || source.url}</a> : source.label || source.url}</li>)}</ol></section>}
        {!!data.relatedCases?.length && <section className="document-section"><h2>Related files</h2><p>{data.relatedCases.join(' · ')}</p></section>}
        <div className="modal-actions"><button className="action-button outline" onClick={onClose} type="button">Close file</button><button className="action-button" onClick={onEdit} type="button"><Pencil size={15} /> Amend record</button></div>
        <div className="footer-note" style={{ color: 'var(--blood)' }}>End of file · Preserve with care · {record.archived ? 'Archived' : 'Active record'}</div>
      </article>
    </div>
  )
}

export function CaseEditor({ record, onClose, onSave }: {
  record?: CaseRecord
  onClose: () => void
  onSave: (values: Record<string, unknown>, images: ImageAttachment[], files: File[]) => Promise<void>
}) {
  const initial = record?.data
  const [images, setImages] = useState<ImageAttachment[]>(initial?.images || [])
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const form = new FormData(event.currentTarget)
    const lines = (key: string) => String(form.get(key) || '').split('\n').map((line) => line.trim()).filter(Boolean)
    const chronology = lines('chronology').map((line) => { const [date, ...detail] = line.split('|'); return { date: date.trim(), detail: detail.join('|').trim() } })
    const persons = lines('persons').map((line) => { const [name, role = '', ...detail] = line.split('|'); return { name: name.trim(), role: role.trim(), detail: detail.join('|').trim() } })
    const sources = lines('sources').map((line) => { const [label, ...url] = line.split('|'); return { label: label.trim(), url: url.join('|').trim() } })
    const values = {
      title: String(form.get('title') || ''), caseNumber: String(form.get('caseNumber') || ''), status: String(form.get('status') || 'open'),
      incidentDate: String(form.get('incidentDate') || '') || null, location: String(form.get('location') || ''), category: String(form.get('category') || ''),
      archived: form.get('archived') === 'on', summary: String(form.get('summary') || ''), victim: String(form.get('victim') || ''),
      chronology, investigation: String(form.get('investigation') || ''), persons, evidence: lines('evidence'), theories: String(form.get('theories') || ''),
      notes: String(form.get('notes') || ''), sources, relatedCases: String(form.get('relatedCases') || '').split(',').map((item) => item.trim()).filter(Boolean),
      keywords: String(form.get('keywords') || '').split(',').map((item) => item.trim()).filter(Boolean),
    }
    try { await onSave(values, images, files) } catch (reason) { setError(reason instanceof Error ? reason.message : 'The file could not be saved.') }
    setBusy(false)
  }

  const field = (name: string, label: string, value = '', options: { type?: string; required?: boolean; maxLength?: number } = {}) => (
    <div className="field"><label htmlFor={`case-${name}`}>{label}</label><input id={`case-${name}`} name={name} type={options.type || 'text'} defaultValue={value} required={options.required} maxLength={options.maxLength || 180} /></div>
  )
  const area = (name: string, label: string, value = '', hint?: string) => (
    <div className="field full"><label htmlFor={`case-${name}`}>{label}{hint ? ` · ${hint}` : ''}</label><textarea id={`case-${name}`} name={name} defaultValue={value} maxLength={10000} /></div>
  )
  const serialized = (values: { date: string; detail: string }[] | { name: string; role: string; detail: string }[] | { label: string; url: string }[] | undefined) => values?.map((item) => 'date' in item ? `${item.date} | ${item.detail}` : 'name' in item ? `${item.name} | ${item.role} | ${item.detail}` : `${item.label} | ${item.url}`).join('\n') || ''

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="modal-paper" role="dialog" aria-modal="true" aria-labelledby="editor-title">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 16 }}><div><span className="type-label">Investigation form · confidential</span><h2 id="editor-title">{record ? 'Amend case record' : 'Open a new case file'}</h2></div><button className="quiet-link" style={{ color: 'var(--ink)' }} onClick={onClose} aria-label="Close form" type="button"><X size={18} /></button></div>
        <form onSubmit={submit}>
          <div className="form-grid">
            {field('title', 'Case title', record?.title || '', { required: true, maxLength: 180 })}
            {field('caseNumber', 'File number', record?.caseNumber || '', { maxLength: 60 })}
            <div className="field"><label htmlFor="case-status">Case status</label><select id="case-status" className="select-control" name="status" defaultValue={record?.status || 'open'}><option value="open">Active</option><option value="unsolved">Unsolved</option><option value="cold">Cold case</option><option value="solved">Solved</option></select></div>
            {field('incidentDate', 'Incident date', record?.incidentDate || '', { type: 'date' })}
            {field('location', 'Location', record?.location || '')}
            {field('category', 'Crime category', record?.category || '')}
            {field('victim', 'Victim / subject', initial?.victim || '')}
            <div className="field"><label htmlFor="case-keywords">Index keywords · comma separated</label><input id="case-keywords" name="keywords" defaultValue={initial?.keywords?.join(', ')} /></div>
            {area('summary', 'Case abstract', initial?.summary)}
            {area('chronology', 'Chronology · one event per line', serialized(initial?.chronology), 'date | event')}
            {area('investigation', 'Investigation history', initial?.investigation)}
            {area('persons', 'Suspects & persons of interest · one per line', serialized(initial?.persons), 'name | role | notes')}
            {area('evidence', 'Evidence & forensic findings · one per line', initial?.evidence?.join('\n'))}
            {area('theories', 'Theories & unanswered questions', initial?.theories)}
            {area('notes', 'Personal investigation notes', initial?.notes)}
            {area('sources', 'Source references · one per line', serialized(initial?.sources), 'source | https://…')}
            {area('relatedCases', 'Related case identifiers · comma separated', initial?.relatedCases?.join(', '))}
            <div className="field full"><label htmlFor="case-archive">Record handling</label><label style={{ display: 'flex', alignItems: 'center', gap: 9, font: 'inherit', color: 'var(--ink)', textTransform: 'none', letterSpacing: 0 }}><input id="case-archive" type="checkbox" name="archived" defaultChecked={record?.archived} /> Mark as archived</label></div>
            <div className="field full"><label htmlFor="case-images">Photographs &amp; documents · JPEG, PNG, WebP, PDF · 4 MB each</label><input id="case-images" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple onChange={(event) => setFiles(Array.from(event.target.files || []).slice(0, 10))} />{files.length > 0 && <span>{files.length} new image{files.length === 1 ? '' : 's'} selected</span>}</div>
            {!!images.length && <div className="field full"><label>Attached images</label><div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{images.map((image) => <button key={image.pathname} type="button" className="action-button outline" style={{ color: 'var(--ink)', borderColor: 'var(--blood)' }} onClick={() => setImages((current) => current.filter((item) => item.pathname !== image.pathname))}><Trash2 size={13} /> Remove {image.name}</button>)}</div></div>}
          </div>
          {error && <p role="alert" className="auth-error">{error}</p>}
          <div className="modal-actions"><button className="action-button outline" type="button" onClick={onClose}>Cancel</button><button className="action-button" type="submit" disabled={busy}>{busy ? 'Filing record…' : <><Plus size={15} /> {record ? 'Save amendments' : 'Create case file'}</>}</button></div>
        </form>
      </section>
    </div>
  )
}
