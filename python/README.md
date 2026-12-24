# Safar Saathi — Python Edition

CodeStorm, Hack Day Karachi (Task 2 of 6: Moving the city)

A standalone **Python + Flask + SQLite + Gemini** backend and CLI for Karachi commuters and transit management.

## 1. Setup

```bash
cd python
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

Optional (for Gemini Urdu / Roman Urdu assistant):

```bash
export GEMINI_API_KEY="your_gemini_api_key"
```

## 2. Run

**Option A — Interactive Terminal CLI (great for quick hackathon demos):**

```bash
python safar_saathi.py --cli
```

**Option B — Flask REST API Server:**

```bash
python safar_saathi.py
```

Server starts at `http://localhost:5000` with automatic SQLite creation (`safar_saathi.db`).

## 3. REST Endpoints

- `GET /api/areas` — List Karachi stops and Urdu names
- `GET /api/search?from=Gulshan-e-Iqbal&to=Clifton&sort=cheapest` — Compare transit, rickshaw, bike, and car options
- `GET /api/routes` · `POST /api/routes` — View or add transit routes
- `GET /api/reports` · `POST /api/reports` · `PATCH /api/reports/<id>` — Passenger delay/crowd reporting & management resolution
- `GET /api/fleet` — Track bus fleet status
- `GET /api/reports/export.csv` — Download CSV report for management
- `POST /api/ai/route` — Ask Gemini in Urdu or Roman Urdu (`{"query": "..."}`)
