import { findSimilarExamples } from './db.mjs'
import { analyzeSession } from './semantic-engine.mjs'

export async function generateCopilotReply({
  message,
  text,
  sourceLanguage,
  targetLanguage,
  intent,
  literacyLevel,
  niche,
}) {
  const instruction = String(message ?? '').trim()
  const sourceText = String(text ?? '').trim()
  const workingText = sourceText || instruction

  if (!instruction) {
    throw new Error('Chat instruction is required')
  }

  if (!workingText) {
    throw new Error('Source text is required for grounded copilot analysis')
  }

  const citations = findSimilarExamples({
    text: workingText,
    niche,
    sourceLanguage,
    targetLanguage,
    limit: 4,
  }).filter((item) => item.score >= 0.12)

  const analysis = await analyzeSession({
    text: workingText,
    sourceLanguage,
    targetLanguage,
    intent,
    literacyLevel,
    niche,
    similarExamples: citations,
  })

  return {
    id: crypto.randomUUID(),
    role: 'assistant',
    createdAt: new Date().toISOString(),
    content: buildCopilotResponse({
      instruction,
      sourceText: workingText,
      analysis,
      citations,
      literacyLevel,
      targetLanguage,
    }),
    citations,
    suggestions: buildSuggestions({
      instruction,
      targetLanguage,
      literacyLevel,
      hasCitations: citations.length > 0,
    }),
    grounding: {
      inferredIntent: analysis.inferredIntent,
      confidence: analysis.confidence,
      misunderstandingRisk: analysis.misunderstandingRisk,
      recommendedModel: analysis.recommendedModel,
      semanticTranslation: analysis.semanticTranslation,
      simplifiedTranslation: analysis.simplifiedTranslation,
      semanticInsight: analysis.semanticInsight,
      preservedSignals: analysis.preservedSignals,
      retrievedMemory: analysis.retrievedMemory,
    },
  }
}

function buildCopilotResponse({
  instruction,
  sourceText,
  analysis,
  citations,
  literacyLevel,
  targetLanguage,
}) {
  const instructionLower = instruction.toLowerCase()
  const responseMode = chooseResponseMode(instructionLower)

  if (responseMode === 'signals') {
    return buildSignalsResponse({
      sourceText,
      analysis,
      citations,
    })
  }

  if (responseMode === 'retrieval') {
    return buildRetrievalResponse({
      sourceText,
      analysis,
      citations,
    })
  }

  if (responseMode === 'memory') {
    return buildMemoryResponse({
      sourceText,
      analysis,
      citations,
    })
  }

  const primaryOutput = choosePrimaryOutput({
    instructionLower,
    analysis,
    targetLanguage,
  })
  const opening = buildOpening({
    instructionLower,
    primaryOutput,
    targetLanguage,
  })
  const nuance = ` I am applying that instruction to the current source message: "${sourceText}". ${analysis.semanticInsight}`
  const simplification =
    literacyLevel === 'Operational' || primaryOutput === analysis.simplifiedTranslation
      ? ''
      : ` For ${literacyLevel.toLowerCase()} readers, I would simplify it to: "${analysis.simplifiedTranslation}"`
  const riskLine =
    analysis.misunderstandingRisk >= 40
      ? ` Misunderstanding risk is still elevated at ${analysis.misunderstandingRisk}%, so the phrasing should be reviewed before sending.`
      : ` Misunderstanding risk is relatively contained at ${analysis.misunderstandingRisk}%.`
  const groundingLine =
    citations.length > 0
      ? ` I grounded this reply in ${citations.length} similar bilingual example${citations.length === 1 ? '' : 's'} from the local corpus.`
      : ' I did not find strong bilingual matches in the local corpus, so this answer leans on the semantic engine only.'

  if (instruction.length < 24) {
    return `${opening} ${groundingLine} ${riskLine}`
  }

  return `${opening} ${nuance}${simplification}${groundingLine}${riskLine}`
}

