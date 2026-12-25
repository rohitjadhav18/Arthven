import { useState, useEffect, useRef } from "react";
import { Link, NavLink } from "react-router-dom";
import { Brand, money, Delta, api, useFeed, Loader } from "./shared";
import {
  ArrowLeft,
  LayoutDashboard,
  ChartNoAxesCombined,
  ClipboardList,
  BriefcaseBusiness,
  ChartCandlestick,
  Wallet,
  Calculator as Calc,
  Settings,
} from "lucide-react";
const icons = [
  LayoutDashboard,
  ChartNoAxesCombined,
  ClipboardList,
  BriefcaseBusiness,
  ChartCandlestick,
  Wallet,
  Calc,
  Settings,
];
export const pages = [
  "dashboard",
  "markets",
  "orders",
  "holdings",
  "positions",
  "funds",
  "apps",
  "settings",
];
const date = (t) =>
  new Date(t).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "short",
    timeStyle: "medium",
  });
function Table({ headers, rows, empty }) {
  return (
    <div className="table">
      {rows.length > 0 && (
        <table>
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((v, j) => (
                  <td key={headers[j]}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!rows.length && <p className="empty">{empty}</p>}
    </div>
  );
}
function Calculator({ quotes }) {
  const [index, select] = useState(0),
    [amount, set] = useState("10000");
  const q = quotes[index],
    qty = Math.floor((Math.max(0, Number(amount)) * 100) / q.price);
  return (
    <div className="card">
      <h3>Share calculator</h3>
      <label>
        Equity
        <select value={index} onChange={(e) => select(e.target.value)}>
          {quotes.map(({ symbol }, i) => (
            <option key={symbol} value={i}>
              {symbol}
            </option>
          ))}
        </select>
      </label>
      <label>
        Budget (₹)
        <input
          type="number"
          min="0"
          value={amount}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <p>
        At <code>{money(q.price)}</code> you can buy <code>{qty}</code> shares
        for <code>{money(qty * q.price)}</code>.
      </p>
    </div>
  );
}
import { lazy, Suspense } from "react";
import { Portfolio, Export } from "./Portfolio";
const Markets = lazy(() => import("./Markets"));
function Drawer({ initial, close, symbol, data, save, busy, issue }) {
  const modal = useRef(null);
  const [side, select] = useState(initial),
    [qty, set] = useState("1");
  const q = data.quotes.find((x) => x.symbol === symbol);
  const held = data.book[symbol]?.qty || 0;
  useEffect(() => {
    modal.current.showModal();
  }, []);
  return (
    <dialog ref={modal} onCancel={close} aria-label="Order ticket">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await save(
              "/orders",
              { side, symbol, qty: Number(qty), price: q.price },
              side + " order filled",
            )
          )
            close(true);
        }}
      >
        <div className="row">
          <h2>{symbol}</h2>
          <button type="button" aria-label="Close" onClick={close}>
            ✕
          </button>
        </div>
        <p>Simulated market order</p>
        <div className="tabs">
          {["Buy", "Sell"].map((s) => (
            <button
              type="button"
              key={s}
              onClick={() => select(s)}
              className={side === s ? "active" : ""}
            >
              {s}
            </button>
          ))}
        </div>
        <label>
          Quantity
          <input
            type="number"
            min="1"
            max="100000"
            required
            value={qty}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        {[
          ["Quote", money(q.price)],
          ["Shares held", held],
          ["Cash", money(data.cash)],
          ["Order value", money(q.price * qty)],
        ].map(([k, v]) => (
          <div key={k} className="line row">
            {k}
            <code>{v}</code>
          </div>
        ))}
        <p role="alert">{issue}</p>
        <button disabled={busy} className={"btn " + side}>
          {busy ? "Submitting…" : side + " " + symbol}
        </button>
      </form>
    </dialog>
  );
}
export default function Pulse({ page, logout }) {
  const [data, set, error] = useFeed("/account", logout);
  const [search, filter] = useState(""),
    [all, show] = useState(false),
    [symbol, open] = useState(""),
    [busy, wait] = useState(false),
    [toast, notify] = useState(""),
    [amount, setAmount] = useState("");
  const [dense, compact] = useState(localStorage.getItem("dense") === "yes");
  const [issue, warn] = useState("");
  useEffect(() => {
    const id = setTimeout(() => notify(""), 3500);
    return () => clearTimeout(id);
  }, [toast]);
  async function save(route, body, message) {
    wait(true);
    warn("");
    try {
      set(await api(route, body));
      notify(message);
      return true;
    } catch (e) {
      if (e.status === 401) logout();
      else {
        warn(e.message);
        if (e.status === 409)
          try {
            set(await api("/account"));
          } catch {
            warn("Could not refresh your account.");
          }
      }
      return false;
    } finally {
      wait(false);
    }
  }
  const initial = useRef("Buy"),
    fired = useRef(new Set());
  useEffect(() => {
    if (!data) return;
    const messages = [];
    for (const a of data.alerts || []) {
      const price = data.quotes.find((x) => x.symbol === a.symbol)?.price;
      if (a.above ? price >= a.price : price <= a.price) {
        if (!fired.current.has(a.id))
          messages.push(a.symbol + " reached " + money(price));
        fired.current.add(a.id);
      } else fired.current.delete(a.id);
    }
    if (messages.length) notify(messages.join(" · "));
  }, [data]);
  if (!data) return <Loader error={error} />;
  const {
    cash,
    holdings,
    quotes,
    watchlist,
    positions,
    orders,
    transfers,
    name,
  } = data;
  const value = holdings.reduce((s, h) => s + h.value, 0),
    cost = holdings.reduce((s, h) => s + h.cost, 0);
  const list = quotes.filter(
    (q) =>
      (all || watchlist.includes(q.symbol)) &&
      q.symbol.includes(search.trim().toUpperCase()),
  );
  const orderTable = (items) => (
    <Table
      headers={["Symbol", "Side", "Qty", "Price", "Filled (IST)"]}
      rows={items.map((o) => [
        o.symbol,
        <strong key="side" className={o.side === "Buy" ? "up" : "down"}>
          {o.side}
        </strong>,
        o.qty,
        money(o.price),
        date(o.time),
      ])}
      empty="Select a symbol in your watchlist to place your first order."
    />
  );
  function ticket(s, side = "Buy") {
    initial.current = side;
    warn("");
    notify("");
    open(s);
  }
  return (
    <div className={"pulse " + (dense ? "dense" : "")}>
      <aside>
        <Brand pulse />
        <nav aria-label="Trading desk">
          {pages.map((p, i) => {
            const Icon = icons[i];
            return (
              <NavLink to={"/" + p} key={p}>
                <Icon size={18} />
                {p}
              </NavLink>
            );
          })}
        </nav>
        <Link className="home-link" to="/">
          <ArrowLeft size={17} aria-hidden="true" />
          Arthven home
        </Link>
      </aside>
      <div className="workspace">
        <div className="top row">
          <Brand compact />
          <span className="deskTitle">Trading desk</span>
          <small className="badge">● Paper trading</small>
          <Link className="identity" to="/settings">
            <b>
              {name
                ? name
                    .split(" ")
                    .slice(0, 2)
                    .map((w) => Array.from(w)[0])
                    .join("")
                    .toUpperCase()
                : "+"}
            </b>
            <span>{name || "Add your name"}</span>
          </Link>
          <button onClick={logout}>Log out</button>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="desk">
          <section className="watch card">
            <div className="row">
              <h3>{all ? "All symbols" : "Watchlist"}</h3>
              <button onClick={() => show(!all)}>
                {all ? "Watchlist" : "Browse all"}
              </button>
            </div>
            <input
              aria-label="Search symbols"
              type="search"
              placeholder="Search symbols"
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
            {list.map((q) => (
              <div className="quote" key={q.symbol}>
                <button
                  className="star"
                  disabled={busy}
                  aria-label={"Toggle " + q.symbol}
                  aria-pressed={watchlist.includes(q.symbol)}
                  onClick={() =>
                    save(
                      "/watchlist",
                      { symbol: q.symbol },
                      "Watchlist updated",
                    )
                  }
                >
                  {watchlist.includes(q.symbol) ? "★" : "☆"}
                </button>
                <button className="row" onClick={() => ticket(q.symbol)}>
                  {q.symbol}
                  <span>
                    <code>{money(q.price)}</code>
                    <Delta key="delta" n={q.change} />
                  </span>
                </button>
              </div>
            ))}
            {!list.length && (
              <p>No symbols here. Try another search or browse all.</p>
            )}
            <small>Choose a symbol to buy or sell. Quotes are simulated.</small>
          </section>
          <main key={page}>
            <h1>
              {page === "dashboard"
                ? name
                  ? "Hello, " + name.split(" ")[0] + "."
                  : "Your portfolio"
                : page}
            </h1>
            {page === "dashboard" && (
              <>
                <div className="grid">
                  {[
                    ["Total equity", money(cash + value)],
                    ["Available cash", money(cash)],
                    [
                      "Unrealised P&L",
                      <Delta key="delta" n={value - cost} cash />,
                    ],
                  ].map(([label, v]) => (
                    <div key={label} className="card metric">
                      <small>{label}</small>
                      <div>{v}</div>
                    </div>
                  ))}
                </div>
                <Portfolio data={data} />
                <section className="card">
                  <div className="row">
                    <h3>Recent orders</h3>
                    <Link to="/orders">View all →</Link>
                  </div>
                  {orderTable(orders.slice(0, 4))}
                </section>
              </>
            )}
            {page === "markets" && (
              <Suspense fallback={<Loader />}>
                <Markets {...{ data, ticket, save, busy }} />
              </Suspense>
            )}
            {page === "orders" && (
              <>
                <Export {...{ orders, transfers }} />
                {orderTable(orders)}
              </>
            )}
            {page === "holdings" && (
              <Table
                headers={["Symbol", "Qty", "Avg. cost", "Value", "P&L"]}
                rows={holdings.map((h) => [
                  <button key="trade" onClick={() => ticket(h.symbol)}>
                    {h.symbol}
                  </button>,
                  h.qty,
                  money(h.cost / h.qty),
                  money(h.value),
                  <Delta key="delta" cash n={h.value - h.cost} />,
                ])}
                empty="Buy shares from the watchlist to build your portfolio."
              />
            )}
            {page === "positions" && (
              <>
                <p>Today’s trades · Indian Standard Time</p>
                <Table
                  headers={["Symbol", "Net qty", "Net spend", "Day P&L"]}
                  rows={positions.map((p) => [
                    p.symbol,
                    p.qty,
                    money(p.flow),
                    <Delta key="delta" cash n={p.pnl} />,
                  ])}
                  empty="No trades today."
                />
              </>
            )}
            {page === "funds" && (
              <>
                <form
                  className="card"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const sign =
                      e.nativeEvent.submitter.value === "Add" ? 1 : -1;
                    if (
                      await save(
                        "/funds",
                        { amount: sign * Math.round(amount * 100) },
                        "Balance updated",
                      )
                    )
                      setAmount("");
                  }}
                >
                  <small>Available virtual cash</small>
                  <h2>
                    <code>{money(cash)}</code>
                  </h2>
                  <label>
                    Amount (₹)
                    <input
                      type="number"
                      min=".01"
                      step=".01"
                      max="1000000"
                      required
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                  </label>
                  <div className="actions">
                    <button className="btn" value="Add" disabled={busy}>
                      Add funds
                    </button>
                    <button
                      className="btn outline"
                      value="Withdraw"
                      disabled={busy}
                    >
                      Withdraw
                    </button>
                  </div>
                </form>
                <Table
                  headers={["Time (IST)", "Transfer"]}
                  rows={transfers.map((t) => [
                    date(t.time),
                    <Delta key="delta" cash n={t.amount} />,
                  ])}
                  empty="No transfers yet."
                />
              </>
            )}
            {page === "apps" && <Calculator quotes={quotes} />}
            {page === "settings" && (
              <div className="card">
                <h3>Personal details</h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    save(
                      "/profile",
                      { name: new FormData(e.currentTarget).get("name") },
                      "Name saved",
                    );
                  }}
                >
                  <label>
                    Full name
                    <input
                      name="name"
                      autoComplete="name"
                      defaultValue={name}
                      required
                      maxLength={70}
                    />
                  </label>
                  <button className="btn" disabled={busy}>
                    Save name
                  </button>
                </form>
                <label>
                  <input
                    type="checkbox"
                    checked={dense}
                    onChange={(e) => {
                      compact(e.target.checked);
                      localStorage.setItem(
                        "dense",
                        e.target.checked ? "yes" : "no",
                      );
                    }}
                  />{" "}
                  Compact watchlist and tables on this browser
                </label>
                <Link to="/support">Help centre →</Link>
              </div>
            )}
          </main>
        </div>
      </div>
      {symbol && (
        <Drawer
          initial={initial.current}
          close={(success) => {
            open("");
            if (success !== true) warn("");
          }}
          symbol={symbol}
          data={data}
          busy={busy}
          save={save}
          issue={issue}
        />
      )}
      {issue && !symbol && (
        <button role="alert" className="toast" onClick={() => warn("")}>
          {issue} ✕
        </button>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
