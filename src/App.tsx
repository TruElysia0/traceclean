import { useState } from 'react'
import Papa from 'papaparse'
import { callSchema, summarySchema } from '../shared/probe'
import type { Summary } from '../shared/probe'

function makeSample() {
  const count = 4 + Math.floor(Math.random() * 5)
  const csv = ['item,status', ...Array.from({ length: count }, (_, i) =>
    `T-${100 + i},${i % 3 === 0 ? '' : 'ready'}`)].join('\n')
  return Papa.parse<string[]>(csv, { skipEmptyLines: true }).data.slice(1)
}

async function post(body: unknown) {
  const response = await fetch('/api/probe', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || `Request failed (${response.status}).`)
  return result
}

export default function App() {
  const [rows] = useState(makeSample)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState(false)
  const [receipt, setReceipt] = useState('')
  async function check() {
    setBusy(true)
    setError(false)
    setReceipt('')
    try {
      setStatus('Waiting for the model to request a table profile…')
      const first = await post({ turn: 'start' })
      const call = callSchema.parse(first.call)
      const summary: Summary = { rows: rows.length, emptyCells: rows.flat().filter(cell => cell === '').length }
      setStatus('Returning the local counts to the model…')
      const second = await post({ turn: 'finish', call, summary })
      const received = summarySchema.parse(second.received)
      if (second.toolCallId !== call.id || received.rows !== summary.rows || received.emptyCells !== summary.emptyCells) {
        throw new Error('The returned profile does not match this table.')
      }
      setReceipt(JSON.stringify({ request: first, toolResult: { tool_call_id: call.id, summary }, response: second }, null, 2))
      setStatus(`Verified · The model returned ${received.rows} rows and ${received.emptyCells} empty cells.`)
    } catch (cause) {
      setError(true)
      setStatus(cause instanceof Error ? cause.message : 'The check could not complete.')
    } finally { setBusy(false) }
  }
  return <main>
    <header><span className="mark" aria-hidden="true">✓</span><strong>TraceClean</strong></header>
    <h1>Check a CSV profile</h1>
    <p className="intro">A model asks your browser to count rows and empty cells. Only those two counts leave the browser.</p>
    <section aria-labelledby="sample">
      <h2 id="sample">Local sample</h2>
      <table><thead><tr><th>item</th><th>status</th></tr></thead>
        <tbody>{rows.map(([item, state]) => <tr key={item}><td>{item}</td><td>{state || <span className="empty" aria-label="empty cell">empty</span>}</td></tr>)}</tbody>
      </table>
    </section>
    <button disabled={busy} onClick={check}>{busy ? 'Checking…' : 'Run model check'}</button>
    <p role="status" className={error ? 'error' : 'status'}>{status}</p>
    {receipt && <details><summary>View tool call and usage</summary><pre>{receipt}</pre></details>}
  </main>
}
