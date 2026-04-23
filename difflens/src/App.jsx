import { useState, useRef, useMemo, useCallback } from "react";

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
    left.push({ text: charsA[aIdx], type: "equal" });
    right.push({ text: charsB[bIdx], type: "equal" });
    ai = aIdx + 1; bi = bIdx + 1; li++;
  }
  if (ai < charsA.length) left.push({ text: charsA.slice(ai).join(""), type: "removed" });
  if (bi < charsB.length) right.push({ text: charsB.slice(bi).join(""), type: "added" });
  return { left, right };
}

/* ───────────────────────────────────────────
   SUB-COMPONENTS
   ─────────────────────────────────────────── */

function CharHighlight({ segments, type }) {
  return (
    <span>
      {segments.map((seg, i) => (
        <span key={i} style={seg.type !== "equal" ? {
          background: type === "removed" || seg.type === "removed" ? "rgba(255,90,90,0.4)" : "rgba(80,220,120,0.4)",
          borderRadius: "2px", padding: "0 1px",
        } : undefined}>{seg.text}</span>
      ))}
    </span>
  );
}

function DiffLine({ row }) {
  const charDiff = useMemo(() => {
    if (row.type === "changed") return computeCharDiff(row.left, row.right);
    return null;
  }, [row]);

  const bgColors = {
    removed: "rgba(255,75,75,0.08)",
    added: "rgba(60,210,120,0.08)",
    changed: "rgba(255,190,50,0.06)",
  };
  const gutterColors = {
    removed: "rgba(255,75,75,0.18)",
    added: "rgba(60,210,120,0.18)",
    changed: "rgba(255,190,50,0.15)",
  };

  const lineStyle = {
    display: "flex", minHeight: "26px", lineHeight: "26px", fontSize: "13px",
    fontFamily: "'JetBrains Mono', 'Fira Code', 'Source Code Pro', monospace",
    borderBottom: "1px solid rgba(140,140,160,0.07)",
  };
  const gutterStyle = {
    width: "44px", minWidth: "44px", textAlign: "right", padding: "0 8px 0 0",
    color: "rgba(140,140,160,0.5)", fontSize: "11px", userSelect: "none",
    background: gutterColors[row.type], borderRight: "1px solid rgba(140,140,160,0.1)",
  };
  const cellStyle = {
    flex: 1, padding: "0 12px", whiteSpace: "pre", overflow: "hidden",
    background: bgColors[row.type], minWidth: 0,
  };
  const symbols = { removed: "−", added: "+", changed: "~" };
  const symbolColors = { removed: "#ff5555", added: "#44cc77", changed: "#e8a530" };
  const symbolStyle = (visible) => ({
    width: "22px", minWidth: "22px", textAlign: "center", fontWeight: 700, fontSize: "13px",
    userSelect: "none", background: gutterColors[row.type],
    color: visible ? symbolColors[row.type] : "transparent",
  });

  return (
    <div style={{ display: "flex" }}>
      {/* LEFT */}
      <div style={{ ...lineStyle, flex: 1, borderRight: "2px solid rgba(140,140,160,0.12)" }}>
        <div style={gutterStyle}>{row.leftNum ?? ""}</div>
        <div style={symbolStyle(row.type !== "added")}>
          {row.type === "added" ? "" : symbols[row.type]}
        </div>
        <div style={cellStyle}>
          {row.left == null ? "" : charDiff ? <CharHighlight segments={charDiff.left} type="removed" /> : row.left}
        </div>
      </div>
      {/* RIGHT */}
      <div style={{ ...lineStyle, flex: 1 }}>
        <div style={gutterStyle}>{row.rightNum ?? ""}</div>
        <div style={symbolStyle(row.type !== "removed")}>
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
    diff.forEach(r => {
      if (r.type === "added") added++;
      else if (r.type === "removed") removed++;
      else if (r.type === "changed") changed++;
      else equal++;
    });
    return { added, removed, changed, equal, total: diff.length };
  }, [diff]);

  const identical = stats.added === 0 && stats.removed === 0 && stats.changed === 0;

  const pill = (color, label, count) => count === 0 ? null : (
    <div key={label} style={{
      display: "inline-flex", alignItems: "center", gap: "6px",
      padding: "4px 12px", borderRadius: "20px",
      background: `${color}15`, border: `1px solid ${color}30`,
      fontSize: "12px", fontWeight: 600, fontFamily: "'JetBrains Mono', monospace",
    }}>
      <span style={{ width: 7, height: 7, borderRadius: "50%", background: color, display: "inline-block" }} />
      <span style={{ color: "rgba(180,180,195,0.85)" }}>{label}</span>
      <span style={{ color }}>{count}</span>
    </div>
  );

  return (
    <div style={{
      display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center",
      padding: "10px 16px", borderRadius: "10px",
      background: identical ? "rgba(60,210,120,0.05)" : "rgba(255,255,255,0.02)",
      border: `1px solid ${identical ? "rgba(60,210,120,0.15)" : "rgba(140,140,160,0.08)"}`,
    }}>
      {identical ? (
        <span style={{ fontSize: "13px", color: "#44cc77", fontWeight: 600 }}>
          ✓ Texts are identical
        </span>
      ) : (
        <>
          {pill("#44cc77", "Added", stats.added)}
          {pill("#ff5555", "Removed", stats.removed)}
          {pill("#e8a530", "Modified", stats.changed)}
          <div style={{
            marginLeft: "auto", fontSize: "11px", color: "rgba(140,140,160,0.5)",
            fontFamily: "'JetBrains Mono', monospace",
          }}>
            {stats.equal}/{stats.total} lines match
          </div>
        </>
      )}
    </div>
  );
}

