import Papa from 'papaparse'
import { validSavedBasis } from './unit-evidence'
import { Decimal } from 'decimal.js'
import { recipeSchema } from '../shared/contracts'
import type { Recipe, Step } from '../shared/contracts'

const Exact = Decimal.clone({ precision: 40 })
const units = {
  ms: ['time', '0.001'],
  s: ['time', '1'],
  min: ['time', '60'],
  mm: ['length', '0.001'],
  cm: ['length', '0.01'],
  m: ['length', '1'],
  g: ['mass', '1'],
  kg: ['mass', '1000'],
} as const
type Unit = keyof typeof units
type Convert = Extract<Step, { op: 'convert_unit' }>
export const rowId = (i: number) => 'r' + String(i + 1).padStart(6, '0')
export const clip = (s: string) => (s.length > 120 ? s.slice(0, 119) + '…' : s)
export async function hash(bytes: ArrayBuffer) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('')
}
export async function readCSV(bytes: ArrayBuffer, name: string, source = 'User file') {
  if (bytes.byteLength > 2000000) throw Error('CSV exceeds 2,000,000 bytes.')
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw Error('Use UTF-8 encoded CSV.')
  }
  if (!text.length) throw Error('CSV is empty.')
  const records: string[][] = []
  let cursor = 0
  Papa.parse<string[]>(text, {
    delimiter: ',',
    header: false,
    dynamicTyping: false,
    skipEmptyLines: false,
    step(part) {
      if (part.errors.length)
        throw Error(
          'CSV parse error near source record #' + records.length + ': ' + part.errors[0].message,
        )
      const raw = text.slice(cursor, part.meta.cursor)
      cursor = part.meta.cursor
      if (!raw && cursor === text.length) return
      if (/^(?:\r\n|\n|\r)$/.test(raw))
        throw Error('Blank record at source record #' + records.length + '.')
      if (records.length > 5000) throw Error('Maximum 5,000 data records.')
      records.push(part.data)
    },
  })
  const [header, ...rows] = records
  if (!header) throw Error('CSV has no header.')
  if (header.length > 40 || rows.length > 5000)
    throw Error('Maximum 40 columns and 5,000 data records.')
  const seen = new Set<string>()
  const columns = header.map((name, i) => {
    if (!name.trim() || seen.has(name.trim()))
      throw Error('Empty or duplicate header at column ' + (i + 1) + '.')
    seen.add(name.trim())
    return { id: 'c' + String(i + 1).padStart(3, '0'), name }
  })
  rows.forEach((row, i) => {
    if (row.length !== header.length)
      throw Error(
        'Source record #' +
          (i + 1) +
          ' has ' +
          row.length +
          ' fields; expected ' +
          header.length +
          '.',
      )
  })
  const grouped = new Map<string, string[]>()
  rows.forEach((row, i) => {
    const key = JSON.stringify(row)
    const list = grouped.get(key)
    if (list) list.push(rowId(i))
    else grouped.set(key, [rowId(i)])
  })
  const duplicates = [...grouped.values()].filter((ids) => ids.length > 1)
  return { name, source, bytes, sha256: await hash(bytes), columns, rows, duplicates }
}
export type Dataset = Awaited<ReturnType<typeof readCSV>>
export const csv = (header: string[], rows: string[][], safe = false) =>
  Papa.unparse([header, ...rows], {
    escapeFormulae: safe,
    newline: '\r\n',
    quotes: (value: unknown) => header.length === 1 && value === '',
  })
export const isMissing = (value: string, tokens: string[] = []) =>
  value === '' || tokens.includes(value)
