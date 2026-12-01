# API Request Mock & Replay Sandbox: Implementation Plan

> Status: **implemented**. See README.md for how to run it.
> Date: 2026-12-01
>
> **Update (2026-12-01): the backend was migrated from Python/FastAPI to Node.js/Express.**
> All routes, request/response formats, status codes and MongoDB collections (`mocks`, `request_logs`)
> are unchanged, so the frontend and existing data work as before. Section 2 lists the current backend stack.

---

## 1. Requirement summary

A web application where users can:

1. **Manage mock APIs** by creating, editing, deleting and enabling/disabling them. Each mock has:
   - Endpoint path (e.g. `/users/:id`)
   - HTTP method (GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS)
   - Response status code, headers, body
   - Response delay (ms)
   - Several **response scenarios** (e.g. "200 Success", "404 Not Found", "500 Server Error"), one of them active, so success and error cases can be switched without retyping
2. **Call the mocks like real APIs** (`curl http://localhost:8080/mock/users/42`) and get the configured response.
3. **Request history**: every request that reaches the mock runtime is logged with method, path, headers, query params, path params, body, timestamp, response status, response headers, response body and execution time.
4. **Inspect** any logged request/response in detail.
5. **Replay** any logged request. A replay is sent as a brand-new request and stored as a **new history entry**, linked to the original (`replayed_from`).

Out of scope: authentication and user accounts.

---

## 2. Tech stack

### Frontend (UI service)

| Concern | Choice | Why |
|---|---|---|
| Language | **TypeScript** | Type safety; requested |
| Framework | **React 19** | Requested; large ecosystem |
| Build tool | **Vite** | Fast dev server, simple config, built-in proxy for local dev |
| Styling | **Tailwind CSS v4** | Utility-first, quick to build a consistent UI |
| Component library | **shadcn/ui** (Radix UI primitives) | Accessible, good-looking components whose code lives in our repo, so we can change them freely. Fits Tailwind directly |
| Server state / data fetching | **TanStack Query** | Caching, refetching, mutations, loading and error states |
| Tables | **TanStack Table** (via shadcn Data Table) | Sorting, filtering and pagination for the mock list and history |
| Forms & validation | **React Hook Form + Zod** | Typed forms; the same Zod schema validates the form and types the payload |
| Code/JSON editor | **CodeMirror 6** (`@uiw/react-codemirror`) | JSON/text highlighting and linting for response bodies; much lighter than Monaco |
| Routing | **React Router** | Pages: Mocks, Mock editor, History, Request detail |
| Icons / toasts / dates | lucide-react, sonner, date-fns | Default companions for shadcn/ui |
| HTTP client | **axios** | Interceptors and clear errors |

**Alternatives considered:** MUI and Ant Design (heavier and harder to restyle), Chakra UI (fine, but shadcn + Tailwind is the more current and flexible pairing), Next.js (SSR is not needed for an internal SPA, so Vite is simpler).

### Backend (Node.js)

| Concern | Choice | Why |
|---|---|---|
| Runtime | **Node.js 26 LTS** (Docker image `node:26-alpine`; works on Node ≥ 22) | Current LTS release |
| Web framework | **Express 5** | Small, well known; async errors reach the error handler automatically; named wildcard routes (`/mock/*path`) |
| MongoDB | **Mongoose** | Models for `mocks` and `request_logs` (same field names as before, no `__v`) |
| Validation | **Zod** | Request validation; errors are translated to FastAPI's `{"detail": [...]}` shape the frontend reads |
| Settings | **dotenv** | Config through `.env` / environment variables |
| API docs | **swagger-ui-express** | Swagger UI at `/docs`, spec at `/openapi.json` (request schemas generated from Zod) |
| Testing | **Jest + Supertest** | API tests against a temporary MongoDB database per test |
| Lint / format | **ESLint + Prettier** | |

The first version of the backend was Python (FastAPI, PyMongo, Pydantic, pytest). It is kept in the git history.

