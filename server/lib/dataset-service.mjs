import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { getDatasetStatus as getDatasetStatusFromDb, upsertDataset } from './db.mjs'

const seedFile = path.resolve(
  process.cwd(),
  'data',
  'seed',
  'parallel-corpus.json',
)

export async function ingestSeedDataset() {
  const raw = await readFile(seedFile, 'utf8')
  const records = JSON.parse(raw)
  const languages = new Set()
  const niches = new Set()

  for (const record of records) {
    languages.add(record.sourceLanguage)
    languages.add(record.targetLanguage)
    niches.add(record.niche)
  }

  upsertDataset({
    id: 'bhashini-seed-corpus',
    name: 'Lumina Seed Parallel Corpus',
    source: 'Local curated seed inspired by Bhashini and trade/legal bilingual patterns',
    recordCount: records.length,
    languages: Array.from(languages),
    niches: Array.from(niches),
    ingestedAt: new Date().toISOString(),
    records,
  })

  return getDatasetStatusFromDb()
}

export async function getDatasetStatus() {
  return getDatasetStatusFromDb()
}
