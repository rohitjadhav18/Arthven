import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import create from "../Backend/index.js";
import { once } from "node:events";
const server = (await create(":memory:", () => 1700000000000)).listen(
  0,
  "127.0.0.1",
);
await once(server, "listening");
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const baseURL = "http://127.0.0.1:" + server.address().port;
  for (const width of [1440, 375]) {
    const page = await browser.newPage({
      baseURL,
      viewport: { width, height: 900 },
      isMobile: width === 375,
      hasTouch: width === 375,
    });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (["error", "warning"].includes(m.type())) errors.push(m.text());
    });

    const button = (name) =>
      page
        .getByRole("button", { name, exact: true })
        [width === 375 ? "tap" : "click"]();
    async function checkHeader() {
      const link = page.locator("header .actions .btn");
      await link.waitFor();
      const check = async () =>
        assert.ok(
          await link.evaluate((el) => {
            const css = getComputedStyle(el);
            const luminance = (color) =>
              color
                .match(/\d+/g)
                .slice(0, 3)
                .map((v) => v / 255)
                .map((x) =>
                  x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4,
                )
                .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
            const a = luminance(css.color),
              b = luminance(css.backgroundColor);
            return (
              el.innerText.trim() &&
              el.scrollWidth <= el.clientWidth + 1 &&
              (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5
            );
          }),
          "Header action contrast on " + page.url(),
        );
      await check();
      await link.hover();
      await page.waitForTimeout(230);
      await check();
      await page.mouse.move(0, 0);
    }
    async function checkGuide() {
      await page.locator(".feature").first().waitFor();
      assert.equal(await page.locator(".feature").count(), 3);
      assert.ok(
        await page
          .locator(".feature")
          .evaluateAll((cards) =>
            cards.every((card) =>
              ["Top", "Bottom", "Right", "Left"].every(
                (side) =>
                  parseFloat(getComputedStyle(card)["padding" + side]) >= 20,
              ),
            ),
          ),
      );
    }
    async function visit(path) {
      await page.goto("/" + path, { waitUntil: "domcontentloaded" });
      await page.locator("main").waitFor();
      await page.evaluate(() => document.fonts.ready);
      if (
        process.env.PREVIEW &&
        [
          "",
          "signup",
          "dashboard",
          "markets",
          "settings",
          "products",
          "pricing",
          "login",
        ].includes(path)
      ) {
        await page.waitForTimeout(750);
        await page.screenshot({
          path:
            process.env.PREVIEW +
            "/" +
            (page.url().endsWith("/login") ? "login" : path || "home") +
            width +
            ".png",
        });
      }
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
        "overflow " + path + " " + width,
      );
    }
    for (const path of [
      "",
      "about",
      "products",
      "pricing",
      "support",
      "missing",
      "login",
      "signup",
    ]) {
      await visit(path);
      await checkHeader();
      if (!path || path === "products") await checkGuide();
      if (path === "support") {
        for (const item of await page.locator("details").all()) {
          await item.locator("summary").click();
          assert.ok(await item.locator("p").isVisible());
          await item.locator("summary").click();
        }
      }
      if (path === "missing") {
        await page.getByRole("heading", { name: "404" }).waitFor();
        await page.getByText("Return home").click();
        await page.waitForURL(baseURL + "/");
      }
      if (path === "about") {
        await page.locator("main a").click();
        await page.waitForURL("**/products");
      }
      if (path === "pricing") {
        await page.locator("main a").click();
        await page.waitForURL("**/signup");
      }
      if (path === "") {
        await page.locator(".chart").waitFor();
        await button("View INFY chart");
        await page
          .locator("#market .active")
          .getByText("INFY", { exact: true })
          .or(page.locator("#market .active").filter({ hasText: "INFY" }))
          .first()
          .waitFor();
        await button("TCS");
        await page
          .getByRole("button", { name: "TCS" })
          .and(page.locator(".active"))
          .waitFor();
      }
    }
    const credentials = async () => {
      if (page.url().endsWith("/signup"))
        await page.getByLabel("Full name").fill("Nisha Rao");
      await page.getByLabel("Email").fill(width + "@example.test");
      await page
        .getByLabel("Password", { exact: true })
        .fill("Example-password-42");
    };
    await credentials();
    await button("Show password");
    assert.equal(await page.locator("#password").getAttribute("type"), "text");
    await button("Hide password");
    assert.ok(await page.locator("meter").isVisible());
    await button("Create account");
    await page.waitForURL("**/dashboard");
    await page
      .locator(width > 1150 ? "aside .home-link" : ".top .brand")
      .click();
    await page.waitForURL(baseURL + "/");
    await checkHeader();
    await checkGuide();
    if (process.env.PREVIEW) {
      await page.waitForTimeout(900);
      await page.screenshot({
        path: process.env.PREVIEW + "/signed" + width + ".png",
      });
    }
    if (width < 900) {
      await button("Menu");
      await page.keyboard.press("Escape");
      await page.locator("header nav").waitFor({ state: "hidden" });
    }
    await page.locator("header .return-link").click();
    await page.getByText("Nisha Rao", { exact: true }).first().waitFor();
    for (const path of ["about", "pricing", "support", "products", "missing"]) {
      await page.goto("/" + path);
      await checkHeader();
    }
    for (const path of [
      "dashboard",
      "markets",
      "apps",
      "settings",
      "positions",
      "orders",
      "holdings",
      "funds",
    ])
      await visit(path);
    await page.getByText("Nisha Rao", { exact: true }).first().waitFor();
    assert.equal(
      await page
        .locator("body")
        .innerText()
        .then((t) => t.includes("@example.test")),
      false,
    );
    await visit("apps");
    await page
      .getByRole("combobox", { name: "Equity" })
      .selectOption({ label: "INFY" });
    await page.getByLabel("Budget (₹)").fill("5000");
    assert.equal(await page.locator("main p code").nth(1).innerText(), "3");
    await visit("markets");
    await page.locator(".ohlc").filter({ hasText: "Vol" }).waitFor();
    await page.getByLabel("Movement").selectOption("Gainers");
    assert.equal(await page.locator(".heat .down").count(), 0);
    await page.getByLabel("Movement").selectOption("All");
    await page.getByLabel("Sort stocks").selectOption("Symbol");
    assert.equal(await page.locator(".heat button").count(), 14);
    await page.getByLabel("Filter stocks").fill("m&m");
    assert.equal(await page.locator(".heat button").count(), 1);
    await page.locator(".heat button").click();
    assert.equal(await page.getByLabel("Chart symbol").inputValue(), "M&M");
    await page.getByLabel("Chart symbol").selectOption("RELIANCE");
    for (const v of ["1m", "15m", "1H", "5m"]) {
      const response = page.waitForResponse(
        (r) => r.url().endsWith("/RELIANCE/" + v) && r.ok(),
      );
      await button(v);
      await response;
    }
    await page.getByLabel("Chart type").selectOption("Line");
    await page.getByLabel("Chart type").selectOption("Candles");
    await page.locator(".plot canvas").first().waitFor();
    await page.waitForTimeout(350);
    await button("Horizontal");
    await page.locator(".plot").click({ position: { x: 100, y: 100 } });
    await button("Undo");
    await button("Trend");
    await page.locator(".plot").click({ position: { x: 60, y: 80 } });
    await page.locator(".plot").click({ position: { x: 150, y: 145 } });
    await button("Undo");
    await button("Dark");
    await button("RSI");
    await button("MACD");
    await button("SMA");
    await page.getByLabel("Chart type").selectOption("Area");
    await button("1D");
    await button("Full screen");
    await button("Exit full screen");
    await page.getByLabel("Alert price").fill("1");
    await button("Set alert");
    await page.getByText(/RELIANCE reached/).waitFor();
    await button("Remove");
    await page.locator(".terminal .Buy").click();
    await button("Close");
    await page.locator(".terminal .Sell").click();
    await page.getByRole("button", { name: "Sell RELIANCE" }).waitFor();
    await button("Close");
    await visit("funds");
    await button("Browse all");
    await button("Toggle ITC");
    await button("Watchlist");
    await page.getByRole("button", { name: "Toggle ITC" }).waitFor();
    await page.getByLabel("Amount").fill("100");
    await button("Add funds");
    await page.getByText("₹1,00,100.00", { exact: true }).waitFor();
    await page.getByLabel("Amount").fill("100");
    await button("Withdraw");
    await page.getByText("₹1,00,000.00", { exact: true }).waitFor();
    await page.getByLabel("Search symbols").fill("infy");
    assert.equal(await page.locator(".quote").count(), 1);
    for (const side of ["Buy", "Sell"]) {
      await page.locator(".quote .row").click();
      await button(side);
      await button(side + " INFY");
      await page.locator("dialog").waitFor({ state: "hidden" });
      if (side === "Buy") {
        await visit("holdings");
        await page.locator("tbody").getByText("INFY").waitFor();
        await visit("positions");
        await page.locator("tbody").getByText("INFY").waitFor();
        await visit("dashboard");
        await page.locator(".allocation").getByText("INFY").waitFor();
        await page.getByLabel("Search symbols").fill("infy");
      }
    }
    await visit("settings");
    await page.getByRole("checkbox").check();
    await page.reload();
    await page.locator(".pulse.dense").waitFor();
    await page.getByRole("checkbox").uncheck();
    await page.getByLabel("Full name").fill("Nisha Patel");
    await button("Save name");
    await page.getByText("Nisha Patel", { exact: true }).waitFor();
    await visit("orders");
    assert.equal(await page.locator("tbody tr").count(), 2);
    const download = page.waitForEvent("download");
    await button("Export transactions CSV");
    assert.equal(
      (await download).suggestedFilename(),
      "arthven-transactions.csv",
    );
    const csv = await readFile(await (await download).path(), "utf8");
    assert.equal(csv.split("\r\n").length, 5);
    for (const key of [
      ",Buy,INFY,1,",
      ",Sell,INFY,1,",
      ",Deposit,",
      ",Withdrawal,",
    ])
      assert.ok(csv.includes(key));
    if (width === 375) {
      for (const w of [320, 768, 1024, 1920]) {
        await page.setViewportSize({ width: w, height: 850 });
        for (const path of [
          "",
          "about",
          "products",
          "pricing",
          "support",
          "missing",
          "dashboard",
          "markets",
          "settings",
          "orders",
          "holdings",
          "positions",
          "funds",
          "apps",
        ]) {
          await page.goto("/" + path);
          await page
            .locator(
              path === "markets" ? ".ohlc" : path ? "main" : ".certificate",
            )
            .first()
            .waitFor();
          assert.deepEqual(
            await page.evaluate(() =>
              [
                document.documentElement.scrollWidth <= innerWidth,
                ...Array.from(
                  document.querySelectorAll(".desk main,.terminal,.mast"),
                ).map((n) => n.scrollWidth <= n.clientWidth + 1),
              ].every(Boolean),
            ),
            true,
            path + " " + w,
          );
        }
      }
      await page.setViewportSize({ width, height: 900 });
    }
    await button("Log out");
    await page.waitForURL(baseURL + "/");
    await visit("dashboard");
    await page.waitForURL("**/login");
    await credentials();
    await button("Log in");
    await page.waitForURL("**/dashboard");
    await page.locator(".watch").waitFor();
    await page.getByText("Nisha Patel", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Toggle ITC" }).waitFor();
    await page.locator("main tbody").getByText("INFY").first().waitFor();
    assert.deepEqual(errors, []);
    await page.close();
    process.stdout.write("Passed " + width + "px\n");
  }
} finally {
  await browser?.close();
  server.close();
}