export function profile(d: Dataset, missing: Recipe['missing'], ids = d.columns.map((c) => c.id)) {
  return {
    rows: d.rows.length,
    columns: d.columns.length,
    duplicateGroups: d.duplicates.length,
    duplicateExamples: d.duplicates.slice(0, 3).map((g) => g.slice(0, 3)),
    fields: ids.map((id) => {
      const i = d.columns.findIndex((c) => c.id === id)
      if (i < 0) throw Error('Unknown column ' + id)
      const counts = new Map<string, number>(),
        suffixes = new Set<string>()
      let absent = 0
      for (const row of d.rows) {
        const v = row[i]
        if (isMissing(v, missing[id])) absent++
        counts.set(v, (counts.get(v) || 0) + 1)
        const suffix = v.trim().match(/\d\s*(ms|s|min|mm|cm|m|kg|g)$/)?.[1]
        if (suffix) suffixes.add(suffix)
      }
      return {
        ...d.columns[i],
        missing: absent,
        units: [...suffixes],
        common: [...counts]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([v, n]) => [clip(v), n]),
        samples: d.rows.slice(0, 3).map((r, j) => ({ row: rowId(j), value: clip(r[i]) })),
      }
    }),
  }
}
function convert(value: string, step: Convert) {
  const m = value
    .trim()
    .match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE]([+-]?\d+))?)\s*([a-zA-Zµμ]+)?$/)
  if (!m) return { reason: 'invalid_number', value: '' }
  const digits = m[1].split(/[eE]/)[0].replace(/[^\d]/g, '').replace(/^0+/, '')
  if (digits.length > 30 || Math.abs(Number(m[2] || 0)) > 30)
    return { reason: 'number_out_of_range', value: '' }
  const unit = m[3] || step.default_unit
  if (!unit) return { reason: 'unspecified_unit', value: '' }
  if (!Object.hasOwn(units, unit) || units[unit as Unit][0] !== units[step.target][0])
    return { unit, reason: 'unsupported_unit', value: '' }
  return {
    unit,
    basis: m[3] ? 'explicit suffix' : step.basis,
    value: new Exact(m[1])
      .times(units[unit as Unit][1])
      .div(units[step.target][1])
      .toFixed(),
  }
}
export function execute(d: Dataset, input: Recipe) {
  const recipe = recipeSchema.parse(input)
  if (recipe.sha256 !== d.sha256 || JSON.stringify(recipe.columns) !== JSON.stringify(d.columns))
    throw Error('Recipe requires the exact original file (SHA-256 and headers).')
  const index = (id: string) => {
    const i = d.columns.findIndex((c) => c.id === id)
    if (i < 0) throw Error('Unknown source column ' + id)
    return i
  }
  Object.keys(recipe.missing).forEach(index)
  const headers = d.columns.map((c) => c.name),
    rows = d.rows.map((r) => [...r])
  const logs = new Map<string, string[]>()
  const diffs: {
    row_id: string
    column_id: string
    raw: string
    final: string
    operations: string[]
  }[] = []
  const issues: { type: string; row_id: string; column_id: string; raw: string; reason: string }[] =
    []
  const derived: {
    row_id: string
    column_id: string
    source_id: string
    raw: string
    input: string
    unit: string | null
    basis: string | null
    result: string
    status: string
    operation: string
  }[] = []
  let added = 0
  recipe.steps.forEach((step, k) => {
    const op = 'op' + (k + 1)
    const ids = step.op === 'trim_whitespace' ? step.columns : [step.column]
    if (
      step.op === 'map_values' &&
      Object.values(step.mapping).some((v) => !step.canonical.includes(v))
    )
      throw Error('Each mapping target must be canonical.')
    if (step.op === 'convert_unit') {
      if (!validSavedBasis(d.columns[index(step.column)], step))
        throw Error(
          'Recipe default unit has no matching affirmative source declaration. Analyze the original again or use explicit suffixes only.',
        )
      if (!step.name.trim() || headers.some((h) => h.trim() === step.name.trim()))
        throw Error('Derived header is empty or conflicts with ' + step.name)
      if (
        step.default_unit &&
        (!step.basis.trim() || units[step.default_unit][0] !== units[step.target][0])
      )
        throw Error('Default unit requires compatible dimensions and a source.')
      headers.push(step.name)
      added++
    }
    for (const id of new Set(ids)) {
      const i = index(id)
      rows.forEach((row, j) => {
        const v = row[i],
          raw = d.rows[j][i],
          rid = rowId(j),
          missing = isMissing(v, recipe.missing[id])
        const issue = (type: string, reason: string) =>
          issues.push({ type, row_id: rid, column_id: id, raw, reason })
        if (step.op === 'convert_unit') {
          const c = missing ? { reason: 'missing', value: '' } : convert(v, step)
          if (c.reason && !missing)
            issue(c.reason, 'Cannot convert ' + JSON.stringify(v) + ' to ' + step.target)
          derived.push({
            row_id: rid,
            column_id: 'd' + added,
            source_id: id,
            raw,
            input: v,
            unit: c.unit ?? null,
            basis: c.basis ?? null,
            result: c.value,
            status: c.reason || 'success',
            operation: op,
          })
          row.push(c.value)
          return
        }
        let next = v
        if (step.op === 'trim_whitespace') next = v.trim()
        else if (!missing && Object.hasOwn(step.mapping, v)) next = step.mapping[v]
        else if (!missing && !step.canonical.includes(v))
          issue('unmapped', 'Unmapped value ' + JSON.stringify(v))
        if (next !== v) {
          const key = j + ':' + i
          const ops = logs.get(key) || []
          ops.push(op)
          logs.set(key, ops)
          row[i] = next
        }
      })
    }
  })
  let rawMissing = 0,
    normalizedMissing = 0
  rows.forEach((row, j) =>
    d.columns.forEach(({ id }, i) => {
      const raw = d.rows[j][i],
        final = row[i]
      if (isMissing(raw, recipe.missing[id])) rawMissing++
      if (isMissing(final, recipe.missing[id])) {
        normalizedMissing++
        issues.push({
          type: 'missing',
          row_id: rowId(j),
          column_id: id,
          raw,
          reason: 'Matches declared missing token',
        })
      }
      if (raw !== final)
        diffs.push({
          row_id: rowId(j),
          column_id: id,
          raw,
          final,
          operations: logs.get(j + ':' + i)!,
        })
    }),
  )
  const escaped: { record: string; column: number }[] = []
  ;[headers, ...rows].forEach((row, j) =>
    row.forEach((v, i) => {
      if (/^[=+\-@\t\r]/.test(v))
        escaped.push({ record: j ? rowId(j - 1) : 'header', column: i + 1 })
    }),
  )
  const successful = derived.filter((c) => c.status === 'success').length
  const counts: Record<string, number> = {}
  for (const issue of issues) counts[issue.type] = (counts[issue.type] || 0) + 1
  return {
    headers,
    rows,
    diffs,
    derived,
    issues,
    duplicates: d.duplicates,
    export: {
      escapeRule: 'Prefix = + - @ TAB CR with an apostrophe in spreadsheet-safe CSV only.',
      escaped,
    },
    metrics: {
      changed: diffs.length,
      added,
      derivedCells: derived.length,
      successful,
      unfilled: derived.length - successful,
      rawMissing,
      normalizedMissing,
      duplicateGroups: d.duplicates.length,
      duplicateRecords: d.duplicates.reduce((s, g) => s + g.length, 0),
      issueCounts: counts,
    },
  }
}
export type Result = ReturnType<typeof execute>

export function issueFacts(columns: Recipe['columns'], issues: Result['issues']): string[] {
  const groups = new Map<string, { label: string; count: number; examples: string[] }>()
  for (const issue of issues) {
    const key = issue.column_id + ':' + issue.type
    const column = columns.find((c) => c.id === issue.column_id)!
    const group = groups.get(key) ?? {
      label: column.name + ' · ' + issue.type,
      count: 0,
      examples: [],
    }
    group.count++
    if (group.examples.length < 3) {
      const detail = issue.type === 'missing' ? '' : ' (' + clip(issue.reason) + ')'
      group.examples.push('#' + Number(issue.row_id.slice(1)) + detail)
    }
    groups.set(key, group)
  }
  return [...groups.values()].map(
    (g) =>
      g.label +
      ': ' +
      g.count +
      ' · ' +
      g.examples.join(', ') +
      (g.count > g.examples.length ? ', …' : ''),
  )
}
