import { ArrowLeft, ArrowRight, Bookmark, Building2, Check, ChevronRight, Compass, ListFilter, Mail, MapPin, Search, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { route, useMode, useRefresh, useResource } from '@/app/workspace'
import { AppLink, Empty, External, Loading, PageTitle, Problem, ScoreBadge, Sources, Tags } from '@/components/shared/ui'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api, initials, write, type Founder } from '@/lib/api'

const unique = (items: string[]) => [...new Set(items.filter(Boolean))].sort((a, b) => a.localeCompare(b))

function BookmarkButton({ founder, expanded = false }: { founder: Founder; expanded?: boolean }) {
  const mode = useMode()
  const refresh = useRefresh()
  const [busy, setBusy] = useState(false)
  const label = founder.saved ? 'Unsave ' : 'Save '
  return <Button variant={expanded ? 'outline' : 'ghost'} size={expanded ? 'default' : 'icon'} disabled={busy} aria-label={label + founder.name} aria-pressed={founder.saved} onClick={async () => {
    setBusy(true)
    try { await api(mode, '/founders/' + founder.id + '/save', write(founder.saved ? 'DELETE' : 'POST')); await refresh() }
    catch (error) { toast.error((error as Error).message) } finally { setBusy(false) }
  }}><Bookmark size={17} fill={founder.saved ? 'currentColor' : 'none'} />{expanded && (founder.saved ? 'Saved' : 'Save')}</Button>
}

function FounderCard({ founder }: { founder: Founder }) {
  const mode = useMode()
  return <Card className="founder-card">
    <div className="founder-card-head">
      <span className={'company-mark tone-' + founder.startup.name.length % 3}><Building2 size={20} /></span>
      <div><h2><Link to={route('/app/founders/' + founder.id, mode)}>{founder.startup.name}</Link></h2><p>{founder.name}{founder.title && ' · ' + founder.title}</p></div>
      <BookmarkButton founder={founder} />
    </div>
    <p className="founder-description">{founder.startup.description || 'Product details are pending research.'}</p>
    <div className="founder-attributes">
      {founder.startup.location && <span><MapPin size={14} />{founder.startup.location}</span>}
      <span>{founder.startup.industry || 'Industry pending'}</span>
      <ScoreBadge score={founder.match.score} />
    </div>
    <Tags values={unique([...founder.startup.product_tags, ...founder.startup.technology_tags])} limit={5} />
    <ul className="reason-list">{founder.match.reasons.length ? founder.match.reasons.slice(0, 3).map(reason => <li key={reason}><Check size={15} />{reason}</li>) : <li><Sparkles size={15} />No positive overlap identified from available profile and company evidence.</li>}</ul>
    <div className="founder-card-foot"><span className="contact-chip">{founder.contact.email ? 'Public contact listed' : 'Contact unavailable'}</span><div><AppLink to={'/app/founders/' + founder.id} variant="ghost">View profile <ChevronRight size={15} /></AppLink><AppLink to={'/app/compose/' + founder.id} variant="outline"><Mail size={15} /> Compose email</AppLink></div></div>
  </Card>
}

