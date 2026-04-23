import { useState, useEffect, useRef, useCallback, useMemo } from "react";

/* ───────────────────────────────────────────
   DIFF ENGINE — LCS-based line & char diff
   Pure client-side, nothing leaves the browser
   ─────────────────────────────────────────── */

function computeLCS(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);

  const result = [];
  let i = m, j = n;
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) { result.unshift({ aIdx: i - 1, bIdx: j - 1 }); i--; j--; }
    else if (dp[i - 1][j] >= dp[i][j - 1]) i--;
    else j--;
  }
  return result;
}

function computeLineDiff(linesA, linesB) {
  const lcs = computeLCS(linesA, linesB);
  const result = [];
  let ai = 0, bi = 0, li = 0;

  while (li < lcs.length) {
    const { aIdx, bIdx } = lcs[li];
    while (ai < aIdx && bi < bIdx) {
      result.push({ type: "changed", left: linesA[ai], right: linesB[bi], leftNum: ai + 1, rightNum: bi + 1 });
      ai++; bi++;
    }
    while (ai < aIdx) { result.push({ type: "removed", left: linesA[ai], right: null, leftNum: ai + 1, rightNum: null }); ai++; }
    while (bi < bIdx) { result.push({ type: "added", left: null, right: linesB[bi], leftNum: null, rightNum: bi + 1 }); bi++; }
    result.push({ type: "equal", left: linesA[aIdx], right: linesB[bIdx], leftNum: aIdx + 1, rightNum: bIdx + 1 });
    ai = aIdx + 1; bi = bIdx + 1; li++;
  }
  while (ai < linesA.length && bi < linesB.length) {
    result.push({ type: "changed", left: linesA[ai], right: linesB[bi], leftNum: ai + 1, rightNum: bi + 1 });
    ai++; bi++;
  }
  while (ai < linesA.length) { result.push({ type: "removed", left: linesA[ai], right: null, leftNum: ai + 1, rightNum: null }); ai++; }
  while (bi < linesB.length) { result.push({ type: "added", left: null, right: linesB[bi], leftNum: null, rightNum: bi + 1 }); bi++; }
  return result;
}

function computeCharDiff(a, b) {
  if (!a || !b) return { left: a ? [{ text: a, type: "removed" }] : [], right: b ? [{ text: b, type: "added" }] : [] };
  const charsA = [...a], charsB = [...b];
  const lcs = computeLCS(charsA, charsB);
  const left = [], right = [];
  let ai = 0, bi = 0, li = 0;

  while (li < lcs.length) {
    const { aIdx, bIdx } = lcs[li];
    if (ai < aIdx) left.push({ text: charsA.slice(ai, aIdx).join(""), type: "removed" });
    if (bi < bIdx) right.push({ text: charsB.slice(bi, bIdx).join(""), type: "added" });
    const matchText = charsA[aIdx];
    left.push({ text: matchText, type: "equal" });
    right.push({ text: matchText, type: "equal" });
    ai = aIdx + 1; bi = bIdx + 1; li++;
  }
  if (ai < charsA.length) left.push({ text: charsA.slice(ai).join(""), type: "removed" });
  if (bi < charsB.length) right.push({ text: charsB.slice(bi).join(""), type: "added" });
  return { left, right };
}

/* ───────────────────────────────────────────
   SUB-COMPONENTS
   ─────────────────────────────────────────── */

const SAMPLE_LEFT = `function greet(name) {
  console.log("Hello, " + name);
  return true;
}

const users = ["Alice", "Bob"];
users.forEach(greet);`;

const SAMPLE_RIGHT = `function greet(name, greeting = "Hello") {
  console.log(greeting + ", " + name + "!");
  return { success: true, name };
}

const users = ["Alice", "Bob", "Charlie"];
users.forEach(u => greet(u));
console.log("Done!");`;

function CharHighlight({ segments, type }) {
  return (
    <span>
      {segments.map((seg, i) => (
        <span key={i} style={seg.type !== "equal" ? {
          background: type === "removed" || seg.type === "removed" ? "rgba(255,90,90,0.35)" : "rgba(80,220,120,0.35)",
          borderRadius: "2px",
          padding: "0 1px",
        } : undefined}>{seg.text}</span>
      ))}
    </span>
  );
}

