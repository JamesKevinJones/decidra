import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sampleFeatures } from '../src/features.ts'
import { rankFeatures } from '../src/scoring.ts'
import { applyOverrides, assumptionFlags } from '../src/decisions.ts'
import { buildChallengeInput, challengeSchema, mockChallenge, SYSTEM_PROMPT } from '../src/challenge.ts'
import { makeOpenAICompatibleCaller, pickCaller } from './openai-compatible.ts'

const input = buildChallengeInput(applyOverrides(rankFeatures(sampleFeatures)), assumptionFlags(sampleFeatures))

/** A fetch stand-in that records the request and answers like a chat completions endpoint. */
function fakeFetch(content: string) {
  const calls: { url: string; init: RequestInit }[] = []
  const impl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return new Response(
      JSON.stringify({
        model: 'served-model',
        choices: [{ finish_reason: 'stop', message: { content } }],
        usage: { prompt_tokens: 11, completion_tokens: 7 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }) as typeof fetch
  return { impl, calls }
}

test('calls chat completions with the schema and parses the reply', async () => {
  const fake = fakeFetch(JSON.stringify(mockChallenge(input)))
  const call = makeOpenAICompatibleCaller({ baseUrl: 'http://localhost:11434/v1/', apiKey: 'k', model: 'qwen3:4b' }, fake.impl)

  const reply = await call(input)

  assert.deepEqual(reply.result, mockChallenge(input))
  assert.equal(reply.model, 'served-model')
  assert.deepEqual(reply.usage, { input_tokens: 11, output_tokens: 7 })
  const { url, init } = fake.calls[0]
  assert.equal(url, 'http://localhost:11434/v1/chat/completions')
  assert.equal((init.headers as Record<string, string>).Authorization, 'Bearer k')
  const body = JSON.parse(init.body as string)
  assert.equal(body.model, 'qwen3:4b')
  // A reply is ~1.1k tokens. Claude's 16000 is a thinking budget; on a model with no
  // thinking it only lets a repetition loop run until fetch's 300 s timeout.
  assert.equal(body.max_tokens, 4096)
  assert.deepEqual(body.messages[0], { role: 'system', content: SYSTEM_PROMPT })
  assert.deepEqual(body.response_format.json_schema.schema, challengeSchema)
})

test('accepts a reply wrapped in a ```json fence', async () => {
  const fake = fakeFetch('```json\n' + JSON.stringify(mockChallenge(input)) + '\n```')
  const reply = await makeOpenAICompatibleCaller({ baseUrl: 'http://x/v1', apiKey: '', model: 'm' }, fake.impl)(input)
  assert.deepEqual(reply.result, mockChallenge(input))
  assert.equal('Authorization' in (fake.calls[0].init.headers as object), false)
})

test('rejects a reply that is not JSON', async () => {
  const fake = fakeFetch('sorry, no')
  const call = makeOpenAICompatibleCaller({ baseUrl: 'http://x/v1', apiKey: '', model: 'm' }, fake.impl)
  await assert.rejects(call(input), /valid JSON/)
})

test('LLM_BASE_URL selects the OpenAI-compatible caller', async () => {
  const fake = fakeFetch(JSON.stringify(mockChallenge(input)))
  const call = pickCaller({ LLM_BASE_URL: 'http://x/v1', LLM_MODEL: 'm' }, fake.impl)
  await call(input)
  assert.equal(fake.calls.length, 1)
})

test('a fetch timeout is reported as a timeout, not as an unreachable host', async () => {
  const failing = (code: string) =>
    (async () => {
      throw new TypeError('fetch failed', { cause: { code } })
    }) as unknown as typeof fetch
  const config = { baseUrl: 'http://x/v1', apiKey: '', model: 'm' }

  await assert.rejects(makeOpenAICompatibleCaller(config, failing('UND_ERR_HEADERS_TIMEOUT'))(input), /timed out/)
  await assert.rejects(makeOpenAICompatibleCaller(config, failing('ECONNREFUSED'))(input), /Couldn’t reach/)
})

test("a provider error shows the provider's own message", async () => {
  const impl = (async () =>
    new Response(JSON.stringify({ error: { message: 'prediction aborted, token repeat limit reached' } }), {
      status: 500,
    })) as unknown as typeof fetch
  const call = makeOpenAICompatibleCaller({ baseUrl: 'http://x/v1', apiKey: '', model: 'm' }, impl)
  await assert.rejects(call(input), /error 500: prediction aborted, token repeat limit reached/)
})
