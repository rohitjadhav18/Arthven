const test = require("node:test"),
  assert = require("node:assert/strict");
const create = require("./index");
test("private paper accounts, order execution, balances and watchlist", async (t) => {
  const server = (await create(":memory:", () => 1700000000000)).listen(
    0,
    "127.0.0.1",
  );
  await require("node:events").once(server, "listening");
  t.after(() => server.close());
  let token = "";
  async function call(path, body, status = 200) {
    const res = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/" + path,
      {
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        method: body ? "POST" : "GET",
        body: body ? JSON.stringify(body) : undefined,
      },
    );
    const json = await res.json();
    assert.equal(res.status, status, path + " " + json.message);
    return json;
  }
  const user = {
    name: "Nisha Rao",
    email: "one@example.test",
    password: "Test-account-321",
  };
  await call("account", null, 401);
  await call("signup", { ...user, name: " " }, 400);
  await call("signup", user);
  await call("signup", user, 409);
  await call("login", { ...user, password: "bad" }, 401);
  token = (await call("login", user)).token;
  assert.equal((await call("account")).name, user.name);
  await call("profile", { name: "Nisha K Rao" });
  assert.equal((await call("account")).name, "Nisha K Rao");
  const { cash, quotes, watchlist } = await call("account");
  const { symbol, price } = quotes[0];
  for (const frame of ["1m", "5m", "15m", "1H", "1D"]) {
    const rows = await call("candles/" + symbol + "/" + frame);
    assert.equal(rows.length, 160);
    assert.equal(rows.at(-1).close, price / 100);
    assert.ok(
      rows.every(
        (b) =>
          b.high >= Math.max(b.open, b.close) &&
          b.low <= Math.min(b.open, b.close) &&
          b.volume > 0,
      ),
    );
  }
  await call("candles/UNKNOWN/5m", null, 400);
  await call("alerts", { symbol, price: -1, above: true }, 400);
  const saved = await call("alerts", { symbol, price, above: true });
  assert.equal((await call("account")).alerts[0].price, price);
  await call("alerts", { id: saved.alerts[0].id });
  assert.deepEqual((await call("account")).alerts, []);
  const buy = { symbol, price, qty: 2, side: "Buy" };
  await call("orders", { ...buy, qty: -1 }, 400);
  await call("orders", { ...buy, qty: 99999 }, 400);
  await call("orders", { ...buy, price: 1 }, 409);
  await call("orders", { ...buy, side: "Sell" }, 400);
  assert.equal((await call("orders", buy)).cash, cash - 2 * price);
  assert.equal((await call("holdings"))[0].qty, 2);
  await call("orders", { ...buy, side: "Sell", qty: 1 });
  assert.equal((await call("positions"))[0].qty, 1);
  assert.equal((await call("orders")).length, 2);
  await call("funds", { amount: -cash }, 400);
  await call("funds", { amount: 123 });
  await call("funds", { amount: -23 });
  assert.equal((await call("account")).performance.at(-1).value, 0);
  assert.equal((await call("funds")).cash, cash - price + 100);
  await call("watchlist", { symbol });
  assert.equal((await call("watchlist")).length, watchlist.length - 1);
  token = (await call("signup", { ...user, email: "two@example.test" })).token;
  assert.deepEqual(await call("orders"), []);
  assert.equal((await call("funds")).cash, cash);
});
test("legacy account saves a name without changing its portfolio", async (t) => {
  const { DatabaseSync } = require("node:sqlite");
  const fs = require("node:fs");
  const dir = fs.mkdtempSync(
    require("node:path").join(require("node:os").tmpdir(), "folio-test-"),
  );
  const file = dir + "/account.sqlite";
  const db = new DatabaseSync(file);
  db.exec(
    "CREATE TABLE accounts(email TEXT PRIMARY KEY, password TEXT, data TEXT, rev INTEGER DEFAULT 0)",
  );
  const email = "legacy@example.test",
    password = "example-password";
  db.prepare("INSERT INTO accounts(email,password,data) VALUES(?,?,?)").run(
    email,
    await require("bcryptjs").hash(password, 4),
    JSON.stringify({
      cash: 12345,
      book: {},
      orders: [],
      transfers: [],
      watchlist: ["INFY"],
    }),
  );
  db.close();
  const server = (await create(file)).listen(0, "127.0.0.1");
  await require("node:events").once(server, "listening");
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port + "/api/";
  const headers = { "Content-Type": "application/json" };
  async function post(route, body) {
    const response = await fetch(url + route, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    assert.equal(response.status, 200);
    return response.json();
  }
  headers.Authorization =
    "Bearer " + (await post("login", { email, password })).token;
  await post("profile", { name: "Rohit Jadhav" });
  const account = await (await fetch(url + "account", { headers })).json();
  assert.equal(account.name, "Rohit Jadhav");
  assert.equal(account.cash, 12345);
  assert.deepEqual(account.watchlist, ["INFY"]);
});
