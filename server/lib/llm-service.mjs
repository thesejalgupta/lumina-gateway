const provider = (process.env.LLM_PROVIDER ?? 'none').toLowerCase()
const model = process.env.LLM_MODEL ?? defaultModel(provider)
const apiKey = process.env.LLM_API_KEY ?? ''
const ollamaModel = process.env.OLLAMA_MODEL ?? model
const ollamaBaseUrl = process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434'
const apiBaseUrl =
  process.env.LLM_BASE_URL ??
  defaultBaseUrl(provider, ollamaBaseUrl)
const responseSchemaKeys = [
  'literalTranslation',
  'semanticTranslation',
  'semanticInsight',
  'simplifiedTranslation',
  'preservedSignals',
  'retrievedMemory',
  'confidence',
  'recommendedModel',
]

export function getLlmStatus() {
  const enabled =
    provider !== 'none' &&
    ((provider === 'ollama' && Boolean(ollamaModel)) ||
      (provider !== 'ollama' && Boolean(apiKey) && Boolean(model)))

  return {
    enabled,
    provider,
    model: provider === 'ollama' ? ollamaModel : model,
    baseUrl: apiBaseUrl,
  }
}

export async function generateSemanticSession(payload, deterministic) {
  const prompt = buildPrompt(payload, deterministic)
  const content =
    provider === 'ollama'
      ? await callOllama(prompt)
      : await callChatCompletions(prompt)

  const parsed = parseJsonResponse(content)

  return {
    literalTranslation:
      parsed.literalTranslation ?? deterministic.literalTranslation,
    semanticTranslation:
      parsed.semanticTranslation ?? deterministic.semanticTranslation,
    semanticInsight: parsed.semanticInsight ?? deterministic.semanticInsight,
    simplifiedTranslation:
      parsed.simplifiedTranslation ?? deterministic.simplifiedTranslation,
    preservedSignals:
      normalizeStringArray(parsed.preservedSignals) ??
      deterministic.preservedSignals,
    retrievedMemory:
      normalizeStringArray(parsed.retrievedMemory) ??
      deterministic.retrievedMemory,
    confidence:
      normalizeNumber(parsed.confidence) ?? deterministic.confidence,
    recommendedModel:
      parsed.recommendedModel ??
      (provider === 'ollama' ? ollamaModel : model) ??
      deterministic.recommendedModel,
  }
}

export async function testLlmConnection() {
  const status = getLlmStatus()

  if (!status.enabled) {
    return {
      ok: false,
      provider: status.provider,
      model: status.model,
      detail: 'LLM provider is not configured. Set environment variables to enable remote inference.',
    }
  }

  if (provider === 'ollama') {
    const response = await fetch(`${apiBaseUrl}/api/tags`)
    if (!response.ok) {
      throw new Error(await response.text())
    }
    const json = await response.json()
    const hasModel = Array.isArray(json.models)
      ? json.models.some((item) => item.name === ollamaModel)
      : false

    return {
      ok: hasModel,
      provider,
      model: ollamaModel,
      detail: hasModel
        ? 'Ollama is reachable and the configured model is available.'
        : 'Ollama is reachable, but the configured model was not found in the local model list.',
    }
  }

  const response = await fetch(`${apiBaseUrl}/models`, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
  })

  if (!response.ok) {
    throw new Error(await response.text())
  }

  const json = await response.json()
  const hasModel = Array.isArray(json.data)
    ? json.data.some((item) => item.id === model)
    : false

  return {
    ok: hasModel,
    provider,
    model,
    detail: hasModel
      ? 'Provider is reachable and the configured model is available.'
      : 'Provider is reachable, but the configured model was not found in the model list.',
  }
}

