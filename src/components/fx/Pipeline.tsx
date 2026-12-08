"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ScrollTrigger, whenGsap, prefersReducedMotion } from "@/lib/gsap";
import { isPhone } from "@/lib/phone";
import { after3DGate } from "@/lib/three-gate";
import type { PipeHandle, PipePiece } from "./pipes3d/pipeline";

/*
 * The Pipeline: one continuous pipe runs down the page beside the sections in
 * `children` (each marked with [data-pipe]). At every section seam it crosses
 * to the other side of the page. As you scroll, water fills it, with a glowing
 * droplet at the front, and each joint lights up as the water passes.
 *
 * On a desktop that passes lib/three-gate the SVG steps aside for the same path in real 3D
 * (pipes3d/pipeline): a glass tube with copper elbows, the water visibly flowing inside it, and its
 * shadow on the page. The SVG stays for everyone else, and it's the fallback: the 3D warms up
 * after the hero (while the browser is idle, long before you scroll here), crossfades in over the
 * SVG once its shaders are compiled, and fades back to it if this computer can't keep it smooth.
 */

const CROSS_SPAN = 140; // scroll distance (px) over which water crosses a seam
const R = 26; // elbow radius

type Geometry = {
  d: string;
  total: number;
  map: { y: number; l: number }[];
  joints: { x: number; y: number; l: number }[];
  pieces: PipePiece[];
  /** x of the pipe beside each [data-pipe] section, in order */
  sideX: number[];
};

function build(width: number, height: number, seams: number[], gutter: number): Geometry {
  const xs = [gutter, width - gutter];
  let side = 0;
  let x = xs[side];
  let y = 0;
  let l = 0;
  let d = `M${x} ${y}`;
  const map = [{ y: 0, l: 0 }];
  const joints: Geometry["joints"] = [];
  const pieces: PipePiece[] = [];
  const arc = (Math.PI * R) / 2;
  const sideX = [x];

  for (const s of seams) {
    if (s - R <= y + 10 || s + R >= height - 10) {
      sideX.push(x);
      continue;
    }
    const nx = xs[1 - side];
    const dir = nx > x ? 1 : -1;
    // down to the elbow
    pieces.push({ kind: "line", a: [x, y], b: [x, s - R], l0: l, l1: l + s - R - y });
    l += s - R - y;
    d += ` L${x} ${s - R}`;
    map.push({ y: s - CROSS_SPAN / 2, l });
    d += ` Q${x} ${s} ${x + dir * R} ${s}`;
    pieces.push({ kind: "elbow", corner: [x, s], din: [0, 1], dout: [dir, 0], r: R });
    l += arc;
    joints.push({ x, y: s, l });
    // across the page
    d += ` L${nx - dir * R} ${s}`;
    pieces.push({ kind: "line", a: [x + dir * R, s], b: [nx - dir * R, s], l0: l, l1: l + Math.abs(nx - x) - 2 * R });
    l += Math.abs(nx - x) - 2 * R;
    d += ` Q${nx} ${s} ${nx} ${s + R}`;
    pieces.push({ kind: "elbow", corner: [nx, s], din: [dir, 0], dout: [0, 1], r: R });
    l += arc;
    joints.push({ x: nx, y: s, l });
    map.push({ y: s + CROSS_SPAN / 2, l });
    x = nx;
    y = s + R;
    side = 1 - side;
    sideX.push(x);
  }
  pieces.push({ kind: "line", a: [x, y], b: [x, height], l0: l, l1: l + height - y });
  l += height - y;
  d += ` L${x} ${height}`;
  map.push({ y: height, l });
  return { d, total: l, map, joints, pieces, sideX };
}

function lengthAt(map: Geometry["map"], y: number) {
  if (y <= map[0].y) return 0;
  for (let i = 1; i < map.length; i++) {
    const a = map[i - 1];
    const b = map[i];
    if (y <= b.y) return a.l + ((y - a.y) / Math.max(1, b.y - a.y)) * (b.l - a.l);
  }
  return map[map.length - 1].l;
}

