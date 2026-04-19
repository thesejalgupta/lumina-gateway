const baseGlossaries = {
  'Legal-Tech': ['liability', 'without prejudice', 'execution', 'dispute'],
  'Agricultural Trade': ['delivery', 'trust', 'mandi', 'shipment'],
  'Export Finance': ['payment discipline', 'credit risk', 'shipment hold', 'goodwill'],
}

export function analyzeDeterministicSession({
  text,
  sourceLanguage,
  targetLanguage,
  intent,
  literacyLevel,
  niche,
  similarExamples = [],
}) {
  const normalized = String(text ?? '').trim()
  const lower = normalized.toLowerCase()
  const preservedSignals = extractSignals(normalized, niche, intent)
  const retrievedMemory = getRetrievedMemory(lower, niche)
  const vectorMemories = similarExamples.map(
    (example) =>
      `Matched ${example.niche} ${example.intent} example (${Math.round(example.score * 100)}% similarity)`,
  )

  let literalTranslation =
    sourceLanguage === targetLanguage
      ? normalized
      : `Direct ${sourceLanguage} to ${targetLanguage} rendering: ${normalized}`

  let semanticTranslation = literalTranslation
  let semanticInsight =
    'No high-risk idiom detected, so the gateway prioritized intent preservation and domain clarity.'

  if (lower.includes('zabaan ki keemat')) {
    literalTranslation =
      "The price of one's tongue is the biggest guarantee in this deal. If we are shaking hands, delivery should happen on time."
    semanticTranslation =
      "In this deal, a person's word is the strongest guarantee. If we commit here, the delivery must arrive on schedule."
    semanticInsight =
      'The Hindi phrase "zabaan ki keemat" signals commercial honor and trust capital, so the semantic output preserves contractual gravity instead of translating it literally.'
  } else if (lower.includes('without prejudice')) {
    literalTranslation =
      'Yeh clause bina kisi haani ke lagu kiya jana chahiye, aur kisi bhi aspashtata se dono pakshon ko anavashyak mukadmebazi ka samna karna pad sakta hai.'
    semanticTranslation =
      'Is pravadhan ko kanooni suraksha banaye rakhte hue lagu karna zaroori hai; zara si bhi aspashtata dono pakshon ko gair-zaroori kanooni vivaad mein dhakel sakti hai.'
    semanticInsight =
      'The gateway retained the legal shielding implied by "without prejudice" and elevated the warning around litigation exposure for legal-tech readers.'
  } else if (lower.includes('payment discipline')) {
    literalTranslation =
      'We have given you respect, now show payment discipline. Otherwise we will have to hold the next shipment.'
    semanticTranslation =
      'We have extended goodwill; now we need strict payment discipline, or the next shipment will be placed on hold.'
    semanticInsight =
      'The sentence mixes dignity and pressure. Lumina preserved the face-saving framing while keeping the commercial threat explicit.'
  } else {
    semanticTranslation = translateByIntent(
      normalized,
      sourceLanguage,
      targetLanguage,
      intent,
    )
  }

  const cognitiveLoad = computeCognitiveLoad(semanticTranslation, literacyLevel)
  const simplifiedTranslation = simplifyForAudience(
    semanticTranslation,
    literacyLevel,
    targetLanguage,
  )
  const misunderstandingRisk = Math.max(
    8,
    58 -
      preservedSignals.length * 6 -
      retrievedMemory.length * 4 +
      (intent === 'Legal' ? 6 : 0),
  )
  const efficiencyScore = Math.min(
    98,
    68 +
      preservedSignals.length * 5 +
      retrievedMemory.length * 3 +
      (literacyLevel === 'Accessible' ? 5 : 0) -
      (intent === 'Aggressive' ? 4 : 0),
  )
  const confidence = Math.min(
    97,
    72 + preservedSignals.length * 4 + retrievedMemory.length * 2,
  )
  const timeSavedMinutes =
    14 + preservedSignals.length * 4 + (niche === 'Legal-Tech' ? 8 : 5)
  const moneySavedUsd =
    420 + timeSavedMinutes * 18 + (intent === 'Legal' ? 260 : 120)

  return {
    literalTranslation,
    semanticTranslation,
    semanticInsight,
    preservedSignals,
    retrievedMemory: [...new Set([...retrievedMemory, ...vectorMemories])],
    cognitiveLoad,
    simplifiedTranslation,
    efficiencyScore,
    timeSavedMinutes,
    moneySavedUsd,
    misunderstandingRisk,
    confidence,
    inferredIntent: inferIntent(normalized, intent),
    recommendedModel: recommendModel(niche, intent),
    glossary: baseGlossaries[niche] ?? [],
    similarExamples,
  }
}

