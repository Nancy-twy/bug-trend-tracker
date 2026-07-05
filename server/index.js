// Backend for the "Run with live data" button.
//
// Design goals
//   1. No vendor lock-in. Works with zero LLM configured, the stats are
//      computed in plain code. An LLM is an optional add-on for writing
//      the "Signals" section, and any of these work: Anthropic, OpenAI,
//      or any OpenAI-compatible endpoint (Ollama, LM Studio, Azure...).
//   2. No OAuth pain. Tracker data comes from Linear's GraphQL API with
//      a personal API key (Linear → Settings → Security & access → API).
//      One key pasted into .env and it runs.
//   3. No key in the browser, ever. This server holds all secrets and
//      returns only the finished message text.
//
// Setup
//   cp .env.example .env      then fill in LINEAR_API_KEY at minimum
//   npm run server             backend on http://localhost:8787
//   npm run dev                 frontend in a second terminal

import express from "express";
import "dotenv/config";

const app = express();
app.use(express.json());

const PROJECT_A = process.env.PROJECT_A || "Web App";
const PROJECT_B = process.env.PROJECT_B || "API Platform";
const LLM_PROVIDER = (process.env.LLM_PROVIDER || "none").toLowerCase();

// ---------- 1. fetch from Linear (plain API key, no OAuth) ----------

async function linearQuery(query, variables) {
  const res = await fetch("https://api.linear.app/graphql", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: process.env.LINEAR_API_KEY,
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`Linear API ${res.status}: ${await res.text()}`);
  const json = await res.json();
  if (json.errors) throw new Error(`Linear API: ${JSON.stringify(json.errors)}`);
  return json.data;
}

async function fetchProject(projectName, sinceISO) {
  const q = `
    query($name: String!, $since: DateTimeOrDuration!) {
      newIssues: issues(
        filter: { project: { name: { eq: $name } }, createdAt: { gt: $since } }
        first: 100
      ) { nodes { identifier title priority createdAt } }
      closedIssues: issues(
        filter: { project: { name: { eq: $name } }, completedAt: { gt: $since } }
        first: 100
      ) { nodes { identifier } }
      openIssues: issues(
        filter: { project: { name: { eq: $name } }, state: { type: { nin: ["completed", "canceled"] } } }
        first: 250
      ) { nodes { identifier title priority updatedAt } }
    }`;
  const d = await linearQuery(q, { name: projectName, since: sinceISO });
  return {
    name: projectName,
    newIssues: d.newIssues.nodes,
    closedCount: d.closedIssues.nodes.length,
    openIssues: d.openIssues.nodes,
  };
}

// ---------- 2. compute stats in plain code, no LLM needed ----------

function computeStats(a, b) {
  const staleCutoff = Date.now() - 14 * 24 * 3600 * 1000;
  const stale = [...a.openIssues, ...b.openIssues].filter(
    (i) => new Date(i.updatedAt).getTime() < staleCutoff && (i.priority === 1 || i.priority === 2) // Urgent=1, High=2
  );
  return {
    a: { n: a.newIssues.length, c: a.closedCount, o: a.openIssues.length },
    b: { n: b.newIssues.length, c: b.closedCount, o: b.openIssues.length },
    stale,
    newTitles: [...a.newIssues, ...b.newIssues].map((i) => `${i.identifier} ${i.title}`),
  };
}

function fallbackSignals(stats) {
  // Rule-based signals when no LLM is configured. Plain but accurate.
  const s = [];
  const netA = stats.a.n - stats.a.c;
  const netB = stats.b.n - stats.b.c;
  s.push(`${PROJECT_A} net ${netA >= 0 ? "+" : ""}${netA}, ${PROJECT_B} net ${netB >= 0 ? "+" : ""}${netB} this week`);
  if (stats.stale.length > 0) {
    s.push(`${stats.stale.length} High or Urgent issues stale 14+ days (${stats.stale.slice(0, 3).map((i) => i.identifier).join(", ")})`);
  }
  return s.slice(0, 3);
}

// ---------- 3. optional LLM step for the Signals prose ----------

async function llmSignals(stats) {
  const prompt = `You are summarizing a weekly engineering issue report. Here are this week's new issues\n\n${stats.newTitles.join("\n")}\n\nAnd these High or Urgent issues have had no update for 14+ days\n\n${stats.stale.map((i) => `${i.identifier} ${i.title}`).join("\n") || "none"}\n\nWrite up to 3 short signal bullets (no bullet characters, one per line). Look for multiple issues sharing a root cause, stale critical work, and notable patterns. No colons and no em dashes. Plain factual tone.`;

  if (LLM_PROVIDER === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env.LLM_MODEL || "claude-sonnet-4-6",
        max_tokens: 300,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic API ${res.status}`);
    const data = await res.json();
    return (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n").trim().split("\n").filter(Boolean).slice(0, 3);
  }

  if (LLM_PROVIDER === "openai") {
    // Works with api.openai.com and any OpenAI-compatible endpoint
    // (Ollama: OPENAI_BASE_URL=http://localhost:11434/v1, LLM_MODEL=llama3.1)
    const base = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY || "not-needed-for-local"}`,
      },
      body: JSON.stringify({
        model: process.env.LLM_MODEL || "gpt-4o-mini",
        max_tokens: 300,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) throw new Error(`LLM API ${res.status}`);
    const data = await res.json();
    return (data.choices?.[0]?.message?.content || "").trim().split("\n").filter(Boolean).slice(0, 3);
  }

  return null; // provider "none"
}

// ---------- assemble the message ----------

function buildMessage(stats, signals) {
  const end = new Date();
  const start = new Date(end.getTime() - 7 * 24 * 3600 * 1000);
  const fmt = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const lines = [
    `**Weekly issue trend, ${fmt(start)} to ${fmt(end)}**`,
    "",
    `**${PROJECT_A}** ${stats.a.n} new · ${stats.a.c} closed · ${stats.a.o} open`,
    `**${PROJECT_B}** ${stats.b.n} new · ${stats.b.c} closed · ${stats.b.o} open`,
    "",
    "**Signals**",
    ...signals.map((s) => `- ${s.replace(/^[-•]\s*/, "")}`),
    "",
    "Full breakdown → Weekly Issue Trend Archive",
  ];
  return lines.join("\n");
}

app.post("/api/weekly-summary", async (req, res) => {
  if (!process.env.LINEAR_API_KEY) {
    return res.status(500).json({ error: "LINEAR_API_KEY is not set. Copy .env.example to .env, create a personal API key in Linear Settings, and paste it in." });
  }
  try {
    const sinceISO = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
    const [a, b] = await Promise.all([fetchProject(PROJECT_A, sinceISO), fetchProject(PROJECT_B, sinceISO)]);
    const stats = computeStats(a, b);

    let signals = null;
    if (LLM_PROVIDER !== "none") {
      try {
        signals = await llmSignals(stats);
      } catch (e) {
        console.warn("LLM step failed, falling back to rule-based signals:", e.message);
      }
    }
    if (!signals || signals.length === 0) signals = fallbackSignals(stats);

    res.json({ text: buildMessage(stats, signals) });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

const PORT = process.env.PORT || 8787;
app.listen(PORT, () => console.log(`Backend listening on http://localhost:${PORT} (LLM provider: ${LLM_PROVIDER})`));
