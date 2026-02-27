import React, { useEffect, useMemo, useState } from "react";

const LS_THEME_KEY = "calc_theme";
const SS_STATE_KEY = "calc_state";
const DIGIT_LIMIT = 6;

function formatDisplay(value) {
  if (value === "Error") return "Error";
  const s = String(value);
  if (s === "-") return "-";

  const n = Number(s);
  if (!Number.isFinite(n)) return "Error";

  const hasTrailingDot = s.endsWith(".") && s.split(".").length === 2;

  const rawDigits = s
    .replace("-", "")
    .replace(".", "")
    .replace(/^0+(?=\d)/, "");
  const digitCount = rawDigits.length === 0 ? 1 : rawDigits.length;

  if (digitCount > DIGIT_LIMIT) return n.toExponential(5);
  if (hasTrailingDot) return s;
  if (s.includes(".") && s.length <= 20) return s;

  const fixed = n.toPrecision(12);
  return String(Number(fixed));
}

function safeCompute(a, op, b) {
  const x = Number(a);
  const y = Number(b);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return "Error";

  switch (op) {
    case "+":
      return x + y;
    case "−":
      return x - y;
    case "×":
      return x * y;
    case "÷":
      return y === 0 ? "Error" : x / y;
    default:
      return "Error";
  }
}

function Key({
  children,
  onClick,
  tone = "num",
  wide = false,
  selected = false,
}) {
  // Pro iOS-like sizing: square-ish keys, consistent rounding, subtle depth
  const base =
    "select-none rounded-full font-semibold tracking-[-0.01em] " +
    "active:translate-y-[1px] active:shadow-none transition " +
    "focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 " +
    "focus-visible:ring-orange-400 dark:focus-visible:ring-orange-300";

  const size = wide ? "col-span-2 px-7 justify-start" : "px-0 justify-center";

  // Fixed height for consistent keypad feel
  const dims = "h-[72px] text-[22px] flex items-center";

  // Styles by tone
  const num =
    "bg-zinc-100 text-zinc-950 shadow-[0_10px_22px_rgba(0,0,0,0.10)] " +
    "hover:bg-zinc-200/70 " +
    "dark:bg-zinc-800 dark:text-white dark:hover:bg-zinc-700/80 " +
    "dark:shadow-[0_10px_22px_rgba(0,0,0,0.50)]";

  const fn =
    "bg-zinc-200 text-zinc-950 shadow-[0_10px_22px_rgba(0,0,0,0.10)] " +
    "hover:bg-zinc-300/70 " +
    "dark:bg-zinc-700 dark:text-white dark:hover:bg-zinc-600/80 " +
    "dark:shadow-[0_10px_22px_rgba(0,0,0,0.50)]";

  // Operator: iOS orange, with selected state like iOS (white background w/ orange text)
  const opBase =
    "shadow-[0_10px_22px_rgba(255,159,10,0.25)] hover:brightness-105 " +
    "dark:shadow-[0_12px_26px_rgba(255,159,10,0.20)]";

  const op = selected
    ? "bg-white text-orange-500 " + opBase
    : "bg-orange-500 text-zinc-950 " + opBase;

  const toneClass = tone === "op" ? op : tone === "fn" ? fn : num;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`${base} ${dims} ${size} ${toneClass} ${
        wide ? "text-left" : ""
      }`}
    >
      {children}
    </button>
  );
}

