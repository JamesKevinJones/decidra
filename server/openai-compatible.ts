import { challengeSchema, parseChallenge, SYSTEM_PROMPT, userPrompt } from '../src/challenge.ts'
import type { LlmCaller } from './challenge-handler.ts'
import { makeClaudeCaller } from './claude.ts'

export type OpenAICompatibleConfig = { baseUrl: string; apiKey: string; model: string }

/**
 * The provider-agnostic path: any OpenAI-compatible chat completions endpoint
 * (OpenAI, Gemini, Groq, OpenRouter, Z.ai, Ollama, Anthropic's compat layer).
 * Same contract as the Claude caller, so the handler can't tell them apart.
 */
export function makeOpenAICompatibleCaller(config: OpenAICompatibleConfig, fetchImpl: typeof fetch = fetch): LlmCaller {
  return async (input) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}` // local servers need no key

    let response: Response
    try {
      response = await fetchImpl(`${config.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: config.model,
          max_tokens: 16000,
          response_format: { type: 'json_schema', json_schema: { name: 'challenge', strict: true, schema: challengeSchema } },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userPrompt(input) },
          ],
        }),
      })
    } catch {
      throw new Error(`Couldn’t reach ${config.baseUrl}. Check LLM_BASE_URL and your connection.`)
    }
    if (response.status === 401 || response.status === 403)
      throw new Error('The model provider rejected the credentials. Check LLM_API_KEY in .env.local.')
    if (response.status === 429) throw new Error('The model provider is rate-limiting requests. Wait a minute and try again.')
    if (!response.ok) throw new Error(`Model provider error ${response.status}.`)

    const payload = (await response.json()) as {
      model?: string
      choices?: { finish_reason?: string; message?: { content?: string | null } }[]
      usage?: { prompt_tokens?: number; completion_tokens?: number }
    }
    const choice = payload.choices?.[0]
    if (choice?.finish_reason === 'length') throw new Error('The model’s reply was cut off before it finished. Try again.')

    const text = choice?.message?.content ?? ''
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1] ?? text
    let data: unknown
    try {
      data = JSON.parse(fenced.trim())
    } catch {
      throw new Error('The model’s reply wasn’t valid JSON.')
    }
    const result = parseChallenge(data, input)
    if (!result) throw new Error('The model’s reply didn’t match the features that were sent.')

    const usage = { input_tokens: payload.usage?.prompt_tokens ?? 0, output_tokens: payload.usage?.completion_tokens ?? 0 }
    const model = payload.model ?? config.model
    console.log(`[decidra] challenge: ${model}, ${usage.input_tokens} in / ${usage.output_tokens} out tokens`)
    return { result, model, usage }
  }
}

/** LLM_BASE_URL set: any OpenAI-compatible provider. Unset: Claude, as before. */
export function pickCaller(env: Record<string, string | undefined>, fetchImpl: typeof fetch = fetch): LlmCaller {
  if (env.LLM_BASE_URL)
    return makeOpenAICompatibleCaller(
      { baseUrl: env.LLM_BASE_URL, apiKey: env.LLM_API_KEY ?? '', model: env.LLM_MODEL || 'gpt-4.1-mini' },
      fetchImpl,
    )
  return makeClaudeCaller(env.ANTHROPIC_API_KEY || undefined)
}
