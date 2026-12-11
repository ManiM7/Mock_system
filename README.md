# Mock & Replay Sandbox

Create fake (mock) APIs, call them like real APIs, and see every request in a history where you can inspect and **replay** it. Useful for testing an app without a real backend.

| Part | Technology |
|---|---|
| **frontend-service** (UI) | React + TypeScript, Vite, Tailwind CSS, Radix UI, TanStack Query, axios |
| **backend-service** (API) | Node.js, Express 5, Zod |
| **Database** | SQLite (built into Node.js, one file, nothing to install) |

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

Requirements: **Node.js 22.5 or newer**. That's all: no Docker and no database server.
The data is kept in one SQLite file, `backend-service/data/mock-sandbox.db`, created on first start
(using the SQLite engine built into Node.js).

From the project folder:

```bash
npm run setup      # first time only: installs backend + frontend libraries
npm run dev        # backend (auto-restart) + UI (hot reload) in one terminal
```

Open http://localhost:5173. Stop both with `Ctrl+C`.

On first start, 4 demo mocks are added. Try them:

```bash
curl.exe -i http://localhost:8000/mock/api/users      # 200
curl.exe -i http://localhost:8000/mock/api/error      # 500 (error example)
curl.exe -i http://localhost:8000/mock/api/orders     # 503 (disabled example)
curl.exe -i http://localhost:8000/mock/not/there      # 404 (no mock)
```

(`curl.exe` in PowerShell; just `curl` on macOS/Linux.) Then open **History** in the UI.

### One server, one port (no dev tools running)

```bash
npm run build      # builds the UI into frontend-service/dist
npm start          # http://localhost:8000 serves the UI, the API and the mocks
```

### Other commands

| Command (from the project folder) | What it does |
|---|---|
| `npm test` | Backend API tests (in-memory database), lint, and UI type check |
| `npm run dev --prefix backend-service` | Backend only |
| `npm run dev --prefix frontend-service` | UI only |

**Reset all data:** stop the backend and delete the `backend-service/data` folder.
**Back up:** copy `backend-service/data/mock-sandbox.db` while the backend is stopped.

Settings (environment variables or `backend-service/.env`, see `backend-service/.env.example`):

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8000` | Backend port |
| `DB_FILE` | `backend-service/data/mock-sandbox.db` | SQLite database file |
| `SEED_DEMO_DATA` | `true` | Add the demo mocks when there are no mocks |
| `UI_DIST` | `frontend-service/dist` | Built UI served by the backend (when it exists) |

### Moving data from the old MongoDB/Docker version

`backend-service/scripts/import-mongo-export.js` imports `mongoexport --jsonArray` files of the
`mocks` and `request_logs` collections (ids are kept, already-imported rows are skipped). See the
comment at the top of the script.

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
├── package.json              # setup / dev / build / start / test for the whole project
├── scripts/dev.js            # starts backend + UI together (npm run dev)
├── backend-service/
│   ├── data/                 # the SQLite database (created on first start, not in git)
│   ├── test/api.test.js      # API tests (npm test)
│   ├── scripts/              # import-mongo-export.js (one-time move from MongoDB)
│   └── src/
│       ├── server.js         # start: open the database, add demo mocks, listen
│       ├── app.js            # which URL goes to which code (+ serves the built UI)
│       ├── db.js             # SQLite: open the file, create the tables
│       ├── runner.js         # calls to /mock/...: find mock, delay, respond, save history
│       ├── routes/mocks.js   # /api/mocks (with input checks)
│       ├── routes/history.js # /api/history (+ replay)
│       ├── models/           # mock.js, requestLog.js (database reads and writes)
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
