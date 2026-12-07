import { ChevronDown, RotateCw, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { qualityLabel } from './editor'
import type { Quality } from '@/lib/api'

const dimensions: Record<string, string> = { personalization: 'Personalization', company_relevance: 'Company relevance', proof_of_work: 'Proof of work', clarity: 'Clarity and concision', call_to_action: 'Call to action' }

export function QualityCard({ report, stale, loading, disabled, recheck }: { report: Quality | null; stale: boolean; loading: boolean; disabled: boolean; recheck: () => void }) {
  const score = !stale && !loading && report?.status === 'scored' ? report.overall : null
  return <Card className="quality-card">
    <div className="section-line"><h2><Sparkles size={17} /> AI Email Quality</h2><Button type="button" size="sm" variant="outline" disabled={disabled || loading} onClick={recheck}><RotateCw size={14} /> Recheck</Button></div>
    {loading ? <div role="status" aria-label="Checking email quality"><Skeleton className="h-4 w-40" /><Skeleton className="mt-2 h-2 w-full" /></div>
      : score === null ? <p role="status">{stale ? 'Draft changed — recheck' : report?.status === 'unavailable' ? 'A quality score is unavailable for this draft.' : 'Generate a draft to see its quality.'}</p>
      : <>
        <div className="quality-score" role="status"><strong>{score}<small>/100</small></strong><Badge className={score >= 85 ? 'quality-strong' : score < 70 ? 'quality-warn' : 'quality-good'}>{qualityLabel(score)}</Badge><span>{report?.mode === 'ollama_hybrid' ? 'Local AI · heuristic' : 'Rule-based fallback'}</span></div>
        <Progress value={score} className="quality-progress" aria-label="Email quality score" />
        {report?.suggestions[0] && <p>{report.suggestions[0]}</p>}
        <Collapsible><CollapsibleTrigger asChild><Button variant="ghost" size="sm" className="breakdown-toggle">View breakdown <ChevronDown size={14} /></Button></CollapsibleTrigger><CollapsibleContent>
          <dl className="quality-breakdown">{Object.entries(report?.dimensions || {}).map(([key, value]) => <div key={key}><dt>{dimensions[key] || key}</dt><dd>{value}/100</dd></div>)}</dl>
          {(report?.flags.length ?? 0) > 0 && <div className="notice"><strong>Review unsupported claims</strong>{report?.flags.map((flag, index) => <p key={index}>“{flag.excerpt}” — {flag.reason}</p>)}</div>}
        </CollapsibleContent></Collapsible>
      </>}
  </Card>
}
