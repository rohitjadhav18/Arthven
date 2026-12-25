<div align="center">
<img src="frontend/public/arthven.svg" width="74" alt="Arthven emblem">

# Arthven

**An Indian equities paper-trading workspace**

[Open the live Arthven website](https://arthven.onrender.com) · [Browse the source](https://github.com/rohitjadhav18/Arthven)

React 19 · Vite · Express · MongoDB / SQLite · TradingView Lightweight Charts
</div>

![Arthven homepage with engraved stock certificates](docs/home1440.png)

Start with ₹1,00,000 of virtual cash. Explore 14 simulated Indian equities, place orders and see how your decisions affect your portfolio.

> **Simulation only.** All quotes, volumes, transfers and fills are synthetic. Arthven connects to no broker, bank or live exchange. It runs continuously without exchange hours, fees, slippage or taxes.

## Run locally

Use Node.js 24 or newer with npm. Open the project root in VS Code. For a first run without a database service, use PowerShell.

```powershell
npm.cmd run setup
npm.cmd run local
```

Open the URL printed in the terminal, usually [127.0.0.1:4178](http://127.0.0.1:4178). If the default port is busy the app selects a free one. Use Ctrl+C to stop. On macOS or Linux use `npm` in place of `npm.cmd`.

| Command | Purpose |
| --- | --- |
| `npm run setup` | Install both sets of dependencies |
| `npm run local` | Build and run with persistent local SQLite |
| `npm start` | Build and run with MongoDB |
| `npm run dev` | Vite hot reload and MongoDB on the same port |
| `npm run build` | Create frontend/dist |
| `npm run lint` | Check the frontend, backend and tests |
| `npm test` | Run API tests in isolated SQLite databases |
| `npm run verify` | Run lint, API tests, production build and browser tests in sequence |
| `npm run e2e` | Build and exercise the UI in installed Google Chrome |

### MongoDB setup

Create `Backend/.env` locally. Set `MONGO_URL` to your connection URI and `JWT_SECRET` to a long, private random value. A random signing key is generated at launch when the secret is absent. In that case a server restart requires signing in again.

- `PORT` optionally selects a fixed port.
- Same-origin requests use `/api`. For a separately hosted client set `CLIENT_ORIGIN` in the server environment and `VITE_API_URL` in `frontend/.env` to the full API base ending in `/api`. Rebuild after editing frontend variables.
- Local accounts live in `Backend/paper.sqlite`. MongoDB accounts live in the users collection. Switching modes switches account stores. Legacy unowned records remain separate.
- Sessions last one day. The browser keeps the token in session storage. Keep credentials, databases and environment files private.

## Finding your way around

After login, use **Arthven home** in the sidebar or the arch logo on smaller screens to return to the public site. Choose **Dashboard** in the header to return to your account without signing in again.

![Field guide on the Products page](docs/products1440.png)

## Explore the trading desk

![Markets screen with candlesticks, a moving average, volume and the watchlist](docs/markets1440.png)

1. Create an account, then open **Markets**. Switch between candles, area and line views. Zoom or pan, pick an interval from one minute to one day and inspect individual bars with the crosshair. Market candle times are UTC. Order timestamps and daily positions use Indian Standard Time.
2. Toggle SMA 20, EMA 20, RSI 14 or MACD 12/26/9. Select **Trend** and tap two different bars, or **Horizontal** and tap a price level. Undo removes the last drawing. Changing symbol or interval clears drawings.
3. Filter the heatmap by gainers or losers and choose a tile to switch the chart. Set up to 30 price alerts. Alerts are stored with your account and checked on refresh while the trading desk is open. They appear in the app.
4. Buy or sell whole shares from Markets or the watchlist. Quotes change every 15 seconds. The server rejects stale quotes, insufficient cash and overselling.
5. Review allocation and the last hour of P&L on **Dashboard**. P&L combines open and closed trades and excludes deposits and withdrawals. **Positions** shows today's net trades in India. **Holdings** shows the shares you own.
6. Export trades and virtual cash movements as CSV from **Orders**. Transfer practice funds in **Funds**, calculate affordable quantities in **Apps**, or edit your name in **Settings**.

| Signed-in home | Portfolio | Mobile markets | Account book |
| --- | --- | --- | --- |
| ![Signed-in home](docs/signed375.png) | ![Portfolio](docs/dashboard375.png) | ![Mobile chart](docs/markets375.png) | ![Signup book](docs/signup375.png) |

## Architecture

```mermaid
flowchart LR
  A[React SPA] -->|same origin| B[Express]
  B --> C[Simulation and candles]
  B --> D[Authenticated account API]
  D --> E[MongoDB]
  D --> F[Local SQLite]
```

Express serves the React bundle and handles deep links. The API stores cash and execution prices in integer paise. Chart OHLC values are in rupees. Account updates use revision checks to prevent concurrent writes from overwriting each other. Each account stores its history in one document.

| API under /api | Access and purpose |
| --- | --- |
| GET /market, /candles/:symbol/:interval | Public simulated quotes and 160 OHLCV bars |
| POST /signup, /login | Create an account or obtain a bearer token |
| GET /account | Private snapshot with portfolio, alerts and P&L |
| GET /orders, /holdings, /positions, /funds, /watchlist | Private account data |
| POST /orders | Symbol, quantity in qty, side and quote in paise |
| POST /funds, /watchlist, /profile | Signed amount in paise, symbol toggle or name update |
| POST /alerts | Create with symbol, price and above flag, or remove by id |

## Live hosting

Arthven is hosted at https://arthven.onrender.com with the React frontend and Express API served together. Accounts and trading records persist in MongoDB Atlas. Runtime credentials are configured through Render environment variables and excluded from this repository. The free service can take about a minute to wake up after inactivity.

## Deploy on Render

The included render.yaml defines a free Node web service that serves the React frontend and Express API together. Connect this repository in Render, use the root directory, and configure MONGO_URL as a secret environment variable. A persistent JWT_SECRET keeps sessions valid across restarts. Never upload an .env file.

The build installs dependencies from both lockfiles and compiles React. The production command is `npm run start:production`. Render supplies PORT, and NODE_ENV=production makes the server listen on all interfaces. GET /health is available after the initial database connection succeeds.

Use MongoDB Atlas for persistent data. Atlas must permit the hosting service's outbound IP ranges. Free Render instances sleep after inactivity, so the first visit can take about a minute to load. See [Render's free hosting limits](https://render.com/docs/free).

## Release checks

Run `npm run verify` from the project root after setup. Install Google Chrome first. This command uses a temporary HTTP port, a fixed simulation clock and isolated SQLite accounts. It never needs your MongoDB credentials.

| Coverage | What the checks exercise |
| --- | --- |
| Public pages | Home, About, Products, Pricing, Support, login, signup and 404 recovery |
| Signed-in pages | Dashboard, Markets, Orders, Holdings, Positions, Funds, Apps and Settings |
| Account | Name editing, compact layout, watchlist persistence, logout, protected routes and signing back in |
| Trading | Five candle intervals, three chart types, indicators, chart drawings, alerts, stock filters, virtual orders, transfers, calculator and CSV contents |
| Layout | Desktop and touch-enabled mobile Chrome emulation, card padding, navigation contrast and viewport overflow checks |
| API | Account isolation, invalid orders, stale prices, watchlist updates, legacy profiles and candle consistency |

Browser emulation cannot verify every physical device. The automated suite uses SQLite. A separate deployment check verified hosted signup, login, profile edits, simulated buy/sell orders, fund transfers, and MongoDB persistence across sessions, plus desktop and mobile browser navigation at the live URL.

## Development and publishing

- Keep this README and the screenshots in `docs/` in sync with routes, setup and feature changes. Set the PREVIEW environment variable to an existing screenshot directory before running the browser tests to refresh images.
- The unified repository includes Backend, frontend, root scripts, both dependency lockfiles, README.md and screenshots in docs. Run Git commands from the project root.
- Exclude .env files, SQLite files, dependencies and generated builds. Check staged changes for credentials and run all checks before pushing.
- Future work includes exchange-calendar support, persistent chart drawings and background alerts.

Charts use [TradingView Lightweight Charts™](https://www.tradingview.com/) © 2026 TradingView, Inc. [Apache 2.0 license](frontend/public/lightweight-charts-license.txt). Animated figures use [React Bits CountUp](https://www.reactbits.dev/). Icons use Lucide. Inter and JetBrains Mono are served locally with their font licenses.

