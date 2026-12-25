import { useLayoutEffect, useRef } from "react";
import {
  Factory,
  Landmark,
  Cpu,
  RadioTower,
  Flame,
  Sun,
  Satellite,
} from "lucide-react";
import { money } from "./shared";
import CountUp from "./CountUp";
const designs = [
  ["#efd196", "#792e1e", Factory],
  ["#c4d2df", "#273e73", Satellite],
  ["#cdd5b3", "#334f26", Cpu],
  ["#fff0dc", "#6b3818", Landmark],
  ["#e9bfc0", "#792e1e", Sun],
  ["#dca87e", "#632b17", Flame],
  ["#d7bdce", "#55345e", RadioTower],
];
// Engraved paper share certificates in soft daylight, seen head-on.
// A radial line engraving surrounds each sector emblem, framed by a double rule.
export function Seal({ index, children }) {
  const Icon = designs[index][2];
  return (
    <div className="seal" aria-hidden="true">
      <svg
        viewBox="-100 -100 200 200"
        fill="none"
        stroke="currentColor"
        strokeWidth=".85"
      >
        {Array.from({ length: 54 }, (_, i) => (
          <ellipse
            key={i}
            rx={91 - (index % 3) * 3}
            ry={28 + index * 3}
            transform={"rotate(" + (i * 180) / 54 + ")"}
          />
        ))}
        <circle r="95" strokeDasharray="1 3" strokeWidth="4" />
        <circle r="56" fill="var(--paper)" strokeWidth="2" />
        <circle r="51" />
        <circle r="47" strokeDasharray="2 3" />
      </svg>
      {children || <Icon strokeWidth={1.4} />}
    </div>
  );
}
export default function Certificates({ quotes, choose }) {
  const track = useRef(null);
  useLayoutEffect(() => {
    const node = track.current;
    node.scrollLeft = (node.scrollWidth - node.clientWidth) / 2;
  }, []);
  return (
    <div className="rail" ref={track}>
      {[5, 1, 2, 0, 3, 4, 13].map((key, i) => {
        const q = quotes[key],
          index = [5, 1, 2, 0, 3, 4, 6][i],
          [paper, ink] = designs[index];
        return (
          <button
            type="button"
            key={key}
            className="certificate"
            aria-label={"View " + q.symbol + " chart"}
            onClick={() => choose(key)}
            style={{
              "--index": i,
              "--paper": paper,
              "--dye": ink,
              "--angle": (i - 3) * 5 + "deg",
              "--lift": Math.pow(i - 3, 2) * 8 + "px",
            }}
          >
            <div>
              <small>AV / 0{i + 1}　✦　EQUITY</small>
              <strong>{q.symbol}</strong>
              <Seal index={index} />
              <code>{money(q.price)}</code>
              <small>
                {q.change > 0 ? "+" : ""}
                <CountUp
                  to={q.change}
                  decimals={2}
                  duration={0.55}
                  suffix="%"
                />
              </small>
            </div>
          </button>
        );
      })}
    </div>
  );
}
