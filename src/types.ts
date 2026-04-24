export type Intent = 'Aggressive' | 'Persuasive' | 'Informational' | 'Legal'
export type LiteracyLevel = 'Executive' | 'Operational' | 'Accessible'
export type Niche = 'Legal-Tech' | 'Agricultural Trade' | 'Export Finance'
export type Language = 'Hindi' | 'English' | 'Tamil' | 'Bengali'
export type FeedbackVote = 'Excellent' | 'Needs Calibration'

export type SessionRequest = {
  text: string
  sourceLanguage: Language
  targetLanguage: Language
  intent: Intent
  literacyLevel: LiteracyLevel
  niche: Niche
}

export type SessionResult = {
  sessionId: string
  createdAt: string
  literalTranslation: string
  semanticTranslation: string
  semanticInsight: string
  preservedSignals: string[]
  retrievedMemory: string[]
  cognitiveLoad: number
  simplifiedTranslation: string
  efficiencyScore: number
  timeSavedMinutes: number
  moneySavedUsd: number
  misunderstandingRisk: number
  confidence: number
  inferredIntent: Intent
  recommendedModel: string
  glossary: string[]
  similarExamples: Array<{
    id: string
    niche: string
    sourceLanguage: string
    targetLanguage: string
    intent: string
    sourceText: string
    targetText: string
    score: number
  }>
  llm?: {
    enabled: boolean
    provider: string
    model: string
    baseUrl: string
    fallback?: boolean
    error?: string
  }
}

export type DatasetStatus = {
  lastIngestedAt: string | null
  datasets: Array<{
    id: string
    name: string
    source: string
    recordCount: number
    languages: string[]
    niches: string[]
  }>
  totals: {
    records: number
    languages: string[]
    niches: string[]
  }
}

export type FeedbackItem = {
  id: string
  createdAt: string
  sessionId: string
  vote: FeedbackVote
  notes: string
  sourceText: string
  semanticTranslation: string
}

export type FeedbackStore = {
  lastUpdatedAt: string | null
  items: FeedbackItem[]
}

export type SessionStore = {
  lastSessionAt: string | null
  items: Array<{
    id: string
    createdAt: string
    request: SessionRequest
    response: Omit<SessionResult, 'sessionId' | 'createdAt'>
  }>
}

export type HealthStatus = {
  service: string
  status: string
  runtime: string
  timestamp: string
  storage: {
    engine: string
    path: string
    counts: Record<string, number>
  }
  llm?: {
    enabled: boolean
    provider: string
    model: string
    baseUrl: string
  }
}

export type LlmTestStatus = {
  ok: boolean
  provider: string
  model: string
  detail: string
}

export type CopilotCitation = SessionResult['similarExamples'][number]

export type CopilotRequest = SessionRequest & {
  message: string
}

export type CopilotTurn = {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
  citations?: CopilotCitation[]
  suggestions?: string[]
  grounding?: {
    inferredIntent: Intent
    confidence: number
    misunderstandingRisk: number
    recommendedModel: string
    semanticTranslation: string
    simplifiedTranslation: string
    semanticInsight: string
    preservedSignals: string[]
    retrievedMemory: string[]
  }
}

export type CopilotResponse = {
  reply: CopilotTurn
}