function buildSuggestions({
  instruction,
  targetLanguage,
  literacyLevel,
  hasCitations,
}) {
  const suggestions = [
    `Rewrite this in ${targetLanguage} with a softer tone`,
    `Make this ${literacyLevel.toLowerCase()} but legally safe`,
    'Explain which cultural signals must be preserved',
  ]

  if (hasCitations) {
    suggestions.push('Show why the retrieved examples are relevant')
  }

  if (!instruction.toLowerCase().includes('summary')) {
    suggestions.push('Summarize this for an executive decision-maker')
  }

  return suggestions.slice(0, 4)
}

function choosePrimaryOutput({ instructionLower, analysis, targetLanguage }) {
  let output = analysis.semanticTranslation

  if (instructionLower.includes('literal')) {
    output = analysis.literalTranslation
  } else if (
    instructionLower.includes('accessible') ||
    instructionLower.includes('simplif') ||
    instructionLower.includes('operational') ||
    instructionLower.includes('summary') ||
    instructionLower.includes('executive')
  ) {
    output = analysis.simplifiedTranslation
  }

  if (
    instructionLower.includes('softer') ||
    instructionLower.includes('soften') ||
    instructionLower.includes('polite') ||
    instructionLower.includes('diplomatic') ||
    instructionLower.includes('gentle')
  ) {
    output = softenTranslation(output)
  }

  if (
    instructionLower.includes('legal-safe') ||
    instructionLower.includes('legally safe') ||
    instructionLower.includes('legal review')
  ) {
    output = makeLegallySafer(output)
  }

  if (instructionLower.includes(targetLanguage.toLowerCase())) {
    return output
  }

  return output
}

function buildOpening({ instructionLower, primaryOutput, targetLanguage }) {
  if (
    instructionLower.includes('softer') ||
    instructionLower.includes('soften') ||
    instructionLower.includes('polite') ||
    instructionLower.includes('diplomatic') ||
    instructionLower.includes('gentle')
  ) {
    return `Here is a softer ${targetLanguage} rewrite for the current source message: "${primaryOutput}"`
  }

  if (
    instructionLower.includes('simplif') ||
    instructionLower.includes('accessible') ||
    instructionLower.includes('summary') ||
    instructionLower.includes('executive')
  ) {
    return `Here is the simplified version for the current source message: "${primaryOutput}"`
  }

  if (instructionLower.includes('literal')) {
    return `Here is the literal rendering for the current source message: "${primaryOutput}"`
  }

  if (
    instructionLower.includes('legal-safe') ||
    instructionLower.includes('legally safe') ||
    instructionLower.includes('legal review')
  ) {
    return `Here is a legally safer rewrite for the current source message: "${primaryOutput}"`
  }

  return `I read the current source message as a request for a ${targetLanguage} rendering. The safest semantic output is: "${primaryOutput}"`
}

function softenTranslation(value) {
  return String(value)
    .replace('must arrive on schedule', 'should arrive on schedule')
    .replace('must be placed on hold', 'may need to be placed on hold')
    .replace('need strict', 'need')
    .replace('strict payment discipline', 'consistent payment follow-through')
    .replace('strongest guarantee', 'clearest sign of trust')
}

function makeLegallySafer(value) {
  return String(value)
    .replace('must', 'should')
    .replace('will be placed on hold', 'may need to be placed on hold')
    .replace('will have to hold', 'may need to hold')
}

function chooseResponseMode(instructionLower) {
  if (
    (instructionLower.includes('signal') && instructionLower.includes('preserv')) ||
    instructionLower.includes('cultural signals') ||
    instructionLower.includes('what should be preserved')
  ) {
    return 'signals'
  }

  if (
    instructionLower.includes('retrieved examples') ||
    instructionLower.includes('examples are relevant') ||
    (instructionLower.includes('why') &&
      (instructionLower.includes('retriev') || instructionLower.includes('example')))
  ) {
    return 'retrieval'
  }

  if (instructionLower.includes('memory')) {
    return 'memory'
  }

  return 'rewrite'
}

