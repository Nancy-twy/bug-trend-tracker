# bug-trend-tracker

A weekly issue trend tool for engineering teams

**tracker → 5 fixed checks → Slack-ready message, with one human approval step**

Run it and it pulls real data from your issue tracker, computes real
new/closed/open counts and stale-issue flags, and hands you a
ready-to-post Slack message, all through a one-click interface. The
simulated mode lets you preview the exact flow and format with sample
data before connecting anything.

**What's real and what isn't.** With a Linear API key configured, the
live run pulls your actual issues and computes actual numbers, nothing
is faked. What's still manual is the trigger itself, you open this and
click the button, it doesn't wake itself up on Monday morning. See
"Turning this into a scheduled job" below for that last step.

## Quick start (simulated, zero setup)

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173) and click
**Run simulated week**. A full Monday cycle plays out in about 5
seconds with sample data, pausing at the human approval gate.

## Make it yours (2 minutes)

Everything you would want to change lives in **`src/config.js`**

- `projectA` / `projectB`, the display names of your two tracker projects
- `slackChannel`, where the weekly message would go
- `archiveName`, what your trend table is called
- All the sample issues, baseline numbers, signals, and history rows

Edit that one file, restart the dev server, and the whole tool speaks
your team's language. You never need to touch `App.jsx`.

## Live data setup (optional)

The **Run with live data** button calls a small backend in
`server/index.js` instead of calling anything from the browser. This
is deliberate, an API key in frontend code is readable by anyone who
opens dev tools. The backend holds all keys and returns only the
finished text.

No vendor lock-in by design

- **Tracker.** Data comes from Linear's GraphQL API with a personal
  API key (Linear → Settings → Security & access → API → New key).
  One key in `.env`, no OAuth flow.
- **Stats are computed in plain code.** Counts, net change, and stale
  detection need no AI service at all. With `LLM_PROVIDER=none` (the
  default) the live button works end to end with just the Linear key.
- **LLM is an optional plug-in** for writing the Signals prose. Set
  `LLM_PROVIDER=anthropic` or `openai`. The openai option accepts any
  OpenAI-compatible endpoint via `OPENAI_BASE_URL`, which covers
  Ollama, LM Studio, Azure OpenAI, and most self-hosted setups. If the
  LLM call fails, the server falls back to rule-based signals rather
  than erroring.

```bash
cp .env.example .env
# fill in LINEAR_API_KEY, PROJECT_A, PROJECT_B (LLM optional)
npm run server        # terminal 1, backend on http://localhost:8787
npm run dev            # terminal 2, frontend with /api proxied
```

Never commit `.env`. It's already in `.gitignore`.

## Turning this into a scheduled job

The only thing this tool doesn't do on its own is decide when to run.
Everything it computes and outputs is real, so closing that last gap
is small

- Easiest, no code: point a scheduler like [cron-job.org](https://cron-job.org)
  or GitHub Actions at `POST /api/weekly-summary` on a Monday cadence,
  and pipe the result into your Slack webhook.
- More control: fork this and add a scheduled entry point (a cron
  library, or a GitHub Actions workflow file) that calls the same
  `server/index.js` logic already in this repo and posts to Slack
  directly instead of returning text to a browser.

Nothing in `server/index.js` needs to change for either path, it
already does the real work, it's just waiting to be called by a timer
instead of a button.

## Project structure

```
index.html            Vite entry point
src/main.jsx           Mounts the React app
src/config.js           ← everything you should customize
src/App.jsx             Rendering logic, no need to touch
server/index.js        Backend proxy, holds the API key
.env.example            Copy to .env and fill in your values
```

## License

MIT. Use it, fork it, pitch with it.