function LineNumberedTextarea({ value, onChange, placeholder }) {
  const textareaRef = useRef(null);
  const gutterRef = useRef(null);
  const [focused, setFocused] = useState(false);
  const lineCount = Math.max((value || "").split("\n").length, 1);

  const syncScroll = () => {
    if (gutterRef.current && textareaRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  return (
    <div style={{
      display: "flex",
      border: `1px solid ${focused ? "rgba(100,160,255,0.4)" : "rgba(140,140,160,0.15)"}`,
      borderRadius: "10px",
      background: "rgba(15,16,22,0.6)",
      minHeight: "200px",
      maxHeight: "40vh",
      overflow: "hidden",
      transition: "border-color 0.2s",
    }}>
      <div ref={gutterRef} style={{
        width: "42px",
        minWidth: "42px",
        overflowY: "hidden",
        paddingTop: "14px",
        paddingBottom: "14px",
        background: "rgba(8,9,16,0.45)",
        borderRight: "1px solid rgba(140,140,160,0.08)",
        textAlign: "right",
        fontSize: "13px",
        lineHeight: "1.7",
        fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
        color: "rgba(140,140,160,0.3)",
        userSelect: "none",
        flexShrink: 0,
      }}>
        {Array.from({ length: lineCount }, (_, i) => (
          <div key={i} style={{ paddingRight: "10px" }}>{i + 1}</div>
        ))}
      </div>
      <textarea
        ref={textareaRef}
        value={value}
        onChange={onChange}
        onScroll={syncScroll}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        spellCheck={false}
        style={{
          flex: 1,
          minHeight: "200px",
          padding: "14px",
          border: "none",
          outline: "none",
          resize: "none",
          fontSize: "13px",
          fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
          lineHeight: "1.7",
          background: "transparent",
          color: "#d4d4dc",
          overflowY: "auto",
        }}
      />
    </div>
  );
}

/* ───────────────────────────────────────────
   MAIN APP — single live view, no mode toggle
   ─────────────────────────────────────────── */

export default function App() {
  const [leftText, setLeftText] = useState("");
  const [rightText, setRightText] = useState("");

  const diff = useMemo(() => {
    if (!leftText && !rightText) return [];
    return computeLineDiff(leftText.split("\n"), rightText.split("\n"));
  }, [leftText, rightText]);

  const diffOnly = useMemo(() => diff.filter(r => r.type !== "equal"), [diff]);
  const hasContent = leftText.length > 0 || rightText.length > 0;

  const handleSwap = () => { setLeftText(rightText); setRightText(leftText); };
  const handleClear = () => { setLeftText(""); setRightText(""); };

  const handlePaste = useCallback((setter) => async () => {
    try { setter(await navigator.clipboard.readText()); } catch {}
  }, []);

  const smallBtn = (onClick, label, extraStyle = {}) => (
    <button onClick={onClick} style={{
      padding: "3px 10px", borderRadius: "6px", fontSize: "11px", cursor: "pointer",
      background: "rgba(255,255,255,0.04)", border: "1px solid rgba(140,140,160,0.15)",
      color: "rgba(180,180,195,0.6)", fontFamily: "'DM Sans', sans-serif",
      transition: "all 0.15s", ...extraStyle,
    }}>{label}</button>
  );

  return (
    <div style={{
      minHeight: "100vh",
      background: "linear-gradient(170deg, #0c0d14 0%, #12131d 40%, #0f1018 100%)",
      color: "#d4d4dc", fontFamily: "'DM Sans', system-ui, sans-serif",
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        body { margin: 0; background: #0c0d14; }
        textarea::placeholder { color: rgba(140,140,160,0.3); }
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(140,140,160,0.2); border-radius: 3px; }
        @keyframes fadeUp { from { opacity:0; transform: translateY(6px); } to { opacity:1; transform: translateY(0); } }
      `}</style>

      {/* HEADER */}
      <header style={{
        padding: "16px 28px", display: "flex", alignItems: "center", justifyContent: "space-between",
        borderBottom: "1px solid rgba(140,140,160,0.08)",
        background: "rgba(12,13,20,0.7)", backdropFilter: "blur(12px)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{
            width: 34, height: 34, borderRadius: "9px",
            background: "linear-gradient(135deg, #6ba3ff 0%, #a78bfa 100%)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: "17px", fontWeight: 700, color: "#fff",
            boxShadow: "0 2px 12px rgba(107,163,255,0.25)",
          }}>⇄</div>
          <div>
            <h1 style={{ fontSize: "17px", fontWeight: 700, letterSpacing: "-0.3px", color: "#eaeaf0" }}>DiffLens</h1>
            <p style={{ fontSize: "10px", color: "rgba(140,140,160,0.45)", marginTop: "1px" }}>
              Real-time text comparison · Nothing stored
            </p>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          {hasContent && (
            <div style={{ display: "flex", gap: "6px" }}>
              {smallBtn(handleSwap, "⇄ Swap")}
              {smallBtn(handleClear, "Clear", { borderColor: "rgba(255,75,75,0.2)", color: "rgba(255,120,120,0.7)" })}
            </div>
          )}
          <div style={{
            display: "flex", alignItems: "center", gap: "5px",
            padding: "4px 10px", borderRadius: "20px",
            background: "rgba(60,210,120,0.08)", border: "1px solid rgba(60,210,120,0.2)",
          }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#44cc77",
              boxShadow: "0 0 6px rgba(60,210,120,0.5)", display: "inline-block" }} />
            <span style={{ fontSize: "10px", fontWeight: 600, color: "#44cc77" }}>Private</span>
          </div>
        </div>
      </header>

      <main style={{ maxWidth: "1400px", margin: "0 auto", padding: "20px 20px 40px" }}>

        {/* ─── EDITOR PANELS (always visible) ─── */}
        <div style={{ display: "flex", gap: "16px", marginBottom: "16px", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: "280px", display: "flex", flexDirection: "column", gap: "6px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "rgba(180,180,195,0.7)", letterSpacing: "0.3px", textTransform: "uppercase" }}>
                Original
              </label>
              {smallBtn(handlePaste(setLeftText), "Paste")}
            </div>
            <LineNumberedTextarea value={leftText} onChange={e => setLeftText(e.target.value)}
              placeholder="Paste or type original text…" />
          </div>
          <div style={{ flex: 1, minWidth: "280px", display: "flex", flexDirection: "column", gap: "6px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "rgba(180,180,195,0.7)", letterSpacing: "0.3px", textTransform: "uppercase" }}>
                Modified
              </label>
              {smallBtn(handlePaste(setRightText), "Paste")}
            </div>
            <LineNumberedTextarea value={rightText} onChange={e => setRightText(e.target.value)}
              placeholder="Paste or type modified text…" />
          </div>
        </div>

        {/* ─── LIVE DIFF RESULTS ─── */}
        {!hasContent ? (
          <div style={{
            padding: "48px 20px", textAlign: "center", borderRadius: "12px",
            border: "1px dashed rgba(140,140,160,0.12)", background: "rgba(255,255,255,0.01)",
          }}>
            <p style={{ fontSize: "15px", color: "rgba(180,180,195,0.5)", fontWeight: 500, marginBottom: "8px" }}>
              Paste text into both panels to see differences
            </p>
            <p style={{ fontSize: "12px", color: "rgba(140,140,160,0.35)", maxWidth: "400px", margin: "0 auto", lineHeight: 1.6 }}>
              🔒 Everything runs in your browser. No data is sent anywhere, stored in cookies, or saved to disk.
            </p>
          </div>
        ) : (
          <div style={{ animation: "fadeUp 0.2s ease" }}>
            <div style={{ marginBottom: "12px" }}>
              <StatsBar diff={diff} />
            </div>

            {diffOnly.length > 0 && (
              <div style={{
                borderRadius: "12px", border: "1px solid rgba(140,140,160,0.12)",
                overflow: "auto", maxHeight: "50vh",
                background: "rgba(15,16,22,0.5)",
                boxShadow: "0 4px 24px rgba(0,0,0,0.2)",
              }}>
                <div style={{
                  display: "flex", position: "sticky", top: 0, zIndex: 2,
                  background: "rgba(18,19,29,0.95)", backdropFilter: "blur(8px)",
                  borderBottom: "1px solid rgba(140,140,160,0.12)",
                  fontSize: "10px", fontWeight: 700, color: "rgba(160,160,180,0.5)",
                  textTransform: "uppercase", letterSpacing: "0.8px",
                }}>
                  <div style={{ flex: 1, padding: "8px 14px", borderRight: "2px solid rgba(140,140,160,0.12)" }}>Original</div>
                  <div style={{ flex: 1, padding: "8px 14px" }}>Modified</div>
                </div>
                {diffOnly.map((row, i) => (
                  <DiffLine key={i} row={row} />
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