/** `flat`: the SVG pipe only, never the 3D one (/v2, the homepage without any three.js). */
export function Pipeline({ children, flat = false }: { children: ReactNode; flat?: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const el = wrap.current;
    const s = svg.current;
    if (!el || !s || isPhone()) return;
    const base = s.querySelector<SVGPathElement>("[data-base]")!;
    const water = s.querySelector<SVGPathElement>("[data-water]")!;
    const shine = s.querySelector<SVGPathElement>("[data-shine]")!;
    const head = s.querySelector<SVGGElement>("[data-head]")!;
    const jointsG = s.querySelector<SVGGElement>("[data-joints]")!;
    const reduce = prefersReducedMotion();

    let geo: Geometry | null = null;
    let pipe3d: PipeHandle | null = null;
    let disposed = false;
    let current = 0;
    let target = 0;
    let raf = 0;

    const render = () => {
      if (!geo) return;
      const len = Math.max(0, Math.min(geo.total, current));
      water.style.strokeDashoffset = String(geo.total - len);
      const p = water.getPointAtLength(len);
      head.setAttribute("transform", `translate(${p.x} ${p.y})`);
      head.style.opacity = len > 4 && len < geo.total - 4 ? "1" : "0";
      jointsG.querySelectorAll<SVGCircleElement>("circle").forEach((c) => {
        c.classList.toggle("is-wet", Number(c.dataset.l) <= len);
      });
      pipe3d?.setFill(len);
    };

    const tick = () => {
      raf = 0;
      current += (target - current) * 0.14;
      if (Math.abs(target - current) < 0.5) current = target;
      render();
      if (current !== target) raf = requestAnimationFrame(tick);
    };

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const width = el.clientWidth;
      const height = el.scrollHeight;
      const top = rect.top + window.scrollY;
      const seams: number[] = [];
      const sections = el.querySelectorAll<HTMLElement>("[data-pipe]");
      sections.forEach((sec, i) => {
        if (i === 0) return;
        const box = sec.parentElement?.classList.contains("pin-spacer") ? sec.parentElement : sec;
        seams.push(box.getBoundingClientRect().top + window.scrollY - top);
      });
      const gutter = width < 640 ? 7 : width < 1024 ? 14 : Math.max(24, Math.min(40, (width - 1408) / 2 + 30));
      geo = build(width, height, seams, gutter);
      // Sections that tie into the pipe (the services rows) read where it runs beside them.
      sections.forEach((sec, i) => sec.style.setProperty("--pipe-x", `${geo!.sideX[i] ?? geo!.sideX[0]}px`));
      el.dispatchEvent(new Event("pipe:measure"));
      s.setAttribute("viewBox", `0 0 ${width} ${height}`);
      s.style.height = `${height}px`;
      base.setAttribute("d", geo.d);
      water.setAttribute("d", geo.d);
      shine.setAttribute("d", geo.d);
      water.style.strokeDasharray = String(geo.total);
      jointsG.innerHTML = geo.joints
        .map((j) => `<circle cx="${j.x}" cy="${j.y}" r="7" data-l="${j.l}"></circle>`)
        .join("");
      pipe3d?.setPath(geo.pieces);
      update(true);
    };

    const update = (instant = false) => {
      if (!geo) return;
      if (reduce) {
        target = current = geo.total;
      } else {
        const top = el.getBoundingClientRect().top;
        const line = window.innerHeight * 0.62 - top;
        target = lengthAt(geo.map, line);
        if (instant) current = target;
      }
      if (instant || reduce) render();
      else if (!raf) raf = requestAnimationFrame(tick);
    };

    const onScroll = () => update();
    measure();
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    whenGsap(() => ScrollTrigger.addEventListener("refresh", measure));
    window.addEventListener("scroll", onScroll, { passive: true });
    const late = window.setTimeout(measure, 1200);
    const showSvg = () => {
      s.style.opacity = "";
      window.clearTimeout(hideSvg);
      s.style.visibility = "";
    };
    let hideSvg = 0;
    const run3d = async () => {
      try {
        const { pipeLayer } = await import("./pipes3d/pipeline");
        const layer = await pipeLayer();
        if (disposed) return;
        pipe3d = layer.attach(el);
        if (geo) pipe3d.setPath(geo.pieces);
        render();
        await layer.warm();
        if (disposed) return;
        layer.onFail(() => {
          pipe3d?.dispose();
          pipe3d = null;
          showSvg();
        });
        if (!pipe3d) return; // gave up already
      } catch {
        return; // no fast WebGL: the SVG stays
      }
      // the 3D canvas fades in over 0.5 s; the SVG steps aside under it
      s.style.transition = "opacity .5s";
      s.style.opacity = "0";
      hideSvg = window.setTimeout(() => (s.style.visibility = "hidden"), 500);
    };
    const cancel3d = flat ? () => {} : after3DGate(run3d, undefined, 1);
    return () => {
      disposed = true;
      cancel3d();
      pipe3d?.dispose();
      showSvg();
      s.style.transition = "";
      ro.disconnect();
      ScrollTrigger?.removeEventListener("refresh", measure);
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(late);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [flat]);

  return (
    <div ref={wrap} className="pipeline relative">
      {children}
      <svg ref={svg} aria-hidden className="pointer-events-none absolute left-0 top-0 z-20 w-full overflow-visible phone:hidden" fill="none">
        <defs>
          <linearGradient id="pipe-water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0e86a6" />
            <stop offset="0.5" stopColor="#35c2e0" />
            <stop offset="1" stopColor="#0e7470" />
          </linearGradient>
        </defs>
        <path data-base className="pipe-base" strokeLinecap="round" strokeLinejoin="round" />
        <path data-water className="pipe-water" stroke="url(#pipe-water)" strokeLinecap="round" strokeLinejoin="round" />
        <path data-shine className="pipe-shine" strokeLinecap="round" strokeLinejoin="round" />
        <g data-joints className="pipe-joints" />
        <g data-head className="pipe-head" style={{ opacity: 0 }}>
          <circle r="16" fill="rgba(53,194,224,0.25)" />
          <circle r="6.5" fill="#cdeff5" />
        </g>
      </svg>
    </div>
  );
}
