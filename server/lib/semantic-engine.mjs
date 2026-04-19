import {
  analyzeDeterministicSession,
  inferIntent,
  simplifyText,
} from './deterministic-engine.mjs'
import { generateSemanticSession, getLlmStatus } from './llm-service.mjs'

export { inferIntent, simplifyText }

export async function analyzeSession(payload) {
  const deterministic = analyzeDeterministicSession(payload)
  const llmStatus = getLlmStatus()

  if (!llmStatus.enabled) {
    return {
      ...deterministic,
      llm: llmStatus,
    }
  }

  try {
    const llmResult = await generateSemanticSession(payload, deterministic)
    return {
      ...deterministic,
      ...llmResult,
      llm: llmStatus,
    }
  } catch (error) {
    return {
      ...deterministic,
      semanticInsight: `${deterministic.semanticInsight} LLM fallback activated because the configured provider returned an error.`,
      llm: {
        ...llmStatus,
        fallback: true,
        error: error instanceof Error ? error.message : 'Unknown LLM error',
      },
    }
  }
}
