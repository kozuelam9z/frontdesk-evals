import { useEffect, useRef } from "react";
import type { Business } from "../agent/business";

export function Mark({ small = false }: { small?: boolean }) {
  return (
    <svg
      width={small ? 19 : 34}
      height={small ? 19 : 34}
      viewBox="0 0 34 34"
      fill="none"
      aria-hidden="true"
    >
      {[
        [3, 14, 20],
        [10, 8, 26],
        [17, 3, 31],
        [24, 10, 24],
        [31, 15, 19],
      ].map(([x, y, z], i) => (
        <path key={i} d={`M${x} ${y}V${z}`} stroke="currentColor" strokeWidth="4.7" strokeLinecap="round" />
      ))}
    </svg>
  );
}
export function Illustration({ kind }: { kind: Business }) {
  return (
    <svg className="art" viewBox="0 0 78 66" aria-hidden="true">
      <defs>
        <linearGradient id={kind + "steel"} x1="0" x2=".86" y1=".1" y2=".7">
          <stop stopColor="#a7b7d8" />
          <stop offset=".36" stopColor="#fff" />
          <stop offset=".65" stopColor="#e6e9f4" />
          <stop offset="1" stopColor="#8697b4" />
        </linearGradient>
      </defs>
      {kind === "restaurant" ? (
        <>
          <defs>
            <linearGradient id="gold" x1="0" x2="1" y1=".6" y2=".8">
              <stop stopColor="#e98e27" />
              <stop offset=".2" stopColor="#ffc45e" />
              <stop offset=".38" stopColor="#fff3be" />
              <stop offset=".6" stopColor="#ffc861" />
              <stop offset=".87" stopColor="#f39c31" />
              <stop offset="1" stopColor="#cb6b14" />
            </linearGradient>
            <linearGradient id="plate" x1="0" y1=".15" x2=".08" y2="1">
              <stop stopColor="#ffcc72" />
              <stop offset="1" stopColor="#c86617" />
            </linearGradient>
          </defs>
          <ellipse cx="39" cy="55" rx="27" ry="4" fill="#d88832" opacity=".13" />
          <circle cx="38" cy="14.7" r="4.5" fill="url(#gold)" stroke="#ec9b38" strokeWidth="1.2" />
          <path d="M36 18h4l1.8 4H34Z" fill="#d67b22" />
          <path d="M12 44C12 32 23 20 38 20s26 11 26 24Z" fill="url(#gold)" stroke="#e59534" />
          <path
            d="M17 41a25 25 0 0 1 12-16"
            stroke="#fff8cf"
            strokeWidth="3.3"
            strokeLinecap="round"
            fill="none"
          />
          <path d="M10 47h57l-6 6q-2 1-5 1H21q-4 0-6-2Z" fill="url(#plate)" />
          <rect x="6" y="44" width="65" height="4.6" rx="2.3" fill="url(#gold)" stroke="#e4932b" />
          <path d="M10 45.2H67" stroke="#ffedac" strokeWidth="1.3" />
          <path
            d="M58 7Q59 15 65 15Q59 16 58 23Q57 16 51 15Q57 15 58 7M15 15Q16 20 20 20Q16 21 15 26Q14 21 10 20Q14 20 15 15"
            fill="#f2a328"
          />
        </>
      ) : kind === "salon" ? (
        <>
          <ellipse cx="41" cy="57" rx="24" ry="3" fill="#7c5dda" opacity=".1" />
          <g transform="rotate(30 42 31)">
            <rect x="42" y="4" width="8.5" height="55" rx="3.8" fill="#8562d6" />
            <path d="M44 7v48" stroke="#d1afff" strokeWidth="2" strokeLinecap="round" />
            {Array.from({ length: 11 }, (_, i) => (
              <rect
                key={i}
                x="47"
                y={6 + i * 4.8}
                width={i > 7 ? 10 : 12}
                height="2.7"
                rx="1.35"
                fill="#9373ea"
              />
            ))}
          </g>
          <g fill="url(#salonsteel)" stroke="#7d88a8" strokeWidth="1" strokeLinejoin="round">
            <path d="M20 44 25 8Q31 9 31 18L27 44Z" />
            <path d="M38 47 10 18Q16 16 21 21L43 43Z" />
          </g>
          <path
            d="M42 53c-1 6 4 9 10 7"
            fill="none"
            stroke="#8350ba"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <g fill="#faf6ff" stroke="#7148bd" strokeWidth="5.6">
            <ellipse cx="21" cy="48" rx="7" ry="8.4" transform="rotate(18 21 48)" />
            <ellipse cx="42" cy="48" rx="7" ry="8.4" transform="rotate(-34 42 48)" />
          </g>
          <path
            d="M13.8 47q2.5-10 10-7M34 46q2-8 10-6"
            stroke="#b89df1"
            fill="none"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="27.3" cy="32.5" r="3" stroke="#526280" strokeWidth="1.5" fill="#edf0fc" />
        </>
      ) : (
        <>
          <defs>
            <linearGradient id="aqua" x1="0" y1="0" x2=".9" y2="1">
              <stop stopColor="#8fe9de" />
              <stop offset=".6" stopColor="#31c7b8" />
              <stop offset="1" stopColor="#10a499" />
            </linearGradient>
          </defs>
          <ellipse cx="39" cy="56" rx="26" ry="3" fill="#029082" opacity=".16" />
          <rect x="29" y="11" width="22" height="17" rx="5" stroke="#138e86" strokeWidth="5" fill="none" />
          <rect x="13.5" y="19" width="54" height="37" rx="9" fill="#079e96" />
          <rect x="10.5" y="20" width="52" height="36" rx="8" fill="url(#aqua)" stroke="#18afa1" />
          <path d="M14 31q-1-8 7-8h31" stroke="#bbfff9" strokeWidth="2" fill="none" strokeLinecap="round" />
          <path
            d="M32.5 28h8v6h6v8h-6v6h-8v-6h-6v-8h6Z"
            fill="#fff"
            stroke="white"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M58 25v25" stroke="#158f84" opacity=".35" />
        </>
      )}
    </svg>
  );
}

