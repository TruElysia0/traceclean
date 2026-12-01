import { useState } from 'react'
import type { Dataset, Result } from './data'

export function Evidence({
  dataset,
  result,
  locate,
}: {
  dataset: Dataset
  result: Result
  locate: (id: string) => void
}) {
  const [kind, setKind] = useState('Changes'),
    [page, setPage] = useState(0)
  const name = (id: string) => dataset.columns.find((c) => c.id === id)?.name || id
  const groups = ['Changes', 'Derived values', 'Issues', 'Duplicate groups']
  const count = [
    result.diffs.length,
    result.derived.length,
    result.issues.length,
    result.duplicates.length,
  ][groups.indexOf(kind)]
  const slice = <T,>(values: T[]) => values.slice(page * 12, (page + 1) * 12)
  const link = (id: string) => (
    <button className="recordLink" onClick={() => locate(id)}>
      #{Number(id.slice(1))}
    </button>
  )
  return (
    <details>
      <summary>Inspect changes and issues</summary>
      <div className="evidenceTabs">
        {groups.map((k) => (
          <button
            aria-pressed={kind === k}
            key={k}
            onClick={() => {
              setKind(k)
              setPage(0)
            }}
          >
            {k}
          </button>
        ))}
      </div>
      <p className="muted">
        {Object.entries(result.metrics.issueCounts)
          .map(([k, n]) => k.replaceAll('_', ' ') + ' ' + n)
          .join(' · ') || 'No unresolved issues.'}
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {(kind === 'Changes'
                ? ['Record', 'Column', 'Original', 'Final', 'Operations']
                : kind === 'Derived values'
                  ? ['Record', 'Column', 'Step input', 'Unit evidence', 'Result']
                  : kind === 'Issues'
                    ? ['Record', 'Column', 'Original', 'Reason']
                    : ['Source records']
              ).map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {kind === 'Changes' &&
              slice(result.diffs).map((x, i) => (
                <tr key={i}>
                  <td>{link(x.row_id)}</td>
                  <td>{name(x.column_id)}</td>
                  <td>
                    <code>{JSON.stringify(x.raw)}</code>
                  </td>
                  <td>
                    <code>{JSON.stringify(x.final)}</code>
                  </td>
                  <td>{x.operations.join(' → ')}</td>
                </tr>
              ))}
            {kind === 'Derived values' &&
              slice(result.derived).map((x, i) => (
                <tr key={i}>
                  <td>{link(x.row_id)}</td>
                  <td>{name(x.source_id)}</td>
                  <td>{JSON.stringify(x.input)}</td>
                  <td>{[x.unit, x.basis].filter(Boolean).join(' · ') || '—'}</td>
                  <td>{x.result || x.status}</td>
                </tr>
              ))}
            {kind === 'Issues' &&
              slice(result.issues).map((x, i) => (
                <tr key={i}>
                  <td>{link(x.row_id)}</td>
                  <td>{name(x.column_id)}</td>
                  <td>{JSON.stringify(x.raw)}</td>
                  <td>
                    {x.type.replaceAll('_', ' ')} · {x.reason}
                  </td>
                </tr>
              ))}
            {kind === 'Duplicate groups' &&
              slice(result.duplicates).map((ids, i) => (
                <tr key={i}>
                  <td>
                    {ids.map((id) => (
                      <span key={id}>{link(id)} </span>
                    ))}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <div className="pager">
        <span>
          {count
            ? Math.min(page * 12 + 1, count) +
              '–' +
              Math.min(page * 12 + 12, count) +
              ' of ' +
              count
            : 'No entries'}
        </span>
        <button disabled={!page} onClick={() => setPage(page - 1)}>
          Previous
        </button>
        <button disabled={(page + 1) * 12 >= count} onClick={() => setPage(page + 1)}>
          Next
        </button>
      </div>
    </details>
  )
}