async function callChatCompletions(prompt) {
  const payload = buildChatPayload(prompt)
  const response = await fetch(`${apiBaseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    throw new Error(await response.text())
  }

  const json = await response.json()
  return json.choices?.[0]?.message?.content ?? '{}'
}

async function callOllama(prompt) {
  const systemPrompt = buildSystemPrompt('ollama')
  const response = await fetch(`${apiBaseUrl}/api/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: ollamaModel,
      stream: false,
      format: 'json',
      messages: [
        {
          role: 'system',
          content: systemPrompt,
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
    }),
  })

  if (!response.ok) {
    throw new Error(await response.text())
  }

  const json = await response.json()
  return json.message?.content ?? '{}'
}

function buildPrompt(payload, deterministic) {
  return JSON.stringify(
    {
      task:
        `Return culturally aware translation analysis as strict JSON with keys ${responseSchemaKeys.join(', ')}.`,
      request: payload,
      deterministicBaseline: deterministic,
      instructions: [
        'Preserve idiomatic business, legal, and negotiation meaning.',
        'Prefer concise business English or faithful Hindi/Tamil/Bengali where relevant.',
        'Keep preservedSignals and retrievedMemory as short string arrays of at most 5 items each.',
        'Confidence must be an integer from 0 to 100.',
        'Do not include markdown fences, explanations outside JSON, or extra keys.',
      ],
    },
    null,
    2,
  )
}

function parseJsonResponse(content) {
  try {
    return JSON.parse(content)
  } catch {
    const match = content.match(/\{[\s\S]*\}/)
    if (match) {
      return JSON.parse(match[0])
    }
    throw new Error('Provider did not return valid JSON')
  }
}

function normalizeStringArray(value) {
  if (!Array.isArray(value)) {
    return null
  }
  return value.filter((item) => typeof item === 'string').slice(0, 5)
}

function normalizeNumber(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return null
  }
  return Math.max(0, Math.min(100, Math.round(value)))
}

function buildChatPayload(prompt) {
  const systemPrompt = buildSystemPrompt(provider)
  const payload = {
    model,
    temperature: 0.15,
    messages: [
      {
        role: 'system',
        content: systemPrompt,
      },
      {
        role: 'user',
        content: prompt,
      },
    ],
  }

  if (provider === 'openai' || provider === 'groq') {
    return {
      ...payload,
      response_format: {
        type: 'json_object',
      },
    }
  }

  if (provider === 'together') {
    return {
      ...payload,
      temperature: 0.1,
    }
  }

  return payload
}

function buildSystemPrompt(currentProvider) {
  const base =
    'You are Lumina Semantic Gateway, a high-precision cultural interpreter for legal, trade, and negotiation language.'
  const strict =
    `Return exactly one JSON object with only these keys: ${responseSchemaKeys.join(', ')}.`

  if (currentProvider === 'openai') {
    return `${base} ${strict} No prose before or after the JSON. Preserve nuance while remaining concise.`
  }
  if (currentProvider === 'groq') {
    return `${base} ${strict} Keep arrays short, confidence numeric, and avoid any chain-of-thought or commentary.`
  }
  if (currentProvider === 'together') {
    return `${base} ${strict} Be concise, deterministic, and never emit markdown fences.`
  }
  if (currentProvider === 'ollama') {
    return `${base} ${strict} Output machine-parseable JSON only.`
  }
  return `${base} ${strict}`
}

function defaultBaseUrl(currentProvider, currentOllamaUrl) {
  if (currentProvider === 'openai') {
    return 'https://api.openai.com/v1'
  }
  if (currentProvider === 'groq') {
    return 'https://api.groq.com/openai/v1'
  }
  if (currentProvider === 'together') {
    return 'https://api.together.xyz/v1'
  }
  if (currentProvider === 'ollama') {
    return currentOllamaUrl
  }
  return ''
}

function defaultModel(currentProvider) {
  if (currentProvider === 'openai') {
    return 'gpt-4.1-mini'
  }
  if (currentProvider === 'groq') {
    return 'llama-3.3-70b-versatile'
  }
  if (currentProvider === 'together') {
    return 'meta-llama/Llama-3.3-70B-Instruct-Turbo'
  }
  if (currentProvider === 'ollama') {
    return 'llama3.1:8b'
  }
  return ''
}
