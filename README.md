# Mock & Replay Sandbox

A web app for creating mock APIs, calling them like real endpoints, and inspecting or **replaying** every request they receive. You can test API integrations and simulate success, error and slow responses without depending on a real backend.

| | |
|---|---|
| **frontend-service** | React 19 · TypeScript · Vite · Tailwind CSS v4 · shadcn/ui (Radix) · TanStack Query · React Hook Form + Zod · CodeMirror |
| **backend-service** | Node.js 26 LTS · Express 5 · Mongoose · Zod · Jest + Supertest · ESLint + Prettier · swagger-ui-express |
| **Database** | MongoDB 7 |

See [PLAN.md](PLAN.md) for the architecture, data model and design decisions.

---

## Quick start

Requirements: [Docker Desktop](https://www.docker.com/products/docker-desktop/) (running) and Node.js.

**1. Start MongoDB + the backend in Docker** (from the project folder):

```bash
docker compose up -d --build
```

**2. Start the UI with npm** (in a second terminal):

```bash
cd frontend-service
npm install          # first time only
npm run dev
```

| What | URL |
|---|---|
| **App (UI)** | http://localhost:5173 |
| Mock endpoints | `http://localhost:5173/mock/<your-path>` (or `http://localhost:8000/mock/<your-path>`) |
| Backend API + Swagger docs | http://localhost:8000/docs |

Vite forwards `/api`, `/mock`, `/health` and `/docs` to the backend on port 8000.

On first start, a few **demo mocks** are created (users CRUD, a slow payment gateway and a disabled endpoint), so you can try things straight away:

```bash
curl -i http://localhost:8000/mock/api/users
curl -i http://localhost:8000/mock/api/users/42
curl -i -X POST http://localhost:8000/mock/api/users -H "Content-Type: application/json" -d '{"name":"Charlie"}'
curl -i http://localhost:8000/mock/api/orders        # disabled mock -> 503
curl -i http://localhost:8000/mock/does/not/exist    # no mock -> 404 (still recorded)
```

Then open **History** in the UI to inspect and replay these requests.

Stop the UI with `Ctrl+C`, and the containers with `docker compose down`. Add `-v` to also delete the database volume.

> Want the UI in Docker too (built app served by nginx on http://localhost:8080)?
> `docker compose --profile ui up --build`

### Run the backend tests

```bash
docker compose --profile test run --rm backend-tests
```

---

## Features

**Mock APIs**
- Create, edit, delete, duplicate and enable/disable mocks.
- Method (GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS) plus a path with **path parameters** (`/users/:id`).
- Several **response scenarios** per mock, each with its own status code, headers, body and **delay** (0–60 s). Switch the active scenario from the list with one click, for example *Success → Not found → Server error*.
- Presets for common responses (201, 204, 400, 401, 404, 429, 500, 504 slow, …).
- JSON editor with syntax highlighting, validation and *Format JSON*.
- *Send test request* dialog, *Copy URL* and *Copy as cURL*.

**Runtime behaviour**
- Static paths beat parameterised ones (`/users/me` wins over `/users/:id`).
- A request with no matching mock gets **404**, and a request to a disabled mock gets **503**. Both are still recorded.
- `HEAD` falls back to the `GET` mock. 204/304 responses never send a body.
- If no `Content-Type` is configured, it is detected from the body (JSON, XML, HTML or text).
- Every mock response includes `X-Mock-Log-Id`, `X-Mock-Id` and `X-Mock-Scenario` headers.

**History and replay**
- Each request is recorded with method, URL, path and query parameters, headers, body (binary bodies are stored as base64), timestamp, response status, response headers and body, and execution time. The time includes any configured delay.
- Filter by text, method, status class, outcome and original vs. replay. Results are paginated, and a live mode refreshes the list automatically.
- The details drawer has separate Request and Response tabs.
- **Replay** sends the recorded request through the mock engine again. It is stored as a **new** history entry, linked to the original (*View original*). Replays use the mock's **current** configuration, so you can change a mock and replay an old request to compare.

---

## Local development (hot reload)

MongoDB runs in Docker; the backend and frontend run directly on your machine.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\dev.ps1
```

Or manually:

```bash
docker compose up -d mongo

cd backend-service
copy .env.example .env                                 # optional (Linux/macOS: cp); defaults work too
npm install
npm run dev                                            # http://localhost:8000, restarts on file changes

cd frontend-service
npm install
npm run dev                                            # http://localhost:5173
```

In dev, Vite forwards `/api`, `/mock`, `/health` and `/docs` to the backend on port 8000.

Backend tests (with Mongo on localhost:27017):

```bash
cd backend-service
npm test                 # Jest + Supertest; each test uses its own temporary database
npm run lint             # ESLint
npm run format           # Prettier
```

Use `TEST_MONGO_URI` to point the tests at another MongoDB.

### Configuration (backend environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8000` | Port the backend listens on |
| `MONGO_URI` | `mongodb://localhost:27017` | MongoDB connection string (an Atlas URI works too). Inside Docker: `mongodb://mongo:27017` |
| `MONGO_DB` | `mock_sandbox` | Database name |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:8080` | Origins allowed to call the API directly |
| `HISTORY_TTL_DAYS` | `0` | Automatically delete history older than N days (0 = keep forever) |
| `MAX_LOGGED_BODY_BYTES` | `1000000` | Bodies above this size are truncated in history |
| `SEED_DEMO_DATA` | `true` | Create demo mocks when the database is empty |

---

## API overview

| Method | Path | Purpose |
|---|---|---|
| GET / POST | `/api/mocks` | List (`?search=&method=&enabled=`) / create |
| GET / PUT / DELETE | `/api/mocks/{id}` | Read / replace / delete |
| PATCH | `/api/mocks/{id}/toggle` | `{"enabled": true\|false}`, or an empty body to flip |
| PATCH | `/api/mocks/{id}/active-scenario` | `{"scenario_id": "..."}` |
| POST | `/api/mocks/{id}/duplicate` | Copy to `<path>/copy` (disabled) |
| ANY | `/mock/{path}` | **Call a mock** |
| GET | `/api/history` | Paginated list (`?page=&size=&method=&status_class=&status_code=&outcome=&mock_id=&search=&is_replay=&date_from=&date_to=`) |
| GET / DELETE | `/api/history/{id}` | Details / delete one |
| POST | `/api/history/{id}/replay` | Replay; returns the new entry |
| DELETE | `/api/history` | Clear all (or `?mock_id=` for one mock) |
| GET | `/health` | Health check |
| GET | `/docs`, `/openapi.json` | Swagger UI and the OpenAPI document |

Full interactive docs: http://localhost:8000/docs (or http://localhost:8080/docs through the app)

---

## Project structure

```
├── docker-compose.yml          # mongo + backend + frontend (+ backend-tests profile)
├── PLAN.md                     # design document
├── scripts/dev.ps1             # local dev launcher
├── backend-service/
│   ├── src/
│   │   ├── server.js           # entry point: connect to MongoDB, seed, listen
│   │   ├── app.js              # Express app: CORS, routes, /health, /docs
│   │   ├── config.js           # settings from .env / environment
│   │   ├── db.js               # Mongoose connection + indexes
│   │   ├── models/             # Mongoose models: mocks, request_logs
│   │   ├── paths.js            # path matching (/users/:id)
│   │   ├── validation.js       # Zod helpers, FastAPI-style 422 errors
│   │   ├── seed.js             # demo mocks
│   │   ├── openapi.js          # Swagger / OpenAPI description
│   │   ├── mocks/              # /api/mocks: schemas, service, router
│   │   ├── runtime/            # /mock/*path: matching engine + handler
│   │   └── history/            # /api/history: list, details, replay
│   └── tests/                  # Jest + Supertest
└── frontend-service/
    ├── nginx.conf              # serves the SPA, proxies /api and /mock to backend
    └── src/
        ├── api/                # axios client, types, TanStack Query hooks
        ├── components/         # layout, badges, code editor, key/value editor, ui/ (shadcn)
        └── features/
            ├── mocks/          # list page, editor page, test-request dialog
            └── history/        # history page, request details drawer
```
