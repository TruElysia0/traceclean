import { z } from 'zod'
import { callSchema, model, probeRequest, summarySchema, toolName } from '../shared/probe'

interface Bindings {
  AI: { run(model: string, input: Record<string, unknown>): Promise<unknown> }
  MODEL_LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> }
}

const history = [
  { role: 'system', content: 'You check a CSV profile. First call profile_table exactly once. After its result, return only a JSON object containing the integer fields rows and emptyCells copied from the tool.' },
  { role: 'user', content: 'Check the sample currently held by my browser.' },
]
const tools = [{
  type: 'function',
  function: {
    name: toolName, description: 'Count data rows and empty cells in the current browser sample.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
  },
}]
const completion = z.object({
  id: z.string().optional(),
  model: z.string().optional(),
  usage: z.object({
    prompt_tokens: z.number().optional(), completion_tokens: z.number().optional(),
    total_tokens: z.number().optional(),
  }).optional(),
  choices: z.array(z.object({
    finish_reason: z.string().nullish(),
    message: z.object({ content: z.string().nullish(), tool_calls: z.array(z.unknown()).nullish() }),
  })).min(1),
})
const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { 'cache-control': 'no-store', ...headers } })

async function readSmallBody(request: Request): Promise<string | null> {
  const reader = request.body?.getReader()
  if (!reader) return ''
  const bytes = new Uint8Array(1500)
  let used = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return new TextDecoder().decode(bytes.subarray(0, used))
    if (value.length > bytes.length - used) {
      await reader.cancel()
      return null
    }
    bytes.set(value, used)
    used += value.length
  }
}

async function runProbe(request: Request, env: Bindings) {
  const ip = request.headers.get('CF-Connecting-IP') || 'local'
  const limit = await env.MODEL_LIMIT.limit({ key: ip })
  if (!limit.success) return json({ error: 'Rate limit reached. Try again in one minute.' }, 429, { 'retry-after': '60' })
  if (!request.headers.get('content-type')?.includes('application/json')) return json({ error: 'Expected JSON.' }, 415)
  const raw = await readSmallBody(request)
  if (raw === null) return json({ error: 'Request too large.' }, 413)
  let body: unknown
  try { body = JSON.parse(raw) } catch { return json({ error: 'Invalid JSON.' }, 400) }
  const parsed = probeRequest.safeParse(body)
  if (!parsed.success) return json({ error: 'Invalid probe input.' }, 400)
  const input = parsed.data
  const messages: unknown[] = [...history]
  if (input.turn === 'finish') {
    messages.push(
      { role: 'assistant', content: null, tool_calls: [input.call] },
      { role: 'tool', tool_call_id: input.call.id, content: JSON.stringify(input.summary) },
    )
  }
  const reply = completion.safeParse(await env.AI.run(model, {
    messages, tools, tool_choice: input.turn === 'start' ? 'required' : 'none',
    ...(input.turn === 'finish' ? { response_format: { type: 'json_object' } } : {}),
    parallel_tool_calls: false, max_completion_tokens: 1024, stream: false,
    chat_template_kwargs: { enable_thinking: false },
  }))
  if (!reply.success) return json({ error: 'Unexpected model response structure.' }, 502)
  const { id, usage, choices } = reply.data
  const { message, finish_reason } = choices[0]
  const trace = { model, responseId: id, finishReason: finish_reason, usage }
  if (input.turn === 'start') {
    const call = z.tuple([callSchema]).safeParse(message.tool_calls)
    if (!call.success) return json({ error: 'Expected one profile_table request.', trace }, 502)
    return json({ call: call.data[0], trace })
  }
  let result: unknown
  try { result = JSON.parse(message.content?.trim() || '') } catch { return json({ error: 'Model did not return JSON.', trace }, 502) }
  const checked = summarySchema.safeParse(result)
  if (!checked.success || checked.data.rows !== input.summary.rows || checked.data.emptyCells !== input.summary.emptyCells) {
    return json({ error: 'Model result disagrees with the local profile.', trace }, 502)
  }
  return json({ received: checked.data, toolCallId: input.call.id, trace })
}

export default {
  async fetch(request: Request, env: Bindings): Promise<Response> {
    const { pathname } = new URL(request.url)
    if (pathname === '/api/health' && request.method === 'GET') {
      return json({ service: 'TraceClean', model, aiBound: typeof env.AI?.run === 'function', limiterBound: typeof env.MODEL_LIMIT?.limit === 'function' })
    }
    if (pathname !== '/api/probe') return json({ error: 'Unknown endpoint.' }, 404)
    if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405, { allow: 'POST' })
    try { return await runProbe(request, env) }
    catch (error) {
      const code = error instanceof Error ? error.message.match(/\b\d{4,6}\b/)?.[0] : undefined
      return json({ error: 'Cloudflare binding request failed.', providerCode: code }, 502)
    }
  },
}
