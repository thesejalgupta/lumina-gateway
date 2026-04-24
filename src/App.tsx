import {
  useCallback,
  startTransition,
  useDeferredValue,
  useEffect,
  useRef,
  useState,
} from 'react'
import { api } from './lib/api'
import type {
  CopilotTurn,
  DatasetStatus,
  FeedbackStore,
  FeedbackVote,
  HealthStatus,
  Intent,
  Language,
  LlmTestStatus,
  LiteracyLevel,
  Niche,
  SessionRequest,
  SessionResult,
  SessionStore,
} from './types'

const sampleInputs = [
  {
    label: 'Business trust idiom',
    text: 'Is deal mein zabaan ki keemat sabse badi guarantee hai. Agar hum haath mila rahe hain, to delivery waqt par honi chahiye.',
    sourceLanguage: 'Hindi' as Language,
    targetLanguage: 'English' as Language,
    niche: 'Agricultural Trade' as Niche,
    intent: 'Persuasive' as Intent,
  },
  {
    label: 'Legal urgency',
    text: 'This clause must be executed without prejudice, and any ambiguity could expose both parties to avoidable litigation.',
    sourceLanguage: 'English' as Language,
    targetLanguage: 'Hindi' as Language,
    niche: 'Legal-Tech' as Niche,
    intent: 'Legal' as Intent,
  },
  {
    label: 'Export financing tone',
    text: 'Humne aapko izzat di hai, ab aap payment discipline dikhaiye. Varna agla shipment hold karna padega.',
    sourceLanguage: 'Hindi' as Language,
    targetLanguage: 'English' as Language,
    niche: 'Export Finance' as Niche,
    intent: 'Aggressive' as Intent,
  },
]

const roadmap = [
  {
    phase: 'Phase 1',
    title: 'Research and Parallel Corpora',
    description:
      'Curate Bhashini and Hugging Face bilingual pairs, then annotate trust, honorifics, regional idioms, and commercial stakes.',
  },
  {
    phase: 'Phase 2',
    title: 'LoRA Fine-Tuning + Intent Layer',
    description:
      'Route requests through specialized translation, intent, and simplification endpoints so the full stack can evolve into model-backed services.',
  },
  {
    phase: 'Phase 3',
    title: 'Human-in-the-Loop Learning',
    description:
      'Capture bilingual expert votes, persist revisions, and promote high-quality pairs into future preference tuning.',
  },
]

const emptyDatasetStatus: DatasetStatus = {
  lastIngestedAt: null,
  datasets: [],
  totals: {
    records: 0,
    languages: [],
    niches: [],
  },
}

const emptyFeedbackStore: FeedbackStore = {
  lastUpdatedAt: null,
  items: [],
}

const emptySessionStore: SessionStore = {
  lastSessionAt: null,
  items: [],
}

const initialCopilotTurn: CopilotTurn = {
  id: 'copilot-welcome',
  role: 'assistant',
  createdAt: new Date().toISOString(),
  content:
    'I can act as a grounded multilingual copilot. Ask me to translate, soften, simplify, explain legal risk, or justify phrasing with retrieved bilingual examples.',
  suggestions: [
    'Translate this with cultural nuance',
    'Show similar examples from the corpus',
    'Rewrite this for accessible readers',
  ],
}