export default function App() {
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem(LS_THEME_KEY);
    return saved === "dark" || saved === "light" ? saved : "dark";
  });

  const [state, setState] = useState(() => {
    const saved = sessionStorage.getItem(SS_STATE_KEY);
    if (saved) {
      try {
        const p = JSON.parse(saved);
        return {
          display: p.display ?? "0",
          prev: p.prev ?? null,
          op: p.op ?? null,
          waitingForNext: p.waitingForNext ?? false,
          expr: p.expr ?? "",
        };
      } catch {
        //
      }
    }
    return {
      display: "0",
      prev: null,
      op: null,
      waitingForNext: false,
      expr: "",
    };
  });

  const displayText = useMemo(
    () => formatDisplay(state.display),
    [state.display],
  );

  useEffect(() => {
    localStorage.setItem(LS_THEME_KEY, theme);
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  useEffect(() => {
    sessionStorage.setItem(SS_STATE_KEY, JSON.stringify(state));
  }, [state]);

  function resetAll() {
    setState({
      display: "0",
      prev: null,
      op: null,
      waitingForNext: false,
      expr: "",
    });
  }

  function inputDigit(d) {
    setState((s) => {
      if (s.display === "Error") return { ...s, display: "0" };
      if (s.waitingForNext) return { ...s, display: d, waitingForNext: false };

      if (s.display === "0") return { ...s, display: d };
      if (s.display === "-0") return { ...s, display: "-" + d };

      return { ...s, display: String(s.display) + d };
    });
  }

  function inputDot() {
    setState((s) => {
      if (s.display === "Error") return { ...s, display: "0" };
      if (s.waitingForNext)
        return { ...s, display: "0.", waitingForNext: false };
      if (String(s.display).includes(".")) return s;
      return { ...s, display: String(s.display) + "." };
    });
  }

  function toggleSign() {
    setState((s) => {
      if (s.display === "Error") return s;
      const cur = String(s.display);
      if (cur.startsWith("-")) return { ...s, display: cur.slice(1) || "0" };
      if (cur === "0") return { ...s, display: "-0" };
      return { ...s, display: "-" + cur };
    });
  }

  function percent() {
    setState((s) => {
      if (s.display === "Error") return s;
      const n = Number(s.display);
      if (!Number.isFinite(n)) return { ...s, display: "Error" };
      return { ...s, display: String(n / 100) };
    });
  }

  function setOperator(op) {
    setState((s) => {
      if (s.display === "Error") return s;

      if (s.op && s.prev !== null && !s.waitingForNext) {
        const result = safeCompute(s.prev, s.op, s.display);
        if (result === "Error") {
          return {
            display: "Error",
            prev: null,
            op: null,
            waitingForNext: false,
            expr: "",
          };
        }
        return {
          ...s,
          prev: String(result),
          display: String(result),
          op,
          waitingForNext: true,
          expr: `${formatDisplay(result)} ${op}`,
        };
      }

      return {
        ...s,
        prev: s.display,
        op,
        waitingForNext: true,
        expr: `${formatDisplay(s.display)} ${op}`,
      };
    });
  }

  function equals() {
    setState((s) => {
      if (s.display === "Error") return s;
      if (!s.op || s.prev === null) return s;
      if (s.waitingForNext) return s;

      const result = safeCompute(s.prev, s.op, s.display);
      if (result === "Error") {
        return {
          display: "Error",
          prev: null,
          op: null,
          waitingForNext: false,
          expr: "",
        };
      }

      return {
        ...s,
        display: String(result),
        prev: null,
        op: null,
        waitingForNext: true,
        expr: `${formatDisplay(s.prev)} ${s.op} ${formatDisplay(s.display)} =`,
      };
    });
  }

  const isDark = theme === "dark";

  return (
    <div className="min-h-screen flex items-center justify-center p-10 bg-zinc-100 dark:bg-black">
      <div
        className="
          w-[min(410px,92vw)]
          rounded-[20px]
          border border-black/10 dark:border-white/10
          bg-white/80 dark:bg-zinc-950/80
          backdrop-blur
          shadow-[0_30px_90px_rgba(0,0,0,0.18)]
          dark:shadow-[0_30px_90px_rgba(0,0,0,0.65)]
          overflow-hidden
        "
      >
        {/* top bar */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <button
            className="
              rounded-full px-4 py-2 text-[13px] font-semibold
              border border-black/10 dark:border-white/10
              bg-white/60 dark:bg-white/5
              text-zinc-900 dark:text-white
              hover:bg-white/80 dark:hover:bg-white/10
              transition
            "
            onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
          >
            {isDark ? "Dark" : "Light"}
          </button>

          <div className="text-right">
            <div className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-tight">
            
            </div>
            <div className="text-[12px] text-zinc-500 dark:text-zinc-400 leading-tight">
             
            </div>
          </div>
        </div>

        {/* screen */}
        <div className="px-5 pt-2 pb-4">
          <div className="h-[18px] text-right text-[12px] text-zinc-500 dark:text-zinc-400 overflow-hidden whitespace-nowrap text-ellipsis">
            {state.expr}
          </div>

          <div
            className="
              text-right
              font-bold
              tracking-[-0.03em]
              text-[52px]
              leading-[64px]
              text-zinc-950 dark:text-white
              overflow-hidden whitespace-nowrap text-ellipsis
            "
          >
            {displayText}
          </div>
        </div>

        {/* keypad */}
        <div className="px-5 pb-6">
          <div className="grid grid-cols-4 gap-3">
            <Key tone="fn" onClick={resetAll}>
              {state.display === "0" ? "AC" : "C"}
            </Key>
            <Key tone="fn" onClick={toggleSign}>
              +/-
            </Key>
            <Key tone="fn" onClick={percent}>
              %
            </Key>
            <Key
              tone="op"
              selected={state.op === "÷"}
              onClick={() => setOperator("÷")}
            >
              ÷
            </Key>

            <Key onClick={() => inputDigit("7")}>7</Key>
            <Key onClick={() => inputDigit("8")}>8</Key>
            <Key onClick={() => inputDigit("9")}>9</Key>
            <Key
              tone="op"
              selected={state.op === "×"}
              onClick={() => setOperator("×")}
            >
              ×
            </Key>

            <Key onClick={() => inputDigit("4")}>4</Key>
            <Key onClick={() => inputDigit("5")}>5</Key>
            <Key onClick={() => inputDigit("6")}>6</Key>
            <Key
              tone="op"
              selected={state.op === "−"}
              onClick={() => setOperator("−")}
            >
              −
            </Key>

            <Key onClick={() => inputDigit("1")}>1</Key>
            <Key onClick={() => inputDigit("2")}>2</Key>
            <Key onClick={() => inputDigit("3")}>3</Key>
            <Key
              tone="op"
              selected={state.op === "+"}
              onClick={() => setOperator("+")}
            >
              +
            </Key>

            <Key wide onClick={() => inputDigit("0")}>
              0
            </Key>
            <Key onClick={inputDot}>.</Key>
            <Key tone="op" onClick={equals} selected={false}>
              =
            </Key>
          </div>
        </div>
      </div>
    </div>
  );
}
