import { useState, useRef, useEffect } from "react";
import { CONFIG, MOCK_NEW_A, MOCK_NEW_B, BASELINE, HISTORY, NEW_ROW, SLACK_MSG, CHECKS } from "./config.js";

// ---------- design tokens ----------
const C = {
  ink: "#16241F",
  sub: "#5B6B64",
  faint: "#8CA097",
  line: "#DFE7E3",
  bg: "#F6F8F7",
  card: "#FFFFFF",
  green: "#1B9E63",
  greenSoft: "#E4F4EC",
  amber: "#B07A14",
  amberSoft: "#FBF1DC",
  red: "#B3402E",
  redSoft: "#F9E9E6",
  blue: "#2E6FA3",
  blueSoft: "#E8F1F8",
};
const mono = "'SF Mono', ui-monospace, 'Cascadia Code', Menlo, monospace";
const sans = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

const STAGES = [
  { key: "trigger", name: "Trigger", desc: "Monday 9.00 am cron fires" },
  { key: "tracker", name: "Pull tracker", desc: "New issues + open backlog, 2 projects" },
  { key: "baseline", name: "Read baseline", desc: `Last row of ${CONFIG.archiveName}` },
  { key: "analyze", name: "Analyze", desc: "5 fixed checks, cut to 3 signals" },
  { key: "draft", name: "Slack draft", desc: `Template locked, ${CONFIG.slackChannel}` },
  { key: "gate", name: "Human approval", desc: "A person reviews before anything ships" },
  { key: "ship", name: "Send + archive", desc: "Post to Slack, append archive row" },
];

// ---------- small components ----------
function Pill({ children, tone = "gray" }) {
  const m = {
    gray: [C.bg, C.sub], green: [C.greenSoft, C.green], amber: [C.amberSoft, C.amber],
    red: [C.redSoft, C.red], blue: [C.blueSoft, C.blue],
  }[tone];
  return (
    <span style={{ background: m[0], color: m[1], fontFamily: mono, fontSize: 11, padding: "2px 8px", borderRadius: 99, whiteSpace: "nowrap" }}>
      {children}
    </span>
  );
}

function StageDot({ state }) {
  const base = { width: 26, height: 26, borderRadius: 99, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, flexShrink: 0, transition: "all .3s" };
  if (state === "done") return <div style={{ ...base, background: C.green, color: "#fff" }}>✓</div>;
  if (state === "run") return <div style={{ ...base, background: C.ink, color: "#fff" }}><span className="pulse">●</span></div>;
  if (state === "gate") return <div style={{ ...base, background: C.amber, color: "#fff" }}>⏸</div>;
  return <div style={{ ...base, background: "#fff", border: `1.5px solid ${C.line}`, color: C.faint }}>·</div>;
}

function IssueRow({ it }) {
  return (
    <div style={{ display: "flex", gap: 10, alignItems: "baseline", padding: "6px 0", borderBottom: `1px solid ${C.bg}` }}>
      <span style={{ fontFamily: mono, fontSize: 12, color: C.blue, flexShrink: 0 }}>{it.id}</span>
      <span style={{ fontSize: 13, color: C.ink, flex: 1 }}>{it.title}</span>
      <Pill tone={it.pri === "High" || it.pri === "Urgent" ? "red" : "gray"}>{it.pri}</Pill>
    </div>
  );
}