export function Discover({ savedOnly = false }: { savedOnly?: boolean }) {
  const mode = useMode()
  const query = useResource<Founder[]>('/founders')
  const [search, setSearch] = useState('')
  const [industry, setIndustry] = useState('')
  const [location, setLocation] = useState('')
  const [role, setRole] = useState('')
  const [contact, setContact] = useState('')
  const [sort, setSort] = useState('match')
  const [filters, setFilters] = useState(false)
  if (query.isPending) return <Loading label="Loading founders" />
  if (query.isError) return <Problem error={query.error} retry={() => void query.refetch()} />
  const all = query.data
  const needle = search.trim().toLowerCase()
  const displayed = all.filter(founder => (!savedOnly || founder.saved)
    && (!industry || founder.startup.industry === industry) && (!location || founder.startup.location === location)
    && (!role || founder.title === role) && (!contact || Boolean(founder.contact.email) === (contact === 'listed'))
    && [founder.name, founder.title, founder.startup.name, founder.startup.description, founder.startup.industry, ...founder.startup.product_tags, ...founder.startup.technology_tags].join(' ').toLowerCase().includes(needle))
  if (sort === 'name') displayed.sort((a, b) => a.startup.name.localeCompare(b.startup.name) || a.id.localeCompare(b.id))
  const active = !!(search || industry || location || role || contact)
  const filterCount = [industry, location, role, contact].filter(Boolean).length
  function clear() { setSearch(''); setIndustry(''); setLocation(''); setRole(''); setContact('') }

  return <>
    <PageTitle title={savedOnly ? 'Saved Founders' : 'Discover Startups'} description={savedOnly ? 'Return to the founders you want to keep in view.' : 'Find Indian startups that match your skills, projects, and interests.'} action={<AppLink to="/app/profile" variant="outline">Update preferences</AppLink>} />
    {mode === 'demo' && <div className="notice demo-notice"><Sparkles size={16} /> Fictional founders and companies for exploring the workflow.</div>}
    <Card className="discover-tools">
      <div className="search-row"><label className="search-field"><Search size={17} /><Input aria-label="Search founders" placeholder="Search by company, founder, industry, or technology…" value={search} onChange={event => setSearch(event.target.value)} /></label><Button variant="outline" aria-expanded={filters} onClick={() => setFilters(!filters)}><ListFilter size={17} /> Filters{filterCount ? ' (' + filterCount + ')' : ''}</Button></div>
      {filters && <div className="filters-grid">
        <label className="field-label">Industry<select value={industry} onChange={event => setIndustry(event.target.value)}><option value="">All industries</option>{unique(all.map(founder => founder.startup.industry)).map(value => <option key={value}>{value}</option>)}</select></label>
        <label className="field-label">Location<select value={location} onChange={event => setLocation(event.target.value)}><option value="">All locations</option>{unique(all.map(founder => founder.startup.location)).map(value => <option key={value}>{value}</option>)}</select></label>
        <label className="field-label">Founder role<select value={role} onChange={event => setRole(event.target.value)}><option value="">All roles</option>{unique(all.map(founder => founder.title)).map(value => <option key={value}>{value}</option>)}</select></label>
        <label className="field-label">Contact<select value={contact} onChange={event => setContact(event.target.value)}><option value="">Any status</option><option value="listed">Public contact listed</option><option value="missing">Unavailable</option></select></label>
      </div>}
      <div className="discover-tabs"><div className="pill-nav"><Link className={!savedOnly ? 'selected' : ''} to={route('/app/discover', mode)}>All founders</Link><Link className={savedOnly ? 'selected' : ''} to={route('/app/saved', mode)}>Saved</Link></div><label className="sort-field">Sort by <select value={sort} onChange={event => setSort(event.target.value)}><option value="match">Best match</option><option value="name">Company name</option></select></label></div>
    </Card>
    <div className="results-heading"><p role="status">{displayed.length} founder{displayed.length === 1 ? '' : 's'}</p>{active && <Button variant="ghost" size="sm" onClick={clear}>Clear filters</Button>}</div>
    {displayed.length ? <div className="founder-grid">{displayed.map(founder => <FounderCard key={founder.id} founder={founder} />)}</div> : <Card className="panel"><Empty icon={<Compass size={21} />} title={active ? 'No founders match these filters' : savedOnly ? 'No saved founders yet' : 'Your founder directory is empty'} description={active ? 'Try another search or clear the filters.' : savedOnly ? 'Bookmark a founder in Discover to add them here.' : 'Import sourced records with the curated CSV template or open the fictional demo.'} action={active ? <Button variant="outline" onClick={clear}>Clear filters</Button> : savedOnly ? <AppLink to="/app/discover">Browse founders <ArrowRight size={15} /></AppLink> : <Button asChild><Link to="/app/discover?workspace=demo">Explore demo <ArrowRight size={15} /></Link></Button>} /></Card>}
  </>
}