// A layered, animated audio glyph. No prerecorded waveform or sampled microphone data.
function paint(c: CanvasRenderingContext2D, t: number) {
  c.clearRect(-106, -106, 212, 212);
  c.save();
  c.beginPath();
  c.arc(0, 0, 99, 0, Math.PI * 2);
  c.clip();
  function fill(colors: string[], x1: number, y1: number, x2: number, y2: number) {
    const g = c.createLinearGradient(x1, y1, x2, y2);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  c.fillStyle = fill(["#e7f2ea", "#9ed4c0", "#4aa58a", "#086555", "#7fbfa8"], -65, -85, 60, 95);
  c.fillRect(-110, -110, 220, 220);
  function glow(x: number, y: number, r: number, color: string) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + "00");
    c.fillStyle = g;
    c.fillRect(-110, -110, 220, 220);
  }
  glow(62, -27, 102, "#d2efdc");
  glow(-70, -5, 101, "#7dceb4");
  glow(-13, -70, 55, "#b9e6d0");
  function layer(
    angle: number,
    y: number,
    w: number,
    amp: number,
    p: number,
    colors: string[],
    light: string
  ) {
    c.save();
    c.rotate(angle);
    c.translate(0, y);
    function path(f: number) {
      c.beginPath();
      c.moveTo(-132, 32 * f);
      c.bezierCurveTo(-85, -amp + 42 * f + 15 * Math.sin(p + t), -39, amp + 32 * f, 7, 5 + f * w);
      c.bezierCurveTo(
        58,
        -amp + f * (w + 9),
        85,
        amp * 0.5 + f * w + 21 * Math.cos(t + p),
        132,
        -38 + f * w
      );
    }
    path(0);
    c.lineTo(130, 180);
    c.lineTo(-132, 180);
    c.closePath();
    c.fillStyle = fill(colors, -32, -27, 20, 92);
    c.fill();
    for (let j = 0; j < 40; j++) {
      path(j / 40);
      c.strokeStyle = light;
      c.lineWidth = j === 0 ? 1.7 : 0.42;
      c.globalAlpha = j === 0 ? 0.7 : 0.38 * (1 - j / 40);
      c.stroke();
    }
    c.restore();
  }
  layer(-0.5 + 0.17 * Math.sin(t), -43, 27, 49, 2, ["#f4f9ef33", "#9ed4c099", "#4aa58a33"], "#e7f2ea");
  layer(0.38 + 0.15 * Math.cos(t), -27, 41, 69, 1, ["#b9e6d04d", "#2f8a72e3", "#086555"], "#d2efdc");
  layer(-0.77 + 0.12 * Math.sin(t + 0.5), 12, 56, 64, 4, ["#e7f2ea91", "#1f7a64e6", "#0b4f44"], "#f4f9ef");
  layer(0.05 + 0.1 * Math.sin(t + 1), 8, 41, 53, 2, ["#7dceb444", "#086555", "#143d39"], "#c8ead8");
  layer(-0.46 + 0.2 * Math.sin(t), 38, 36, 59, 1, ["#9ed4c066", "#086555af", "#d2efdc"], "#f7faec");
  glow(-61, 48, 68, "#086555cc");
  glow(69, -29, 67, "#4aa58aac");
  glow(-34, 85, 47, "#143d39bb");
  const rim = c.createRadialGradient(0, -6, 61, 0, 0, 100);
  rim.addColorStop(0, "#ffffff00");
  rim.addColorStop(0.76, "#b9e6d020");
  rim.addColorStop(0.96, "#e7f2ea67");
  rim.addColorStop(1, "#d2efdcba");
  c.fillStyle = rim;
  c.fillRect(-102, -102, 204, 204);
  c.beginPath();
  c.arc(-1, 0, 94, 3.52, 5.5);
  c.strokeStyle = fill(["#ffffff00", "#f5ffffcf", "#ffffff00"], -91, -36, 65, -90);
  c.lineWidth = 2.1;
  c.stroke();
  c.restore();
}
export function Orb({ active }: { active: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current?.getContext("2d");
    if (!c) return;
    c.setTransform(2.4, 0, 0, 2.4, 240, 240);
    let h = 0,
      prev = 0;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function tick(now: number) {
      if (!prev || now - prev > 48) {
        paint(c!, active ? now / 910 : 0);
        prev = now;
      }
      if (active && !still) h = requestAnimationFrame(tick);
    }
    tick(0);
    return () => cancelAnimationFrame(h);
  }, [active]);
  return (
    <div aria-hidden="true" className={"visual" + (active ? " active" : "")}>
      <svg viewBox="0 0 564 156" preserveAspectRatio="none">
        <defs>
          <linearGradient id="wave" gradientUnits="userSpaceOnUse" x1="0" x2="564">
            <stop stopColor="#9ed4c0" stopOpacity=".05" />
            <stop offset=".32" stopColor="#4aa58a" />
            <stop offset=".66" stopColor="#086555" />
            <stop offset="1" stopColor="#b9e6d0" stopOpacity=".06" />
          </linearGradient>
        </defs>
        {Array.from({ length: 105 }, (_, i) => {
          const k = Math.abs(i - 52) / 52,
            x = 7 + 5.28 * i;
          const amp =
            Math.pow(1 - k, 0.68) *
            (32 + 58 * Math.pow(Math.sin(i * 0.156 + 0.84), 4)) *
            (0.22 + 0.78 * Math.abs(Math.cos(i * 9.71)));
          return (
            <rect
              key={i}
              x={x}
              width={2.65}
              rx="1.4"
              y={76 - amp * 0.5}
              height={amp + 3}
              fill="url(#wave)"
              style={{ animationDelay: `-${i * 0.271}s` }}
            />
          );
        })}
      </svg>
      <canvas ref={canvas} width={480} height={480} />
    </div>
  );
}
