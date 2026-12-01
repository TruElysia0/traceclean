// Optional live acceptance check. Requires Playwright, Edge and live free model quota.
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const scenario = process.argv[2] || 'synthetic'
assert(['synthetic', 'penguins', 'unspecified', 'controlled-negation'].includes(scenario))
const controlled = scenario === 'controlled-negation'
const origin = process.env.TRACECLEAN_TEST_ORIGIN || 'https://traceclean.yaopenghan01.workers.dev'
const out = path.resolve(process.argv[3] || 'docs/evidence', scenario)
await fs.mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', headless: true })
try {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } })
  assert.equal((await ctx.cookies()).length, 0)
  const page = await ctx.newPage(),
    requests = []
  if (controlled) {
    await page.route('**/api/agent/step', async (route) => {
      const { history } = route.request().postDataJSON()
      const id = history.length ? JSON.parse(history.at(-1).result).preview_id : null
      if (history.length) assert.ok(id, 'Browser must have computed an actual preview ID')
      const args = id
        ? {
            preview_id: id,
            summary: 'Invalid model claim: converted 1500 to 1.5.',
            unresolved: ['Wrong model issue.'],
          }
        : {
            recipe_json: JSON.stringify([
              {
                op: 'convert_unit',
                column: 'c001',
                target: 's',
                name: 'duration_s',
                default_unit: 'ms',
                basis: '',
              },
            ]),
          }
      await route.fulfill({
        json: {
          call: {
            id: 'controlled-' + history.length,
            type: 'function',
            function: {
              name: id ? 'finish_plan' : 'preview_recipe',
              arguments: JSON.stringify(args),
            },
          },
          trace: { responseId: 'controlled-test' },
        },
      })
    })
  }
  let outbound = 0
  page.on('request', (r) => {
    if (r.url().endsWith('/api/agent/step')) outbound++
  })
  page.on('response', (r) => {
    if (r.url().endsWith('/api/agent/step'))
      requests.push({ status: r.status(), ray: r.headers()['cf-ray'] })
  })
  const response = await page.goto(origin, { timeout: 60000 })
  assert.equal(response.status(), 200)
  const health = await (await ctx.request.get(origin + '/api/health')).json()
  if (process.env.EXPECT_BUILD)
    assert.ok(
      health.revision?.startsWith(process.env.EXPECT_BUILD),
      'Expected deployment is not live yet',
    )
  if (scenario === 'unspecified' || controlled) {
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles({
        name: 'unknown.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from('duration\n1500\n2 s\n'),
      })
    await page
      .getByLabel('Cleaning goal')
      .fill(
        controlled
          ? 'Convert duration to seconds. Do not assume bare duration is ms. Convert only values with an explicit suffix.'
          : 'Convert duration to a new duration_s column in seconds. Preserve values with unknown source units.',
      )
  } else
    await page
      .getByRole('button', {
        name: scenario === 'synthetic' ? 'Synthetic experiment log' : 'Palmer Penguins',
        exact: false,
      })
      .click()
  if (scenario === 'synthetic') {
    await page.getByRole('heading', { name: 'Dataset overview' }).waitFor()
    assert.match(
      await page.getByLabel('Cleaning goal').inputValue(),
      /both columns/,
      'Waiting for current build',
    )
  }
  await page.getByRole('button', { name: 'Analyze with AI' }).click()
  const apply = page.getByRole('button', { name: 'Apply recipe', exact: true })
  await apply.or(page.getByRole('alert')).first().waitFor({ timeout: 390000 })
  if (await page.getByRole('alert').count()) {
    const trace = await page.locator('article section details pre').allTextContents()
    await fs.writeFile(
      path.join(out, 'incomplete-' + Date.now() + '.json'),
      JSON.stringify(
        { error: await page.getByRole('alert').textContent(), requests, trace },
        null,
        2,
      ),
    )
    throw Error(await page.getByRole('alert').textContent())
  }
  const before = outbound
  await apply.click()
  async function save(label, name) {
    const pending = page.waitForEvent('download')
    await page.getByRole('button', { name: label, exact: true }).click()
    await (await pending).saveAs(path.join(out, name))
  }
  await save('Cleaned CSV', 'traceclean.cleaned.csv')
  await save('Audit JSON', 'traceclean.audit.json')
  await save('Recipe JSON', 'traceclean.recipe.json')
  assert.equal(outbound, before)
  const audit = JSON.parse(await fs.readFile(path.join(out, 'traceclean.audit.json'), 'utf8'))
  const receipt = {
    responseSource: controlled
      ? 'controlled browser regression; no provider inference'
      : 'live Workers AI',
    revision: health.revision,
    origin,
    asset: await page.locator('script[type=module]').first().getAttribute('src'),
    time: new Date().toISOString(),
    anonymous: true,
    requests,
    applyModelRequests: outbound - before,
    replayVerified: false,
  }
  console.log(
    JSON.stringify({
      scenario,
      requests,
      metrics: audit.metrics,
      tools: audit.execution.trace.map((x) => ({ name: x.tool, ms: x.ms, usage: x.usage })),
    }),
  )
  if (scenario === 'synthetic') {
    assert.deepEqual(
      audit.execution.unresolved.filter((s) => s.includes(' · missing:')),
      ['note · missing: 1 · #4', 'duration · missing: 1 · #7', 'success · missing: 1 · #12'],
    )
    assert.equal(
      audit.execution.unresolved.find((s) => s.includes(' · unmapped:')),
      'success · unmapped: 2 · #8 (Unmapped value "pending"), #11 (Unmapped value "?")',
    )
    assert.equal(audit.metrics.changed, 15)
    assert.equal(audit.metrics.successful, 11)
    assert.equal(audit.metrics.unfilled, 5)
  }
  if (scenario === 'penguins') {
    assert.equal(audit.input.rows, 344)
    assert.equal(audit.metrics.rawMissing, 19)
    assert.equal(audit.metrics.successful, 342)
    assert.equal(audit.derived[0].result, '3.75')
  }
  if (scenario === 'unspecified' || controlled) {
    assert.equal(audit.derived[0].status, 'unspecified_unit')
    assert.equal(audit.derived[1].result, '2')
  }
  if (controlled) {
    assert.equal(audit.recipe.steps[0].default_unit, null)
    assert.equal(audit.recipe.steps[0].basis, '')
    assert.equal(audit.derived[0].result, '')
    assert.equal(audit.derived[0].raw, '1500')
    assert.equal(audit.execution.unresolved.length, 1)
    assert.match(audit.execution.unresolved[0], /duration · unspecified_unit: 1 · #1/)
    assert.doesNotMatch(
      audit.execution.summary + JSON.stringify(audit.execution.unresolved),
      /Wrong model|1\.5/,
    )
    assert.deepEqual(
      (await fs.readFile(path.join(out, 'traceclean.cleaned.csv'), 'utf8'))
        .trimEnd()
        .split(/\r?\n/),
      ['duration,duration_s', '1500,', '2 s,2'],
    )
    receipt.rows = [
      ['1500', ''],
      ['2 s', '2'],
    ]
    receipt.unresolved = audit.execution.unresolved
  }
  if (process.argv.includes('--replay')) {
    await page.reload()
    const original =
      scenario === 'unspecified' || controlled
        ? {
            name: 'unknown.csv',
            mimeType: 'text/csv',
            buffer: Buffer.from('duration\n1500\n2 s\n'),
          }
        : path.resolve('public/samples/' + scenario + '.csv')
    await page.getByLabel('Choose CSV…', { exact: true }).setInputFiles(original)
    await page
      .getByLabel('Load recipe JSON…', { exact: true })
      .setInputFiles(path.join(out, 'traceclean.recipe.json'))
    await page.getByText(/Replayed locally/).waitFor()
    await save('Cleaned CSV', 'replayed.tmp')
    assert.deepEqual(
      await fs.readFile(path.join(out, 'replayed.tmp')),
      await fs.readFile(path.join(out, 'traceclean.cleaned.csv')),
    )
    await fs.unlink(path.join(out, 'replayed.tmp'))
    await save('Audit JSON', 'replayed.tmp')
    const replay = JSON.parse(await fs.readFile(path.join(out, 'replayed.tmp'), 'utf8'))
    for (const k of ['diffs', 'derived', 'issues', 'metrics', 'recipe', 'duplicates'])
      assert.deepEqual(replay[k], audit[k])
    assert.deepEqual(replay.execution.unresolved, audit.execution.unresolved)
    await fs.unlink(path.join(out, 'replayed.tmp'))
    assert.equal(outbound, before)
    receipt.replayVerified = true
    console.log(
      'Replay matched CSV bytes, diffs, provenance, issues and metrics with zero new model requests.',
    )
  }
  await fs.writeFile(path.join(out, 'browser-receipt.json'), JSON.stringify(receipt, null, 2))
} finally {
  await browser.close()
}
