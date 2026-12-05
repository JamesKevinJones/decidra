/** Set by vite.config.ts from DECIDRA_AI in .env.local: 'live' calls Claude, 'mock' never does. */
declare const __DECIDRA_AI_MODE__: 'live' | 'mock'
/** LLM_MODEL when LLM_BASE_URL points at another provider; '' means Claude. */
declare const __DECIDRA_AI_MODEL__: string
