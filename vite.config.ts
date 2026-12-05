import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { challengeApi } from './server/challenge-api.ts'
import { pickCaller } from './server/openai-compatible.ts'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // The '' prefix loads every variable from .env.local into this Node process
  // only. Vite exposes just VITE_-prefixed ones to the browser, so the key never
  // reaches it.
  const env = loadEnv(mode, process.cwd(), '')
  // Off unless asked for: no live model calls, and no cost, by default.
  const aiMode = env.DECIDRA_AI === 'live' ? 'live' : 'mock'

  return {
    // LLM_BASE_URL picks any OpenAI-compatible provider; unset keeps Claude.
    plugins: [react(), challengeApi(aiMode, pickCaller(env))],
    define: {
      __DECIDRA_AI_MODE__: JSON.stringify(aiMode),
      __DECIDRA_AI_MODEL__: JSON.stringify(env.LLM_BASE_URL ? env.LLM_MODEL || 'gpt-4.1-mini' : ''),
    },
  }
})
