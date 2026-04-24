import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { analyzeSession, inferIntent, simplifyText } from './lib/semantic-engine.mjs'
import { ingestSeedDataset, getDatasetStatus } from './lib/dataset-service.mjs'
import { generateCopilotReply } from './lib/copilot-service.mjs'
import {
  findSimilarExamples,
  getDatabaseStats,
  getFeedback,
  getRecentSessions,
  initializeDatabase,
  insertFeedback,
  insertSession,
} from './lib/db.mjs'
import { getLlmStatus, testLlmConnection } from './lib/llm-service.mjs'

const port = Number(process.env.PORT ?? 8787)
const distDir = path.resolve(process.cwd(), 'dist')

initializeDatabase()

const server = createServer(async (request, response) => {
  try {
    setCors(response)

    if (request.method === 'OPTIONS') {
      response.writeHead(204)
      response.end()
      return
    }

    const url = new URL(request.url ?? '/', `http://${request.headers.host}`)

    if (url.pathname === '/api/health' && request.method === 'GET') {
      return sendJson(response, 200, {
        service: 'lumina-semantic-gateway-api',
        status: 'ok',
        runtime: 'node',
        storage: getDatabaseStats(),
        llm: getLlmStatus(),
        timestamp: new Date().toISOString(),
      })
    }

    if (url.pathname === '/api/models' && request.method === 'GET') {
      return sendJson(response, 200, {
        models: [
          'lumina-semantic-core',
          'mistral-legal-adapter',
          'llama-negotiation-router',
          'lumina-cognitive-simplifier',
        ],
      })
    }

    if (url.pathname === '/api/llm/test' && request.method === 'POST') {
      return sendJson(response, 200, await testLlmConnection())
    }

    if (url.pathname === '/api/models/intent' && request.method === 'POST') {
      const body = await readJson(request)
      return sendJson(response, 200, {
        intent: inferIntent(body.text, body.intent),
      })
    }

    if (url.pathname === '/api/models/simplify' && request.method === 'POST') {
      const body = await readJson(request)
      return sendJson(response, 200, {
        simplifiedText: simplifyText(
          body.text,
          body.literacyLevel,
          body.targetLanguage,
        ),
      })
    }

    if (url.pathname === '/api/datasets' && request.method === 'GET') {
      const datasets = await getDatasetStatus()
      return sendJson(response, 200, datasets)
    }

    if (url.pathname === '/api/datasets/ingest' && request.method === 'POST') {
      const datasets = await ingestSeedDataset()
      return sendJson(response, 200, datasets)
    }

    if (url.pathname === '/api/retrieval/search' && request.method === 'POST') {
      const body = await readJson(request)
      return sendJson(response, 200, {
        matches: findSimilarExamples({
          text: body.text,
          niche: body.niche,
          sourceLanguage: body.sourceLanguage,
          targetLanguage: body.targetLanguage,
          limit: body.limit ?? 5,
        }),
      })
    }

    if (url.pathname === '/api/sessions/analyze' && request.method === 'POST') {
      const body = await readJson(request)
      const similarExamples = findSimilarExamples({
        text: body.text,
        niche: body.niche,
        sourceLanguage: body.sourceLanguage,
        targetLanguage: body.targetLanguage,
        limit: 3,
      })
      const analysis = await analyzeSession({
        ...body,
        similarExamples,
      })
      const sessionRecord = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        request: body,
        response: analysis,
      }
      insertSession(sessionRecord)

      return sendJson(response, 200, {
        sessionId: sessionRecord.id,
        createdAt: sessionRecord.createdAt,
        ...analysis,
      })
    }

    if (url.pathname === '/api/chat/copilot' && request.method === 'POST') {
      const body = await readJson(request)
      return sendJson(response, 200, {
        reply: await generateCopilotReply({
          message: body.message,
          text: body.text,
          sourceLanguage: body.sourceLanguage,
          targetLanguage: body.targetLanguage,
          intent: body.intent,
          literacyLevel: body.literacyLevel,
          niche: body.niche,
        }),
      })
    }

    if (url.pathname === '/api/sessions/recent' && request.method === 'GET') {
      return sendJson(response, 200, getRecentSessions())
    }

    if (url.pathname === '/api/feedback' && request.method === 'GET') {
      return sendJson(response, 200, getFeedback())
    }

    if (url.pathname === '/api/feedback' && request.method === 'POST') {
      const body = await readJson(request)
      const entry = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        sessionId: body.sessionId,
        vote: body.vote,
        notes: body.notes ?? '',
        sourceText: body.sourceText ?? '',
        semanticTranslation: body.semanticTranslation ?? '',
      }
      insertFeedback(entry)
      return sendJson(response, 201, getFeedback())
    }

    if (url.pathname.startsWith('/api/')) {
      return sendJson(response, 404, { error: 'Not found' })
    }

    if (existsSync(distDir)) {
      return serveStatic(url.pathname, response)
    }

    return sendJson(response, 404, {
      error: 'Frontend build not found. Run npm run build or use Vite dev server.',
    })
  } catch (error) {
    return sendJson(response, 500, {
      error: 'Internal server error',
      detail: error instanceof Error ? error.message : 'Unknown error',
    })
  }
})

server.listen(port, () => {
  console.log(`Lumina API running on http://localhost:${port}`)
})

function setCors(response) {
  response.setHeader('Access-Control-Allow-Origin', '*')
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  response.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
}

async function readJson(request) {
  const chunks = []
  for await (const chunk of request) {
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8')
  return raw ? JSON.parse(raw) : {}
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' })
  response.end(JSON.stringify(payload))
}

async function serveStatic(pathname, response) {
  const safePath = pathname === '/' ? '/index.html' : pathname
  const filePath = path.join(distDir, safePath)

  try {
    const file = await readFile(filePath)
    response.writeHead(200, {
      'Content-Type': getMimeType(filePath),
    })
    response.end(file)
  } catch {
    const indexFile = await readFile(path.join(distDir, 'index.html'))
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    response.end(indexFile)
  }
}

function getMimeType(filePath) {
  if (filePath.endsWith('.html')) return 'text/html; charset=utf-8'
  if (filePath.endsWith('.js')) return 'text/javascript; charset=utf-8'
  if (filePath.endsWith('.css')) return 'text/css; charset=utf-8'
  if (filePath.endsWith('.svg')) return 'image/svg+xml'
  if (filePath.endsWith('.png')) return 'image/png'
  if (filePath.endsWith('.json')) return 'application/json; charset=utf-8'
  return 'application/octet-stream'
}