function App() {
  const [sourceText, setSourceText] = useState(sampleInputs[0].text)
  const [sourceLanguage, setSourceLanguage] = useState<Language>(
    sampleInputs[0].sourceLanguage,
  )
  const [targetLanguage, setTargetLanguage] = useState<Language>(
    sampleInputs[0].targetLanguage,
  )
  const [intent, setIntent] = useState<Intent>(sampleInputs[0].intent)
  const [niche, setNiche] = useState<Niche>(sampleInputs[0].niche)
  const [literacyLevel, setLiteracyLevel] =
    useState<LiteracyLevel>('Operational')
  const [feedbackVote, setFeedbackVote] =
    useState<FeedbackVote>('Excellent')
  const [feedbackNotes, setFeedbackNotes] = useState('')
  const [session, setSession] = useState<SessionResult | null>(null)
  const [datasetStatus, setDatasetStatus] =
    useState<DatasetStatus>(emptyDatasetStatus)
  const [feedbackStore, setFeedbackStore] =
    useState<FeedbackStore>(emptyFeedbackStore)
  const [sessionStore, setSessionStore] =
    useState<SessionStore>(emptySessionStore)
  const [health, setHealth] = useState<HealthStatus | null>(null)
  const [loading, setLoading] = useState(false)
  const [booting, setBooting] = useState(true)
  const [ingesting, setIngesting] = useState(false)
  const [submittingFeedback, setSubmittingFeedback] = useState(false)
  const [testingLlm, setTestingLlm] = useState(false)
  const [llmTestStatus, setLlmTestStatus] = useState<LlmTestStatus | null>(null)
  const [chatInput, setChatInput] = useState(
    'Translate this with cultural nuance',
  )
  const [copilotTurns, setCopilotTurns] =
    useState<CopilotTurn[]>([initialCopilotTurn])
  const [isCopilotOpen, setIsCopilotOpen] = useState(false)
  const [sendingCopilot, setSendingCopilot] = useState(false)
  const [error, setError] = useState('')
  const copilotThreadRef = useRef<HTMLDivElement | null>(null)

  const deferredText = useDeferredValue(sourceText)
  const previewSignals = extractSignals(deferredText, niche, intent)

  const bootstrap = useCallback(async () => {
    try {
      setBooting(true)
      setError('')
      const [healthResponse, datasets, feedback, sessions] = await Promise.all([
        api.getHealth(),
        api.getDatasets(),
        api.getFeedback(),
        api.getRecentSessions(),
      ])
      setHealth(healthResponse)
      setDatasetStatus(datasets)
      setFeedbackStore(feedback)
      setSessionStore(sessions)

      if (datasets.totals.records === 0) {
        const ingested = await api.ingestDatasets()
        setDatasetStatus(ingested)
      }

      const initialSession = await api.analyzeSession({
        text: sampleInputs[0].text,
        sourceLanguage: sampleInputs[0].sourceLanguage,
        targetLanguage: sampleInputs[0].targetLanguage,
        intent: sampleInputs[0].intent,
        literacyLevel: 'Operational',
        niche: sampleInputs[0].niche,
      })
      setSession(initialSession)
      const refreshedSessions = await api.getRecentSessions()
      setSessionStore(refreshedSessions)
    } catch (caughtError) {
      setError(getErrorMessage(caughtError))
      setHealth(null)
    } finally {
      setBooting(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void bootstrap()
    }, 0)

    return () => window.clearTimeout(timer)
  }, [bootstrap])

  useEffect(() => {
    if (!isCopilotOpen) {
      return
    }

    const frame = window.requestAnimationFrame(() => {
      const node = copilotThreadRef.current
      if (node) {
        node.scrollTop = node.scrollHeight
      }
    })

    return () => window.cancelAnimationFrame(frame)
  }, [copilotTurns, isCopilotOpen, sendingCopilot])

  async function runAnalysis(override?: SessionRequest) {
    const payload: SessionRequest =
      override ?? {
        text: sourceText,
        sourceLanguage,
        targetLanguage,
        intent,
        literacyLevel,
        niche,
      }

    try {
      setLoading(true)
      setError('')
      const result = await api.analyzeSession(payload)
      startTransition(() => {
        setSession(result)
      })
      const sessions = await api.getRecentSessions()
      setSessionStore(sessions)
    } catch (caughtError) {
      setError(getErrorMessage(caughtError))
    } finally {
      setLoading(false)
    }
  }

  async function ingestDataset() {
    try {
      setIngesting(true)
      setError('')
      const datasets = await api.ingestDatasets()
      setDatasetStatus(datasets)
    } catch (caughtError) {
      setError(getErrorMessage(caughtError))
    } finally {
      setIngesting(false)
    }
  }

  async function submitFeedback() {
    if (!session) {
      return
    }

    try {
      setSubmittingFeedback(true)
      setError('')
      const feedback = await api.submitFeedback({
        sessionId: session.sessionId,
        vote: feedbackVote,
        notes: feedbackNotes,
        sourceText,
        semanticTranslation: session.semanticTranslation,
      })
      setFeedbackStore(feedback)
      setFeedbackNotes('')
    } catch (caughtError) {
      setError(getErrorMessage(caughtError))
    } finally {
      setSubmittingFeedback(false)
    }
  }

  async function testLlm() {
    try {
      setTestingLlm(true)
      setError('')
      const result = await api.testLlmConnection()
      setLlmTestStatus(result)
    } catch (caughtError) {
      setError(getErrorMessage(caughtError))
      setLlmTestStatus(null)
    } finally {
      setTestingLlm(false)
    }
  }

  async function sendCopilotMessage(messageOverride?: string) {
    const content = String(messageOverride ?? chatInput).trim()
    if (!content) {
      return
    }

    const userTurn: CopilotTurn = {
      id: crypto.randomUUID(),
      role: 'user',
      content,
      createdAt: new Date().toISOString(),
    }

    try {
      setIsCopilotOpen(true)
      setSendingCopilot(true)
      setError('')
      setCopilotTurns((current) => [...current, userTurn])
      setChatInput('')
      const response = await api.sendCopilotMessage({
        message: content,
        text: sourceText,
        sourceLanguage,
        targetLanguage,
        intent,
        literacyLevel,
        niche,
      })
      setCopilotTurns((current) => [...current, response.reply])
    } catch (caughtError) {
      const message = getErrorMessage(caughtError)
      setError(message)
      setCopilotTurns((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: `I couldn't respond because of a backend problem: ${message}`,
          createdAt: new Date().toISOString(),
        },
      ])
    } finally {
      setSendingCopilot(false)
    }
  }

  function loadSample(index: number) {
    const sample = sampleInputs[index]
    setSourceText(sample.text)
    setChatInput('Translate this with cultural nuance')
    setSourceLanguage(sample.sourceLanguage)
    setTargetLanguage(sample.targetLanguage)
    setIntent(sample.intent)
    setNiche(sample.niche)
    setLiteracyLevel('Operational')
    void runAnalysis({
      text: sample.text,
      sourceLanguage: sample.sourceLanguage,
      targetLanguage: sample.targetLanguage,
      intent: sample.intent,
      literacyLevel: 'Operational',
      niche: sample.niche,
    })
  }

  const sessionMetrics = session ?? fallbackSession()
  const apiReady = health?.status === 'ok'

  return (
    <div className="page-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <div className="ambient ambient-three" />

      <header className="hero">
        <div className="eyebrow">Lumina Semantic Gateway</div>
        <div className="hero-grid">
          <div className="hero-copy">
            <h1>Translate the deal, the dignity, and the economic intent.</h1>
            <p className="hero-text">
              The frontend now talks to a real Node service with dataset
              ingestion, persistent reviewer memory, session storage, and
              model-style semantic endpoints. This is a proper full-stack
              product shell rather than a client-only simulation.
            </p>

            <div className="hero-actions">
              <button
                className="primary-button"
                type="button"
                onClick={() => void runAnalysis()}
                disabled={loading}
              >
                {loading ? 'Analyzing session...' : 'Run semantic gateway'}
              </button>
              <span className="status-pill">
                {apiReady ? 'API online and ready' : 'Waiting for API connection'}
              </span>
            </div>

            <div className="hero-metrics">
              <MetricCard
                label="Efficiency score"
                value={`${sessionMetrics.efficiencyScore ?? 0}%`}
              />
              <MetricCard
                label="Risk avoided"
                value={`${100 - (sessionMetrics.misunderstandingRisk ?? 0)}%`}
              />
              <MetricCard
                label="Estimated value"
                value={`$${(sessionMetrics.moneySavedUsd || 0).toLocaleString()}`}
              />
            </div>

            {error ? <div className="error-banner">{error}</div> : null}
            {!apiReady ? (
              <div className="retry-row">
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => void bootstrap()}
                  disabled={booting}
                >
                  {booting ? 'Retrying backend...' : 'Retry backend connection'}
                </button>
              </div>
            ) : null}
          </div>

          <div className="mission-panel">
            <div className="mission-head">
              <span>Semantic shadow UI</span>
              <strong>Live translation strategy</strong>
            </div>

            <div className="mission-layers">
              <div className="mission-layer">
                <label>API heartbeat</label>
                <p>{apiReady ? 'Healthy' : 'Unavailable'}</p>
              </div>
              <div className="mission-layer">
                <label>Selected model</label>
                <p>{sessionMetrics.recommendedModel}</p>
              </div>
              <div className="mission-layer">
                <label>Storage engine</label>
                <p>{health?.storage.engine ?? 'sqlite'}</p>
              </div>
              <div className="mission-layer">
                <label>LLM provider</label>
                <p>
                  {health?.llm?.enabled
                    ? `${health.llm.provider} / ${health.llm.model}`
                    : 'Deterministic fallback'}
                </p>
              </div>
            </div>

            <div className="waveform" aria-hidden="true">
              {Array.from({ length: 24 }).map((_, index) => (
                <span
                  key={index}
                  style={{ height: `${20 + ((index * 13) % 56)}px` }}
                />
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="content-grid">
        <section className="panel control-panel">
          <div className="panel-header">
            <div>
              <span className="section-kicker">Live session</span>
              <h2>Configure the cultural interpretation</h2>
            </div>
            <div className="sample-row">
              {sampleInputs.map((sample, index) => (
                <button
                  key={sample.label}
                  className="ghost-chip"
                  type="button"
                  onClick={() => loadSample(index)}
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          <div className="control-grid">
            <label>
              <span>Source language</span>
              <select
                value={sourceLanguage}
                onChange={(event) =>
                  setSourceLanguage(event.target.value as Language)
                }
              >
                <option>Hindi</option>
                <option>English</option>
                <option>Tamil</option>
                <option>Bengali</option>
              </select>
            </label>

            <label>
              <span>Target language</span>
              <select
                value={targetLanguage}
                onChange={(event) =>
                  setTargetLanguage(event.target.value as Language)
                }
              >
                <option>English</option>
                <option>Hindi</option>
                <option>Tamil</option>
                <option>Bengali</option>
              </select>
            </label>

            <label>
              <span>Intent layer</span>
              <select
                value={intent}
                onChange={(event) => setIntent(event.target.value as Intent)}
              >
                <option>Aggressive</option>
                <option>Persuasive</option>
                <option>Informational</option>
                <option>Legal</option>
              </select>
            </label>

            <label>
              <span>Target niche</span>
              <select
                value={niche}
                onChange={(event) => setNiche(event.target.value as Niche)}
              >
                <option>Legal-Tech</option>
                <option>Agricultural Trade</option>
                <option>Export Finance</option>
              </select>
            </label>

            <label className="wide">
              <span>Cognitive load target</span>
              <div className="segmented">
                {(['Executive', 'Operational', 'Accessible'] as LiteracyLevel[]).map(
                  (level) => (
                    <button
                      key={level}
                      type="button"
                      className={
                        level === literacyLevel ? 'segment active' : 'segment'
                      }
                      onClick={() => setLiteracyLevel(level)}
                    >
                      {level}
                    </button>
                  ),
                )}
              </div>
            </label>
          </div>

          <label className="textarea-label">
            <span>Source message</span>
            <textarea
              value={sourceText}
              onChange={(event) => setSourceText(event.target.value)}
              rows={7}
              placeholder="Paste a culturally loaded message, negotiation note, or legal clause..."
            />
          </label>

          <div className="signal-strip">
            {previewSignals.map((signal) => (
              <span key={signal} className="signal-chip">
                {signal}
              </span>
            ))}
          </div>
        </section>

        <section className="panel translation-panel">
          <div className="panel-header">
            <div>
              <span className="section-kicker">Shadow UI</span>
              <h2>Literal view vs semantic insight</h2>
            </div>
            <button
              className="secondary-button"
              type="button"
              onClick={() => void runAnalysis()}
              disabled={loading}
            >
              Recalculate session
            </button>
          </div>

          <div className="shadow-grid">
            <article className="translation-card literal">
              <div className="card-tag">Literal translation</div>
              <p>{sessionMetrics.literalTranslation}</p>
            </article>
            <article className="translation-card semantic">
              <div className="card-tag">Semantic output</div>
              <p>{sessionMetrics.semanticTranslation}</p>
            </article>
          </div>

          <article className="insight-card">
            <div className="card-tag">Cultural interpreter note</div>
            <p>{sessionMetrics.semanticInsight}</p>
          </article>

          <div className="memory-grid">
            <article className="memory-card">
              <h3>Retrieved cultural memory</h3>
              <ul>
                {sessionMetrics.retrievedMemory?.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </article>
            <article className="memory-card">
              <h3>Preserved signals</h3>
              <ul>
                {sessionMetrics.preservedSignals?.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </article>
          </div>

          <article className="memory-card similar-examples-card">
            <h3>Vector-matched examples</h3>
            <ul>
              {sessionMetrics.similarExamples?.length > 0 ? (
                sessionMetrics.similarExamples.map((example) => (
                  <li key={example.id}>
                    {Math.round((example.score || 0) * 100)}% match - {example.sourceText} {'->'}{' '}
                    {example.targetText}
                  </li>
                ))
              ) : (
                <li>No similar dataset examples retrieved yet.</li>
              )}
            </ul>
          </article>
        </section>

        <section className="panel dashboard-panel">
          <div className="panel-header">
            <div>
              <span className="section-kicker">Economic value dashboard</span>
              <h2>Communication efficiency and simplification</h2>
            </div>
          </div>

          <div className="dashboard-grid dashboard-grid-three">
            <GaugeCard
              label="Efficiency score"
              value={sessionMetrics.efficiencyScore ?? 0}
              caption="Projected outcome quality after tone preservation"
            />
            <GaugeCard
              label="Misunderstanding risk"
              value={sessionMetrics.misunderstandingRisk ?? 0}
              caption="Lower is better once idioms and honorifics are resolved"
              inverse
            />
            <GaugeCard
              label="Model confidence"
              value={sessionMetrics.confidence}
              caption="Cross-checked by the secondary cognitive-load agent"
            />
          </div>

          <div className="savings-row">
            <MetricCard
              label="Time saved"
              value={`${sessionMetrics.timeSavedMinutes} min`}
            />
            <MetricCard
              label="Cost avoided"
              value={`$${sessionMetrics.moneySavedUsd}`}
            />
            <MetricCard
              label="Cognitive load"
              value={`${sessionMetrics.cognitiveLoad}/100`}
            />
          </div>

          <div className="simplifier-panel">
            <div>
              <span className="section-kicker">Neuro-integration output</span>
              <h3>
                Vocabulary automatically adjusted for{' '}
                {literacyLevel.toLowerCase()} readers
              </h3>
            </div>
            <p>{sessionMetrics.simplifiedTranslation}</p>
          </div>
        </section>

        <section className="panel operations-panel">
          <div className="panel-header">
            <div>
              <span className="section-kicker">Full-stack operations</span>
              <h2>Dataset ingestion and service telemetry</h2>
            </div>
            <button
              className="secondary-button"
              type="button"
              onClick={() => void ingestDataset()}
              disabled={ingesting}
            >
              {ingesting ? 'Ingesting corpus...' : 'Ingest seed dataset'}
            </button>
          </div>

          <div className="ops-grid">
            <div className="mini-metric">
              <label>API runtime</label>
              <strong>{health?.runtime ?? 'unknown'}</strong>
            </div>
            <div className="mini-metric">
              <label>Database file</label>
              <strong>{health?.storage?.path?.split(/[/\\]/).slice(-1)[0] ?? 'lumina.db'}</strong>
            </div>
            <div className="mini-metric">
              <label>Seed records</label>
              <strong>{datasetStatus?.totals?.records ?? 0}</strong>
            </div>
            <div className="mini-metric">
              <label>Tracked languages</label>
              <strong>{datasetStatus?.totals?.languages?.join(', ') || 'none'}</strong>
            </div>
            <div className="mini-metric">
              <label>Stored sessions</label>
              <strong>{health?.storage?.counts?.sessions ?? sessionStore?.items?.length ?? 0}</strong>
            </div>
            <div className="mini-metric">
              <label>Stored feedback</label>
              <strong>{health?.storage?.counts?.feedback ?? feedbackStore?.items?.length ?? 0}</strong>
            </div>
            <div className="mini-metric">
              <label>Vector rows</label>
              <strong>{health?.storage?.counts?.dataset_records ?? datasetStatus?.totals?.records ?? 0}</strong>
            </div>
            <div className="mini-metric">
              <label>Target niches</label>
              <strong>{datasetStatus?.totals?.niches?.join(', ') || 'none'}</strong>
            </div>
          </div>

          <div className="llm-test-row">
            <button
              className="secondary-button"
              type="button"
              onClick={() => void testLlm()}
              disabled={testingLlm}
            >
              {testingLlm ? 'Testing provider...' : 'Test LLM connection'}
            </button>
            <span className="status-pill">
              {health?.llm?.enabled
                ? `Configured: ${health.llm.provider}`
                : 'No provider configured'}
            </span>
          </div>

          <article className="memory-card llm-test-card">
            <h3>LLM connectivity</h3>
            <ul>
              <li>
                Provider:{' '}
                {llmTestStatus?.provider ??
                  health?.llm?.provider ??
                  'none'}
              </li>
              <li>
                Model:{' '}
                {llmTestStatus?.model ??
                  health?.llm?.model ??
                  'not configured'}
              </li>
              <li>
                Status:{' '}
                {llmTestStatus
                  ? llmTestStatus.ok
                    ? 'reachable'
                    : 'not ready'
                  : 'not tested'}
              </li>
              <li>
                Detail:{' '}
                {llmTestStatus?.detail ??
                  'Use the button above to validate the configured provider.'}
              </li>
            </ul>
          </article>

          <div className="memory-grid">
            <article className="memory-card">
              <h3>Loaded datasets</h3>
              <ul>
                {datasetStatus?.datasets?.length > 0 ? (
                  datasetStatus.datasets.map((dataset) => (
                    <li key={dataset.id}>
                      {dataset.name} - {dataset.recordCount} records
                    </li>
                  ))
                ) : (
                  <li>Seed dataset has not been ingested yet.</li>
                )}
              </ul>
            </article>
            <article className="memory-card">
              <h3>Recent semantic sessions</h3>
              <ul>
                {sessionStore?.items?.length > 0 ? (
                  sessionStore.items.slice(0, 4).map((item) => (
                    <li key={item.id}>
                      {item.request?.niche ?? 'Unknown'} - {item.response?.inferredIntent ?? 'Unknown'} -{' '}
                      {formatDate(item.createdAt)}
                    </li>
                  ))
                ) : (
                  <li>No sessions have been stored yet.</li>
                )}
              </ul>
            </article>
          </div>
        </section>

        <section className="panel roadmap-panel">
          <div className="panel-header">
            <div>
              <span className="section-kicker">Project blueprint</span>
              <h2>Research-grade execution path</h2>
            </div>
          </div>

          <div className="roadmap-grid">
            {roadmap.map((item) => (
              <article key={item.title} className="roadmap-card">
                <span>{item.phase}</span>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </article>
            ))}
          </div>

          <div className="architecture-strip">
            {[
              'Node API for dataset ingestion and analysis routing',
              'SQLite persistence for datasets, sessions, and reviewer feedback',
              'Local vector retrieval over the bilingual corpus',
              'Model-style endpoints for translation, intent, simplification, and retrieval',
              `Current router: ${sessionMetrics.recommendedModel}`,
            ].map((item) => (
              <div key={item} className="architecture-chip">
                {item}
              </div>
            ))}
          </div>
        </section>

        <section className="panel feedback-panel">
          <div className="panel-header">
            <div>
              <span className="section-kicker">Human in the loop</span>
              <h2>Expert validation channel with persistence</h2>
            </div>
          </div>

          <p className="feedback-text">
            Reviewer decisions are now stored server-side, so approved or
            rejected translations survive refreshes and can seed future ranking
            or fine-tuning pipelines.
          </p>

          <div className="feedback-actions">
            {(['Excellent', 'Needs Calibration'] as FeedbackVote[]).map((vote) => (
              <button
                key={vote}
                type="button"
                className={
                  feedbackVote === vote ? 'vote-button active' : 'vote-button'
                }
                onClick={() => setFeedbackVote(vote)}
              >
                {vote}
              </button>
            ))}
          </div>

          <label className="textarea-label compact">
            <span>Reviewer note</span>
            <textarea
              value={feedbackNotes}
              onChange={(event) => setFeedbackNotes(event.target.value)}
              rows={3}
              placeholder="Explain what should be preserved, simplified, or retrained..."
            />
          </label>

          <div className="feedback-submit-row">
            <button
              className="primary-button"
              type="button"
              onClick={() => void submitFeedback()}
              disabled={submittingFeedback || !session}
            >
              {submittingFeedback ? 'Saving feedback...' : 'Persist reviewer vote'}
            </button>
            <span className="status-pill">
              {feedbackStore?.items?.length ?? 0} stored expert decisions
            </span>
          </div>

          <div className="feedback-log">
            <div>
              <label>Latest expert vote</label>
              <strong>{feedbackStore?.items?.[0]?.vote ?? feedbackVote}</strong>
            </div>
            <div>
              <label>Feedback last updated</label>
              <strong>{formatDate(feedbackStore.lastUpdatedAt)}</strong>
            </div>
          </div>

          {sessionMetrics.llm ? (
            <article className="memory-card feedback-history">
              <h3>Inference mode</h3>
              <ul>
                <li>
                  Provider:{' '}
                  {sessionMetrics.llm.enabled
                    ? sessionMetrics.llm.provider
                    : 'deterministic'}
                </li>
                <li>Model: {sessionMetrics.llm.model || 'local rules'}</li>
                <li>
                  Fallback active: {sessionMetrics.llm.fallback ? 'yes' : 'no'}
                </li>
                {sessionMetrics.llm.error ? (
                  <li>LLM error: {sessionMetrics.llm.error}</li>
                ) : null}
              </ul>
            </article>
          ) : null}

          <article className="memory-card feedback-history">
            <h3>Reviewer memory</h3>
            <ul>
              {feedbackStore?.items?.length > 0 ? (
                feedbackStore.items.slice(0, 4).map((item) => (
                  <li key={item.id}>
                    {item.vote} - {item.notes || 'No note supplied'} -{' '}
                    {formatDate(item.createdAt)}
                  </li>
                ))
              ) : (
                <li>No reviewer votes stored yet.</li>
              )}
            </ul>
          </article>
        </section>
      </main>

      <button
        className="copilot-fab"
        type="button"
        onClick={() => setIsCopilotOpen(true)}
        aria-label="Open Lumina copilot"
      >
        <span className="copilot-fab-mark">AI</span>
        <span className="copilot-fab-label">Copilot</span>
      </button>

      {isCopilotOpen ? (
        <div
          className="copilot-overlay"
          role="presentation"
          onClick={() => setIsCopilotOpen(false)}
        >
          <section
            className="copilot-window"
            role="dialog"
            aria-modal="true"
            aria-label="Lumina copilot"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="copilot-window-header">
              <button
                className="copilot-close"
                type="button"
                onClick={() => setIsCopilotOpen(false)}
                aria-label="Close copilot"
              >
                x
              </button>
              <div className="copilot-window-title">
                <strong>Lumina copilot</strong>
                <span>Grounded multilingual guidance</span>
              </div>
              <div className="copilot-window-status">
                <span className="status-pill">
                  {health?.storage?.counts?.dataset_records ?? 0} retrieval rows
                </span>
              </div>
            </header>

            <div className="copilot-context-bar">
              <span>{sourceLanguage} to {targetLanguage}</span>
              <span>{niche}</span>
              <span>{intent}</span>
            </div>

            <div className="copilot-source-preview">
              <label>Current source text</label>
              <p>{truncateText(sourceText, 180)}</p>
            </div>

            {error ? <div className="copilot-inline-error">{error}</div> : null}

            <div
              ref={copilotThreadRef}
              className="copilot-thread copilot-thread-window"
            >
              {copilotTurns.map((turn) => (
                <article
                  key={turn.id}
                  className={turn.role === 'assistant' ? 'chat-bubble assistant' : 'chat-bubble user'}
                >
                  <div className="chat-meta">
                    <span>{turn.role === 'assistant' ? 'Lumina copilot' : 'You'}</span>
                    <strong>{formatDate(turn.createdAt)}</strong>
                  </div>
                  <p>{turn.content}</p>

                  {turn.grounding ? (
                    <div className="chat-grounding">
                      <div className="mini-metric">
                        <label>Intent</label>
                        <strong>{turn.grounding.inferredIntent}</strong>
                      </div>
                      <div className="mini-metric">
                        <label>Confidence</label>
                        <strong>{turn.grounding.confidence}%</strong>
                      </div>
                      <div className="mini-metric">
                        <label>Risk</label>
                        <strong>{turn.grounding.misunderstandingRisk}%</strong>
                      </div>
                      <div className="mini-metric">
                        <label>Router</label>
                        <strong>{turn.grounding.recommendedModel}</strong>
                      </div>
                    </div>
                  ) : null}

                  {turn.citations?.length ? (
                    <div className="chat-citations">
                      <div className="card-tag">Grounded by local retrieval</div>
                      <ul>
                        {turn.citations.map((citation) => (
                          <li key={`${turn.id}-${citation.id}`}>
                            {Math.round((citation.score ?? 0) * 100)}% match - {citation.sourceText} {'->'}{' '}
                            {citation.targetText}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {turn.suggestions?.length ? (
                    <div className="copilot-suggestions">
                      {turn.suggestions.map((suggestion) => (
                        <button
                          key={`${turn.id}-${suggestion}`}
                          className="ghost-chip"
                          type="button"
                          onClick={() => {
                            setChatInput(suggestion)
                            void sendCopilotMessage(suggestion)
                          }}
                          disabled={sendingCopilot}
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </article>
              ))}
            </div>

            <div className="copilot-prompt-strip">
              {[
                'Translate this with stronger dignity preservation',
                'Make this safer for legal review',
                'Explain the hidden negotiation pressure',
                'Show bilingual examples closest to this message',
              ].map((prompt) => (
                <button
                  key={prompt}
                  className="ghost-chip"
                  type="button"
                  onClick={() => setChatInput(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>

            <div className="copilot-composer">
              <label className="copilot-composer-field">
                <span>Instruction for the current source text</span>
                <textarea
                  value={chatInput}
                  onChange={(event) => setChatInput(event.target.value)}
                  rows={3}
                  placeholder="Ask for a softer translation, legal-safe rewrite, explanation, or retrieved examples..."
                />
              </label>
              <div className="copilot-composer-actions">
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => setChatInput('Translate this with cultural nuance')}
                >
                  Seed prompt
                </button>
                <button
                  className="primary-button"
                  type="button"
                  onClick={() => void sendCopilotMessage()}
                  disabled={sendingCopilot}
                >
                  {sendingCopilot ? 'Thinking...' : 'Send message'}
                </button>
              </div>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  )
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

function GaugeCard({
  label,
  value,
  caption,
  inverse = false,
}: {
  label: string
  value: number
  caption: string
  inverse?: boolean
}) {
  const safeValue = Math.max(0, Math.min(100, value))
  const fill = inverse ? 100 - safeValue : safeValue

  return (
    <article className="gauge-card">
      <div className="gauge-top">
        <span>{label}</span>
        <strong>{safeValue}%</strong>
      </div>
      <div className="gauge-track">
        <span className="gauge-fill" style={{ width: `${fill}%` }} />
      </div>
      <p>{caption}</p>
    </article>
  )
}

function extractSignals(text: string, niche: Niche, intent: Intent) {
  const lower = text.toLowerCase()
  const signals = new Set<string>([`${niche} domain`, `${intent} intent`])

  if (lower.includes('zabaan ki keemat')) {
    signals.add('Trust idiom')
    signals.add('Handshake commitment')
  }
  if (lower.includes('izzat')) {
    signals.add('Respect hierarchy')
  }
  if (lower.includes('without prejudice') || lower.includes('litigation')) {
    signals.add('Legal shielding')
    signals.add('Dispute exposure')
  }
  if (lower.includes('payment') || lower.includes('shipment')) {
    signals.add('Cash-flow pressure')
  }
  if (lower.includes('delivery')) {
    signals.add('Operational deadline')
  }

  return Array.from(signals)
}

function fallbackSession(): SessionResult {
  return {
    sessionId: 'booting',
    createdAt: new Date().toISOString(),
    literalTranslation: 'Run a session to see the literal rendering.',
    semanticTranslation: 'Run a session to see the cultural interpretation.',
    semanticInsight: 'The backend analyzer will populate this once the API responds.',
    preservedSignals: ['Awaiting backend response'],
    retrievedMemory: ['No memory retrieved yet'],
    cognitiveLoad: 0,
    simplifiedTranslation: 'Awaiting simplification output.',
    efficiencyScore: 0,
    timeSavedMinutes: 0,
    moneySavedUsd: 0,
    misunderstandingRisk: 100,
    confidence: 0,
    inferredIntent: 'Informational',
    recommendedModel: 'lumina-semantic-core',
    glossary: [],
    similarExamples: [],
    llm: {
      enabled: false,
      provider: 'none',
      model: '',
      baseUrl: '',
    },
  }
}

function formatDate(value: string | null | undefined) {
  if (!value) {
    return 'Not yet available'
  }

  return new Date(value).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

function truncateText(value: string, maxLength: number) {
  const normalized = value.trim()
  if (normalized.length <= maxLength) {
    return normalized
  }

  return `${normalized.slice(0, maxLength - 3)}...`
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message
  }

  return 'Unknown error'
}

export default App