### Database

- **MongoDB 7+**. It suits this data: headers and bodies are arbitrary, schemaless JSON.
- Collections: `mocks` and `request_logs`.
- Indexes:
  - `mocks`: `{method, path}`
  - `request_logs`: `{timestamp: -1}`, `{mock_id}`, `{replayed_from}`
- Optional TTL index on `request_logs.timestamp` so old history is cleared automatically (configurable).

### Infrastructure

- **Docker Compose** to run everything with one command: MongoDB, the backend service and the frontend service.
- The **frontend container** (Nginx serving the built React app) is the single entry point at `http://localhost:8080`:
  - `/` → React app (static files)
  - `/api/*` and `/mock/*` → proxied to the backend service
- For local development without Docker, the Vite dev proxy does the same routing (`/api` and `/mock` → `localhost:8000`).
- Because the browser only talks to one origin, there are no CORS problems. The backend also enables CORS for direct access during development.

---

## 3. Architecture (two microservices)

```
   Browser                        curl / Postman / your app
      │                                      │
      ▼                                      ▼
┌──────────────────────────────┐   (can also call the backend
│  frontend-service  :8080     │    directly on :8000)
│  React + TS (built)          │             │
│  served by Nginx             │             │
│  proxies /api/* and /mock/*  │             │
└──────────────┬───────────────┘             │
               │                             │
               ▼                             ▼
┌──────────────────────────────────────────────────────┐
│  backend-service (Express)  :8000                    │
│                                                      │
│  ┌──────────────┐ ┌────────────────┐ ┌─────────────┐ │
│  │ mocks module │ │ runtime module │ │ history     │ │
│  │ /api/mocks   │ │ /mock/*        │ │ module      │ │
│  │ CRUD, toggle,│ │ match → delay →│ │ /api/history│ │
│  │ scenarios    │ │ respond → log  │ │ list/detail/│ │
│  └──────┬───────┘ └───────┬────────┘ │ replay      │ │
│         │                 ▲          └──────┬──────┘ │
│         │                 └── replay calls ─┘        │
│         │                     runtime in-process     │
└─────────┼─────────────────────────────────┼──────────┘
          ▼                                 ▼
     ┌─────────────────────────────────────────┐
     │ MongoDB :27017                          │
     │   mocks             request_logs        │
     └─────────────────────────────────────────┘
```

### Services and responsibilities

| Service | Port | Responsibilities |
|---|---|---|
| **frontend-service** | 8080 (Docker) / 5173 (dev) | Dashboard UI; reverse proxy for `/api` and `/mock` to the backend |
| **backend-service** | 8000 | One Express app, organised into three internal modules (routers) |

Modules inside **backend-service**:

| Module | Prefix | Responsibilities |
|---|---|---|
| `mocks` | `/api/mocks` | Create, read, update and delete mocks, enable/disable, manage scenarios, check for duplicate method+path |
| `runtime` | `/mock/*` | Catch-all handler: match method + path (with `:param` support), apply delay, return the active scenario, log request and response |
| `history` | `/api/history` | List with filters and pagination, show details, replay, delete or clear history |

**Design decision:** the runtime saves each log to MongoDB as a background task after the response has been sent, so logging adds no latency. The modules are kept separate inside the backend (own router, service and repository files), so one could be split into its own service later without rewriting it.

### Request matching rules (runtime)

1. Only **enabled** mocks with the same HTTP method are considered.
2. Paths match exactly or by pattern (`/users/:id` matches `/users/42` and gives `path_params = {id: "42"}`).
3. Exact (static) paths win over pattern paths; after that, the more specific pattern wins.
4. No match → `404 {"error": "No mock configured for GET /foo"}`. **This is still logged**, which helps with debugging.
5. A matching mock that is **disabled** → `503 {"error": "Mock is disabled"}` (logged).
6. The configured delay is applied with `asyncio.sleep(delay_ms)`, so other requests are not blocked.
7. Execution time = time from receiving the request to sending the response, including the delay.

