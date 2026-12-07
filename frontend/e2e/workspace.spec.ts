import { expect, test } from '@playwright/test'

test('desktop demo completes discovery, personalization, video, and loopback capture', async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 980 })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Find the right startups.')
  await expect(page.getByRole('link', { name: 'Get started', exact: true }).first()).toHaveCSS('background-color', 'rgb(100, 68, 232)')
  await page.screenshot({ path: info.outputPath('landing-desktop.png'), fullPage: true })
  await page.getByRole('link', { name: 'Explore demo', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Your outreach workspace' })).toBeVisible()
  await expect(page.getByText('Demo workspace', { exact: true }).first()).toBeVisible()
  await page.screenshot({ path: info.outputPath('dashboard-desktop.png'), fullPage: true })
  await page.getByRole('link', { name: 'Discover founders' }).click()
  await page.getByRole('textbox', { name: 'Search founders' }).fill('Orbitdesk')
  await expect(page.getByText('1 founder', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Save Rohan Mehta' }).click()
  await expect(page.getByRole('button', { name: 'Unsave Rohan Mehta' })).toBeVisible()
  await page.getByRole('link', { name: 'View profile' }).click()
  await expect(page.getByRole('heading', { name: 'Rohan Mehta' })).toBeVisible()
  await page.getByRole('tab', { name: 'Match analysis' }).click()
  await expect(page.getByText('85% evidence coverage', { exact: false })).toBeVisible()
  await page.getByRole('link', { name: 'Compose email' }).click()
  await page.getByRole('button', { name: 'Generate', exact: true }).click()
  await expect(page.getByText('Rule-based fallback', { exact: true })).toBeVisible()
  const editor = page.getByRole('textbox', { name: 'Email body' })
  await expect(editor).toHaveValue(/Booking Assistant/)
  const quality = page.getByRole('heading', { name: 'AI Email Quality' })
  expect((await quality.boundingBox())!.y).toBeGreaterThan((await editor.boundingBox())!.y)
  await editor.fill((await editor.inputValue()).replace('next week', 'this week'))
  await expect(page.getByText('Draft changed — recheck')).toBeVisible()
  await page.getByRole('button', { name: 'Recheck' }).click()
  await expect(page.getByText('Rule-based fallback', { exact: true })).toBeVisible()
  await page.getByRole('switch', { name: 'Include a video' }).click()
  await page.getByRole('button', { name: 'Add video', exact: true }).click()
  await page.getByLabel('Title', { exact: true }).fill('Booking walkthrough')
  await page.getByLabel('HTTPS URL').fill('https://example.com/walkthrough')
  await page.getByRole('button', { name: 'Save video' }).click()
  await page.getByRole('button', { name: 'Insert video link' }).click()
  await expect(editor).toHaveValue(/Project demo: https:\/\/example\.com\/walkthrough/)
  expect((await editor.inputValue()).match(/example\.com\/walkthrough/g)).toHaveLength(1)
  await page.getByRole('button', { name: 'Recheck' }).click()
  await expect(page.getByText('Rule-based fallback', { exact: true })).toBeVisible()
  await page.screenshot({ path: info.outputPath('composer-desktop.png'), fullPage: true })
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page).toHaveURL(/draft=/)
  await page.reload()
  await expect(editor).toHaveValue(/this week/)
  await expect(editor).toHaveValue(/example\.com\/walkthrough/)
  await page.getByRole('button', { name: 'Regenerate', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('Replace your current draft?')
  await page.getByRole('button', { name: 'Keep editing' }).click()
  await page.getByRole('button', { name: 'Send test', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('browser-capture@example.test')
  await expect(page.getByRole('dialog')).toContainText('[TEST]')
  await page.getByRole('button', { name: 'Send to test inbox' }).click()
  await expect(page).toHaveURL(/\/app\/outreach/)
  await expect(page.getByRole('dialog')).toContainText('Captured in local test inbox')
  await expect(page.getByRole('dialog')).toContainText('browser-capture@example.test')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Outreach' })).toBeVisible()
})

test('390px mobile onboarding persists and navigation does not overflow', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/onboarding')
  await page.getByRole('button', { name: 'Enter manually' }).click()
  await page.getByLabel('Full name').fill('Maya Test')
  await page.getByLabel('About you').fill('I build TypeScript tools.')
  await page.reload()
  await expect(page.getByLabel('Full name')).toHaveValue('Maya Test')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByLabel('Target roles').fill('Full-stack engineer')
  await page.getByLabel('Target roles').press('Enter')
  await page.getByRole('button', { name: 'Discover founders' }).click()
  await expect(page.getByRole('heading', { name: 'Discover Startups' })).toBeVisible()
  await expect(page.getByText('Your founder directory is empty')).toBeVisible()
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('link', { name: 'My Profile', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Maya Test' })).toBeVisible()
  await page.goto('/app/compose/demo-orbit?workspace=demo')
  await page.getByRole('button', { name: 'Generate', exact: true }).click()
  await expect(page.getByText('Rule-based fallback', { exact: true })).toBeVisible()
  const viewport = await page.evaluate(() => ({ rendered: document.documentElement.scrollWidth, visible: innerWidth }))
  expect(viewport.rendered).toBeLessThanOrEqual(viewport.visible)
  const editor = await page.getByRole('textbox', { name: 'Email body' }).boundingBox()
  const quality = await page.getByRole('heading', { name: 'AI Email Quality' }).boundingBox()
  const evidence = await page.getByRole('heading', { name: 'Match evidence' }).boundingBox()
  expect(quality!.y).toBeGreaterThan(editor!.y)
  expect(quality!.y).toBeLessThan(evidence!.y)
  await page.screenshot({ path: info.outputPath('composer-mobile.png'), fullPage: true })
})

const sampleResume = [
  'Maya Patel',
  'Skills',
  'Kubernetes',
  'Projects',
  'Cluster Monitor: A Kubernetes dashboard',
]

function sampleResumePdf() {
  const text = 'BT /F1 12 Tf 50 750 Td ' + sampleResume.map(line => '(' + line + ') Tj').join(' 0 -18 Td ') + ' ET'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + text.length + ' >>\nstream\n' + text + '\nendstream',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = objects.map((object, index) => {
    const offset = pdf.length
    pdf += (index + 1) + ' 0 obj\n' + object + '\nendobj\n'
    return String(offset).padStart(10, '0') + ' 00000 n \n'
  })
  const xref = pdf.length
  pdf += 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n' + offsets.join('')
  pdf += 'trailer\n<< /Root 1 0 R /Size ' + (objects.length + 1) + ' >>\nstartxref\n' + xref + '\n%%EOF\n'
  return Buffer.from(pdf, 'ascii')
}

test('Dashboard and My Profile import resume details for review before saving', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const headers = { 'X-Workspace': 'demo' }
  await page.goto('/app?workspace=demo')
  await page.getByRole('link', { name: 'Import resume' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Import resume' })).toBeVisible()
  await dialog.getByLabel('Resume PDF').setInputFiles({ name: 'resume.pdf', mimeType: 'application/pdf', buffer: sampleResumePdf() })
  await expect(dialog.getByRole('heading', { name: 'Review extracted profile' })).toBeVisible()
  await expect(dialog.getByLabel('Full name')).toHaveValue('Maya Patel')
  await expect(dialog.getByRole('button', { name: 'Remove Kubernetes', exact: true })).toHaveCount(2)
  await expect(dialog.getByRole('button', { name: 'Remove Full-stack Engineer' })).toBeVisible()
  const before = await (await request.get('/api/profile', { headers })).json()
  expect(before.name).toBe('Demo Candidate')
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Demo Candidate' })).toBeVisible()

  await page.getByRole('button', { name: 'Import resume' }).click()
  await dialog.getByRole('button', { name: 'Paste resume text' }).click()
  await dialog.getByLabel('Resume text').fill(sampleResume.join('\n'))
  await dialog.getByRole('button', { name: 'Extract profile' }).click()
  await expect(dialog.getByLabel('Full name')).toHaveValue('Maya Patel')
  await dialog.getByLabel('Full name').fill('Maya Test')
  await dialog.getByRole('button', { name: 'Save profile' }).click()
  await expect(dialog).toBeHidden()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Maya Test' })).toBeVisible()
  const after = await (await request.get('/api/profile', { headers })).json()
  expect(after.preferred_roles).toEqual(before.preferred_roles)
  expect(after.skills).toContain('Kubernetes')
  expect(after.projects).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: 'booking-assistant' }),
    expect.objectContaining({ title: 'Cluster Monitor' }),
  ]))
})
