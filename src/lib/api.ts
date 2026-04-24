import type {
  CopilotRequest,
  CopilotResponse,
  DatasetStatus,
  FeedbackStore,
  HealthStatus,
  LlmTestStatus,
  SessionRequest,
  SessionResult,
  SessionStore,
} from '../types'

const API_BASE = resolveApiBase()

async function request<T>(input: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 15000)

  let response: Response

  try {
    response = await fetch(`${API_BASE}${input}`, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    })
  } catch (error) {
    window.clearTimeout(timeout)
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('The backend took too long to respond. Make sure the API server is running.')
    }
    throw new Error(
      'Unable to reach the backend API. Start the Node server or set VITE_API_BASE_URL.',
    )
  }

  window.clearTimeout(timeout)

  if (!response.ok) {
    const detail = await response.text()
    try {
      const parsed = JSON.parse(detail) as { detail?: string; error?: string }
      throw new Error(parsed.detail || parsed.error || `Request failed with status ${response.status}`)
    } catch {
      throw new Error(detail || `Request failed with status ${response.status}`)
    }
  }

  return response.json() as Promise<T>
}

export const api = {
  getHealth: () => request<HealthStatus>('/api/health'),
  getDatasets: () => request<DatasetStatus>('/api/datasets'),
  ingestDatasets: () =>
    request<DatasetStatus>('/api/datasets/ingest', { method: 'POST' }),
  analyzeSession: (payload: SessionRequest) =>
    request<SessionResult>('/api/sessions/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getRecentSessions: () => request<SessionStore>('/api/sessions/recent'),
  getFeedback: () => request<FeedbackStore>('/api/feedback'),
  submitFeedback: (payload: {
    sessionId: string
    vote: string
    notes: string
    sourceText: string
    semanticTranslation: string
  }) =>
    request<FeedbackStore>('/api/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  testLlmConnection: () =>
    request<LlmTestStatus>('/api/llm/test', {
      method: 'POST',
    }),
  sendCopilotMessage: (payload: CopilotRequest) =>
    request<CopilotResponse>('/api/chat/copilot', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
}

function resolveApiBase() {
  const fromEnv = import.meta.env.VITE_API_BASE_URL
  if (fromEnv) {
    return stripTrailingSlash(fromEnv)
  }

  if (typeof window !== 'undefined') {
    const { hostname, port, protocol } = window.location
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      if (port === '8787') {
        return ''
      }
      return `${protocol}//${hostname}:8787`
    }
  }

  return ''
}

function stripTrailingSlash(value: string) {
  return value.endsWith('/') ? value.slice(0, -1) : value
}