### Replay flow

1. UI → `POST /api/history/{id}/replay`
2. The history module loads the original log and passes the **same method, path, query, headers and body** to the runtime module's request handler. This is a direct function call inside the backend, not a network hop.
3. The runtime handles it exactly like a normal incoming request (matching, delay, response) and stores a **new** log with `replayed_from = original_id` and `is_replay = true`.
4. The new log is returned to the UI, which opens it next to the original for comparison.

Because a replay goes through the real runtime path, it reflects the **current** mock configuration. This lets you change a mock and then replay an old request to see the new behaviour.

---

## 4. Data models

### `mocks`
```jsonc
{
  "_id": "ObjectId",
  "name": "Get user by id",
  "description": "optional",
  "method": "GET",
  "path": "/users/:id",
  "enabled": true,
  "active_scenario_id": "s1",
  "scenarios": [
    {
      "id": "s1",
      "name": "Success",
      "status_code": 200,
      "headers": { "Content-Type": "application/json" },
      "body": "{\"id\": 42, \"name\": \"Alice\"}",
      "delay_ms": 0
    },
    {
      "id": "s2",
      "name": "Server error",
      "status_code": 500,
      "headers": { "Content-Type": "application/json" },
      "body": "{\"error\": \"boom\"}",
      "delay_ms": 1500
    }
  ],
  "created_at": "datetime",
  "updated_at": "datetime"
}
```

### `request_logs`
```jsonc
{
  "_id": "ObjectId",
  "timestamp": "datetime",
  "mock_id": "ObjectId | null",
  "mock_name": "string | null",
  "scenario_name": "string | null",
  "matched": true,
  "request": {
    "method": "GET",
    "path": "/users/42",
    "full_url": "http://localhost:8080/mock/users/42?x=1",
    "query_params": { "x": "1" },
    "path_params": { "id": "42" },
    "headers": { "...": "..." },
    "body": "raw string",
    "content_type": "application/json"
  },
  "response": {
    "status_code": 200,
    "headers": { "...": "..." },
    "body": "string"
  },
  "execution_time_ms": 12.4,
  "is_replay": false,
  "replayed_from": "ObjectId | null",
  "client_ip": "127.0.0.1"
}
```

---

## 5. REST API (all served by backend-service)

### mocks module: `/api/mocks`
| Method | Path | Purpose |
|---|---|---|
| GET | `/api/mocks?search=&method=&enabled=` | List mocks |
| POST | `/api/mocks` | Create a mock |
| GET | `/api/mocks/{id}` | Get one mock |
| PUT | `/api/mocks/{id}` | Update a mock |
| DELETE | `/api/mocks/{id}` | Delete a mock |
| PATCH | `/api/mocks/{id}/toggle` | Enable or disable |
| PATCH | `/api/mocks/{id}/active-scenario` | Switch the active scenario |
| POST | `/api/mocks/{id}/duplicate` | Clone a mock *(nice-to-have)* |

### runtime module: `/mock/*`
| Method | Path | Purpose |
|---|---|---|
| ANY | `/mock/{path:path}` | Serve the configured response |

### history module: `/api/history`
| Method | Path | Purpose |
|---|---|---|
| GET | `/api/history?page=&size=&method=&status=&mock_id=&search=&from=&to=` | Paginated, filterable list |
| GET | `/api/history/{id}` | Full request and response detail |
| POST | `/api/history/{id}/replay` | Replay; returns the new log |
| DELETE | `/api/history/{id}` | Delete one entry |
| DELETE | `/api/history` | Clear all history |

The backend also has `/health` and Swagger docs at `/docs`.

---

## 6. UI screens

