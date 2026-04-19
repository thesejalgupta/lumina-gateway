import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const storageDir = path.resolve(process.cwd(), 'data', 'storage')

export async function ensureStorage() {
  await mkdir(storageDir, { recursive: true })
  await Promise.all([
    ensureFile('datasets.json', defaultDatasets()),
    ensureFile('feedback.json', defaultFeedback()),
    ensureFile('sessions.json', defaultSessions()),
  ])
}

export async function readStore(name, fallback) {
  const filePath = path.join(storageDir, name)
  try {
    const raw = await readFile(filePath, 'utf8')
    return JSON.parse(raw)
  } catch {
    await writeStore(name, fallback)
    return fallback
  }
}

export async function writeStore(name, value) {
  const filePath = path.join(storageDir, name)
  await writeFile(filePath, JSON.stringify(value, null, 2), 'utf8')
}

async function ensureFile(name, value) {
  const filePath = path.join(storageDir, name)
  try {
    await readFile(filePath, 'utf8')
  } catch {
    await writeFile(filePath, JSON.stringify(value, null, 2), 'utf8')
  }
}

function defaultDatasets() {
  return {
    lastIngestedAt: null,
    datasets: [],
    totals: {
      records: 0,
      languages: [],
      niches: [],
    },
  }
}

function defaultFeedback() {
  return {
    lastUpdatedAt: null,
    items: [],
  }
}

function defaultSessions() {
  return {
    lastSessionAt: null,
    items: [],
  }
}
