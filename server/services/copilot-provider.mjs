export function configureCopilotProvider(env, fetcher = fetch) {
  if (!env.COPILOT_OLLAMA_ORIGIN && !env.COPILOT_OLLAMA_MODEL) return null
  const base = new URL(env.COPILOT_OLLAMA_ORIGIN ?? 'http://127.0.0.1:11434')
  if (base.protocol !== 'http:' || base.hostname !== '127.0.0.1' || base.username || base.password) {
    throw new Error('COPILOT_OLLAMA_ORIGIN requires a loopback HTTP address.')
  }
  const model = env.COPILOT_OLLAMA_MODEL?.trim()
  if (!model || model.length > 100) throw new Error('Set COPILOT_OLLAMA_MODEL to a locally available model.')
  return async (message, language) => {
    try {
      const response = await fetcher(new URL('/api/chat', base), {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model, stream: false, options: { num_predict: 220, num_ctx: 2048 },
          messages: [
            {
              role: 'system',
              content: `Offer general, low-risk repair intake guidance in ${language}. Do not claim to see account records, perform actions, guarantee a diagnosis, or estimate prices or time. Refer electrical hazards to a technician.`,
            },
            { role: 'user', content: message.slice(0, 1000) },
          ],
        }),
      })
      if (!response.ok) return null
      const result = await response.json()
      const answer = result.message?.content
      return typeof answer === 'string' && answer.trim() ? answer.trim().slice(0, 1800) : null
    } catch {
      return null
    }
  }
}