function SlackPreview({ onApprove, approved, live, liveText }) {
  const bold = (t) => <strong style={{ fontWeight: 700 }}>{t}</strong>;
  return (
    <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, overflow: "hidden" }}>
      <div style={{ background: "#3F0E40", color: "#fff", padding: "8px 14px", fontSize: 12, fontFamily: sans, display: "flex", justifyContent: "space-between" }}>
        <span>{CONFIG.slackChannel}</span><span style={{ opacity: .7 }}>Slack preview</span>
      </div>
      <div style={{ padding: "14px 16px", display: "flex", gap: 10 }}>
        <div style={{ width: 36, height: 36, borderRadius: 8, background: C.green, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, flexShrink: 0 }}>C</div>
        <div style={{ fontSize: 13.5, lineHeight: 1.65, color: "#1D1C1D", fontFamily: sans }}>
          <div style={{ marginBottom: 6 }}><strong>Claude</strong> <span style={{ color: "#616061", fontSize: 12 }}>APP · 9:02 AM</span></div>
          {live ? (
            <pre style={{ whiteSpace: "pre-wrap", fontFamily: sans, margin: 0 }}>{liveText}</pre>
          ) : (
            <>
              <div>{bold(`Weekly issue trend, ${SLACK_MSG.range}`)}</div>
              <div style={{ height: 8 }} />
              <div>{bold(CONFIG.projectA)} {SLACK_MSG.a.n} new · {SLACK_MSG.a.c} closed · {SLACK_MSG.a.o} open</div>
              <div>{bold(CONFIG.projectB)} {SLACK_MSG.b.n} new · {SLACK_MSG.b.c} closed · {SLACK_MSG.b.o} open</div>
              <div style={{ height: 8 }} />
              <div>{bold("Signals")}</div>
              {SLACK_MSG.signals.map((s, i) => <div key={i}>• {s}</div>)}
              <div style={{ height: 8 }} />
              <div>Full breakdown → <span style={{ color: "#1264A3" }}>{CONFIG.archiveName}</span></div>
            </>
          )}
        </div>
      </div>
      <div style={{ borderTop: `1px solid ${C.line}`, padding: "10px 16px", display: "flex", gap: 10, alignItems: "center", background: approved ? C.greenSoft : C.amberSoft }}>
        {approved ? (
          <span style={{ fontSize: 13, color: C.green, fontWeight: 600 }}>✓ Approved · sent to {CONFIG.slackChannel}</span>
        ) : (
          <>
            <span style={{ fontSize: 12.5, color: C.amber, fontWeight: 600 }}>Human checkpoint · nothing ships without approval</span>
            <div style={{ flex: 1 }} />
            <button onClick={onApprove} style={{ background: C.ink, color: "#fff", border: "none", borderRadius: 8, padding: "7px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
              Approve and send
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// ---------- main ----------
export default function BugTrendTracker() {
  const [mode, setMode] = useState("sim"); // sim | live
  const [step, setStep] = useState(-1);    // index into STAGES
  const [approved, setApproved] = useState(false);
  const [running, setRunning] = useState(false);
  const [liveText, setLiveText] = useState("");
  const [liveErr, setLiveErr] = useState("");
  const [log, setLog] = useState([]);
  const timers = useRef([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const reset = () => {
    timers.current.forEach(clearTimeout); timers.current = [];
    setStep(-1); setApproved(false); setRunning(false); setLiveText(""); setLiveErr(""); setLog([]);
  };

  const pushLog = (t) => setLog((l) => [...l, `${new Date().toLocaleTimeString([], { hour12: false })}  ${t}`]);

  const runSim = () => {
    reset(); setRunning(true); setMode("sim");
    const seq = [
      [200, 0, "cron fired · run type = official weekly"],
      [1100, 1, `tracker · ${MOCK_NEW_A.length} new in ${CONFIG.projectA}, ${MOCK_NEW_B.length} new in ${CONFIG.projectB}`],
      [2100, 2, `archive · baseline ${BASELINE.week} loaded`],
      [3100, 3, "analyze · 5 checks complete, 3 signals kept"],
      [4300, 4, "draft ready · template locked, awaiting approval"],
      [4400, 5, "pipeline paused at human gate"],
    ];
    seq.forEach(([ms, s, msg]) => timers.current.push(setTimeout(() => { setStep(s); pushLog(msg); }, ms)));
    timers.current.push(setTimeout(() => setRunning(false), 4500));
  };

  const runLive = async () => {
    reset(); setRunning(true); setMode("live");
    setStep(0); pushLog("manual trigger · live mode");
    try {
      setStep(1); pushLog("calling backend proxy /api/weekly-summary…");
      // This calls YOUR OWN backend, never an external API directly.
      // The backend holds all keys and the tracker connection.
      // See server/index.js and the README for setup.
      const response = await fetch("/api/weekly-summary", { method: "POST" });
      if (!response.ok) throw new Error(`proxy returned ${response.status}`);
      const data = await response.json();
      setStep(3); pushLog("analysis returned, assembling draft");
      const text = (data.text || "").trim();
      if (!text) throw new Error("empty response");
      setLiveText(text);
      setStep(5); pushLog("draft ready · awaiting approval");
    } catch (e) {
      setLiveErr("Live call did not complete. Check that the backend in /server is running and .env has a valid LINEAR_API_KEY with your project names. The simulated run shows the identical pipeline.");
      pushLog("live run failed · fallback to simulated view");
      setStep(5); setLiveText("");
    }
    setRunning(false);
  };

  const approve = () => {
    setApproved(true); setStep(6);
    pushLog(`approved · posted to ${CONFIG.slackChannel}`);
    pushLog(`archive · new row ${NEW_ROW.week} appended, becomes next baseline`);
  };

  const showTracker = step >= 1;
  const showBaseline = step >= 2;
  const showChecks = step >= 3;
  const showDraft = step >= 4 || (mode === "live" && step >= 5);
  const shipped = step >= 6;

  const stageState = (i) => {
    if (i < step) return "done";
    if (i === step) return i === 5 && !approved ? "gate" : shipped && i === 6 ? "done" : "run";
    return "idle";
  };

  return (
    <div style={{ fontFamily: sans, background: C.bg, minHeight: "100vh", color: C.ink }}>
      <style>{`
        .pulse { animation: pu 1s infinite; } @keyframes pu { 50% { opacity:.3 } }
        .fade { animation: fa .45s ease; } @keyframes fa { from { opacity:0; transform:translateY(6px)} }
        @media (prefers-reduced-motion: reduce) { .pulse,.fade { animation:none } }
        button:focus-visible { outline: 2px solid ${C.blue}; outline-offset: 2px; }
      `}</style>

      {/* header */}
      <div style={{ maxWidth: 1060, margin: "0 auto", padding: "28px 24px 12px" }}>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 260 }}>
            <div style={{ fontFamily: mono, fontSize: 11, letterSpacing: 1.5, color: C.green, textTransform: "uppercase", marginBottom: 6 }}>
              Issue trend pipeline
            </div>
            <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700, letterSpacing: -0.4 }}>
              Weekly issue trend, on autopilot
            </h1>
            <p style={{ margin: "6px 0 0", fontSize: 14, color: C.sub, maxWidth: 560 }}>
              Every Monday 9 am. Your tracker in, five fixed checks, one Slack message out. One human gate, zero manual assembly.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={runSim} disabled={running}
              style={{ background: C.ink, color: "#fff", border: "none", borderRadius: 9, padding: "10px 18px", fontSize: 13.5, fontWeight: 600, cursor: running ? "wait" : "pointer" }}>
              ▶ Run simulated week
            </button>
            <button onClick={runLive} disabled={running}
              style={{ background: "#fff", color: C.ink, border: `1.5px solid ${C.line}`, borderRadius: 9, padding: "10px 18px", fontSize: 13.5, fontWeight: 600, cursor: running ? "wait" : "pointer" }}>
              ⚡ Run with live data
            </button>
          </div>
        </div>
      </div>

      {/* body */}
      <div style={{ maxWidth: 1060, margin: "0 auto", padding: "12px 24px 48px", display: "grid", gridTemplateColumns: "300px 1fr", gap: 20 }}>
        {/* pipeline rail */}
        <div>
          <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 12, padding: 18 }}>
            <div style={{ fontFamily: mono, fontSize: 11, color: C.faint, letterSpacing: 1, marginBottom: 14 }}>PIPELINE</div>
            {STAGES.map((s, i) => (
              <div key={s.key} style={{ display: "flex", gap: 12 }}>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <StageDot state={stageState(i)} />
                  {i < STAGES.length - 1 && <div style={{ width: 2, flex: 1, minHeight: 22, background: i < step ? C.green : C.line, transition: "background .3s" }} />}
                </div>
                <div style={{ paddingBottom: 16 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: i <= step ? C.ink : C.faint }}>{s.name}</div>
                  <div style={{ fontSize: 12, color: C.faint }}>{s.desc}</div>
                </div>
              </div>
            ))}
          </div>

          {/* log */}
          <div style={{ background: "#101915", borderRadius: 12, padding: 14, marginTop: 14, minHeight: 120 }}>
            <div style={{ fontFamily: mono, fontSize: 10.5, color: "#5F7A6C", letterSpacing: 1, marginBottom: 8 }}>RUN LOG</div>
            {log.length === 0 && <div style={{ fontFamily: mono, fontSize: 11.5, color: "#4A5F54" }}>idle · press run</div>}
            {log.map((l, i) => (
              <div key={i} className="fade" style={{ fontFamily: mono, fontSize: 11.5, color: "#9FCDB4", lineHeight: 1.8 }}>{l}</div>
            ))}
          </div>
        </div>

        {/* output column */}
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {step < 0 && (
            <div style={{ border: `1.5px dashed ${C.line}`, borderRadius: 12, padding: 40, textAlign: "center", color: C.faint, fontSize: 14 }}>
              Press <strong style={{ color: C.ink }}>Run simulated week</strong> to watch a full Monday cycle, about 5 seconds.
              <br />The live button pulls real tracker data through your own backend for the same output.
            </div>
          )}

          {liveErr && (
            <div className="fade" style={{ background: C.amberSoft, border: `1px solid ${C.amber}33`, color: C.amber, borderRadius: 10, padding: "10px 14px", fontSize: 13 }}>
              {liveErr}
            </div>
          )}

          {showTracker && (
            <div className="fade" style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 12, padding: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
                <div style={{ fontSize: 14, fontWeight: 700 }}>Tracker pull · new this week</div>
                <div style={{ display: "flex", gap: 6 }}>
                  {mode === "sim" && <Pill tone="amber">sample data</Pill>}
                  <Pill tone="blue">{MOCK_NEW_A.length + MOCK_NEW_B.length} new · 61 open scanned</Pill>
                </div>
              </div>
              {[...MOCK_NEW_A.slice(0, 3), ...MOCK_NEW_B.slice(0, 1)].map((it) => <IssueRow key={it.id} it={it} />)}
              <div style={{ fontSize: 12, color: C.faint, paddingTop: 8 }}>+3 more · full list goes to the archive only</div>
            </div>
          )}

          {showBaseline && (
            <div className="fade" style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 12, padding: 18 }}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>Baseline loaded · archive row {BASELINE.week}</div>
              <div style={{ display: "flex", gap: 18, flexWrap: "wrap", fontFamily: mono, fontSize: 12.5, color: C.sub }}>
                <span>new A {BASELINE.newA}</span><span>new B {BASELINE.newB}</span>
                <span>open A {BASELINE.openA}</span><span>open B {BASELINE.openB}</span>
                <span style={{ color: C.amber }}>rising · {BASELINE.rising}</span>
              </div>
            </div>
          )}

          {showChecks && (
            <div className="fade" style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 12, padding: 18 }}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>Five checks, same order every week</div>
              {CHECKS.map((c, i) => (
                <div key={i} style={{ display: "flex", gap: 12, padding: "7px 0", borderBottom: i < CHECKS.length - 1 ? `1px solid ${C.bg}` : "none" }}>
                  <span style={{ fontFamily: mono, fontSize: 11.5, color: C.green, width: 104, flexShrink: 0, paddingTop: 2 }}>{c.name}</span>
                  <span style={{ fontSize: 13, color: C.ink, lineHeight: 1.55 }}>{c.out}</span>
                </div>
              ))}
            </div>
          )}

          {showDraft && (
            <div className="fade">
              <SlackPreview onApprove={approve} approved={approved} live={mode === "live" && !!liveText} liveText={liveText} />
            </div>
          )}

          {shipped && (
            <div className="fade" style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 12, padding: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10 }}>
                <div style={{ fontSize: 14, fontWeight: 700 }}>{CONFIG.archiveName}</div>
                <Pill tone="green">row appended</Pill>
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                <thead>
                  <tr style={{ color: C.faint, textAlign: "left" }}>
                    {["Week", `New ${CONFIG.projectA}`, `New ${CONFIG.projectB}`, `Open ${CONFIG.projectA}`, `Open ${CONFIG.projectB}`, "Issue types"].map((h) => (
                      <th key={h} style={{ fontWeight: 500, padding: "6px 8px", borderBottom: `1px solid ${C.line}` }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {HISTORY.map((r) => (
                    <tr key={r.week} style={{ color: C.sub }}>
                      <td style={{ padding: "6px 8px", fontFamily: mono }}>{r.week}</td>
                      <td style={{ padding: "6px 8px" }}>{r.newA}</td><td style={{ padding: "6px 8px" }}>{r.newB}</td>
                      <td style={{ padding: "6px 8px" }}>{r.openA}</td><td style={{ padding: "6px 8px" }}>{r.openB}</td>
                      <td style={{ padding: "6px 8px" }}>{r.types}</td>
                    </tr>
                  ))}
                  <tr style={{ background: C.greenSoft, fontWeight: 600, color: C.ink }}>
                    <td style={{ padding: "6px 8px", fontFamily: mono }}>{NEW_ROW.week}</td>
                    <td style={{ padding: "6px 8px" }}>{NEW_ROW.newA}</td><td style={{ padding: "6px 8px" }}>{NEW_ROW.newB}</td>
                    <td style={{ padding: "6px 8px" }}>{NEW_ROW.openA}</td><td style={{ padding: "6px 8px" }}>{NEW_ROW.openB}</td>
                    <td style={{ padding: "6px 8px" }}>{NEW_ROW.types}</td>
                  </tr>
                </tbody>
              </table>
              <div style={{ marginTop: 14, padding: "12px 14px", background: C.bg, borderRadius: 9, fontSize: 13, color: C.sub, lineHeight: 1.6 }}>
                <strong style={{ color: C.ink }}>Make it real.</strong> Wire a Monday cron (GitHub Actions works) to your tracker read, the Claude API, a Slack post, and an archive write. The analysis logic and template are already defined in this repo. Weekly run cost is one API call.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
