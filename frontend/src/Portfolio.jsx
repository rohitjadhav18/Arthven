import { Link } from "react-router-dom";
import { money, Delta } from "./shared";
export function Export({ orders, transfers }) {
  function download() {
    const rows = [...orders, ...transfers]
      .sort((a, b) => b.time - a.time)
      .map((o) =>
        [
          new Date(o.time).toISOString(),
          o.side || (o.amount > 0 ? "Deposit" : "Withdrawal"),
          o.symbol || "",
          o.qty || "",
          o.price ? (o.price / 100).toFixed(2) : "",
          (
            (o.amount ?? o.qty * o.price * (o.side === "Buy" ? -1 : 1)) / 100
          ).toFixed(2),
        ].join(","),
      );
    const url = URL.createObjectURL(
      new Blob(
        [
          [
            "UTC,Action,Symbol,Quantity,Price INR,Cash change INR",
            ...rows,
          ].join("\r\n"),
        ],
        { type: "text/csv" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "arthven-transactions.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <button className="btn" onClick={download}>
      Export transactions CSV
    </button>
  );
}
export function Portfolio({ data }) {
  const { performance: points, holdings, cash } = data;
  const values = points.map((p) => p.value),
    lo = Math.min(...values, 0),
    hi = Math.max(...values, 0);
  const y = (v) => (hi === lo ? 60 : 110 - (100 * (v - lo)) / (hi - lo));
  const path = values.map((v, i) => i * 10 + "," + y(v)).join(" ");
  let offset = 0;
  const assets = [{ symbol: "Cash", value: cash }, ...holdings],
    total = assets.reduce((s, h) => s + h.value, 0);
  const colors = assets.map(
    (_, i) =>
      ["#790b13", "#c69c5b", "#498273", "#ab6578", "#687fa0"][i] ||
      "hsl(" + i * 119 + " 36% 51%)",
  );
  const stops = assets.map((h, i) => {
    const start = offset;
    offset += (100 * h.value) / (total || 1);
    return colors[i] + " " + start + "% " + offset + "%";
  });
  return (
    <>
      <section className="card">
        <div className="row">
          <h3>Trading P&L</h3>
          <Delta n={values.at(-1)} cash />
        </div>
        <small>Last hour · Excludes transfers</small>
        <svg
          className="history"
          viewBox="0 0 600 120"
          preserveAspectRatio="none"
          role="img"
          aria-label="Trading gains and losses for the last hour"
        >
          <path
            d={"M0 " + y(0) + "h600"}
            stroke="#baa395"
            strokeDasharray="4 4"
          />
          <polyline
            points={path}
            stroke="#790b13"
            strokeWidth="2.5"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
          {points.map((p, i) => (
            <rect
              key={p.time}
              x={i * 10 - 5}
              width="10"
              height="120"
              fill="transparent"
            >
              <title>
                {new Date(p.time).toLocaleTimeString()} · {money(p.value)}
              </title>
            </rect>
          ))}
        </svg>
        <div className="row">
          <small>Low {money(Math.min(...values))}</small>
          <small>High {money(Math.max(...values))}</small>
        </div>
      </section>
      <section className="card">
        <div className="row">
          <h3>Allocation</h3>
          <Link to="/holdings">Holdings →</Link>
        </div>
        <div className="allocation">
          <div
            className="ring"
            style={{
              background: total
                ? "conic-gradient(" + stops.join(",") + ")"
                : "#ded6cc",
            }}
          />
          <div>
            {assets.map((h, i) => (
              <div key={h.symbol} className="row line">
                <span
                  style={{
                    borderLeft: "5px solid " + colors[i],
                    paddingLeft: 8,
                  }}
                >
                  {h.symbol}
                </span>
                <code>{((100 * h.value) / (total || 1)).toFixed(1)}%</code>
                <code>{money(h.value)}</code>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
