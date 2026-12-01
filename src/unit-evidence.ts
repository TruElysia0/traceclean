import type { Recipe, Step } from '../shared/contracts'

type Conversion = Extract<Step, { op: 'convert_unit' }>
type Unit = NonNullable<Conversion['default_unit']>
type Column = Recipe['columns'][number]

const symbols = 'ms|min|s|mm|cm|m|kg|g'
const target = '(?:' + symbols + '|seconds?|millimeters?|centimeters?|meters?|grams?|kilograms?)'
const identifier = '[\\p{L}_][\\p{L}\\p{N}_-]*'
const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Read only complete declarations about the named source. The model's basis text
// is never evidence. In particular, a matching substring of a longer clause
// cannot turn a negation, example, question or condition into a declaration.
function declaredUnit(clause: string, name: string): Unit | undefined {
  const c = literal(name)
  const patterns = [
    '(?:bare|unitless|unsuffixed) ' + c + ' (?:is|is in|values are in) (' + symbols + ')',
    '(?:the )?(?:source|default) unit (?:for|of) ' + c + ' is (' + symbols + ')',
    '(?:convert |append ' +
      identifier +
      ' by converting )' +
      c +
      ' from (' +
      symbols +
      ') to ' +
      target,
    c + '(?:的)?(?:默认|源)单位(?:为|是)\\s*(' + symbols + ')',
    '将' + c + '从(' + symbols + ')(?:转换|换算)为' + target,
  ]
  for (const pattern of patterns) {
    const match = new RegExp('^(?:' + pattern + ')$', 'iu').exec(clause)
    if (match) return match[1].toLowerCase() as Unit
  }
}

function headerUnits(name: string): string[] {
  const marks = [
    ...name.matchAll(new RegExp('(?:_|\\(|\\[)(' + symbols + ')(?=$|_|\\)|\\])', 'ig')),
  ]
  if (
    !new RegExp(
      '(?:_(?:' + symbols + ')|\\((?:' + symbols + ')\\)|\\[(?:' + symbols + ')\\])$',
      'i',
    ).test(name)
  )
    return []
  return marks.map((m) => m[1].toLowerCase())
}

// Closed forms for independent instructions that can accompany a declaration.
// Unparsed prose still goes to the agent, but cannot authorize a bare value.
function independentClause(text: string): boolean {
  const mapping = new RegExp(
    '^in ' + identifier + ', use this exact mapping: (\\{.*\\})$',
    'iu',
  ).exec(text)
  if (mapping) {
    try {
      const pairs = JSON.parse(mapping[1])
      return Object.values(pairs).every((v) => typeof v === 'string')
    } catch {
      return false
    }
  }
  const forms = [
    'trim(?: whitespace from)? (?:both columns: )?' + identifier + ' and ' + identifier,
    'trim (?:whitespace from )?' + identifier,
    'the canonical values are ' + identifier + ' and ' + identifier,
    'preserve other values as unknown',
    'prefer explicit suffixes',
    'report missing fields and exact duplicates',
    '(?:preserve|keep|retain) (?:all |every )?(?:original )?(?:measurements?|columns?|records?)(?: and missing values)?',
    'the dataset metadata already declares ' + identifier + ' as missing',
    '(?:append ' + identifier + ' in |convert ' + identifier + ' to )' + target,
    '保留原列',
    '保留缺失项',
  ]
  return forms.some((form) => new RegExp('^(?:' + form + ')$', 'iu').test(text))
}

export function sourceBasis(
  columns: Column[],
  columnId: string,
  proposed: Unit,
  goal: string,
): string | null {
  const column = columns.find((c) => c.id === columnId)
  if (!column) return null
  const units = new Set(headerUnits(column.name))
  let basis = units.has(proposed) ? column.name : null
  for (const clause of goal
    .split(/[.;。；\n]/u)
    .map((s) => s.trim())
    .filter(Boolean)) {
    const matches = columns
      .map((c) => ({ column: c, unit: declaredUnit(clause, c.name) }))
      .filter((m) => m.unit)
    if (matches.length === 1) {
      const match = matches[0]
      if (match.column.id === columnId) {
        units.add(match.unit!)
        basis ??= clause
      }
    } else if (matches.length || !independentClause(clause)) return null
  }
  return units.size === 1 && units.has(proposed) ? basis : null
}

export function bindDefaultUnits(columns: Column[], goal: string, steps: Step[]) {
  for (const step of steps) {
    if (step.op !== 'convert_unit') continue
    const basis = step.default_unit
      ? sourceBasis(columns, step.column, step.default_unit, goal)
      : null
    step.basis = basis ?? ''
    if (!basis) step.default_unit = null
  }
}

export function validSavedBasis(column: Column, step: Conversion): boolean {
  if (!step.default_unit) return true
  const units = new Set(headerUnits(column.name))
  if (step.basis !== column.name) {
    const declared = declaredUnit(step.basis, column.name)
    if (!declared) return false
    units.add(declared)
  }
  return units.size === 1 && units.has(step.default_unit)
}