export function FounderDetail() {
  const id = useParams().id || ''
  const mode = useMode()
  const query = useResource<Founder>('/founders/' + id)
  if (query.isPending) return <Loading label="Loading founder profile" />
  if (query.isError) return <Problem error={query.error} retry={() => void query.refetch()} />
  const founder = query.data
  const company = founder.startup
  const contact = founder.contact
  return <>
    <Link className="back-link" to={route('/app/discover', mode)}><ArrowLeft size={15} /> Back to Discover</Link>
    <Card className="panel profile-hero founder-hero"><Avatar><AvatarFallback>{initials(founder.name)}</AvatarFallback></Avatar>
      <div><h1>{founder.name}</h1><p>{[founder.title, company.name, company.location].filter(Boolean).join(' · ')}</p><div className="hero-badges"><ScoreBadge score={founder.match.score} />{founder.is_demo ? <span className="tag">Fictional demo</span> : !founder.background && <span className="tag">Research incomplete</span>}</div></div>
      <div className="profile-actions"><BookmarkButton founder={founder} expanded /><AppLink to={'/app/compose/' + id}><Mail size={17} /> Compose email</AppLink></div>
    </Card>
    <Tabs defaultValue="overview" className="content-tabs">
      <TabsList aria-label="Founder profile sections"><TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="match">Match analysis</TabsTrigger><TabsTrigger value="contact">Contact</TabsTrigger></TabsList>
      <TabsContent value="overview"><div className="detail-grid">
        <Card className="panel"><div className="panel-heading"><h2>About {company.name}</h2><span className="icon-tile"><Building2 size={18} /></span></div><p>{company.description || 'Company details are pending research.'}</p>{company.product && <p><strong>Product:</strong> {company.product}</p>}<Tags values={[company.industry, ...company.product_tags].filter(Boolean)} />{company.technology_tags.length > 0 && <><h3>Recorded technologies</h3><Tags values={company.technology_tags} /></>}{company.website && <External href={company.website}>Official website</External>}<Sources items={company.source_urls} /></Card>
        <Card className="panel"><h2>Founder background</h2><p>{founder.background || 'Professional background has not been recorded.'}</p>{founder.education.length > 0 && <p><strong>Education:</strong> {founder.education.join(', ')}</p>}{founder.past_companies.length > 0 && <p><strong>Past companies:</strong> {founder.past_companies.join(', ')}</p>}{founder.professional_profile_url && <External href={founder.professional_profile_url}>Professional profile</External>}<Sources items={founder.source_urls} /></Card>
      </div></TabsContent>
      <TabsContent value="match"><Card className="panel"><div className="panel-heading"><div><h2>Relevance breakdown</h2><p>{Math.round(founder.match.coverage * 100)}% evidence coverage · heuristic score</p></div><ScoreBadge score={founder.match.score} /></div>
        {founder.match.components.map(item => <div className="detail-row" key={item.key}><div className="section-line"><h3>{item.label}</h3><span>{item.value === null ? 'Unknown' : Math.round(item.value * 100) + '%'} · {item.weight}% weight</span></div>{item.value !== null && <Progress value={item.value * 100} aria-label={item.label} />}<p>{item.evidence || (item.value === null ? 'Comparable evidence is missing.' : 'No direct evidence snippet recorded.')}</p>{item.source && <Sources items={[item.source]} />}</div>)}
      </Card></TabsContent>
      <TabsContent value="contact"><Card className="panel"><h2>Professional contact</h2>{contact.email ? <><p><strong>{contact.email}</strong> · {contact.ownership === 'company' ? 'Company inbox' : contact.ownership === 'founder' ? 'Founder-specific' : 'Ownership unknown'}</p><p>Public listing · Syntax {contact.syntax_status} · Domain {contact.domain_status.replaceAll('_', ' ')} · Mailbox {contact.mailbox_status}</p>{contact.source_url && <External href={contact.source_url}>Contact source{contact.checked_at ? ' · ' + contact.checked_at : ''}</External>}</> : <p>No sourced email is available for this founder. You can still compose a draft and preview a test send.</p>}{contact.notes && <p>{contact.notes}</p>}<AppLink to={'/app/compose/' + id} variant="outline"><Mail size={16} /> Compose email</AppLink></Card></TabsContent>
    </Tabs>
  </>
}
