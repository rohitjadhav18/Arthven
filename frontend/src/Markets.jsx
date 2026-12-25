import { useEffect, useRef, useState } from "react";
import {
  createChart,
  CandlestickSeries,
  LineSeries,
  AreaSeries,
  HistogramSeries,
} from "lightweight-charts";
import { api, money, Delta, Loader } from "./shared";
const green = "#16866b",
  red = "#d43a44";
function ema(values, n) {
  const alpha = 2 / (n + 1);
  let last = values[0];
  return values.map((v) => (last += alpha * (v - last)));
}
function studies(rows) {
  const c = rows.map((r) => r.close),
    fast = ema(c, 12),
    slow = ema(c, 26);
  const macd = fast.map((v, i) => v - slow[i]);
  let gain = 0,
    loss = 0;
  return {
    SMA: c.map((_, i) =>
      i < 19 ? null : c.slice(i - 19, i + 1).reduce((a, b) => a + b) / 20,
    ),
    EMA: ema(c, 20),
    MACD: macd,
    Signal: ema(macd, 9),
    RSI: c.map((v, i) => {
      const d = v - (c[i - 1] ?? v);
      gain = gain * (i <= 14 ? 1 : 13 / 14) + Math.max(0, d);
      loss = loss * (i <= 14 ? 1 : 13 / 14) + Math.max(0, -d);
      return i < 14 ? null : gain + loss ? (100 * gain) / (gain + loss) : 50;
    }),
  };
}
function Plot({ symbol, interval, kind, dark, indicators, tool, lines, draw }) {
  const host = useRef(),
    info = useRef(),
    state = useRef();
  state.current = { tool, draw };
  const [error, warn] = useState(""),
    [ready, set] = useState(false);
  useEffect(() => {
    let active = true,
      first = true,
      pending = false;
    const bg = dark ? "#27171b" : "#fffaf4",
      ink = dark ? "#fff0dc" : "#53292a",
      grid = dark ? "#422c32" : "#eee2d6";
    const chart = createChart(host.current, {
      autoSize: true,
      layout: {
        background: { color: bg },
        textColor: ink,
        attributionLogo: true,
      },
      grid: { vertLines: { color: grid }, horzLines: { color: grid } },
      timeScale: { timeVisible: interval !== "1D", secondsVisible: false },
      localization: { locale: "en-IN" },
    });
    const series = chart.addSeries(
      { Candles: CandlestickSeries, Area: AreaSeries, Line: LineSeries }[kind],
      {
        upColor: green,
        downColor: red,
        wickUpColor: green,
        wickDownColor: red,
        borderVisible: false,
        color: ink,
        lineColor: ink,
        topColor: "#b6665544",
        bottomColor: "#b6665500",
        lineWidth: 2,
      },
    );
    const volume = chart.addSeries(HistogramSeries, {
      priceScaleId: "vol",
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volume
      .priceScale()
      .applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
    series
      .priceScale()
      .applyOptions({ scaleMargins: { top: 0.09, bottom: 0.22 } });
    let pane = 0;
    const extra = {};
    for (const k of ["SMA", "EMA", "RSI", "MACD", "Signal"]) {
      if (!indicators.includes(k === "Signal" ? "MACD" : k)) continue;
      if (k === "RSI" || k === "MACD") pane++;
      extra[k] = chart.addSeries(
        LineSeries,
        {
          color: {
            SMA: "#b88933",
            EMA: "#467fc4",
            RSI: "#9267c1",
            MACD: "#3678ba",
            Signal: "#d97939",
          }[k],
          lineWidth: 2,
          priceLineVisible: false,
          title: k,
        },
        ["EMA", "SMA"].includes(k) ? 0 : pane,
      );
    }
    chart.panes()[0].setStretchFactor(3);
    for (const points of lines) {
      if (points.length === 1)
        series.createPriceLine({
          price: points[0].value,
          color: "#c18b31",
          lineWidth: 2,
        });
      else
        chart
          .addSeries(LineSeries, {
            color: "#c18b31",
            priceLineVisible: false,
            lastValueVisible: false,
          })
          .setData(points);
    }
    chart.subscribeClick(({ time, point }) => {
      if (
        !time ||
        !point ||
        !state.current.tool ||
        point.y > chart.panes()[0].getHeight()
      )
        return;
      const value = series.coordinateToPrice(point.y);
      if (value != null) state.current.draw({ time, value });
    });
    let candles = new Map();
    function display(r) {
      if (r && info.current)
        info.current.textContent =
          ["O", "H", "L", "C"]
            .map(
              (k, i) =>
                k + " " + [r.open, r.high, r.low, r.close][i].toFixed(2),
            )
            .join("   ") +
          "   Vol " +
          r.volume.toLocaleString("en-IN");
    }
    chart.subscribeCrosshairMove(({ time }) =>
      display(candles.get(time) ?? Array.from(candles.values()).at(-1)),
    );
    async function load() {
      if (pending) return;
      pending = true;
      try {
        const rows = await api(
          "/candles/" + encodeURIComponent(symbol) + "/" + interval,
        );
        if (!active) return;
        candles = new Map(rows.map((r) => [r.time, r]));
        series.setData(
          kind === "Candles"
            ? rows
            : rows.map((r) => ({ time: r.time, value: r.close })),
        );
        volume.setData(
          rows.map((r) => ({
            time: r.time,
            value: r.volume,
            color: (r.close >= r.open ? green : red) + "77",
          })),
        );
        const values = studies(rows);
        for (const [k, line] of Object.entries(extra))
          line.setData(
            rows.flatMap((r, i) =>
              values[k][i] == null
                ? []
                : [{ time: r.time, value: values[k][i] }],
            ),
          );
        if (first) {
          chart
            .timeScale()
            .setVisibleLogicalRange({
              from: host.current.clientWidth < 500 ? 124 : 80,
              to: 162,
            });
          first = false;
        }
        display(rows.at(-1));
        warn("");
        set(true);
      } catch (e) {
        if (active) warn(e.message + " · Retrying…");
      } finally {
        pending = false;
      }
    }
    load();
    const id = setInterval(load, 5000);
    return () => {
      active = false;
      clearInterval(id);
      chart.remove();
    };
  }, [symbol, interval, kind, dark, indicators, lines]);
  return (
    <>
      <code className="ohlc" ref={info} />
      {error ? <p role="alert">{error}</p> : !ready && <Loader />}
      <div className="plot" ref={host} />
    </>
  );
}
export default function Markets({ data, ticket, save, busy }) {
  const { quotes, alerts } = data;
  const [symbol, pick] = useState(quotes[0].symbol),
    [interval, period] = useState("5m"),
    [kind, type] = useState("Candles"),
    [dark, theme] = useState(localStorage.chartTheme === "dark"),
    [full, expand] = useState(false),
    [indicators, toggle] = useState(["EMA"]),
    [tool, mode] = useState(""),
    [anchor, start] = useState(null),
    [lines, mark] = useState([]),
    [query, search] = useState(""),
    [filter, limit] = useState("All"),
    [sort, order] = useState("Change");
  const q = quotes.find((x) => x.symbol === symbol);
  const list = quotes
    .filter(
      (x) =>
        x.symbol.includes(query.trim().toUpperCase()) &&
        (filter === "All" ||
          (filter === "Gainers" ? x.change > 0 : x.change < 0)),
    )
    .sort((a, b) =>
      sort === "Symbol"
        ? a.symbol.localeCompare(b.symbol)
        : sort === "Price"
          ? b.price - a.price
          : b.change - a.change,
    );
  useEffect(() => {
    function escape(e) {
      if (e.key === "Escape") expand(false);
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  function reset() {
    mode("");
    start(null);
  }
  function select(s) {
    pick(s);
    reset();
    mark([]);
  }
  function draw(p) {
    if (tool === "Trend" && !anchor) {
      start(p);
      return;
    }
    if (anchor?.time === p.time) return;
    mark([
      ...lines,
      anchor ? [anchor, p].sort((a, b) => a.time - b.time) : [p],
    ]);
    reset();
  }
  return (
    <>
      <section
        className={
          "card terminal " + (dark ? "night " : "") + (full ? "wide" : "")
        }
      >
        <div className="tools">
          <select
            aria-label="Chart symbol"
            value={symbol}
            onChange={(e) => select(e.target.value)}
          >
            {quotes.map((x) => (
              <option key={x.symbol}>{x.symbol}</option>
            ))}
          </select>
          <code>{money(q.price)}</code>
          <Delta n={q.change} />
          <div className="pair">
            <button className="btn Buy" onClick={() => ticket(symbol, "Buy")}>
              Buy
            </button>
            <button className="btn Sell" onClick={() => ticket(symbol, "Sell")}>
              Sell
            </button>
          </div>
        </div>
        <div className="tools">
          {["1m", "5m", "15m", "1H", "1D"].map((v) => (
            <button
              key={v}
              aria-pressed={interval === v}
              onClick={() => {
                period(v);
                reset();
                mark([]);
              }}
            >
              {v}
            </button>
          ))}
          <select
            aria-label="Chart type"
            value={kind}
            onChange={(e) => type(e.target.value)}
          >
            {["Candles", "Line", "Area"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <button
            onClick={() => {
              localStorage.chartTheme = dark ? "light" : "dark";
              theme(!dark);
            }}
          >
            {dark ? "Light" : "Dark"}
          </button>
          <button onClick={() => expand(!full)}>
            {full ? "Exit full screen" : "Full screen"}
          </button>
        </div>
        <div className="tools">
          {["SMA", "EMA", "RSI", "MACD"].map((v) => (
            <button
              key={v}
              aria-pressed={indicators.includes(v)}
              onClick={() =>
                toggle(
                  indicators.includes(v)
                    ? indicators.filter((x) => x !== v)
                    : [...indicators, v],
                )
              }
            >
              {v}
            </button>
          ))}
          {["Trend", "Horizontal"].map((v) => (
            <button
              key={v}
              aria-pressed={tool === v}
              onClick={() => {
                start(null);
                mode(tool === v ? "" : v);
              }}
            >
              {v}
            </button>
          ))}
          <button
            disabled={!lines.length && !anchor}
            onClick={() => {
              if (!anchor) mark(lines.slice(0, -1));
              reset();
            }}
          >
            Undo
          </button>
        </div>
        <small>
          {tool
            ? anchor
              ? "Choose a second candle"
              : tool === "Trend"
                ? "Choose two candles"
                : "Choose a price level"
            : "Simulated · UTC · Scroll or pinch to zoom"}
        </small>
        <Plot
          {...{ symbol, interval, kind, dark, indicators, tool, lines, draw }}
        />
        <small>
          Lightweight Charts™ © TradingView, Inc. ·{" "}
          <a
            href="https://www.tradingview.com/"
            target="_blank"
            rel="noreferrer"
          >
            TradingView
          </a>
        </small>
      </section>
      <section className="card">
        <h3>Price alerts</h3>
        <p>Checked while your trading desk is open.</p>
        <form
          className="tools"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            if (
              await save(
                "/alerts",
                {
                  symbol,
                  above: form.direction.value === "Above",
                  price: Math.round(form.targetPrice.value * 100),
                },
                "Alert saved",
              )
            )
              form.reset();
          }}
        >
          <strong>{symbol}</strong>
          <select name="direction" aria-label="Direction">
            <option>Above</option>
            <option>Below</option>
          </select>
          <input
            aria-label="Alert price"
            name="targetPrice"
            type="number"
            min=".01"
            step=".01"
            required
            placeholder="Price ₹"
          />
          <button className="btn" disabled={busy}>
            Set alert
          </button>
        </form>
        {alerts.map((a) => (
          <div className="line row" key={a.id}>
            <code>
              {a.symbol} {a.above ? "≥" : "≤"} {money(a.price)}
            </code>
            <button
              disabled={busy}
              onClick={() => save("/alerts", { id: a.id }, "Alert removed")}
            >
              Remove
            </button>
          </div>
        ))}
      </section>
      <section className="card">
        <h3>Stock screener</h3>
        <div className="tools">
          <input
            aria-label="Filter stocks"
            type="search"
            placeholder="Find a stock"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <select aria-label="Movement" onChange={(e) => limit(e.target.value)}>
            <option>All</option>
            <option>Gainers</option>
            <option>Losers</option>
          </select>
          Sort by
          <select
            aria-label="Sort stocks"
            onChange={(e) => order(e.target.value)}
          >
            <option>Change</option>
            <option>Price</option>
            <option>Symbol</option>
          </select>
        </div>
        <div className="heat">
          {list.map((x) => (
            <button
              key={x.symbol}
              style={{
                background:
                  (x.change >= 0 ? green : red) +
                  Math.min(
                    85,
                    22 + Math.round(Math.abs(x.change) * 9),
                  ).toString(16),
              }}
              onClick={() => {
                select(x.symbol);
                document.querySelector(".terminal").scrollIntoView();
              }}
            >
              {x.symbol}
              <code>{money(x.price)}</code>
              <Delta n={x.change} />
            </button>
          ))}
        </div>
        {!list.length && <p>No matching shares.</p>}
      </section>
    </>
  );
}
