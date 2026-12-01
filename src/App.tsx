import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { analyze, syntheticGoal } from './runner'
import type { Entry, Run } from './runner'
import { csv, execute, hash, isMissing, readCSV, issueFacts } from './data'
import type { Dataset, Result } from './data'
import type { Recipe } from '../shared/contracts'
import { recipeSchema } from '../shared/contracts'
import { Evidence } from './Evidence'
import { revision } from '../shared/build'

const penguinHash = 'f204db2c753b0937caac3cb35258562c14f073e4bbc76be24b4c51ce22767a93'
const penguinGoal =
  'Append body_mass_kg by converting body_mass_g from g to kg. Preserve all original measurements and missing values. The dataset metadata already declares NA as missing.'

function download(name: string, text: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type })),
    a = document.createElement('a')
  a.href = url
  a.download = 'traceclean.' + name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function FileButton({
  label,
  accept,
  disabled,
  onFile,
}: {
  label: string
  accept: string
  disabled: boolean
  onFile: (f: File) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <button disabled={disabled} onClick={() => input.current?.click()}>
        {label}
      </button>
      <input
        ref={input}
        aria-label={label}
        hidden
        type="file"
        accept={accept}
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) onFile(f)
        }}
      />
    </>
  )
}
function Table({
  headers,
  rows,
  page,
  setPage,
}: {
  headers: string[]
  rows: string[][]
  page: number
  setPage: (p: number) => void
}) {
  return (
    <>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Record</th>
              {headers.map((h, i) => (
                <th key={i}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(page * 50, page * 50 + 50).map((r, j) => (
              <tr id={'record-' + (page * 50 + j + 1)} tabIndex={-1} key={j}>
                <th>#{page * 50 + j + 1}</th>
                {r.map((v, i) => (
                  <td key={i} title={v}>
                    {v === '' ? <em>empty</em> : v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="pager">
        <span>
          {rows.length
            ? 'Records ' + (page * 50 + 1) + '–' + Math.min(rows.length, (page + 1) * 50)
            : '0 records'}{' '}
          of {rows.length}
        </span>
        <button disabled={!page} onClick={() => setPage(page - 1)}>
          Previous
        </button>
        <button disabled={(page + 1) * 50 >= rows.length} onClick={() => setPage(page + 1)}>
          Next
        </button>
      </div>
    </>
  )
}
export default function App() {
  const [d, setD] = useState<Dataset>(),
    [goal, setGoal] = useState(''),
    [missing, setMissing] = useState<Recipe['missing']>({})
  const [run, setRun] = useState<Run>(),
    [applied, setApplied] = useState<Result>(),
    [trace, setTrace] = useState<Entry[]>([])
  const [saved, setSaved] = useState<Run>()
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState(false)
  const [view, setView] = useState('Original'),
    [page, setPage] = useState(0)
  const controller = useRef<AbortController | null>(null)
  const [tokenColumn, setTokenColumn] = useState('c001'),
    [token, setToken] = useState('')
  const locked = busy || loading
  function clear() {
    setRun(undefined)
    setApplied(undefined)
    setSaved(undefined)
    setTrace([])
    setView('Original')
    setMessage('')
    setError(false)
    setPage(0)
  }
  function fail(e: unknown) {
    setError(true)
    setMessage(e instanceof Error ? e.message : 'Could not complete the operation.')
  }
  async function load(file?: File, sample = 'synthetic') {
    setLoading(true)
    try {
      if (file && file.size > 2000000) throw Error('CSV exceeds 2,000,000 bytes.')
      let bytes: ArrayBuffer
      if (file) bytes = await file.arrayBuffer()
      else {
        const r = await fetch('/samples/' + sample + '.csv')
        if (!r.ok) throw Error('Sample unavailable.')
        bytes = await r.arrayBuffer()
      }
      const next = await readCSV(
        bytes,
        file?.name || sample + '.csv',
        file
          ? 'User file'
          : sample === 'penguins'
            ? 'Palmer Penguins · Horst, Hill & Gorman · CC0'
            : 'Synthetic experiment log',
      )
      const penguins = next.sha256 === penguinHash
      if (!file && sample === 'penguins' && !penguins)
        throw Error('Penguins sample fingerprint differs from the fixed source.')
      const tokens: Recipe['missing'] = {}
      if (penguins) for (const c of next.columns.slice(2, 7)) tokens[c.id] = ['NA']
      clear()
      setD(next)
      setMissing(tokens)
      setTokenColumn('c001')
      setToken('')
      setGoal(penguins ? penguinGoal : file ? '' : syntheticGoal)
    } catch (e) {
      fail(e)
    } finally {
      setLoading(false)
    }
  }
  async function start() {
    if (!d || controller.current) return
    const ctl = new AbortController()
    controller.current = ctl
    setBusy(true)
    setRun(undefined)
    setTrace([])
    setView('Original')
    setError(false)
    setMessage('')
    try {
      const done = await analyze(d, goal, missing, ctl.signal, (t) => {
        if (!ctl.signal.aborted) setTrace(t)
      })
      if (!ctl.signal.aborted) {
        setRun(done)
        setView('Preview')
        setPage(0)
      }
    } catch (e) {
      if (!ctl.signal.aborted) fail(e)
    } finally {
      if (controller.current === ctl) {
        controller.current = null
        setBusy(false)
      }
    }
  }
  function cancel() {
    controller.current?.abort()
    controller.current = null
    setBusy(false)
    setMessage('Analysis canceled. Your source data is available.')
  }
  function apply() {
    if (!run || !d) return
    try {
      setApplied(execute(d, run.preview.recipe))
      setSaved(run)
      setView('Applied')
      setPage(0)
      setMessage('Applied locally. Your downloads are ready.')
      setError(false)
    } catch (e) {
      fail(e)
    }
  }
  async function replay(file: File) {
    if (!d) return
    setLoading(true)
    try {
      if (file.size > 3000000) throw Error('Recipe exceeds 3 MB.')
      const recipe = recipeSchema.parse(JSON.parse(await file.text()))
      const result = execute(d, recipe)
      const id =
        'p_' + (await hash(new TextEncoder().encode(JSON.stringify(recipe)).buffer)).slice(0, 16)
      const local: Run = {
        id: crypto.randomUUID(),
        started: new Date().toISOString(),
        model: 'None (local replay)',
        goal: 'Same-file replay',
        trace: [],
        preview: { id, recipe, result },
        summary: 'Replayed the imported recipe against the matching source fingerprint.',
        unresolved: issueFacts(d.columns, result.issues),
      }
      setRun(local)
      setSaved(local)
      setApplied(result)
      setMissing(recipe.missing)
      setTrace([])
      setView('Applied')
      setPage(0)
      setError(false)
      setMessage('Replayed locally. Zero model requests.')
    } catch (e) {
      fail(e)
    } finally {
      setLoading(false)
    }
  }
  const preview = run?.preview.result,
    chosen = view === 'Applied' ? applied : view === 'Preview' ? preview : undefined
  const metrics = (view === 'Applied' ? applied : preview || applied)?.metrics
  function audit() {
    const run = saved
    if (!applied || !run || !d) return
    const { rows: _, ...records } = applied
    download(
      'audit.json',
      JSON.stringify(
        {
          appVersion: '1.0',
          revision,
          engineVersion: 1,
          input: {
            filename: d.name,
            bytes: d.bytes.byteLength,
            sha256: d.sha256,
            rows: d.rows.length,
            columns: d.columns.length,
            source: d.source,
          },
          recipe: run.preview.recipe,
          execution: {
            id: run.id,
            started: run.started,
            model: run.model,
            goal: run.goal,
            trace: run.trace,
            summary: run.summary,
            unresolved: run.unresolved,
            preview_id: run.preview.id,
          },
          ...records,
        },
        null,
        2,
      ),
    )
  }
  function locate(id: string) {
    const n = Number(id.slice(1))
    setPage(Math.floor((n - 1) / 50))
    setView('Original')
    requestAnimationFrame(() => document.getElementById('record-' + n)?.focus())
  }
  const stage = busy
    ? 'Analyzing'
    : error
      ? 'Needs attention'
      : run && run !== saved
        ? 'Ready to apply'
        : applied
          ? 'Applied'
          : d
            ? 'File loaded'
            : 'Awaiting CSV'
  return (
    <>
      <header className="top">
        <div>
          <strong>
            <b className="logo" aria-hidden="true">
              ≋
            </b>{' '}
            TraceClean
          </strong>
          <nav>
            <a href="https://github.com/TruElysia0/traceclean#readme">Guide</a>
            <a href="https://github.com/TruElysia0/traceclean">GitHub ↗</a>
          </nav>
        </div>
      </header>
      <main>
        <div className="title">
          <div>
            <h1>CSV workbench</h1>
            <p>Describe a change, inspect the evidence, then apply it to your data.</p>
          </div>
          <span className="stage">{stage}</span>
        </div>
        <div className="layout">
          <aside>
            <section>
              <h2>Source file</h2>
              <p className="muted">UTF-8 CSV · 2 MB · up to 5,000 records and 40 columns</p>
              <FileButton
                label="Choose CSV…"
                accept=".csv,text/csv"
                disabled={locked}
                onFile={(f) => void load(f)}
              />
              <h3>Sample datasets</h3>
              <button className="sample" disabled={locked} onClick={() => void load()}>
                Synthetic experiment log <span>↗</span>
              </button>
              <button
                className="sample"
                disabled={locked}
                onClick={() => void load(undefined, 'penguins')}
              >
                Palmer Penguins <span>↗</span>
              </button>
              {d && (
                <div className="file">
                  <strong>{d.name}</strong>
                  <br />
                  {d.source} · {d.bytes.byteLength.toLocaleString()} bytes
                  {d.source !== 'User file' && (
                    <div>
                      <a href={'/samples/' + d.name} download>
                        Download original
                      </a>{' '}
                      ·{' '}
                      <a href="https://github.com/TruElysia0/traceclean/blob/main/public/samples/SOURCES.md">
                        Source notes
                      </a>
                    </div>
                  )}
                </div>
              )}
              {d && (
                <details>
                  <summary>Missing tokens</summary>
                  <p className="muted">
                    Empty strings always count as missing. Declare any additional exact values per
                    column.
                  </p>
                  <label>
                    Column{' '}
                    <select
                      disabled={locked}
                      value={tokenColumn}
                      onChange={(e) => setTokenColumn(e.target.value)}
                    >
                      {d.columns.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="buttons">
                    <input
                      aria-label="Additional missing token"
                      placeholder="Exact token"
                      maxLength={120}
                      disabled={locked}
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                    />
                    <button
                      disabled={
                        locked ||
                        !token ||
                        (missing[tokenColumn] || []).includes(token) ||
                        (missing[tokenColumn] || []).length >= 20
                      }
                      onClick={() => {
                        clear()
                        setMissing({
                          ...missing,
                          [tokenColumn]: [...(missing[tokenColumn] || []), token],
                        })
                        setToken('')
                      }}
                    >
                      Add
                    </button>
                  </div>
                  {(missing[tokenColumn] || []).map((v) => (
                    <button
                      key={v}
                      disabled={locked}
                      onClick={() => {
                        clear()
                        setMissing({
                          ...missing,
                          [tokenColumn]: missing[tokenColumn].filter((t) => t !== v),
                        })
                      }}
                    >
                      Remove {JSON.stringify(v)}
                    </button>
                  ))}
                </details>
              )}
            </section>
            <section>
              <h2>
                <label htmlFor="goal">Cleaning goal</label>
              </h2>
              <textarea
                id="goal"
                value={goal}
                maxLength={2000}
                disabled={!d || locked}
                onChange={(e) => {
                  setRun(undefined)
                  setTrace([])
                  setView('Original')
                  setPage(0)
                  setMessage('')
                  setError(false)
                  setGoal(e.target.value)
                }}
                placeholder="Describe columns, mappings and any known source units."
              />
              <p className="muted">
                Analyze sends your goal, column names, statistics and a few sample values to Workers
                AI. The CSV stays in this browser.
              </p>
              {busy ? (
                <button onClick={cancel}>Cancel analysis</button>
              ) : (
                <button className="primary" disabled={!d || locked || !goal.trim()} onClick={start}>
                  Analyze with AI <span>→</span>
                </button>
              )}
            </section>
            {d && (
              <section>
                <h2>Replay a recipe</h2>
                <p className="muted">
                  Choose the original CSV, then load its saved recipe. Replay checks the file
                  fingerprint and runs locally.
                </p>
                <FileButton
                  label="Load recipe JSON…"
                  accept=".json,application/json"
                  disabled={locked}
                  onFile={replay}
                />
              </section>
            )}
          </aside>
          <article>
            {message && (
              <p className={error ? 'alert' : 'notice'} role={error ? 'alert' : 'status'}>
                {message}
              </p>
            )}
            {busy && (
              <p className="notice" role="status">
                Analyzing · model request {trace.length} of 6…
              </p>
            )}
            {!d ? (
              <section className="emptyState">
                <div aria-hidden="true" className="sheet">
                  ▦
                </div>
                <h2>Open a CSV to inspect its records</h2>
                <p>Select a sample or choose a file from your device.</p>
              </section>
            ) : (
              <>
                <section>
                  <div className="secHead">
                    <h2>Dataset overview</h2>
                    <small>{d.name}</small>
                  </div>
                  <div className="stats">
                    {[
                      ['Records', d.rows.length],
                      ['Input columns', d.columns.length],
                      [
                        'Original missing',
                        metrics?.rawMissing ??
                          d.rows.reduce(
                            (n, r) =>
                              n + r.filter((v, i) => isMissing(v, missing[d.columns[i].id])).length,
                            0,
                          ),
                      ],
                      ['Duplicate groups', d.duplicates.length],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <label>{k}</label>
                        <b>{v}</b>
                      </div>
                    ))}
                  </div>
                  {metrics && (
                    <p className="metrics">
                      {metrics.changed} original cells changed · {metrics.added} new columns ·{' '}
                      {metrics.successful} of {metrics.derivedCells} derived values generated ·{' '}
                      {metrics.unfilled} unfilled · {metrics.normalizedMissing} normalized missing ·{' '}
                      {metrics.duplicateRecords} duplicate records
                    </p>
                  )}
                </section>
                {run && (
                  <section>
                    <div className="secHead">
                      <h2>Recipe review</h2>
                      {saved !== run && (
                        <button className="primary" onClick={apply}>
                          Apply recipe
                        </button>
                      )}
                    </div>
                    <p>{run.summary}</p>
                    {!!run.unresolved.length && (
                      <details>
                        <summary>Unresolved items</summary>
                        <ul>
                          {run.unresolved.map((fact) => (
                            <li key={fact}>{fact}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                    <ol>
                      {run.preview.recipe.steps.map((s, i) => (
                        <li key={i}>
                          <strong>{s.op.replaceAll('_', ' ')}</strong> ·{' '}
                          {s.op === 'trim_whitespace'
                            ? s.columns
                                .map((id) => d.columns.find((c) => c.id === id)?.name)
                                .join(', ')
                            : d.columns.find((c) => c.id === s.column)?.name}
                          {s.op === 'convert_unit' && (
                            <div>
                              → {s.name} ({s.target}) ·{' '}
                              {s.default_unit
                                ? 'Default ' + s.default_unit + ' from “' + s.basis + '”'
                                : 'Explicit suffixes only'}
                            </div>
                          )}
                          {s.op === 'map_values' && (
                            <div>
                              {Object.entries(s.mapping)
                                .map(([a, b]) => a + ' → ' + b)
                                .join(' · ')}
                            </div>
                          )}
                        </li>
                      ))}
                    </ol>
                    <small>
                      Missing tokens · empty string
                      {Object.entries(run.preview.recipe.missing)
                        .map(([id, v]) => ' · ' + id + ' ' + JSON.stringify(v))
                        .join('')}
                    </small>
                    <Evidence
                      key={run.id}
                      dataset={d}
                      result={run.preview.result}
                      locate={locate}
                    />
                  </section>
                )}
                {applied && saved && (
                  <section>
                    <h2>{saved === run ? 'Download results' : 'Previous applied result'}</h2>
                    <div className="buttons">
                      <button
                        onClick={() =>
                          download(
                            'cleaned.csv',
                            csv(applied.headers, applied.rows),
                            'text/csv;charset=utf-8',
                          )
                        }
                      >
                        Cleaned CSV
                      </button>
                      <button onClick={audit}>Audit JSON</button>
                      <button
                        onClick={() =>
                          download('recipe.json', JSON.stringify(saved.preview.recipe, null, 2))
                        }
                      >
                        Recipe JSON
                      </button>
                      {!!applied.export.escaped.length && (
                        <button
                          onClick={() =>
                            download(
                              'spreadsheet-safe.csv',
                              csv(applied.headers, applied.rows, true),
                              'text/csv;charset=utf-8',
                            )
                          }
                        >
                          Excel / LibreOffice safe copy
                        </button>
                      )}
                    </div>
                  </section>
                )}
                <section>
                  <div className="secHead">
                    <h2>Data records</h2>
                    <div className="tabs">
                      {[
                        'Original',
                        ...(preview ? ['Preview'] : []),
                        ...(applied ? ['Applied'] : []),
                      ].map((v) => (
                        <button
                          key={v}
                          aria-pressed={v === view}
                          onClick={() => {
                            setView(v)
                            setPage(0)
                          }}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Table
                    headers={chosen?.headers || d.columns.map((c) => c.name)}
                    rows={chosen?.rows || d.rows}
                    page={page}
                    setPage={setPage}
                  />
                </section>
              </>
            )}
            {!!trace.length && (
              <section>
                <details>
                  <summary>
                    Agent trace · {trace.length} model requests ·{' '}
                    {trace.filter((t) => t.tool).length} tool calls
                  </summary>
                  {trace.map((t) => (
                    <details key={t.turn}>
                      <summary>
                        {t.turn}. {t.tool || t.error || 'Model request'} · {t.ms} ms ·{' '}
                        {t.usage?.total_tokens ?? 'unknown'} tokens
                      </summary>
                      <pre>{JSON.stringify(t, null, 2)}</pre>
                    </details>
                  ))}
                </details>
              </section>
            )}
          </article>
        </div>
      </main>
    </>
  )
}
