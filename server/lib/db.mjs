import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { deserializeVector, embedText, serializeVector } from './vector-service.mjs'

const storageDir = path.resolve(process.cwd(), 'data', 'storage')
const dbPath = path.join(storageDir, 'lumina.db')
const datasetsJsonPath = path.join(storageDir, 'datasets.json')
const sessionsJsonPath = path.join(storageDir, 'sessions.json')
const feedbackJsonPath = path.join(storageDir, 'feedback.json')

mkdirSync(storageDir, { recursive: true })

const db = new DatabaseSync(dbPath)
db.exec('PRAGMA journal_mode = WAL')

export function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS datasets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      source TEXT NOT NULL,
      record_count INTEGER NOT NULL,
      languages_json TEXT NOT NULL,
      niches_json TEXT NOT NULL,
      ingested_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS dataset_records (
      id TEXT PRIMARY KEY,
      dataset_id TEXT NOT NULL,
      niche TEXT NOT NULL,
      source_language TEXT NOT NULL,
      target_language TEXT NOT NULL,
      intent TEXT NOT NULL,
      source_text TEXT NOT NULL,
      target_text TEXT NOT NULL,
      embedding_json TEXT NOT NULL,
      FOREIGN KEY(dataset_id) REFERENCES datasets(id)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      request_json TEXT NOT NULL,
      response_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS feedback (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      session_id TEXT NOT NULL,
      vote TEXT NOT NULL,
      notes TEXT NOT NULL,
      source_text TEXT NOT NULL,
      semantic_translation TEXT NOT NULL
    );
  `)

  migrateLegacyJson()
}

export function upsertDataset(dataset) {
  const datasetStmt = db.prepare(`
    INSERT INTO datasets (id, name, source, record_count, languages_json, niches_json, ingested_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      source = excluded.source,
      record_count = excluded.record_count,
      languages_json = excluded.languages_json,
      niches_json = excluded.niches_json,
      ingested_at = excluded.ingested_at
  `)

  const recordStmt = db.prepare(`
    INSERT INTO dataset_records (
      id,
      dataset_id,
      niche,
      source_language,
      target_language,
      intent,
      source_text,
      target_text,
      embedding_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      dataset_id = excluded.dataset_id,
      niche = excluded.niche,
      source_language = excluded.source_language,
      target_language = excluded.target_language,
      intent = excluded.intent,
      source_text = excluded.source_text,
      target_text = excluded.target_text,
      embedding_json = excluded.embedding_json
  `)

  withTransaction(() => {
    datasetStmt.run(
      dataset.id,
      dataset.name,
      dataset.source,
      dataset.recordCount,
      JSON.stringify(dataset.languages),
      JSON.stringify(dataset.niches),
      dataset.ingestedAt,
    )

    for (const record of dataset.records) {
      const embedding = embedText(
        `${record.niche} ${record.intent} ${record.sourceText} ${record.targetText}`,
      )
      recordStmt.run(
        record.id,
        dataset.id,
        record.niche,
        record.sourceLanguage,
        record.targetLanguage,
        record.intent,
        record.sourceText,
        record.targetText,
        serializeVector(embedding),
      )
    }
  })
}

export function getDatasetStatus() {
  const datasets = db
    .prepare(
      `
      SELECT id, name, source, record_count, languages_json, niches_json, ingested_at
      FROM datasets
      ORDER BY ingested_at DESC
    `,
    )
    .all()
    .map((row) => ({
      id: row.id,
      name: row.name,
      source: row.source,
      recordCount: row.record_count,
      languages: JSON.parse(row.languages_json),
      niches: JSON.parse(row.niches_json),
      ingestedAt: row.ingested_at,
    }))

  const lastIngestedAt = datasets[0]?.ingestedAt ?? null
  const languages = Array.from(new Set(datasets.flatMap((dataset) => dataset.languages)))
  const niches = Array.from(new Set(datasets.flatMap((dataset) => dataset.niches)))
  const totalRecords = datasets.reduce((sum, dataset) => sum + dataset.recordCount, 0)

  return {
    lastIngestedAt,
    datasets,
    totals: {
      records: totalRecords,
      languages,
      niches,
    },
  }
}

export function findSimilarExamples({
  text,
  niche,
  sourceLanguage,
  targetLanguage,
  limit = 3,
}) {
  const queryEmbedding = embedText(String(text ?? ''))
  const rows = db
    .prepare(
      `
      SELECT id, niche, source_language, target_language, intent, source_text, target_text, embedding_json
      FROM dataset_records
      WHERE (? IS NULL OR niche = ?)
        AND (? IS NULL OR source_language = ?)
        AND (? IS NULL OR target_language = ?)
    `,
    )
    .all(
      niche ?? null,
      niche ?? null,
      sourceLanguage ?? null,
      sourceLanguage ?? null,
      targetLanguage ?? null,
      targetLanguage ?? null,
    )

  return rows
    .map((row) => {
      const score = cosine(queryEmbedding, deserializeVector(row.embedding_json))
      return {
        id: row.id,
        niche: row.niche,
        sourceLanguage: row.source_language,
        targetLanguage: row.target_language,
        intent: row.intent,
        sourceText: row.source_text,
        targetText: row.target_text,
        score: Number(score.toFixed(3)),
      }
    })
    .sort((left, right) => right.score - left.score)
    .slice(0, limit)
}

export function insertSession({ id, createdAt, request, response }) {
  db.prepare(
    `
    INSERT INTO sessions (id, created_at, request_json, response_json)
    VALUES (?, ?, ?, ?)
  `,
  ).run(id, createdAt, JSON.stringify(request), JSON.stringify(response))
}

export function getRecentSessions(limit = 12) {
  const rows = db
    .prepare(
      `
      SELECT id, created_at, request_json, response_json
      FROM sessions
      ORDER BY created_at DESC
      LIMIT ?
    `,
    )
    .all(limit)

  return {
    lastSessionAt: rows[0]?.created_at ?? null,
    items: rows.map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      request: JSON.parse(row.request_json),
      response: JSON.parse(row.response_json),
    })),
  }
}

export function insertFeedback(entry) {
  db.prepare(
    `
    INSERT INTO feedback (id, created_at, session_id, vote, notes, source_text, semantic_translation)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `,
  ).run(
    entry.id,
    entry.createdAt,
    entry.sessionId,
    entry.vote,
    entry.notes,
    entry.sourceText,
    entry.semanticTranslation,
  )
}

export function getFeedback(limit = 20) {
  const rows = db
    .prepare(
      `
      SELECT id, created_at, session_id, vote, notes, source_text, semantic_translation
      FROM feedback
      ORDER BY created_at DESC
      LIMIT ?
    `,
    )
    .all(limit)

  return {
    lastUpdatedAt: rows[0]?.created_at ?? null,
    items: rows.map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      sessionId: row.session_id,
      vote: row.vote,
      notes: row.notes,
      sourceText: row.source_text,
      semanticTranslation: row.semantic_translation,
    })),
  }
}

export function getDatabaseStats() {
  const tables = ['datasets', 'dataset_records', 'sessions', 'feedback']
  const counts = Object.fromEntries(
    tables.map((table) => [
      table,
      db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count,
    ]),
  )

  return {
    engine: 'sqlite',
    path: dbPath,
    counts,
  }
}

function migrateLegacyJson() {
  const datasetCount = db.prepare('SELECT COUNT(*) AS count FROM datasets').get().count
  if (datasetCount === 0 && existsSync(datasetsJsonPath)) {
    const legacy = readJson(datasetsJsonPath)
    for (const dataset of legacy.datasets ?? []) {
      upsertDataset({
        id: dataset.id,
        name: dataset.name,
        source: dataset.source,
        recordCount: dataset.recordCount,
        languages: dataset.languages,
        niches: dataset.niches,
        ingestedAt: legacy.lastIngestedAt ?? new Date().toISOString(),
        records: dataset.records ?? [],
      })
    }
  }

  const sessionCount = db.prepare('SELECT COUNT(*) AS count FROM sessions').get().count
  if (sessionCount === 0 && existsSync(sessionsJsonPath)) {
    const legacy = readJson(sessionsJsonPath)
    const stmt = db.prepare(
      'INSERT INTO sessions (id, created_at, request_json, response_json) VALUES (?, ?, ?, ?)',
    )
    withTransaction(() => {
      for (const item of legacy.items ?? []) {
        stmt.run(
          item.id,
          item.createdAt,
          JSON.stringify(item.request),
          JSON.stringify(item.response),
        )
      }
    })
  }

  const feedbackCount = db.prepare('SELECT COUNT(*) AS count FROM feedback').get().count
  if (feedbackCount === 0 && existsSync(feedbackJsonPath)) {
    const legacy = readJson(feedbackJsonPath)
    const stmt = db.prepare(
      `
      INSERT INTO feedback (id, created_at, session_id, vote, notes, source_text, semantic_translation)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    )
    withTransaction(() => {
      for (const item of legacy.items ?? []) {
        stmt.run(
          item.id,
          item.createdAt,
          item.sessionId,
          item.vote,
          item.notes ?? '',
          item.sourceText ?? '',
          item.semanticTranslation ?? '',
        )
      }
    })
  }
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf8'))
}

function cosine(left, right) {
  let dot = 0
  let leftMagnitude = 0
  let rightMagnitude = 0

  for (let index = 0; index < left.length; index += 1) {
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

function withTransaction(callback) {
  db.exec('BEGIN')
  try {
    callback()
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
