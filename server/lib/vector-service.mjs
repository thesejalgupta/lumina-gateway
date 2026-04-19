const VECTOR_SIZE = 96

const stopWords = new Set([
  'the',
  'a',
  'an',
  'is',
  'are',
  'to',
  'of',
  'and',
  'or',
  'in',
  'on',
  'for',
  'with',
  'this',
  'that',
  'it',
  'be',
  'hai',
  'mein',
  'ki',
  'ke',
  'ko',
  'ka',
  'aur',
  'yeh',
  'hai',
  'hum',
  'ab',
  'agar',
  'to',
])

export function embedText(text) {
  const vector = Array.from({ length: VECTOR_SIZE }, () => 0)
  const tokens = tokenize(text)

  for (const token of tokens) {
    const hash = hashToken(token)
    vector[hash % VECTOR_SIZE] += 1
  }

  return normalizeVector(vector)
}

export function cosineSimilarity(left, right) {
  let dot = 0
  let leftMagnitude = 0
  let rightMagnitude = 0

  for (let index = 0; index < VECTOR_SIZE; index += 1) {
    const leftValue = left[index] ?? 0
    const rightValue = right[index] ?? 0
    dot += leftValue * rightValue
    leftMagnitude += leftValue * leftValue
    rightMagnitude += rightValue * rightValue
  }

  if (leftMagnitude === 0 || rightMagnitude === 0) {
    return 0
  }

  return dot / (Math.sqrt(leftMagnitude) * Math.sqrt(rightMagnitude))
}

export function serializeVector(vector) {
  return JSON.stringify(vector)
}

export function deserializeVector(value) {
  return JSON.parse(value)
}

function tokenize(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 1 && !stopWords.has(token))
}

function hashToken(token) {
  let hash = 0
  for (let index = 0; index < token.length; index += 1) {
    hash = (hash * 31 + token.charCodeAt(index)) >>> 0
  }
  return hash
}

function normalizeVector(vector) {
  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0))
  if (magnitude === 0) {
    return vector
  }

  return vector.map((value) => value / magnitude)
}
