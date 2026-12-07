import type { Video } from '@/lib/api'

export function videoLinks(body: string, url: string) {
  return (body.match(/https?:\/\/[^\s<>\[\]]+/gi) || [])
    .filter(link => link === url || link.replace(/[.,!?);]+$/, '') === url).length
}

export function insertVideo(body: string, video: Video) {
  if (videoLinks(body, video.url)) return body
  const type = video.type === 'intro' ? 'Intro video' : 'Project demo'
  const duration = video.duration_seconds ? ' (' + video.duration_seconds + ' sec)' : ''
  const line = type + duration + ': ' + video.url
  const signoff = [...body.matchAll(/^(?:thanks(?: again)?|thank you|(?:best|kind) regards|regards|best|sincerely|cheers)[,!]?[ \t]*$/gim)].at(-1)
  if (!signoff) return [body.trimEnd(), line].filter(Boolean).join('\n\n')
  return body.slice(0, signoff.index).trimEnd() + '\n\n' + line + '\n\n' + body.slice(signoff.index)
}

export function removeVideoLine(body: string, url: string) {
  return body.split('\n').filter(line => !/^(Intro video|Project demo)( \(\d+ sec\))?: /.test(line) || !line.endsWith(': ' + url)).join('\n').replace(/\n{3,}/g, '\n\n')
}

export function testSubject(subject: string) {
  return '[TEST] ' + subject.replace(/^\[test\]\s*/i, '')
}

export function qualityLabel(score: number) {
  return score >= 85 ? 'Strong' : score >= 70 ? 'Good' : 'Needs improvement'
}

export function isCurrent(version: number, current: number) {
  return version === current
}
