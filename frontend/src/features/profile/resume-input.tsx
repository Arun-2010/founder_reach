import { ArrowRight, FileText, UploadCloud } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useMode } from '@/app/workspace'
import { Problem } from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { api, write, type Parsed } from '@/lib/api'

export function ResumeInput({ onParsed, onManual }: { onParsed: (parsed: Parsed) => void; onManual?: () => void }) {
  const mode = useMode()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [filename, setFilename] = useState('')
  const [resumeText, setResumeText] = useState('')
  const [paste, setPaste] = useState(false)
  const [dragging, setDragging] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const pending = useRef<AbortController>(null)

  useEffect(() => () => pending.current?.abort(), [])

  async function parse(file?: File) {
    if (pending.current) return
    setError(null)
    setFilename(file?.name || '')
    if (file && (!file.name.toLowerCase().endsWith('.pdf') || file.size > 5 * 1024 * 1024)) {
      setError(new Error('Choose a PDF of 5 MB or less.'))
      return
    }

    const request = new AbortController()
    pending.current = request
    setBusy(true)
    try {
      const form = new FormData()
      if (file) form.append('file', file)
      const options = file ? { method: 'POST', body: form } : write('POST', { text: resumeText })
      const result = await api<Parsed>(mode, file ? '/profile/parse' : '/profile/parse-text', { ...options, signal: request.signal })
      if (!request.signal.aborted) onParsed(result)
    } catch (failure) {
      if (!request.signal.aborted) setError(failure)
    } finally {
      pending.current = null
      if (!request.signal.aborted) setBusy(false)
    }
  }

  return <div className="form-stack">
    <input ref={input} type="file" accept=".pdf,application/pdf" hidden aria-label="Resume PDF" onChange={event => {
      const file = event.target.files?.[0]
      if (file) void parse(file)
      event.target.value = ''
    }} />
    <button type="button" className={'drop-zone ' + (dragging ? 'dragging' : '')} disabled={busy}
      onClick={() => input.current?.click()}
      onDragOver={event => { event.preventDefault(); setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      onDrop={event => {
        event.preventDefault()
        setDragging(false)
        const file = event.dataTransfer.files[0]
        if (file) void parse(file)
      }}>
      <span className="icon-tile"><UploadCloud size={26} /></span>
      <strong>{busy ? 'Extracting resume…' : 'Upload your resume'}</strong>
      <span>Drag and drop your PDF or click to browse</span>
      <small>PDF up to 5 MB · 20 pages</small>
    </button>
    {filename && <div className="file-row"><FileText size={19} /><span>{filename}</span>{busy && <small role="status">Extracting…</small>}</div>}
    <div className="onboard-actions">
      <Button type="button" variant="outline" disabled={busy} onClick={() => setPaste(!paste)}>{paste ? 'Hide text entry' : 'Paste resume text'}</Button>
      {onManual && <Button type="button" disabled={busy} onClick={onManual}>Enter manually <ArrowRight size={16} /></Button>}
    </div>
    {paste && <form className="form-stack" onSubmit={event => { event.preventDefault(); void parse() }}>
      <label className="field-label">Resume text<Textarea value={resumeText} onChange={event => setResumeText(event.target.value)} required minLength={20} maxLength={24000} rows={5} /></label>
      <Button disabled={busy}>{busy ? 'Extracting…' : 'Extract profile'}</Button>
    </form>}
    {error != null && <Problem error={error} />}
  </div>
}
