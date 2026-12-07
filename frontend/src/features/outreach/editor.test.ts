import { describe, expect, it } from 'vitest'
import { insertVideo, isCurrent, qualityLabel, removeVideoLine, testSubject, videoLinks } from './editor'
import type { Video } from '@/lib/api'

const video: Video = { id: 'demo', title: 'Walkthrough', url: 'https://example.com/walkthrough', type: 'project_demo',
  project_id: null, duration_seconds: 90, created_at: '', updated_at: '' }

describe('composer editor', () => {
  it('inserts one link before the sign-off and removes its generated line', () => {
    const body = 'Hi Pat,\n\nWorth a chat?\n\nThanks,\nMira'
    const inserted = insertVideo(body, video)
    expect(inserted).toContain('Project demo (90 sec): ' + video.url + '\n\nThanks,')
    expect(insertVideo(inserted, video)).toEqual(inserted)
    expect(videoLinks(inserted, video.url)).toBe(1)
    expect(removeVideoLine(inserted, video.url)).toBe(body)
  })
  it('does not confuse a URL prefix for the selected link', () => {
    expect(videoLinks(video.url + '-different', video.url)).toBe(0)
  })
  it('labels scores at the specified thresholds', () => {
    expect([0, 69, 70, 84, 85, 100].map(qualityLabel)).toEqual(['Needs improvement', 'Needs improvement', 'Good', 'Good', 'Strong', 'Strong'])
  })
  it('prefixes the actual subject once and rejects out-of-date responses', () => {
    expect(testSubject('[TEST] Project')).toBe('[TEST] Project')
    expect(testSubject('Project')).toBe('[TEST] Project')
    expect(isCurrent(2, 3)).toBe(false)
    expect(isCurrent(3, 3)).toBe(true)
  })
})
