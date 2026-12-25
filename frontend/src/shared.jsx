import { Link } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
export const money = (n) =>
  (n < 0 ? "−₹" : "₹") +
  (Math.abs(n) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export function Delta({ n, cash = false }) {
  return (
    <code className={n < 0 ? "down" : "up"}>
      {n < 0 ? "−" : "+"}
      {cash ? money(Math.abs(n)) : Math.abs(n).toFixed(2) + "%"}
    </code>
  );
}
export function Mark() {
  return (
    <svg viewBox="0 0 380 420" aria-hidden="true" width="35" height="38">
      <path
        fill="currentColor"
        d="M20 350V220h30v-55h28v-40h31v-12C109 65 185 82 202 26C218 82 294 65 294 113V125H326V165H354V218Q328 234 286 242V214Q286 180 250 173C250 136 218 135 202 117C185 135 154 136 154 172Q114 178 114 215V289Q50 318 20 350ZM5 415C105 254 302 290 375 214V415H286V283C180 320 119 349 122 415Z"
      />
    </svg>
  );
}
export function Brand({ pulse = false, compact = false }) {
  return (
    <Link
      aria-label={pulse ? "Arthven dashboard" : "Arthven"}
      className="brand"
      to={pulse ? "/dashboard" : "/"}
    >
      <Mark />
      {!compact && "Arthven"}{" "}
    </Link>
  );
}
export async function api(
  route,
  body,
  token = sessionStorage.getItem("session"),
) {
  const res = await fetch((import.meta.env.VITE_API_URL || "/api") + route, {
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    signal: AbortSignal.timeout(12000),
  });
  const data = await res.json();
  if (!res.ok)
    throw Object.assign(new Error(data.message), { status: res.status });
  return data;
}
export function useFeed(route, expired) {
  const [data, set] = useState(null),
    [error, warn] = useState("");
  const version = useRef(0);
  function commit(result) {
    version.current++;
    set(result);
    warn("");
  }
  useEffect(() => {
    let active = true,
      pending = false;
    async function load() {
      if (pending) return;
      pending = true;
      const id = ++version.current;
      try {
        const result = await api(route);
        if (active && id === version.current) {
          set(result);
          warn("");
        }
      } catch (e) {
        if (active && id === version.current) {
          if (e.status === 401 && expired) expired();
          else warn("Connection lost. Retrying…");
        }
      } finally {
        pending = false;
      }
    }
    load();
    const id = setInterval(load, 5000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [route, expired]);
  return [data, commit, error];
}
export function Loader({ error }) {
  return (
    <div role="status" className="loading">
      {error || "Loading…"}
    </div>
  );
}
