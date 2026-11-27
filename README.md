# Collaborative AI

> A multi-model AI council that explores a question from several perspectives, reviews the responses, and synthesizes one considered answer.

Collaborative AI is a full-stack FastAPI and React application built by [Mahesh Challa](https://github.com/MaheshChalla2701). It combines independent model responses, anonymous peer ranking, and a chairman model into one streaming conversation experience.

## What the app includes

- **Three-stage council pipeline** — individual answers, anonymous peer review, and final synthesis.
- **Multiple providers** — configure Groq, Google Gemini, Cerebras, and OpenRouter from the settings panel. The backend also contains a Hugging Face provider adapter.
- **Firebase authentication** — Google sign-in, email/password sign-in, account creation, and password reset.
- **Cloud conversations and settings** — Firestore-backed conversation history, per-user provider keys, model selection, and persistent memory.
- **Streaming responses** — Stage 1, Stage 2, and Stage 3 appear as the council works.
- **Minimal responsive UI** — a quiet workspace layout with mobile navigation, accessible controls, subtle transitions, and reduced-motion support.
- **Light, dark, and system themes** — the preference is saved locally and shared across the sign-in, workspace, settings, and figure library screens.

## How a question moves through the council

```text
User question
    ↓
Stage 1: parallel responses from the selected council models
    ↓
Stage 2: anonymized peer rankings and aggregate leaderboard
    ↓
Stage 3: master model synthesizes the final answer
    ↓
Streaming frontend: tabs, rankings, loading states, and final response
```

## Project structure

```text
collaborative-ai/
├── backend/
│   ├── main.py                 FastAPI routes and SSE streaming
│   ├── council.py              Three-stage deliberation logic
│   ├── providers.py            Provider adapters
│   ├── firestore_storage.py    Conversation persistence
│   ├── firestore_memory.py     Persistent memory extraction
│   └── user_settings.py        Per-user settings and API keys
├── frontend/
│   ├── src/
│   │   ├── App.jsx             Auth routing and workspace state
│   │   ├── api.js              Authenticated backend client
│   │   ├── councilConfig.js     Providers and available council models
│   │   ├── theme.js             Light/dark/system theme state
│   │   └── components/
│   │       ├── AuthPage.jsx     Sign-in, sign-up, and reset flows
│   │       ├── ChatInterface.jsx Workspace and streaming chat
│   │       ├── SettingsModal.jsx Provider and model configuration
│   │       ├── FigureGallery.jsx All 33 interactive Hairline figures
│   │       ├── Sidebar.jsx       Conversations, settings, and appearance
│   │       └── Stage1–Stage3.jsx Council result panels
│   ├── tests/                   Theme and component render tests
│   └── package.json
├── start.sh
└── pyproject.toml
```

## Requirements

- Python 3.10+
- Node.js 18+
- [uv](https://docs.astral.sh/uv/)
- A Firebase project with Authentication and Firestore enabled
- API keys for the providers you want to use

## Setup

Clone the repository and install both sets of dependencies:

```bash
git clone https://github.com/MaheshChalla2701/collaborative-ai.git
cd collaborative-ai
uv sync
cd frontend
npm install
cd ..
```

Create `frontend/.env.local` from [`frontend/.env.example`](frontend/.env.example):

```env
VITE_FIREBASE_API_KEY="..."
VITE_FIREBASE_AUTH_DOMAIN="..."
VITE_FIREBASE_PROJECT_ID="..."
VITE_FIREBASE_STORAGE_BUCKET="..."
VITE_FIREBASE_MESSAGING_SENDER_ID="..."
VITE_FIREBASE_APP_ID="..."
VITE_API_URL="http://localhost:8001"
```

Create a root `.env` for Firebase Admin:

```env
FIREBASE_PROJECT_ID="..."
FIREBASE_PRIVATE_KEY="..."
FIREBASE_CLIENT_EMAIL="..."

# Shared provider defaults for authenticated users.
# Optional: restrict them to Firebase emails or UIDs, comma-separated.
# Omit DEFAULT_API_KEY_USERS (or set it to "*") to allow every authenticated user.
DEFAULT_API_KEY_USERS="*"
DEFAULT_GROQ_KEY="..."
DEFAULT_GEMINI_KEY="..."
DEFAULT_CEREBRAS_KEY="..."
DEFAULT_OPENROUTER_KEY="..."
```

In **Council settings**, users can choose **Workspace default** or **My API key** for each configured provider. Workspace defaults use backend `DEFAULT_*_KEY` variables and are available to all authenticated users unless `DEFAULT_API_KEY_USERS` contains a restricted email/UID list. During local development, existing `VITE_DEFAULT_*_KEY` values in `frontend/.env.local` are read by the backend only. The browser receives provider availability plus a non-secret workspace marker; real workspace keys stay on the backend.

## Run locally

The combined script starts both services:

```bash
./start.sh
```

Or run them separately:

```bash
# Terminal 1
uv run python -m backend.main

# Terminal 2
cd frontend
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The backend listens on port `8001` by default.

After signing in:

1. Open **Council settings**.
2. Add provider keys.
3. Select the models for the council.
4. Choose a master model.
5. Start a new conversation and ask a question.

The **Figure library** is available from the sidebar, and from **Explore all 33 interactive figures** on the sign-in screen.

## Frontend checks

```bash
cd frontend
npm run test       # Theme and component render tests
npm run build      # Production Vite build
npm run lint       # ESLint
```

The test suite covers theme persistence, system-theme changes, accessible auth controls, chat stages, settings fields, sidebar actions, and all 33 figure cards.

## Tech stack

| Area | Technology |
| --- | --- |
| Frontend | React 19, Vite, CSS custom properties |
| Authentication | Firebase Auth |
| Storage | Firebase Firestore |
| Backend | FastAPI, Python, Pydantic, async HTTPX |
| Model providers | Groq, Gemini, Cerebras, OpenRouter, Hugging Face adapter |
| Interactive figures | `@lucasmarkes/hairline` |
| Package management | npm and uv |

## Author

**Mahesh Challa** — [GitHub](https://github.com/MaheshChalla2701)

## License

This project is open source. See the repository for license details.
