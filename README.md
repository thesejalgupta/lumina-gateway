# Lumina Semantic Gateway

Lumina Semantic Gateway is now a true full-stack prototype for culturally aware translation. The project combines a React product shell with a Node API that handles:

- semantic session analysis through server endpoints
- dataset ingestion from a seed parallel corpus
- SQLite persistence for datasets, sessions, and reviewer feedback
- local vector retrieval over the bilingual corpus
- model-style routes for translation analysis, intent inference, and simplification
- a polished "Shadow UI" for literal vs semantic interpretation

## Run locally

```bash
npm install
npm run dev
```

`npm run dev` starts both the API server and the Vite frontend together.

If you open the frontend on a different localhost port, set `VITE_API_BASE_URL` so the browser knows where the API is running.

## Production build and start

```bash
npm run build
npm start
```

## Scripts

- `npm run dev`: start the full stack in development
- `npm run dev:server`: start the Node API with file watching
- `npm run dev:client`: start the Vite frontend
- `npm run build`: build the frontend for production
- `npm start`: serve the built frontend and API from the Node server

## Environment

Copy `.env.example` to `.env` and fill in the values you want to use.

### Frontend

- `VITE_API_BASE_URL`: optional explicit API origin, useful when the frontend is not served from the same host/port as the backend

### LLM providers

- `LLM_PROVIDER`: `none`, `openai`, `groq`, `together`, or `ollama`
- `LLM_MODEL`: model name for OpenAI, Groq, or Together
- `LLM_API_KEY`: API key for OpenAI, Groq, or Together
- `LLM_BASE_URL`: optional override for provider base URL
- `OLLAMA_BASE_URL`: local Ollama origin, default `http://127.0.0.1:11434`
- `OLLAMA_MODEL`: Ollama model name, default `llama3.1:8b`

When `LLM_PROVIDER=none`, Lumina uses the deterministic cultural engine. When a provider is configured, the app upgrades session analysis through the LLM layer and falls back automatically if the provider errors.

Provider shaping is now stricter:

- `openai`: JSON-mode chat completions with strict object output
- `groq`: compact JSON-only prompting tuned for reliable parsing
- `together`: stronger anti-markdown constraints to reduce prose leakage
- `ollama`: local JSON-only chat formatting

The UI also includes a `Test LLM connection` button so you can validate reachability and model availability before running a live session.

## Project shape

- `server/index.mjs`: HTTP API, route handling, and production static serving
- `server/lib/db.mjs`: SQLite schema, migration, persistence, and similarity search
- `server/lib/semantic-engine.mjs`: semantic analysis, intent inference, and simplification logic
- `server/lib/vector-service.mjs`: local embedding and cosine similarity utilities
- `server/lib/dataset-service.mjs`: seed corpus ingestion and dataset status
- `data/seed/parallel-corpus.json`: curated bilingual seed corpus
- `data/storage/lumina.db`: SQLite database created at runtime
- `src/App.tsx`: API-driven product experience
- `src/lib/api.ts`: frontend API client
- `src/types.ts`: shared frontend domain types
- `src/index.css`: visual system and responsive layout

## API endpoints

- `GET /api/health`: service heartbeat
- `GET /api/datasets`: current dataset registry
- `POST /api/datasets/ingest`: load the seed corpus into storage
- `POST /api/sessions/analyze`: analyze a translation request and persist the session
- `GET /api/sessions/recent`: inspect stored semantic sessions
- `GET /api/feedback`: inspect stored reviewer decisions
- `POST /api/feedback`: persist a reviewer vote
- `GET /api/models`: list available model routes
- `POST /api/llm/test`: validate the configured LLM provider and model
- `POST /api/models/intent`: infer intent from text
- `POST /api/models/simplify`: simplify text for a literacy target
- `POST /api/retrieval/search`: return nearest bilingual examples from the vector index

## Current architecture

This version is intentionally local-first. It behaves like a production system, but uses deterministic routing plus a real SQLite database and local vector retrieval so the whole product works without external infrastructure.

The next production upgrades would be:

1. Replace the deterministic semantic engine with model-backed services.
2. Ingest real Bhashini and Hugging Face corpora instead of the local seed file.
3. Swap SQLite for Postgres with pgvector or another managed vector store.
4. Add denser multilingual embeddings for idioms, trade terminology, and legal phrase memory.
5. Stream speech or translation updates over WebSockets.
