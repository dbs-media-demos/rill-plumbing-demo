"use client";

import Image from "next/image";
import { useRef } from "react";
import { gsap, useGSAP, prefersReducedMotion } from "@/lib/gsap";

const lines = ["Shoe covers on.", "Price agreed.", "Water off.", "Then we fix it."];

/**
 * Pinned scroll scene: a droplet-shaped window over a plumber at work grows
 * until it becomes the whole screen, while the house rules land one by one.
 */
export function DropletZoom() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const el = root.current;
      if (!el || prefersReducedMotion()) return;
      const stage = el.querySelector<HTMLElement>("[data-stage]");
      const win = el.querySelector<HTMLElement>("[data-window]");
      const img = el.querySelector<HTMLElement>("[data-img]");
      const intro = el.querySelectorAll<HTMLElement>("[data-intro]");
      const rules = el.querySelectorAll<HTMLElement>("[data-rule]");
      const shade = el.querySelector<HTMLElement>("[data-shade]");
      if (!stage || !win || !img) return;

      el.dataset.enhanced = "true";
      gsap.set(rules, { opacity: 0, yPercent: 60 });
      // Painted from the start (invisibly, on its own layer): drawing this full-screen gradient for the first
      // time just as the rules fade in froze a first visit for 80-100 ms
      gsap.set(shade, { opacity: 0.002 });

      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: el,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.8,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            stage.dataset.header = self.progress > 0.62 ? "dark" : "light";
          },
        },
      });
      const vmin = () => Math.min(window.innerWidth, window.innerHeight);
      const vmax = () => Math.max(window.innerWidth, window.innerHeight);
      stage.dataset.header = "light";

      // The drop as glass: everything below follows the same box as the photo's mask (m = its height in px,
      // py = where it sits, as mask-position does it), so the rim, the gloss and the shadow never drift off it.
      const rim = el.querySelector<HTMLElement>("[data-rim]");
      const rimImg = el.querySelector<HTMLElement>("[data-rim-img]");
      const gloss = el.querySelector<SVGSVGElement>("[data-gloss]");
      const spec = el.querySelector<SVGGElement>("[data-spec]");
      const shadow = el.querySelector<HTMLElement>("[data-drop-shadow]");
      const d = { m: vmin() * 0.42, py: 0.86 };
      const K = 0.84; // the inner edge of the glass rim, as a share of the drop
      const apply = () => {
        const W = stage.clientWidth;
        const H = stage.clientHeight;
        const m = d.m;
        const w = (m * 100) / 130;
        const left = (W - w) / 2;
        const top = (H - m) * d.py;
        const cy = top + (m * 84) / 130; // centre of the drop's round body
        win.style.setProperty("--m", `${m}px`);
        win.style.setProperty("--py", `${d.py * 100}%`);
        // Glass shows while the drop is still a drop; it thins out as it floods the screen.
        const grow = Math.min(1, Math.max(0, (m - vmin() * 0.42) / (vmax() * 1.1)));
        const glassOn = Math.max(0, 1 - Math.max(0, m - vmax() * 0.95) / (vmax() * 0.75));
        const on = glassOn > 0.01;
        if (rim && rimImg) {
          rim.style.visibility = on ? "visible" : "hidden";
          if (on) {
            const iw = w * K;
            const ih = m * K;
            rim.style.opacity = String(glassOn);
            const size = `${w}px ${m}px, ${iw}px ${ih}px`;
            const pos = `${left}px ${top}px, ${(W - iw) / 2}px ${cy - (ih * 84) / 130}px`;
            rim.style.setProperty("-webkit-mask-size", size);
            rim.style.maskSize = size;
            rim.style.setProperty("-webkit-mask-position", pos);
            rim.style.maskPosition = pos;
            // The rim bends what's behind the edge in: the same photo, pulled toward the drop's centre.
            const s = Number(gsap.getProperty(img, "scale")) * (0.8 + grow * 0.08);
            rimImg.style.transformOrigin = `${W / 2}px ${cy}px`;
            rimImg.style.transform = `scale(${s})`;
          }
        }
        if (gloss) {
          gloss.style.visibility = on ? "visible" : "hidden";
          if (on) {
            gloss.style.opacity = String(glassOn);
            gloss.style.width = `${w}px`;
            gloss.style.height = `${m}px`;
            gloss.style.transform = `translate(${left}px, ${top}px)`;
            // the light stays put while the drop swells toward you, so the highlight slides round the rim
            spec?.setAttribute("transform", `rotate(${-4 - grow * 26} 50 84)`);
          }
        }
        if (shadow) {
          shadow.style.visibility = on ? "visible" : "hidden";
          if (on) {
            shadow.style.opacity = String(glassOn * (1 - grow * 0.35));
            shadow.style.transform = `translate(${left}px, ${top}px) scale(${m / 130})`;
            shadow.style.setProperty("--dx", `${5 + grow * 9}px`);
            shadow.style.setProperty("--dy", `${7 + grow * 12}px`);
          }
        }
      };
      // Hold the small drop under the intro line for a beat, then flood the screen.
      tl.fromTo(
        d,
        { m: () => vmin() * 0.42, py: 0.86 },
        { m: () => vmax() * 5.6, py: 0.6, duration: 0.85, ease: "power2.in", onUpdate: apply },
        0.15,
      )
        .fromTo(img, { scale: 1.35 }, { scale: 1, duration: 1, onUpdate: apply }, 0)
        .to(intro, { opacity: 0, y: -40, duration: 0.2, stagger: 0.04 }, 0.24)
        .to(shade, { opacity: 1, duration: 0.2 }, 0.72);
      apply();
      const onResize = () => apply();
      window.addEventListener("resize", onResize);
      rules.forEach((r, i) => {
        tl.to(r, { opacity: 1, yPercent: 0, duration: 0.12, ease: "power3.out" }, 0.78 + i * 0.06);
      });
      tl.to({}, { duration: 0.12 });
      return () => window.removeEventListener("resize", onResize);
    },
    { scope: root },
  );

  return (
    <section
      ref={root}
      aria-labelledby="promise-heading"
      className="group relative bg-porcelain data-[enhanced=true]:h-[320vh]"
    >
      <div data-stage data-header="dark" className="relative flex min-h-[100svh] items-center justify-center overflow-hidden group-data-[enhanced=true]:sticky group-data-[enhanced=true]:top-0 group-data-[enhanced=true]:h-[100svh] phone:min-h-0 phone:flex-col phone:items-stretch">
        {/* Intro copy that frames the drop */}
        <div className="pointer-events-none absolute inset-x-0 top-[14vh] z-10 hidden text-center group-data-[enhanced=true]:block phone:relative phone:inset-auto phone:block phone:bg-porcelain phone:py-6 phone:text-left">
          <p data-intro className="eyebrow text-river phone:px-4">
            The Rill way
          </p>
          <p data-intro className="t-2 mx-auto mt-4 max-w-4xl px-4 font-display font-semibold text-abyss phone:mt-2">
            Every job starts <span className="accent font-normal text-petrol">exactly</span> the same way.
          </p>
        </div>

        {/* Desktop glass: the drop's soft shadow on the wall and the light it focuses there (a teal caustic) */}
        <div
          data-drop-shadow
          aria-hidden
          className="pointer-events-none invisible absolute left-0 top-0 hidden h-[130px] w-[100px] origin-top-left opacity-0 will-change-transform group-data-[enhanced=true]:block phone:!hidden"
        >
          <span className="absolute left-[calc(-8px+var(--dx,6px))] top-[calc(30px+var(--dy,8px))] h-[110px] w-[116px] rounded-full bg-[radial-gradient(closest-side,rgba(6,34,47,0.2),rgba(6,34,47,0.09)_62%,transparent)]" />
          <span className="absolute left-[calc(34px+var(--dx,6px)*2)] top-[calc(112px+var(--dy,8px)*1.3)] h-[16px] w-[44px] -rotate-[18deg] rounded-full bg-[radial-gradient(closest-side,rgba(255,255,255,0.95),rgba(154,217,210,0.7)_45%,rgba(14,116,112,0.18)_75%,transparent)]" />
        </div>

        <div
          data-window
          className="absolute inset-0 [mask-image:url(/brand/drop-mask.svg)] [mask-position:50%_var(--py,60%)] [mask-repeat:no-repeat] [mask-size:auto_var(--m,560vmax)] [-webkit-mask-image:url(/brand/drop-mask.svg)] [-webkit-mask-position:50%_var(--py,60%)] [-webkit-mask-repeat:no-repeat] [-webkit-mask-size:auto_var(--m,560vmax)] phone:[-webkit-mask-image:none] phone:[mask-image:none]"
          style={{ ["--m" as string]: "560vmax" }}
        >
          <div data-img className="absolute inset-0 will-change-transform phone:will-change-auto">
            <Image
              src="/images/plumber-bathroom.jpg"
              alt="Rill plumber at work in a bright modern bathroom"
              fill
              sizes="100vw"
              quality={70}
              className="object-cover"
            />
          </div>
          <div data-shade className="absolute inset-0 will-change-[opacity] phone:will-change-auto bg-[linear-gradient(90deg,rgba(6,34,47,0.85)_0%,rgba(6,34,47,0.35)_60%,rgba(6,34,47,0.1)_100%)] phone:bg-none phone:bg-abyss/70" />
        </div>

        {/* Desktop glass: a ring of the same photo bent toward the centre (the refraction at the edge) */}
        <div
          data-rim
          aria-hidden
          className="pointer-events-none invisible absolute inset-0 hidden opacity-0 [mask-composite:exclude] [mask-image:url(/brand/drop-mask.svg),url(/brand/drop-mask.svg)] [mask-repeat:no-repeat] [-webkit-mask-composite:xor] [-webkit-mask-image:url(/brand/drop-mask.svg),url(/brand/drop-mask.svg)] [-webkit-mask-repeat:no-repeat] group-data-[enhanced=true]:block phone:!hidden"
        >
          <div data-rim-img className="absolute inset-0">
            <Image src="/images/plumber-bathroom.jpg" alt="" fill sizes="100vw" quality={70} className="object-cover brightness-110 saturate-[1.15]" />
          </div>
        </div>
        {/* ...and its gloss: thicker glass darkening the edge, a Fresnel rim, the highlight that slides round as it grows */}
        <svg
          data-gloss
          aria-hidden
          viewBox="0 0 100 130"
          preserveAspectRatio="none"
          className="pointer-events-none invisible absolute left-0 top-0 hidden overflow-visible opacity-0 group-data-[enhanced=true]:block phone:!hidden"
        >
          <defs>
            <radialGradient id="drop-vol" cx="0.44" cy="0.6" r="0.62">
              <stop offset="0.6" stopColor="#06222f" stopOpacity="0" />
              <stop offset="0.88" stopColor="#06222f" stopOpacity="0.16" />
              <stop offset="1" stopColor="#06222f" stopOpacity="0.42" />
            </radialGradient>
            <linearGradient id="drop-fresnel" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
              <stop offset="0.42" stopColor="#fff" stopOpacity="0.12" />
              <stop offset="0.7" stopColor="#cdeff5" stopOpacity="0.1" />
              <stop offset="1" stopColor="#cdeff5" stopOpacity="0.85" />
            </linearGradient>
            <linearGradient id="drop-streak" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset="0.5" stopColor="#fff" stopOpacity="0.9" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <radialGradient id="drop-glint">
              <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
              <stop offset="0.45" stopColor="#fff" stopOpacity="0.5" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </radialGradient>
          </defs>
          <path d="M50 0C50 0 6 54 6 84a44 44 0 0 0 88 0C94 54 50 0 50 0Z" fill="url(#drop-vol)" />
          <path d="M50 1C50 1 7 54 7 84a43 43 0 0 0 86 0C93 54 50 1 50 1Z" fill="none" stroke="url(#drop-fresnel)" strokeWidth="1.3" />
          <g data-spec>
            <path d="M15.5 74A36 36 0 0 1 33 52.5" fill="none" stroke="url(#drop-streak)" strokeWidth="4.2" strokeLinecap="round" />
            <circle cx="37.5" cy="48.5" r="2.6" fill="url(#drop-glint)" />
            <path d="M88 92A38 38 0 0 1 66 120" fill="none" stroke="#cdeff5" strokeOpacity="0.6" strokeWidth="2.2" strokeLinecap="round" />
          </g>
          <path d="M45 12Q33 30 25 46" fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.6" strokeLinecap="round" />
        </svg>

        <div className="on-dark container-x relative z-10 py-24 text-white phone:py-7">
          <h2 id="promise-heading" className="sr-only">
            How every Rill job starts
          </h2>
          <ul className="font-display font-semibold">
            {lines.map((l, i) => (
              <li key={l} className="overflow-hidden">
                <span data-rule className={i === 3 ? "t-1 accent block font-normal text-spray" : "t-1 block"}>
                  {l}
                </span>
              </li>
            ))}
          </ul>
          <p data-rule className="mt-8 max-w-md text-lg text-white/85 phone:mt-4 phone:text-[0.98rem]">
            Flat price before we touch a thing. Floors protected, mess cleaned, 1-year labor warranty on everything we do.
          </p>
        </div>
      </div>
    </section>
  );
}