export function inferIntent(text, fallbackIntent = 'Informational') {
  const lower = String(text ?? '').toLowerCase()

  if (
    lower.includes('litigation') ||
    lower.includes('without prejudice') ||
    lower.includes('clause')
  ) {
    return 'Legal'
  }
  if (
    lower.includes('hold the next shipment') ||
    lower.includes('payment discipline') ||
    lower.includes('varna')
  ) {
    return 'Aggressive'
  }
  if (
    lower.includes('zabaan ki keemat') ||
    lower.includes('goodwill') ||
    lower.includes('trust')
  ) {
    return 'Persuasive'
  }

  return fallbackIntent
}

export function simplifyText(text, literacyLevel, targetLanguage) {
  return simplifyForAudience(String(text ?? ''), literacyLevel, targetLanguage)
}

function extractSignals(text, niche, intent) {
  const lower = text.toLowerCase()
  const signals = new Set([`${niche} domain`, `${intent} intent`])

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

function getRetrievedMemory(lower, niche) {
  const memory = [`${niche} glossary`, 'Regional idiom embeddings']

  if (lower.includes('zabaan ki keemat')) {
    memory.push('Trust and reputation phrasebook')
    memory.push('Oral promise versus written commitment map')
  }
  if (lower.includes('without prejudice')) {
    memory.push('Common-law legal phrase registry')
    memory.push('Contract risk escalation rules')
  }
  if (lower.includes('shipment') || lower.includes('payment')) {
    memory.push('Trade finance leverage playbook')
  }

  return memory
}

function translateByIntent(text, sourceLanguage, targetLanguage, intent) {
  if (sourceLanguage === targetLanguage) {
    return text
  }

  const prefix =
    intent === 'Legal'
      ? 'Legally precise adaptation'
      : intent === 'Aggressive'
        ? 'Firm commercial adaptation'
        : intent === 'Persuasive'
          ? 'Trust-forward adaptation'
          : 'Clear informational adaptation'

  return `${prefix} from ${sourceLanguage} to ${targetLanguage}: ${text}`
}

function computeCognitiveLoad(text, literacyLevel) {
  const words = text.split(/\s+/).filter(Boolean)
  const longWords = words.filter((word) => word.length > 8).length
  const base = Math.min(92, 30 + words.length + longWords * 2)

  if (literacyLevel === 'Executive') {
    return Math.max(24, base - 10)
  }
  if (literacyLevel === 'Accessible') {
    return Math.max(18, base - 24)
  }
  return Math.max(22, base - 16)
}

function simplifyForAudience(text, literacyLevel, targetLanguage) {
  if (literacyLevel === 'Executive') {
    return `${text} This version keeps the full nuance for senior decision-makers.`
  }

  if (literacyLevel === 'Operational') {
    return text
      .replaceAll('contractual', 'contract')
      .replaceAll('litigation', 'legal dispute')
      .replaceAll('discipline', 'consistency')
      .replaceAll('commitment', 'promise')
  }

  if (targetLanguage === 'Hindi') {
    return 'Saral roop: baat saaf hai, vaada pakka hona chahiye, aur galatfahmi se kanooni ya vyaaparik nuksaan ho sakta hai.'
  }

  return text
    .replaceAll('guarantee', 'promise')
    .replaceAll('contractual', 'formal')
    .replaceAll('litigation', 'court trouble')
    .replaceAll('commercial', 'business')
    .concat(
      ' This simplified version uses easier words so the meaning is quick to understand.',
    )
}

function recommendModel(niche, intent) {
  if (niche === 'Legal-Tech') {
    return 'mistral-legal-adapter'
  }
  if (intent === 'Aggressive') {
    return 'llama-negotiation-router'
  }
  return 'lumina-semantic-core'
}
