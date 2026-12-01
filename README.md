# Mock & Replay Sandbox

Create fake (mock) APIs, call them like real APIs, and see every request in a history where you can inspect and **replay** it. Useful for testing an app without a real backend.

| Part | Technology |
|---|---|
| **frontend-service** (UI) | React + TypeScript, Vite, Tailwind CSS, Radix UI, TanStack Query, axios |
| **backend-service** (API) | Node.js, Express 5, Mongoose, Zod |
| **Database** | MongoDB |

## What it does

**Mock APIs page**
- Create, edit, delete and enable/disable mocks.
- Each mock has: name, **method** (GET, POST, PUT, PATCH, DELETE), **endpoint path** (e.g. `/api/users`), **status code**, **response headers**, **response body** and **delay** (ms).
- To simulate an error, set the status to 4xx/5xx (e.g. 404, 500); to simulate a slow API, set a delay.

**Calling a mock**
- `METHOD http://localhost:8000/mock/<path>` answers with the mock's status, headers and body, after its delay.
- No mock for that method + path → **404**. Mock disabled → **503**.

**History page**
- Every call to `/mock/...` is saved (including 404s and 503s): method, path, query parameters, headers, body, timestamp, response status, response headers, response body and execution time (including the delay).
- The list refreshes itself every 3 seconds. Click a row to see all details.
- **Replay** sends the saved request again. The result is saved as a **new** history entry, marked "Replay" and linked to the original.

## Run it

Requirements: [Docker Desktop](https://www.docker.com/products/docker-desktop/) (running) and Node.js.

**1. Database + backend (Docker)**, from the project folder:

```bash
docker compose up -d --build
```

**2. UI (npm)**, in a second terminal:

```bash
cd frontend-service
npm install        # first time only
npm run dev
```

Open the address it prints (usually http://localhost:5173).

On first start, 4 demo mocks are added. Try them:

```bash
curl.exe -i http://localhost:8000/mock/api/users      # 200
curl.exe -i http://localhost:8000/mock/api/error      # 500 (error example)
curl.exe -i http://localhost:8000/mock/api/orders     # 503 (disabled example)
curl.exe -i http://localhost:8000/mock/not/there      # 404 (no mock)
```

(`curl.exe` in PowerShell; just `curl` on macOS/Linux.) Then open **History** in the UI.

**Stop:** `Ctrl+C` in the UI terminal, then `docker compose down`.
`docker compose down -v` also deletes the database (all mocks and history).

Optional: run the UI in Docker too (nginx on http://localhost:8080): `docker compose --profile ui up -d --build`.

### Backend without Docker

With MongoDB running on `localhost:27017`:

```bash
cd backend-service
npm install
npm run dev        # http://localhost:8000
```

Settings (environment variables or `backend-service/.env`, see `.env.example`):

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8000` | Backend port |
| `MONGO_URI` | `mongodb://localhost:27017` | MongoDB address (in Docker: `mongodb://mongo:27017`) |
| `MONGO_DB` | `mock_sandbox` | Database name |
| `SEED_DEMO_DATA` | `true` | Add the demo mocks when there are no mocks |

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/mocks` | List mocks |
| POST | `/api/mocks` | Create a mock |
| GET | `/api/mocks/:id` | Get one mock |
| PUT | `/api/mocks/:id` | Update a mock (also used to enable/disable) |
| DELETE | `/api/mocks/:id` | Delete a mock |
| ANY | `/mock/<path>` | **Call a mock** |
| GET | `/api/history` | Latest 200 requests, newest first |
| GET | `/api/history/:id` | One request with all details |
| POST | `/api/history/:id/replay` | Replay it (returns the new entry) |
| DELETE | `/api/history` | Clear the history |

Example mock (body of `POST /api/mocks`):

```json
{
  "name": "Get users",
  "method": "GET",
  "path": "/api/users",
  "status_code": 200,
  "headers": [{ "name": "Content-Type", "value": "application/json" }],
  "body": "[{\"id\": 1}]",
  "delay_ms": 0,
  "enabled": true
}
```

## Project structure

```
├── docker-compose.yml        # MongoDB + backend (+ optional UI)
├── backend-service/
│   └── src/
│       ├── server.js         # start: connect to MongoDB, add demo mocks, listen
│       ├── app.js            # which URL goes to which code
│       ├── runner.js         # calls to /mock/...: find mock, delay, respond, save history
│       ├── routes/mocks.js   # /api/mocks (with input checks)
│       ├── routes/history.js # /api/history (+ replay)
│       ├── models/           # mock.js, requestLog.js (MongoDB documents)
│       ├── seed.js           # demo mocks
│       └── config.js         # settings
└── frontend-service/
    └── src/
        ├── api.ts            # data types + backend calls
        ├── main.tsx          # app entry, pages
        ├── components/       # layout, badges, header editor, buttons, dialogs
        └── features/
            ├── mocks/        # Mock APIs page + create/edit form
            └── history/      # History page + request details (replay)
```
