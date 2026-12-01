import { expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { csv, execute, issueFacts, readCSV } from '../src/data'
import { bindDefaultUnits, sourceBasis } from '../src/unit-evidence'
import { syntheticGoal } from '../src/runner'
import type { Recipe } from '../shared/contracts'
const bytes = (s: string) => new TextEncoder().encode(s).buffer
test('bare values require affirmative, column-bound and consistent evidence', async () => {
  const d = await readCSV(bytes('duration,other_duration\n1500,3\n2 s,4\n'), 'units.csv')
  const negated =
    'Convert duration to seconds. Do not assume bare duration is ms. Convert only values with an explicit suffix.'
  for (const goal of [
    negated,
    'Bare other_duration is ms.',
    'If bare duration is ms, convert it.',
    'Bare duration is ms. Bare duration is s.',
    'Bare duration is ms. Convert only explicitly suffixed values.',
    'Do not assume the following. Bare duration is ms.',
    'Bare duration is ms?',
    '“Bare duration is ms.”',
  ]) {
    expect(sourceBasis(d.columns, 'c001', 'ms', goal)).toBeNull()
  }
  expect(
    sourceBasis(d.columns, 'c001', 'ms', 'Bare duration is ms. Bare other_duration is s.'),
  ).toBe('Bare duration is ms')
  const column = [{ id: 'c001', name: 'body_mass_g' }]
  expect(sourceBasis(column, 'c001', 'g', 'Convert body_mass_g to kg.')).toBe('body_mass_g')
  expect(sourceBasis(column, 'c001', 'g', 'Bare body_mass_g is kg.')).toBeNull()
  expect(sourceBasis(column, 'c001', 'g', 'Explicit suffixes only.')).toBeNull()
  const recipe: Recipe = {
    version: 1,
    sha256: d.sha256,
    columns: d.columns,
    missing: {},
    steps: [
      {
        op: 'convert_unit',
        column: 'c001',
        target: 's',
        name: 'duration_s',
        default_unit: 'ms',
        basis: 'Do not assume bare duration is ms',
      },
    ],
  }
  expect(() => execute(d, recipe)).toThrow(/affirmative/)
  bindDefaultUnits(d.columns, negated, recipe.steps)
  expect(recipe.steps[0]).toMatchObject({ default_unit: null, basis: '' })
  const output = execute(d, recipe)
  expect(output.rows.map((r) => [r[0], r[2]])).toEqual([
    ['1500', ''],
    ['2 s', '2'],
  ])
  expect(output.issues.map((i) => i.type)).toEqual(['unspecified_unit'])
})
const fixture = readFileSync(new URL('../public/samples/synthetic.csv', import.meta.url), 'utf8')
const steps: Recipe['steps'] = [
  { op: 'trim_whitespace', columns: ['c003', 'c004'] },
  {
    op: 'map_values',
    column: 'c003',
    mapping: {
      TRUE: 'true',
      '1': 'true',
      yes: 'true',
      success: 'true',
      FALSE: 'false',
      '0': 'false',
      no: 'false',
      failure: 'false',
    },
    canonical: ['true', 'false'],
  },
  {
    op: 'convert_unit',
    column: 'c002',
    target: 's',
    name: 'duration_s',
    default_unit: 'ms',
    basis: 'Bare duration is ms',
  },
]
test('16-record independent golden', async () => {
  const d = await readCSV(bytes(fixture), 'synthetic.csv'),
    raw = JSON.stringify(d.rows)
  const recipe: Recipe = { version: 1, sha256: d.sha256, columns: d.columns, missing: {}, steps }
  const r = execute(d, recipe)
  const facts = issueFacts(d.columns, r.issues)
  expect(facts.filter((s) => s.includes(' · missing:'))).toEqual([
    'note · missing: 1 · #4',
    'duration · missing: 1 · #7',
    'success · missing: 1 · #12',
  ])
  expect(facts.find((s) => s.includes(' · unmapped:'))).toBe(
    'success · unmapped: 2 · #8 (Unmapped value "pending"), #11 (Unmapped value "?")',
  )
  expect(sourceBasis(d.columns, 'c002', 'ms', syntheticGoal)).toBe('Bare duration is ms')
  expect(r.rows.map((row) => row[4])).toEqual([
    '1.5',
    '1.5',
    '1.5',
    '2',
    '1',
    '0',
    '',
    '0.25',
    '',
    '',
    '',
    '',
    '9007199254740.993',
    '2.5',
    '60',
    '60',
  ])
  expect(r.rows.map((row) => row[2])).toEqual([
    'true',
    'false',
    'true',
    'false',
    'true',
    'false',
    'true',
    'pending',
    'true',
    'false',
    '?',
    '',
    'false',
    'true',
    'false',
    'false',
  ])
  expect(r.rows.map((row) => row[0])).toEqual(
    Array.from({ length: 16 }, (_, i) => String(Math.min(i + 1, 15)).padStart(4, '0')),
  )
  expect(r.metrics).toEqual({
    changed: 15,
    added: 1,
    derivedCells: 16,
    successful: 11,
    unfilled: 5,
    rawMissing: 3,
    normalizedMissing: 3,
    duplicateGroups: 1,
    duplicateRecords: 2,
    issueCounts: { missing: 3, unmapped: 2, unsupported_unit: 1, invalid_number: 3 },
  })
  expect(r.duplicates).toEqual([['r000015', 'r000016']])
  expect(r.diffs[0].operations).toEqual(['op1', 'op2'])
  expect(JSON.stringify(d.rows)).toBe(raw)
})
test('preview, apply and re-imported recipe agree on exact bytes', async () => {
  const d = await readCSV(bytes(fixture), 'sample.csv'),
    recipe: Recipe = { version: 1, sha256: d.sha256, columns: d.columns, missing: {}, steps }
  const preview = execute(d, recipe)
  expect(execute(d, recipe)).toEqual(preview)
  const fresh = await readCSV(bytes(fixture), 'renamed.csv')
  expect(execute(fresh, JSON.parse(JSON.stringify(recipe)))).toEqual(preview)
  const changed = await readCSV(bytes(fixture.replace('0001', '0000')), 'sample.csv')
  expect(() => execute(changed, recipe)).toThrow(/exact original/)
})
test('quoted UTF-8 round trip, formula locations and malformed input', async () => {
  const input = '\uFEFFid,note,n\r\n0001,"中文, ""x""\nnext",-2\r\n,,\r\n'
  const d = await readCSV(bytes(input), 'edge.csv')
  const r = execute(d, { version: 1, sha256: d.sha256, columns: d.columns, missing: {}, steps: [] })
  expect((await readCSV(bytes(csv(r.headers, r.rows)), 'again.csv')).rows).toEqual([
    ['0001', '中文, "x"\nnext', '-2'],
    ['', '', ''],
  ])
  expect(r.export.escaped).toEqual([{ record: 'r000001', column: 3 }])
  expect((await readCSV(bytes(csv(r.headers, r.rows, true)), 'safe.csv')).rows[0][2]).toBe("'-2")
  for (const sample of ['a, a\n1,2', 'a,b\n1', 'a,b\n1,2\n\n3,4'])
    await expect(readCSV(bytes(sample), 'invalid.csv')).rejects.toThrow()
  const one = await readCSV(bytes('id\n""\n'), 'empty.csv')
  expect((await readCSV(bytes(csv(['id'], one.rows)), 'empty.csv')).rows).toEqual([['']])
  for (const sample of [
    'id\n""\n\n1',
    'x\n' + '1\n'.repeat(5001),
    Array.from({ length: 41 }, (_, i) => 'x' + i).join(','),
  ])
    await expect(readCSV(bytes(sample), 'overflow.csv')).rejects.toThrow()
  await expect(readCSV(new Uint8Array(2000001).buffer, 'oversize.csv')).rejects.toThrow(/bytes/)
  await expect(readCSV(Uint8Array.from([255]).buffer, 'encoding.csv')).rejects.toThrow(/UTF-8/)
})