function DiffLine({ row, showCharDiff }) {
  const charDiff = useMemo(() => {
    if (row.type === "changed" && showCharDiff) return computeCharDiff(row.left, row.right);
    return null;
  }, [row, showCharDiff]);

  const bgColors = {
    removed: "rgba(255,75,75,0.08)",
    added: "rgba(60,210,120,0.08)",
    changed: "rgba(255,190,50,0.06)",
    equal: "transparent",
  };
  const gutterColors = {
    removed: "rgba(255,75,75,0.18)",
    added: "rgba(60,210,120,0.18)",
    changed: "rgba(255,190,50,0.15)",
    equal: "transparent",
  };
  const bg = bgColors[row.type];
  const gbg = gutterColors[row.type];

  const lineStyle = {
    display: "flex",
    minHeight: "26px",
    lineHeight: "26px",
    fontSize: "13px",
    fontFamily: "'JetBrains Mono', 'Fira Code', 'Source Code Pro', monospace",
    borderBottom: "1px solid rgba(140,140,160,0.07)",
  };
  const gutterStyle = {
    width: "48px",
    minWidth: "48px",
    textAlign: "right",
    padding: "0 10px 0 0",
    color: "rgba(140,140,160,0.55)",
    fontSize: "11px",
    userSelect: "none",
    background: gbg,
    borderRight: "1px solid rgba(140,140,160,0.1)",
  };
  const cellStyle = {
    flex: 1,
    padding: "0 12px",
    whiteSpace: "pre",
    overflow: "hidden",
    background: bg,
    minWidth: 0,
  };
  const symbolStyle = {
    width: "24px",
    minWidth: "24px",
    textAlign: "center",
    fontWeight: 700,
    fontSize: "13px",
    userSelect: "none",
    background: gbg,
  };
  const symbols = { removed: "−", added: "+", changed: "~", equal: " " };
  const symbolColors = { removed: "#ff5555", added: "#44cc77", changed: "#e8a530", equal: "transparent" };

  return (
    <div style={{ display: "flex" }}>
      <div style={{ ...lineStyle, flex: 1, borderRight: "2px solid rgba(140,140,160,0.12)" }}>
        <div style={gutterStyle}>{row.leftNum ?? ""}</div>
        <div style={{ ...symbolStyle, color: row.type === "added" ? "transparent" : symbolColors[row.type] }}>
          {row.type === "added" ? "" : symbols[row.type]}
        </div>
        <div style={cellStyle}>
          {row.left == null ? "" : charDiff ? <CharHighlight segments={charDiff.left} type="removed" /> : row.left}
        </div>
      </div>
      <div style={{ ...lineStyle, flex: 1 }}>
        <div style={gutterStyle}>{row.rightNum ?? ""}</div>
        <div style={{ ...symbolStyle, color: row.type === "removed" ? "transparent" : symbolColors[row.type] }}>
          {row.type === "removed" ? "" : symbols[row.type]}
        </div>
        <div style={cellStyle}>
          {row.right == null ? "" : charDiff ? <CharHighlight segments={charDiff.right} type="added" /> : row.right}
        </div>
      </div>
    </div>
  );
}

function StatsBar({ diff }) {
  const stats = useMemo(() => {
    let added = 0, removed = 0, changed = 0, equal = 0;
    diff.forEach(r => { if (r.type === "added") added++; else if (r.type === "removed") removed++; else if (r.type === "changed") changed++; else equal++; });
    return { added, removed, changed, equal, total: diff.length };
  }, [diff]);

  const pill = (color, label, count) => (
    <div key={label} style={{
      display: "inline-flex", alignItems: "center", gap: "6px",
      padding: "4px 12px", borderRadius: "20px",
      background: `${color}15`, border: `1px solid ${color}30`,
      fontSize: "12px", fontWeight: 600, fontFamily: "'JetBrains Mono', monospace",
    }}>
      <span style={{ width: 8, height: 8, borderRadius: "50%", background: color, display: "inline-block" }} />
      <span style={{ color: "rgba(180,180,195,0.85)" }}>{label}</span>
      <span style={{ color }}>{count}</span>
    </div>
  );

  return (
    <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
      {pill("#44cc77", "Added", stats.added)}
      {pill("#ff5555", "Removed", stats.removed)}
      {pill("#e8a530", "Changed", stats.changed)}
      {pill("#7788aa", "Unchanged", stats.equal)}
      <div style={{
        marginLeft: "auto", fontSize: "11px", color: "rgba(140,140,160,0.6)",
        fontFamily: "'JetBrains Mono', monospace",
      }}>
        {stats.total} lines total
      </div>
    </div>
  );
}