1. **Mocks list**: table with method badge (colour per method), path, name, active scenario, status code, delay, an enable/disable switch, and actions (edit, duplicate, delete, copy URL, copy as curl). Search and filter by method.
2. **Mock editor** (create/edit): name, method, path (live preview of the full URL), and scenario tabs. Each scenario has a status code (with common presets), a key/value header editor, a CodeMirror body editor with JSON format/validate, and a delay slider/input. Includes "Set as active".
3. **History**: table with time, method, path, status (colour-coded), mock name, execution time and a replay badge. Filters for method, status class (2xx/4xx/5xx), mock and date range. Auto-refresh toggle. Replay button on each row.
4. **Request detail** (drawer or page): tabs for Request (headers, query, path params, body) and Response (status, headers, body with pretty-printed JSON), plus execution time. Buttons for **Replay**, **Copy as curl** and **Go to original** (for replays).
5. Light/dark theme toggle.

---

## 7. Project structure

```
mock application/
├── PLAN.md
├── README.md
├── docker-compose.yml
├── .env.example
├── frontend-service/             # React + TS + Vite + Tailwind + shadcn/ui
│   ├── src/
│   │   ├── api/                  # axios clients + TanStack Query hooks
│   │   ├── components/ui/        # shadcn components
│   │   ├── components/           # app components (MethodBadge, KeyValueEditor, JsonEditor…)
│   │   ├── features/mocks/       # list, editor
│   │   ├── features/history/     # list, detail, replay
│   │   ├── lib/                  # utils, zod schemas, types
│   │   └── App.tsx / main.tsx
│   ├── nginx.conf                # serves the build + proxies /api and /mock
│   ├── Dockerfile
│   └── vite.config.ts
└── backend-service/              # Node.js + Express
    ├── src/
    │   ├── server.js             # entry point (connect DB, seed, listen)
    │   ├── app.js                # Express app, CORS, routes, /health, /docs
    │   ├── config.js, db.js      # settings (dotenv), Mongoose connection + indexes
    │   ├── models/               # mock.js, requestLog.js
    │   ├── mocks/                # router.js, service.js, schemas.js (Zod)
    │   ├── runtime/              # router.js (/mock/*path), engine.js
    │   └── history/              # router.js, service.js
    ├── tests/                    # Jest + Supertest
    ├── package.json
    ├── .env.example
    └── Dockerfile
```

---

## 8. Implementation phases

1. **Scaffold**: folder structure for both services, Docker Compose and `.env`.
2. **Backend, mocks module**: models, CRUD, toggle, scenarios, validation and tests.
3. **Backend, runtime module**: path matcher, delay, response building, background logging and tests.
4. **Backend, history module**: list/filter/paginate, detail, replay, delete and tests.
5. **Frontend**: Vite + Tailwind + shadcn setup, layout and theme, then the Mocks list, Mock editor, History and Request detail.
6. **Polish**: copy-as-curl, seed demo mocks, empty states, error toasts, README with run instructions.
7. **Verify end to end**: create a mock, call it with curl, check the history, replay, confirm the new entry, toggle off and confirm 503.

---

## 9. Environment notes and open questions

Checked on this machine: **Python 3.12.10** and **Node 22.12 / npm 10.9** are installed. **Docker and MongoDB are not installed.**

MongoDB options (one has to be chosen):
- **A. MongoDB Atlas free tier (cloud).** No install; paste a connection string into `.env`.
- **B. Install MongoDB Community Server locally** on Windows.
- **C. Install Docker Desktop.** Then `docker compose up` runs everything, MongoDB included. This is best for handing over to your senior.

Either way, the project will include **both** Docker Compose files **and** a no-Docker local dev setup (one script that starts the backend and the frontend), so it works with any of the options.

Nice-to-haves (included unless you say otherwise): copy-as-curl, duplicate mock, seed demo data, auto-refresh history, dark mode.
Possible later: response templating (e.g. echoing `{{path.id}}` into the body), import/export of mocks as JSON, OpenAPI import, WebSocket live history.
