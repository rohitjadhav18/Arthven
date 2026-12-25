import { useState, useEffect, useCallback } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  NavLink,
  useLocation,
  useNavigate,
  Navigate,
} from "react-router-dom";
import { api, Brand, Delta, Loader, money, useFeed } from "./shared";
import Pulse, { pages } from "./Pulse";
import "./style.css";
const nav = ["Products", "Pricing", "About", "Support"];
import Certificates, { Seal } from "./Certificates";
import { ArrowUpRight, Eye, EyeOff, Menu, X } from "lucide-react";
import "./folio.css";
import "./arthven.css";
import { Mark } from "./shared";
function Preview({ gallery = false }) {
  const [quotes, , error] = useFeed("/market");
  const [selected, choose] = useState(0);
  if (!quotes) return <Loader error={error} />;
  const q = quotes[selected];
  function pick(index) {
    choose(index);
    document.getElementById("market").scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "center",
    });
  }
  return (
    <>
      {gallery && <Certificates quotes={quotes} choose={pick} />}
      <section id="market" className="market">
        <div>
          <div className="eyebrow">MARKET DESK / SIMULATION</div>
          <h2>Read the chart.</h2>
          <Link to="/markets">Open Markets ↗</Link>
          <p>
            Pick a share to see its last 30 minutes. Prices move every 15
            seconds.
          </p>
          <div className="tabs">
            {[0, 1, 2, 3, 4, 5, 13].map((i) => (
              <button
                key={i}
                className={selected === i ? "active" : ""}
                onClick={() => choose(i)}
              >
                {quotes[i].symbol}
              </button>
            ))}
          </div>
        </div>
        <div className="preview">
          <div className="row">
            <strong>{q.symbol}</strong>
            <Delta n={q.change} />
          </div>
          <div className="value">
            <code>{money(q.price)}</code>
          </div>
          <Chart key={selected} values={q.history} />
          <div className="row muted">
            <small>30 min ago</small>
            <small>15 min ago</small>
            <small>Now</small>
          </div>
          {error && <p role="alert">{error}</p>}
        </div>
      </section>
    </>
  );
}
function Chart({ values }) {
  const min = Math.min(...values),
    range = Math.max(...values) - min;
  const points = values.map((v, i) => [i * 4, 162 - ((v - min) * 148) / range]);
  const d = "M" + points.join(" L");
  return (
    <svg
      className="chart"
      viewBox="-4 0 496 180"
      role="img"
      aria-label="Simulated price over the past 30 minutes"
    >
      <defs>
        <linearGradient id="area" x2="0" y2="1">
          <stop stopColor="#790b13" stopOpacity=".25" />
          <stop offset="1" stopColor="#790b13" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[15, 65, 115, 165].map((y) => (
        <path
          key={y}
          d={"M0 " + y + "h480"}
          stroke="#e2e8f0"
          strokeDasharray="5 5"
        />
      ))}
      <path fill="url(#area)" d={d + " V180 H0Z"} />
      <path
        fill="none"
        stroke="#790b13"
        strokeWidth="3"
        strokeLinejoin="round"
        d={d}
      />
      <circle
        cx="480"
        cy={points.at(-1)[1]}
        fill="#790b13"
        stroke="#e6c696"
        strokeWidth="5"
        r="7"
      />
    </svg>
  );
}
const features = [
  [
    "Follow the market",
    "Search 14 Indian equities and pin symbols to your personal watchlist.",
    "dashboard",
  ],
  [
    "Place an order",
    "Buy and sell whole shares using virtual cash. Every fill goes into your order history.",
    "markets",
  ],
  [
    "Measure your returns",
    "Compare cost with current value and review your net trades for the day.",
    "positions",
  ],
];
const faq = [
  [
    "Is this real money?",
    "No. Every account starts with ₹1,00,000 in virtual cash. Transfers only change your practice balance.",
  ],
  [
    "Where do prices come from?",
    "Prices are simulated from sample equity quotes and change every 15 seconds. Changes are relative to each sample price.",
  ],
  [
    "Why was my order rejected?",
    "Check your cash or owned shares. If the quote changed, review the updated total and submit again.",
  ],
  [
    "How do positions differ from holdings?",
    "Holdings show the shares you own. Positions show the net quantity traded today in India and its value at the current quote minus net spend.",
  ],
  [
    "How do I save my progress?",
    "Your trades and watchlist are saved to your account. Log back in with the same email and password.",
  ],
];
function Public({ page, session, login }) {
  const [open, toggle] = useState(false);
  const auth = page === "login" || page === "signup";
  useEffect(() => {
    if (!open) return;
    function dismiss(event) {
      if (event.key === "Escape") {
        toggle(false);
        document.querySelector("header .menu")?.focus();
      } else if (!event.target.closest("header")) toggle(false);
    }
    document.addEventListener("keydown", dismiss);
    document.addEventListener("pointerdown", dismiss);
    return () => {
      document.removeEventListener("keydown", dismiss);
      document.removeEventListener("pointerdown", dismiss);
    };
  }, [open]);
  useEffect(() => {
    const observer = new IntersectionObserver((items) =>
      items.forEach((x) => {
        if (x.isIntersecting) x.target.classList.add("visible");
      }),
    );
    document.querySelectorAll(".reveal").forEach((x) => observer.observe(x));
    return () => observer.disconnect();
  }, [page]);
  return (
    <>
      <header className={page === "home" ? "cover" : ""}>
        <div className="wrap row">
          <Brand />
          <nav
            id="public-navigation"
            aria-label="Main"
            className={open ? "show" : ""}
          >
            {nav.map((n) => (
              <NavLink key={n} to={"/" + n.toLowerCase()}>
                {n}
              </NavLink>
            ))}
          </nav>
          <div className="actions">
            {session ? (
              <Link className="btn return-link" to="/dashboard">
                Dashboard <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link className="login-link" to="/login">
                  Log in
                </Link>
                <Link className="btn" to="/signup">
                  Sign up
                </Link>
              </>
            )}
            <button
              aria-controls="public-navigation"
              aria-expanded={open}
              aria-label="Menu"
              className="menu"
              onClick={() => toggle(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main className={"wrap public " + page}>
        {page === "home" && (
          <>
            <section className="mast">
              <div className="eyebrow">PAPER TRADING　 /　 INDIAN EQUITIES</div>
              <h1>
                Learn the market
                <br />
                <em>on paper.</em>
              </h1>
              <p>
                Buy your first share with ₹1,00,000 in virtual cash. <br />
                Follow its price and see what your decisions earn or cost.
              </p>
              <Link className="btn" to={session ? "/dashboard" : "/signup"}>
                {session ? "View portfolio" : "Start trading free"}{" "}
                <ArrowUpRight size={19} />
              </Link>
            </section>
            <Preview gallery />
          </>
        )}
        {(page === "products" || page === "home") && (
          <section className={page === "home" ? "reveal" : ""}>
            <div className="eyebrow">FIELD GUIDE</div>
            <h2>From watchlist to portfolio.</h2>
            <div className="grid">
              {features.map(([title, body, url], i) => (
                <Link
                  className="card feature"
                  key={url}
                  to={session ? "/" + url : "/signup"}
                >
                  <span className="step">
                    <b>0{i + 1}</b>
                    <ArrowUpRight size={21} aria-hidden="true" />
                  </span>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </Link>
              ))}
            </div>
            {page === "products" && (
              <div className="narrow">
                <Preview />
              </div>
            )}
          </section>
        )}
        {page === "support" && (
          <section className="narrow">
            <div className="eyebrow">SUPPORT / FAQ</div>
            <h1>Help centre</h1>
            {faq.map(([title, body]) => (
              <details key={title}>
                <summary>{title}</summary>
                <p>{body}</p>
              </details>
            ))}
            <Link className="btn" to="/dashboard">
              Go to portfolio →
            </Link>
          </section>
        )}
        {page === "about" && (
          <section className="narrow">
            <div className="eyebrow">ABOUT ARTHVEN</div>
            <h1>
              Learn by <em>doing.</em>
            </h1>
            <Seal index={1} />
            <p>
              Arthven is a practice space for exploring Indian equities. Start
              with a watchlist, place a simulated order, then see how a price
              move changes your portfolio.
            </p>
            <p>
              We simulate fills at the displayed price. Real markets involve
              liquidity, taxes, fees and execution delays that this simulator
              leaves out.
            </p>
            <Link className="btn" to="/products">
              Explore Arthven →
            </Link>
          </section>
        )}
        {page === "pricing" && (
          <section className="narrow card">
            <div className="eyebrow">ARTHVEN / PRICING</div>
            <h1>
              ₹0 <small>per month</small>
            </h1>
            <p>All Arthven tools are included. No card or deposit required.</p>
            {[
              "Account opening",
              "Simulated orders",
              "Virtual cash transfers",
            ].map((n) => (
              <div key={n} className="row line">
                {n}
                <code>₹0</code>
              </div>
            ))}
            <Link className="btn" to={session ? "/dashboard" : "/signup"}>
              {session ? "View portfolio" : "Start practising"} →
            </Link>
          </section>
        )}
        {auth &&
          (session ? (
            <Navigate replace to="/dashboard" />
          ) : (
            <Auth signup={page === "signup"} login={login} />
          ))}
        {page === "404" && (
          <section className="narrow">
            <h1>404</h1>
            <p>We couldn’t find that page.</p>
            <Link className="btn" to="/">
              Return home
            </Link>
          </section>
        )}
      </main>
      <footer>
        <div className="wrap row">
          <Brand />
          <small>Simulated markets · Virtual funds only</small>
          <Link to="/support">Help centre ↗</Link>
        </div>
      </footer>
    </>
  );
}
function Auth({ signup, login }) {
  const [pass, check] = useState("");
  const score = [
    pass.length >= 8,
    pass.length >= 12,
    /[A-Z]/.test(pass) && /[a-z]/.test(pass),
    /\d/.test(pass),
    /[^a-z0-9]/i.test(pass),
  ].filter(Boolean).length;
  const [shown, reveal] = useState(false);
  const [error, warn] = useState(""),
    [busy, wait] = useState(false);
  async function submit(e) {
    e.preventDefault();
    wait(true);
    warn("");
    try {
      const { token } = await api(
        signup ? "/signup" : "/login",
        Object.fromEntries(new FormData(e.target)),
      );
      login(token);
    } catch (err) {
      warn(err.message);
      wait(false);
    }
  }
  return (
    <div className="authSpread">
      <div className="print">
        <small>ARTHVEN　 /　 PRACTICE ACCOUNT</small>
        <Seal index={signup ? 3 : 2}>
          <Mark />
        </Seal>
        <h2>{signup ? "Your opening balance" : "Your trading desk"}</h2>
        <strong>{signup ? "₹1,00,000" : "Arthven"}</strong>
        <p>
          {signup
            ? "Virtual cash · No deposit required"
            : "Simulated Indian equities"}
        </p>
      </div>
      <form className="auth" onSubmit={submit}>
        <h2>{signup ? "Create your account" : "Welcome back"}</h2>
        <p>
          {signup
            ? "Enter your details to start practising."
            : "Log in to review your portfolio."}
        </p>
        {signup && (
          <label>
            Full name
            <input
              type="text"
              autoComplete="name"
              name="name"
              required
              maxLength={70}
            />
          </label>
        )}{" "}
        <label>
          Email
          <input type="email" name="email" autoComplete="email" required />
        </label>
        <div className="pass">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            onChange={(e) => check(e.target.value)}
            name="password"
            type={shown ? "text" : "password"}
            autoComplete={signup ? "new-password" : "current-password"}
            minLength={signup ? 8 : 1}
            required
          />
          <button
            type="button"
            aria-label={shown ? "Hide password" : "Show password"}
            onClick={() => reveal(!shown)}
          >
            {shown ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>{" "}
        {signup && (
          <small>
            Use at least 8 characters.{" "}
            {pass && (
              <span className="strength">
                <meter min="0" max="5" value={score} />
                {pass.length < 8 || score < 3
                  ? "Weak"
                  : score < 5
                    ? "Fair"
                    : "Strong"}
              </span>
            )}
          </small>
        )}
        <p role="alert">{error}</p>
        <button disabled={busy} className="btn">
          {busy ? "Please wait…" : signup ? "Create account" : "Log in"}
        </button>
        <Link to={signup ? "/login" : "/signup"}>
          {signup ? "Already registered? Log in" : "Create a free account"}
        </Link>
      </form>
    </div>
  );
}
function App() {
  const [session, set] = useState(sessionStorage.getItem("session"));
  const { pathname } = useLocation(),
    go = useNavigate();
  useEffect(() => {
    if (session === "" && pathname === "/") set(null);
  }, [session, pathname]);
  const logout = useCallback(() => {
    sessionStorage.removeItem("session");
    go("/", { replace: true, flushSync: true });
    set("");
  }, [go]);
  function login(token) {
    sessionStorage.setItem("session", token);
    set(token);
    go("/dashboard", { replace: true });
  }
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title =
      (pathname === "/"
        ? "Practise trading"
        : pathname
            .slice(1)
            .split("/")[0]
            .replace(/^./, (c) => c.toUpperCase())) +
      " | " +
      "Arthven";
  }, [pathname]);
  return (
    <Routes>
      {[
        "home",
        ...nav.map((n) => n.toLowerCase()),
        "login",
        "signup",
        "404",
      ].map((page) => (
        <Route
          key={page}
          path={page === "home" ? "/" : page === "404" ? "*" : "/" + page}
          element={
            <Public key={page} page={page} session={session} login={login} />
          }
        />
      ))}
      <Route path="/product" element={<Navigate replace to="/products" />} />
      {pages.map((page) => (
        <Route
          key={page}
          path={"/" + page}
          element={
            session ? (
              <Pulse page={page} logout={logout} />
            ) : (
              <Navigate replace to={session === "" ? "/" : "/login"} />
            )
          }
        />
      ))}
    </Routes>
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
