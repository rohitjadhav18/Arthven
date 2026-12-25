const path = require("node:path"),
  crypto = require("node:crypto");
require("dotenv").config({ path: path.join(__dirname, ".env"), quiet: true });
const express = require("express"),
  bcrypt = require("bcryptjs"),
  jwt = require("jsonwebtoken");
const secret = process.env.JWT_SECRET || crypto.randomBytes(48);
const prices = {
  RELIANCE: 211240,
  TCS: 319480,
  INFY: 155545,
  HDFCBANK: 152235,
  WIPRO: 57775,
  ONGC: 11680,
  KPITTECH: 26645,
  QUICKHEAL: 30855,
  "M&M": 77980,
  HUL: 51240,
  SBIN: 43020,
  ITC: 20790,
  TATAPOWER: 12415,
  BHARTIARTL: 54115,
};
const symbols = Object.keys(prices);
function quoteAt(symbol, step) {
  const x = step + symbols.indexOf(symbol) * 173;
  return Math.round(
    prices[symbol] *
      (1 +
        0.014 * Math.sin(x / 35) +
        0.007 * Math.cos(x / 12) +
        0.003 * Math.sin(x / 4) +
        0.0018 * Math.cos(x * 1.7) +
        0.001 * Math.sin(x * 2.8) +
        0.024 * Math.sin(x / 1573) +
        0.047 * Math.sin(x / 36193)),
  );
}
function market(history = false, now = Date.now()) {
  const tick = Math.floor(now / 15000);
  return symbols.map((symbol) => {
    const price = quoteAt(symbol, tick);
    return {
      symbol,
      price,
      change: 100 * (price / prices[symbol] - 1),
      history: history
        ? Array.from({ length: 121 }, (_, j) => quoteAt(symbol, tick - 120 + j))
        : undefined,
    };
  });
}
const intervals = { "1m": 4, "5m": 20, "15m": 60, "1H": 240, "1D": 5760 };
const cache = new Map();
function candles(symbol, interval, now) {
  const size = intervals[interval],
    tick = Math.floor(now / 15000);
  if (!symbols.includes(symbol) || !Object.hasOwn(intervals, interval))
    fail("Invalid market selection.");
  const key = symbol + interval;
  const end = Math.floor(tick / size) * size;
  let series = cache.get(key);
  if (series?.tick === tick) return series.rows;
  const rows = [];
  for (let start = end - size * 159; start <= end; start += size) {
    const old = series?.rows.find((row) => row.time === start * 15);
    if (old && start + size <= series.tick + 1) {
      rows.push(old);
      continue;
    }
    const open = quoteAt(symbol, start - 1) / 100;
    let high = open,
      low = open,
      close = open,
      volume = 0;
    for (let t = start; t <= Math.min(tick, start + size - 1); t++) {
      close = quoteAt(symbol, t) / 100;
      high = Math.max(high, close);
      low = Math.min(low, close);
      volume += Math.round(
        100 +
          900 *
            Math.abs(Math.sin(t * 1.753 + prices[symbol])) *
            (1 + 0.55 * Math.sin(t / 91) + 0.25 * Math.cos(t / 7300)),
      );
    }
    rows.push({ time: start * 15, open, high, low, close, volume });
  }
  cache.set(key, { tick, rows });
  return rows;
}
// Walk backwards through fills to exclude transfers from trading returns.
function performance(pulse, now) {
  const held = {},
    orders = pulse.orders;
  let flow = 0;
  for (const o of orders) {
    const n = o.side === "Buy" ? o.qty : -o.qty;
    held[o.symbol] = (held[o.symbol] || 0) + n;
    flow += n * o.price;
  }
  let i = 0;
  return Array.from({ length: 61 }, (_, j) => {
    const time = now - j * 60000;
    while (i < orders.length && orders[i].time > time) {
      const o = orders[i++],
        n = o.side === "Buy" ? o.qty : -o.qty;
      held[o.symbol] -= n;
      flow -= n * o.price;
    }
    return {
      time,
      value: Object.entries(held).reduce(
        (sum, [symbol, qty]) =>
          sum + qty * quoteAt(symbol, Math.floor(time / 15000)),
        -flow,
      ),
    };
  }).reverse();
}
function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}
function profileName(value) {
  if (typeof value !== "string") fail("Enter your full name.");
  const name = value.trim().replace(/\s+/gu, " ");
  if (!/\p{L}/u.test(name) || name.length > 70 || /[@<>\p{Cc}]/u.test(name))
    fail("Enter a name of up to 70 characters, without an email address.");
  return name;
}
function newPortfolio(name = "") {
  return {
    name,
    cash: 10000000,
    book: {},
    orders: [],
    transfers: [],
    watchlist: Object.keys(prices).slice(0, 7),
  };
}
async function store(file) {
  if (file) {
    const db = new (require("node:sqlite").DatabaseSync)(file);
    db.exec(
      "CREATE TABLE IF NOT EXISTS accounts(email TEXT PRIMARY KEY, password TEXT, data TEXT, rev INTEGER DEFAULT 0)",
    );
    return {
      add: (email, password, pulse) =>
        db
          .prepare(
            "INSERT OR IGNORE INTO accounts(email,password,data) VALUES (?,?,?)",
          )
          .run(email, password, JSON.stringify(pulse)).changes,
      get(email) {
        const row = db
          .prepare("SELECT * FROM accounts WHERE email=?")
          .get(email);
        if (row) return { ...row, pulse: JSON.parse(row.data) };
      },
      save: (email, rev, data) =>
        db
          .prepare(
            "UPDATE accounts SET data=?,rev=rev+1 WHERE email=? AND rev=?",
          )
          .run(JSON.stringify(data), email, rev).changes,
    };
  }
  const mongoose = require("mongoose");
  await mongoose.connect(process.env.MONGO_URL, {
    serverSelectionTimeoutMS: 6000,
  });
  const users = mongoose.connection.collection("users");
  await users.createIndex({ email: 1 }, { unique: true });
  return {
    add: async (email, password, pulse) =>
      (await users.insertOne({ email, password, pulse, createdAt: new Date() }))
        .acknowledged,
    get: (email) => users.findOne({ email }),
    save: async (email, rev, pulse) =>
      (
        await users.updateOne(
          { email, rev: rev ?? null },
          { $set: { pulse }, $inc: { rev: 1 } },
        )
      ).modifiedCount,
  };
}
function snapshot(pulse, quotes, now) {
  const holdings = Object.entries(pulse.book).map(
    ([symbol, { qty, cost }]) => ({
      symbol,
      qty,
      cost,
      value: qty * quotes.find((q) => q.symbol === symbol).price,
    }),
  );
  const today = new Date(now).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
  });
  const trades = pulse.orders.filter(
    (o) =>
      new Date(o.time).toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
      }) === today,
  );
  const positions = quotes
    .map(({ symbol, price }) => {
      let qty = 0,
        flow = 0;
      for (const o of trades)
        if (o.symbol === symbol) {
          const n = o.qty * (o.side === "Buy" ? 1 : -1);
          qty += n;
          flow += n * o.price;
        }
      return { symbol, qty, flow, pnl: qty * price - flow };
    })
    .filter((p) => trades.some((o) => o.symbol === p.symbol));
  return {
    ...pulse,
    quotes,
    holdings,
    positions,
    performance: performance(pulse, now),
  };
}
async function createApp(file, clock = Date.now) {
  const accounts = await store(file),
    app = express(),
    api = express.Router();
  app.disable("x-powered-by");
  app.get("/health", (req, res) => res.json({ status: "ok" }));
  app.use("/api", api);
  if (process.env.CLIENT_ORIGIN)
    api.use(require("cors")({ origin: process.env.CLIENT_ORIGIN }));
  api.use(express.json({ limit: "4kb" }));
  api.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  api.get("/candles/:symbol/:interval", (req, res) =>
    res.json(candles(req.params.symbol, req.params.interval, clock())),
  );
  api.get("/market", (req, res) => res.json(market(true, clock())));
  api.post(["/login", "/signup"], async (req, res) => {
    const { email: input, password } = req.body || {};
    if (
      typeof input !== "string" ||
      !/^\S+@[^@\s]+\.\S+$/.test(input.trim()) ||
      input.length > 254 ||
      typeof password !== "string" ||
      !password
    )
      fail("Enter a valid email and password.");
    const email = input.trim().toLowerCase();
    let key = email;
    if (req.path === "/signup") {
      if (password.length < 8 || Buffer.byteLength(password) > 72)
        fail("Use at least 8 characters and at most 72 bytes.");
      const portfolio = newPortfolio(profileName(req.body.name));
      if (
        !(await accounts.add(email, await bcrypt.hash(password, 12), portfolio))
      )
        fail("Email already registered.", 409);
    } else {
      const user =
        (await accounts.get(email)) || (await accounts.get(input.trim()));
      if (!user || !(await bcrypt.compare(password, user.password)))
        fail("Incorrect email or password.", 401);
      key = user.email;
    }

    res.json({ token: jwt.sign({ email: key }, secret, { expiresIn: "1d" }) });
  });
  api.use(async (req, res, next) => {
    let email;
    try {
      email = jwt.verify(
        req.headers.authorization?.split(" ")[1],
        secret,
      ).email;
    } catch {
      fail("Please sign in again.", 401);
    }
    if (typeof email !== "string") fail("Invalid session.", 401);
    const user = await accounts.get(email);
    if (!user) fail("Please sign in again.", 401);
    const pulse = user.pulse || newPortfolio();
    pulse.name ??= user.name || "";
    const now = clock(),
      quotes = market(false, now);
    pulse.alerts ??= [];
    if (req.method === "GET") {
      const result = { ...snapshot(pulse, quotes, now) };
      if (req.path === "/account") return res.json(result);
      if (
        ["/holdings", "/positions", "/orders", "/watchlist", "/funds"].includes(
          req.path,
        )
      )
        return res.json(
          req.path === "/funds"
            ? { cash: pulse.cash, transfers: pulse.transfers }
            : result[req.path.slice(1)],
        );
    }
    if (req.method !== "POST") return next();
    const { symbol, qty, side, amount, price } = req.body || {},
      time = now;
    const quote = quotes.find((q) => q.symbol === symbol);
    switch (req.path) {
      case "/alerts": {
        const { id, above } = req.body || {};
        if (id) {
          pulse.alerts = pulse.alerts.filter((a) => a.id !== id);
          break;
        }
        if (
          !quote ||
          !Number.isSafeInteger(price) ||
          price < 1 ||
          typeof above !== "boolean" ||
          pulse.alerts.length >= 30
        )
          fail("Enter a valid price. Maximum 30 alerts.");
        pulse.alerts.push({ id: crypto.randomUUID(), symbol, price, above });
        break;
      }
      case "/profile":
        pulse.name = profileName(req.body?.name);
        break;
      case "/funds":
        if (
          !Number.isSafeInteger(amount) ||
          !amount ||
          Math.abs(amount) > 100000000 ||
          pulse.cash + amount < 0 ||
          pulse.cash + amount > 1e10
        )
          fail("Check your balance and amount. Maximum ₹10 lakh per transfer.");
        pulse.cash += amount;
        pulse.transfers.unshift({ amount, time });
        break;
      case "/watchlist":
        if (!quote) fail("Unknown symbol.");
        pulse.watchlist = pulse.watchlist.includes(symbol)
          ? pulse.watchlist.filter((s) => s !== symbol)
          : [...pulse.watchlist, symbol];
        break;
      case "/orders": {
        if (
          !quote ||
          !Number.isSafeInteger(qty) ||
          qty < 1 ||
          qty > 100000 ||
          !["Buy", "Sell"].includes(side)
        )
          fail("Invalid order.");
        if (price !== quote.price)
          fail("Price changed. Review the new quote and retry.", 409);
        const total = qty * price,
          h = pulse.book[symbol] || { qty: 0, cost: 0 };
        if (side === "Buy") {
          if (total > pulse.cash) fail("Insufficient cash.");
          pulse.cash -= total;
          h.cost += total;
          h.qty += qty;
        } else {
          if (qty > h.qty) fail("Cannot sell more shares than you own.");
          pulse.cash += total;
          h.cost -= Math.round((h.cost * qty) / h.qty);
          h.qty -= qty;
        }
        if (h.qty) pulse.book[symbol] = h;
        else delete pulse.book[symbol];
        pulse.orders.unshift({ symbol, qty, price, side, time });
        break;
      }
      default:
        return next();
    }
    if (!(await accounts.save(email, user.rev, pulse)))
      fail("Account changed. Review and retry.", 409);
    res.json({ ...snapshot(pulse, quotes, now) });
  });
  api.use((req, res) =>
    res.status(404).json({ message: "Unknown API route." }),
  );
  api.use((err, req, res, next) => {
    const code = err.code === 11000 ? 409 : err.status || 500;
    res.status(code).json({
      message:
        code === 500
          ? "Account service unavailable."
          : err.code === 11000
            ? "Email already registered."
            : err.type
              ? "Invalid request."
              : err.message,
    });
  });
  if (!process.argv.includes("--dev")) {
    const root = path.resolve(__dirname, "../frontend/dist");
    app.use(express.static(root));
    app.get("/{*rest}", (req, res) => res.sendFile("index.html", { root }));
  }
  return app;
}
module.exports = createApp;
if (require.main === module)
  (async () => {
    const app = await createApp(
      process.argv.includes("--local")
        ? path.join(__dirname, "paper.sqlite")
        : undefined,
    );
    const host =
      process.env.HOST ||
      (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");
    const root = path.resolve(__dirname, "../frontend"),
      port = Number(process.env.PORT || 4178);
    const server = require("node:http").createServer(app);
    if (process.argv.includes("--dev")) {
      const { createServer } =
        await import("../frontend/node_modules/vite/dist/node/index.js");
      app.use(
        (
          await createServer({
            root,
            server: {
              middlewareMode: true,
              hmr: { server },
              fs: { allow: [root] },
            },
          })
        ).middlewares,
      );
    }
    server.on("error", (e) => {
      if (e.code === "EADDRINUSE" && !process.env.PORT && !retried) {
        retried = true;
        server.listen(0, "127.0.0.1");
        return;
      }
      process.stderr.write(
        e.code === "EADDRINUSE"
          ? "Port " + port + " is busy. Set PORT in Backend/.env.\n"
          : "Unable to start server.\n",
      );
      process.exit(1);
    });
    let retried = false;
    server.once("listening", () =>
      process.stdout.write(
        "Arthven running at http://127.0.0.1:" + server.address().port + "\n",
      ),
    );
    server.listen(port, host);
  })().catch((err) => {
    process.stderr.write(
      "Startup failed (" +
        err.name +
        "). Check MongoDB or run npm run local.\n",
    );
    process.exit(1);
  });