/* ───────────────────────────────────────────
   MAIN APP
   ─────────────────────────────────────────── */

export default function App() {
  const [leftText, setLeftText] = useState(SAMPLE_LEFT);
  const [rightText, setRightText] = useState(SAMPLE_RIGHT);
  const [showDiff, setShowDiff] = useState(false);
  const [charDiffOn, setCharDiffOn] = useState(true);
  const [filter, setFilter] = useState("all");
  const diffRef = useRef(null);

  const diff = useMemo(() => {
    if (!showDiff) return [];
    return computeLineDiff(leftText.split("\n"), rightText.split("\n"));
  }, [leftText, rightText, showDiff]);

  const filteredDiff = useMemo(() => {
    if (filter === "all") return diff;
    if (filter === "changes") return diff.filter(r => r.type !== "equal");
    return diff.filter(r => r.type === filter);
  }, [diff, filter]);

  const handleCompare = () => setShowDiff(true);
  const handleEdit = () => setShowDiff(false);
  const handleSwap = () => { const t = leftText; setLeftText(rightText); setRightText(t); };
  const handleClear = () => { setLeftText(""); setRightText(""); setShowDiff(false); };

  const handlePaste = useCallback((setter) => async () => {
    try {
      const text = await navigator.clipboard.readText();
      setter(text);
    } catch { /* clipboard access denied */ }
  }, []);

  const filterBtn = (value, label) => (
    <button key={value} onClick={() => setFilter(value)} style={{
      padding: "5px 14px", borderRadius: "6px", fontSize: "12px", fontWeight: 600, cursor: "pointer",
      border: filter === value ? "1px solid rgba(100,160,255,0.5)" : "1px solid rgba(140,140,160,0.15)",
      background: filter === value ? "rgba(100,160,255,0.12)" : "rgba(255,255,255,0.03)",
      color: filter === value ? "#6ba3ff" : "rgba(180,180,195,0.7)",
      transition: "all 0.15s",
      fontFamily: "'DM Sans', sans-serif",
    }}>{label}</button>
  );

  const textareaStyle = {
    flex: 1, minHeight: "340px", padding: "16px", border: "1px solid rgba(140,140,160,0.15)",
    borderRadius: "10px", resize: "vertical", fontSize: "13px",
    fontFamily: "'JetBrains Mono', 'Fira Code', monospace", lineHeight: "1.7",
    background: "rgba(15,16,22,0.6)", color: "#d4d4dc",
    outline: "none", transition: "border-color 0.2s",
  };

  return (
    <div style={{
      minHeight: "100vh", background: "linear-gradient(170deg, #0c0d14 0%, #12131d 40%, #0f1018 100%)",
      color: "#d4d4dc", fontFamily: "'DM Sans', system-ui, sans-serif",
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        body { margin: 0; background: #0c0d14; }
        textarea:focus { border-color: rgba(100,160,255,0.4) !important; }
        textarea::placeholder { color: rgba(140,140,160,0.35); }
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(140,140,160,0.2); border-radius: 3px; }
        @keyframes fadeUp { from { opacity:0; transform: translateY(8px); } to { opacity:1; transform: translateY(0); } }
      `}</style>

      {/* HEADER */}
      <header style={{
        padding: "20px 32px", display: "flex", alignItems: "center", justifyContent: "space-between",
        borderBottom: "1px solid rgba(140,140,160,0.08)",
        background: "rgba(12,13,20,0.7)", backdropFilter: "blur(12px)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <div style={{
            width: 36, height: 36, borderRadius: "10px",
            background: "linear-gradient(135deg, #6ba3ff 0%, #a78bfa 100%)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: "18px", fontWeight: 700, color: "#fff",
            boxShadow: "0 2px 12px rgba(107,163,255,0.25)",
          }}>⇄</div>
          <div>
            <h1 style={{ fontSize: "18px", fontWeight: 700, letterSpacing: "-0.3px", color: "#eaeaf0" }}>
              DiffLens
            </h1>
            <p style={{ fontSize: "11px", color: "rgba(140,140,160,0.5)", marginTop: "1px" }}>
              Client-side text comparison · Nothing stored
            </p>
          </div>
        </div>
        <div style={{
          display: "flex", alignItems: "center", gap: "6px",
          padding: "5px 12px", borderRadius: "20px",
          background: "rgba(60,210,120,0.08)", border: "1px solid rgba(60,210,120,0.2)",
        }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#44cc77", display: "inline-block",
            boxShadow: "0 0 6px rgba(60,210,120,0.5)" }} />
          <span style={{ fontSize: "11px", fontWeight: 600, color: "#44cc77" }}>100% Private</span>
        </div>
      </header>

      <main style={{ maxWidth: "1360px", margin: "0 auto", padding: "28px 24px" }}>
        {!showDiff ? (
          /* ─── EDITOR MODE ─── */
          <div style={{ animation: "fadeUp 0.3s ease" }}>
            <div style={{ display: "flex", gap: "20px", marginBottom: "20px", flexWrap: "wrap" }}>
              {/* Left Panel */}
              <div style={{ flex: 1, minWidth: "300px", display: "flex", flexDirection: "column", gap: "8px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label style={{ fontSize: "13px", fontWeight: 600, color: "rgba(180,180,195,0.8)" }}>
                    Original Text
                  </label>
                  <button onClick={handlePaste(setLeftText)} style={{
                    padding: "3px 10px", borderRadius: "6px", fontSize: "11px", cursor: "pointer",
                    background: "rgba(255,255,255,0.04)", border: "1px solid rgba(140,140,160,0.15)",
                    color: "rgba(180,180,195,0.6)", fontFamily: "'DM Sans', sans-serif",
                  }}>Paste</button>
                </div>
                <textarea
                  value={leftText} onChange={e => setLeftText(e.target.value)}
                  placeholder="Paste or type original text here…"
                  style={textareaStyle}
                  spellCheck={false}
                />
              </div>

              {/* Right Panel */}
              <div style={{ flex: 1, minWidth: "300px", display: "flex", flexDirection: "column", gap: "8px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label style={{ fontSize: "13px", fontWeight: 600, color: "rgba(180,180,195,0.8)" }}>
                    Modified Text
                  </label>
                  <button onClick={handlePaste(setRightText)} style={{
                    padding: "3px 10px", borderRadius: "6px", fontSize: "11px", cursor: "pointer",
                    background: "rgba(255,255,255,0.04)", border: "1px solid rgba(140,140,160,0.15)",
                    color: "rgba(180,180,195,0.6)", fontFamily: "'DM Sans', sans-serif",
                  }}>Paste</button>
                </div>
                <textarea
                  value={rightText} onChange={e => setRightText(e.target.value)}
                  placeholder="Paste or type modified text here…"
                  style={textareaStyle}
                  spellCheck={false}
                />
              </div>
            </div>

            {/* Action Buttons */}
            <div style={{ display: "flex", gap: "10px", justifyContent: "center", flexWrap: "wrap" }}>
              <button onClick={handleCompare} disabled={!leftText && !rightText} style={{
                padding: "11px 36px", borderRadius: "10px", fontSize: "14px", fontWeight: 700,
                cursor: (!leftText && !rightText) ? "not-allowed" : "pointer",
                background: (!leftText && !rightText) ? "rgba(100,160,255,0.15)" : "linear-gradient(135deg, #5a95f5 0%, #7c6cf0 100%)",
                border: "none", color: "#fff", letterSpacing: "0.3px",
                boxShadow: (!leftText && !rightText) ? "none" : "0 4px 20px rgba(100,160,255,0.25)",
                transition: "all 0.2s", fontFamily: "'DM Sans', sans-serif",
              }}>Compare</button>
              <button onClick={handleSwap} style={{
                padding: "11px 24px", borderRadius: "10px", fontSize: "14px", fontWeight: 600,
                cursor: "pointer", background: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(140,140,160,0.2)", color: "rgba(200,200,215,0.8)",
                transition: "all 0.2s", fontFamily: "'DM Sans', sans-serif",
              }}>⇄ Swap</button>
              <button onClick={handleClear} style={{
                padding: "11px 24px", borderRadius: "10px", fontSize: "14px", fontWeight: 600,
                cursor: "pointer", background: "rgba(255,75,75,0.06)",
                border: "1px solid rgba(255,75,75,0.2)", color: "rgba(255,120,120,0.8)",
                transition: "all 0.2s", fontFamily: "'DM Sans', sans-serif",
              }}>Clear</button>
            </div>

            {/* Privacy Note */}
            <div style={{
              marginTop: "28px", padding: "16px 20px", borderRadius: "10px",
              background: "rgba(255,255,255,0.02)", border: "1px solid rgba(140,140,160,0.08)",
              display: "flex", gap: "14px", alignItems: "flex-start",
            }}>
              <span style={{ fontSize: "20px", lineHeight: 1 }}>🔒</span>
              <div>
                <p style={{ fontSize: "13px", fontWeight: 600, color: "rgba(200,200,215,0.8)", marginBottom: "4px" }}>
                  Your data never leaves your browser
                </p>
                <p style={{ fontSize: "12px", color: "rgba(140,140,160,0.55)", lineHeight: 1.5 }}>
                  All comparisons run entirely in your browser using JavaScript. No text is sent to any server,
                  saved to any database, or stored in cookies or local storage. Close the tab, and it's gone.
                </p>
              </div>
            </div>
          </div>
        ) : (
          /* ─── DIFF VIEW ─── */
          <div style={{ animation: "fadeUp 0.3s ease" }}>
            {/* Toolbar */}
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              marginBottom: "16px", flexWrap: "wrap", gap: "12px",
            }}>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                <button onClick={handleEdit} style={{
                  padding: "7px 18px", borderRadius: "8px", fontSize: "13px", fontWeight: 600,
                  cursor: "pointer", background: "rgba(255,255,255,0.05)",
                  border: "1px solid rgba(140,140,160,0.2)", color: "rgba(200,200,215,0.8)",
                  fontFamily: "'DM Sans', sans-serif",
                }}>← Edit</button>
                {filterBtn("all", "All")}
                {filterBtn("changes", "Changes Only")}
                {filterBtn("added", "Added")}
                {filterBtn("removed", "Removed")}
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "12px", color: "rgba(180,180,195,0.7)" }}>
                <input type="checkbox" checked={charDiffOn} onChange={e => setCharDiffOn(e.target.checked)}
                  style={{ accentColor: "#6ba3ff" }} />
                Character-level diff
              </label>
            </div>

            {/* Stats */}
            <div style={{ marginBottom: "14px" }}>
              <StatsBar diff={diff} />
            </div>

            {/* Diff Table */}
            <div ref={diffRef} style={{
              borderRadius: "12px", border: "1px solid rgba(140,140,160,0.12)",
              overflow: "auto", maxHeight: "65vh",
              background: "rgba(15,16,22,0.5)",
              boxShadow: "0 4px 24px rgba(0,0,0,0.2)",
            }}>
              {/* Column Headers */}
              <div style={{
                display: "flex", position: "sticky", top: 0, zIndex: 2,
                background: "rgba(18,19,29,0.95)", backdropFilter: "blur(8px)",
                borderBottom: "1px solid rgba(140,140,160,0.12)",
                fontSize: "11px", fontWeight: 700, color: "rgba(160,160,180,0.6)",
                textTransform: "uppercase", letterSpacing: "0.8px",
              }}>
                <div style={{ flex: 1, padding: "10px 16px", borderRight: "2px solid rgba(140,140,160,0.12)" }}>Original</div>
                <div style={{ flex: 1, padding: "10px 16px" }}>Modified</div>
              </div>

              {filteredDiff.length === 0 ? (
                <div style={{ padding: "48px", textAlign: "center", color: "rgba(140,140,160,0.4)" }}>
                  {diff.length === 0 ? "Texts are identical — no differences found." :
                    "No lines match the current filter."}
                </div>
              ) : (
                filteredDiff.map((row, i) => (
                  <DiffLine key={i} row={row} showCharDiff={charDiffOn} />
                ))
              )}
            </div>

            <p style={{
              textAlign: "center", marginTop: "16px",
              fontSize: "11px", color: "rgba(140,140,160,0.35)",
            }}>
              🔒 Nothing stored — all processing happens in your browser
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