function buildSignalsResponse({ sourceText, analysis, citations }) {
  const signals = analysis.preservedSignals?.length
    ? analysis.preservedSignals
    : ['Intent preservation', 'Domain clarity']
  const signalLines = signals.map((signal) =>
    `- ${signal}: ${explainSignal(signal, sourceText, analysis.semanticInsight)}`,
  )
  const groundingLine =
    citations.length > 0
      ? `The top retrieved example reinforces this reading because it echoes the same trust-and-commitment framing.`
      : 'No strong citation cleared the retrieval threshold, so this explanation comes from the semantic engine only.'

  return `These cultural signals should be preserved in the current source message:\n${signalLines.join('\n')}\n\n${groundingLine}`
}

function buildRetrievalResponse({ sourceText, analysis, citations }) {
  if (citations.length === 0) {
    return `I could not justify the answer with a strong retrieved example for "${sourceText}". The current reply is based on the semantic engine's interpretation of intent, tone, and domain context.`
  }

  const citationLines = citations.map((citation) => {
    const matchPercent = Math.round((citation.score ?? 0) * 100)
    return `- ${matchPercent}% match: ${explainCitationRelevance(citation, analysis)}`
  })

  return `The retrieved examples are relevant for these reasons:\n${citationLines.join('\n')}`
}

function buildMemoryResponse({ sourceText, analysis, citations }) {
  const memoryItems = analysis.retrievedMemory?.length
    ? analysis.retrievedMemory
    : ['Regional idiom embeddings']
  const memoryLines = memoryItems.map((item) => `- ${item}`)
  const groundingLine =
    citations.length > 0
      ? `The retrieval layer found ${citations.length} supporting bilingual example${citations.length === 1 ? '' : 's'} for "${sourceText}".`
      : `No strong bilingual citation was found for "${sourceText}", so the memory view is coming from the semantic engine's built-in heuristics.`

  return `This is the memory the copilot is using for the current source message:\n${memoryLines.join('\n')}\n\n${groundingLine}`
}

function explainSignal(signal, sourceText, semanticInsight) {
  if (signal === 'Trust idiom') {
    return 'The phrase implies that personal word and credibility carry commercial weight, so a flat literal rendering would lose the real commitment.'
  }
  if (signal === 'Handshake commitment') {
    return 'The source text frames agreement like an honor-based handshake, which signals obligation beyond casual intent.'
  }
  if (signal === 'Respect hierarchy') {
    return 'The wording carries dignity and status cues that should stay intact so the translation does not sound rude or emotionally flat.'
  }
  if (signal === 'Legal shielding') {
    return 'This language protects the speaker legally, so removing it would change the practical meaning.'
  }
  if (signal === 'Dispute exposure') {
    return 'The message warns about legal or commercial fallout, which is a core part of the intended force.'
  }
  if (signal === 'Cash-flow pressure') {
    return 'The message is not just informative; it applies business pressure tied to payment or shipment consequences.'
  }
  if (signal === 'Operational deadline') {
    return 'Timing is part of the obligation, so the delivery expectation must remain explicit.'
  }
  if (signal.includes('intent')) {
    return `The speaker's intent shapes tone and force, so the translation should preserve that stance rather than neutralize it.`
  }
  if (signal.includes('domain')) {
    return `The wording belongs to a specific commercial or legal setting, so domain precision matters.`
  }

  if (sourceText.toLowerCase().includes('zabaan ki keemat')) {
    return 'This message carries trust, honor, and verbal commitment in a business setting.'
  }

  return semanticInsight
}

function explainCitationRelevance(citation, analysis) {
  const reasons = []

  if (
    citation.sourceText.toLowerCase().includes('zabaan ki keemat') &&
    analysis.semanticInsight.toLowerCase().includes('trust capital')
  ) {
    reasons.push('it contains the same trust-and-honor idiom')
  }

  if (citation.niche) {
    reasons.push(`it comes from the ${citation.niche} domain`)
  }

  if (citation.intent?.toLowerCase() === analysis.inferredIntent.toLowerCase()) {
    reasons.push(`it matches the ${analysis.inferredIntent.toLowerCase()} intent`)
  }

  if (citation.targetLanguage === 'English') {
    reasons.push('it shows how the idea is rendered into English')
  }

  if (reasons.length === 0) {
    reasons.push('it overlaps semantically with the same business obligation and delivery commitment')
  }

  return `${citation.sourceText} -> ${citation.targetText}; relevant because ${reasons.join(', ')}.`
}
