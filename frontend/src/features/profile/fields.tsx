import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { Profile } from '@/lib/api'

export function ChipInput({ label, values, change, hint }: { label: string; values: string[]; change: (values: string[]) => void; hint?: string }) {
  const [input, setInput] = useState('')
  function add() {
    const next = input.split(',').map(value => value.trim()).filter(Boolean)
    change([...new Set([...values, ...next])])
    setInput('')
  }
  return <div className="field">
    <label className="field-label">{label}
      <span className="input-with-action"><Input value={input} onChange={event => setInput(event.target.value)} onBlur={() => { if (input.trim()) add() }}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === ',') { event.preventDefault(); add() } }} placeholder={hint || 'Type and press Enter'} /></span>
    </label>
    {values.length > 0 && <div className="tags">{values.map(value => <span className="tag" key={value}>{value}<button type="button" aria-label={'Remove ' + value} onClick={() => change(values.filter(item => item !== value))}><X size={13} /></button></span>)}</div>}
  </div>
}

export function Preferences({ value, change }: { value: Profile; change: (profile: Profile) => void }) {
  return <div className="form-stack">
    <ChipInput label="Target roles" values={value.preferred_roles} change={preferred_roles => change({ ...value, preferred_roles })} hint="e.g. Full-stack Engineer" />
    <ChipInput label="Industries" values={value.preferred_industries} change={preferred_industries => change({ ...value, preferred_industries })} hint="e.g. Applied AI" />
    <ChipInput label="Preferred locations" values={value.preferred_locations} change={preferred_locations => change({ ...value, preferred_locations })} hint="e.g. Bengaluru, Remote" />
    <ChipInput label="Interests" values={value.interests} change={interests => change({ ...value, interests })} hint="e.g. Developer tools" />
  </div>
}

function Lines({ label, value, change }: { label: string; value: string[]; change: (value: string[]) => void }) {
  return <label className="field-label">{label}<Textarea rows={3} defaultValue={value.join('\n')} onChange={event => change(event.target.value.split('\n').map(line => line.trim()).filter(Boolean))} placeholder="One entry per line" /></label>
}

export function ProfileFields({ value, change }: { value: Profile; change: (profile: Profile) => void }) {
  return <div className="form-stack">
    <div className="field-grid">
      <label className="field-label">Full name<Input autoComplete="name" value={value.name} onChange={event => change({ ...value, name: event.target.value })} required maxLength={140} /></label>
      <label className="field-label">Email (optional)<Input type="email" autoComplete="email" value={value.email || ''} onChange={event => change({ ...value, email: event.target.value || null })} /></label>
    </div>
    <label className="field-label">About you<Textarea rows={3} value={value.summary} placeholder="A short summary of what you build and what interests you" onChange={event => change({ ...value, summary: event.target.value })} maxLength={2400} /></label>
    <ChipInput label="Skills" values={value.skills} change={skills => change({ ...value, skills })} hint="e.g. Python, React, FastAPI" />
    <div className="field-grid">
      <Lines label="Education" value={value.education} change={education => change({ ...value, education })} />
      <Lines label="Experience" value={value.experience} change={experience => change({ ...value, experience })} />
    </div>
    <div className="section-line"><h3>Projects</h3><Button type="button" variant="outline" size="sm" onClick={() => change({ ...value, projects: [...value.projects, { id: crypto.randomUUID(), title: '', description: '', tags: [], url: null }] })}><Plus size={15} /> Add project</Button></div>
    {value.projects.map(project => {
      const update = (patch: Partial<typeof project>) => change({ ...value, projects: value.projects.map(item => item.id === project.id ? { ...item, ...patch } : item) })
      return <div className="project-editor form-stack" key={project.id}>
        <div className="section-line"><label className="field-label">Project title<Input value={project.title} onChange={event => update({ title: event.target.value })} required maxLength={160} /></label><Button type="button" variant="ghost" size="icon" aria-label="Remove project" onClick={() => change({ ...value, projects: value.projects.filter(item => item.id !== project.id) })}><X size={17} /></Button></div>
        <label className="field-label">What you built<Textarea rows={2} value={project.description} onChange={event => update({ description: event.target.value })} maxLength={1200} /></label>
        <ChipInput label="Project tags" values={project.tags} change={tags => update({ tags })} />
        <label className="field-label">Project link (optional)<Input type="url" value={project.url || ''} onChange={event => update({ url: event.target.value || null })} placeholder="https://" /></label>
      </div>
    })}
  </div>
}
