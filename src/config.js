// ---------------------------------------------------------------
// bug-trend-tracker configuration
// Everything a new user should change lives in this one file.
// The rendering logic in App.jsx never needs to be touched.
// ---------------------------------------------------------------

export const CONFIG = {
  // Display names for your two tracker projects (Linear, Jira, etc.)
  projectA: "Web App",
  projectB: "API Platform",

  // Where the weekly message would be posted
  slackChannel: "#eng-weekly",

  // Name of the archive table that stores one row per week
  archiveName: "Weekly Issue Trend Archive",
};

// ---- sample data for the simulated run ------------------------
// Replace these with issues that sound like YOUR product so the
// preview feels real to your audience. IDs, titles, priorities and
// labels are free text.

export const MOCK_NEW_A = [
  { id: "WEB-214", title: "Login loop after password reset on Safari", pri: "High", label: "auth" },
  { id: "WEB-215", title: "Dashboard charts blank when timezone offset is negative", pri: "Medium", label: "ui" },
  { id: "WEB-217", title: "File upload stalls at 99% for files over 50 MB", pri: "High", label: "performance" },
  { id: "WEB-218", title: "Dark mode toggle resets on page refresh", pri: "Low", label: "ui" },
  { id: "WEB-220", title: "Search results duplicated after infinite scroll", pri: "Medium", label: "performance" },
];

export const MOCK_NEW_B = [
  { id: "API-96", title: "Webhook retries exhausted silently on repeated 5xx", pri: "High", label: "webhooks" },
  { id: "API-97", title: "Rate limiter returns 500 instead of 429 under burst", pri: "Medium", label: "infra" },
];

export const MOCK_STALE = [
  { id: "WEB-183", title: "Duplicate records created on concurrent save", pri: "High", days: 18 },
  { id: "API-71", title: "Scheduled jobs skipped during deploy window", pri: "Urgent", days: 21 },
];

export const BASELINE = { week: "W26", newA: 3, newB: 4, openA: 41, openB: 20, rising: "performance" };

export const HISTORY = [
  { week: "W24", newA: 2, newB: 3, openA: 40, openB: 19, types: "auth, ui" },
  { week: "W25", newA: 4, newB: 2, openA: 41, openB: 19, types: "performance, webhooks" },
  { week: "W26", newA: 3, newB: 4, openA: 41, openB: 20, types: "performance, infra" },
];

export const NEW_ROW = { week: "W27", newA: 5, newB: 2, openA: 42, openB: 19, types: "performance ↑2wk, auth" };

export const SLACK_MSG = {
  range: "Jun 29 to Jul 5",
  a: { n: 5, c: 4, o: 42 },
  b: { n: 2, c: 3, o: 19 },
  signals: [
    "3 new reports point to the same upload pipeline regression in v3.2, likely one root cause",
    "2 High or Urgent issues stale 18+ days with no update (WEB-183, API-71)",
    "performance category rising for a second straight week",
  ],
};

export const CHECKS = [
  { name: "Net change", out: `${"Web App"} +5 new / 4 closed (net +1). ${"API Platform"} +2 / 3 closed (net -1)` },
  { name: "Clustering", out: "WEB-215, 217, 220 share symptom \u201cslow render after v3.2\u201d \u2192 1 suspected root cause" },
  { name: "Stale issues", out: "2 High/Urgent stale 14d+ (WEB-183 18d, API-71 21d). 6 lower priority" },
  { name: "Trend vs last wk", out: "performance category 4 \u2192 5 wk over wk, second consecutive rise \u2192 flag" },
  { name: "Cut to 3", out: "Kept root-cause cluster, stale High/Urgent, performance trend. Rest to archive only" },
];
