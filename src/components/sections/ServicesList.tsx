"use client";

import Image from "next/image";
import Link from "@/components/ui/Link";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import type { ServiceLink } from "@/content/services";
import { ArrowUpRight } from "@/components/ui/Icons";
import { Reveal, SplitReveal } from "@/components/ui/Reveal";
import { isPhone } from "@/lib/phone";
import { prefersReducedMotion } from "@/lib/gsap";

/**
 * Typographic service index. On desktop a photo window follows the cursor and
 * swaps images as you move down the list; on phones each row carries its thumbnail.
 * On desktop the list is plumbed into the Pipeline beside it: as a row's divider passes the water front
 * (62% down the screen, where the pipe's water is), it fills with water from left to right up to the pipe,
 * and the fitting where it meets the pipe turns yellow like the pipe's wet joints.
 */
export function ServicesList({ services }: { services: ServiceLink[] }) {
  const wrap = useRef<HTMLDivElement>(null);
  const float = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const pos = useRef({ x: 0, y: 0, tx: 0, ty: 0, raf: 0 });

  const loop = () => {
    const p = pos.current;
    p.x += (p.tx - p.x) * 0.14;
    p.y += (p.ty - p.y) * 0.14;
    if (float.current) float.current.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) translate(-50%, -50%) rotate(${(p.tx - p.x) * 0.03}deg)`;
    p.raf = requestAnimationFrame(loop);
  };

  const onMove = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || !wrap.current) return;
    const r = wrap.current.getBoundingClientRect();
    pos.current.tx = e.clientX - r.left;
    pos.current.ty = e.clientY - r.top;
  };
  const onEnter = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || !wrap.current) return;
    const r = wrap.current.getBoundingClientRect();
    pos.current.x = pos.current.tx = e.clientX - r.left;
    pos.current.y = pos.current.ty = e.clientY - r.top;
    cancelAnimationFrame(pos.current.raf);
    pos.current.raf = requestAnimationFrame(loop);
  };
  useEffect(() => {
    const list = wrap.current;
    const section = list?.closest("section");
    if (!list || !section || isPhone()) return;
    const pipe = list.closest<HTMLElement>(".pipeline");
    const rows = [...list.querySelectorAll<HTMLElement>("li")].map((li) => ({
      li,
      wet: li.querySelector<HTMLElement>("[data-wet]")!,
      joint: li.querySelector<HTMLElement>("[data-joint]")!,
      left: false,
    }));
    const reduce = prefersReducedMotion();
    let raf = 0;
    const update = () => {
      raf = 0;
      const front = window.innerHeight * 0.62;
      const bottoms = rows.map((r) => r.li.getBoundingClientRect().bottom);
      rows.forEach((r, i) => {
        const p = reduce ? 1 : Math.min(1, Math.max(0, (front - bottoms[i]) / 170));
        r.wet.style.transform = `scaleX(${p})`;
        // the water reaches the fitting last when the pipe is on the right, first when it's on the left
        r.joint.classList.toggle("is-wet", r.left ? p > 0.02 : p >= 0.98);
      });
    };
    const measure = () => {
      const px = parseFloat(getComputedStyle(section).getPropertyValue("--pipe-x"));
      const pl = pipe?.getBoundingClientRect().left ?? 0;
      const boxes = rows.map((r) => r.li.getBoundingClientRect());
      rows.forEach((r, i) => {
        const b = boxes[i];
        const known = Number.isFinite(px);
        const x = known ? pl + px - b.left : b.width; // the pipe, in the row's own coordinates
        r.left = known && x < b.width / 2;
        const from = r.left ? x : 0;
        const to = r.left ? b.width : x;
        r.wet.style.left = `${from}px`;
        r.wet.style.width = `${Math.max(0, to - from)}px`;
        r.joint.style.left = `${x - 8}px`;
        r.joint.style.display = known ? "block" : "none";
      });
      update();
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measure);
    pipe?.addEventListener("pipe:measure", measure);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", measure);
      pipe?.removeEventListener("pipe:measure", measure);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const onLeave = () => {
    setHover(null);
    cancelAnimationFrame(pos.current.raf);
  };

  return (
    <section data-pipe aria-labelledby="services-heading" className="section-y relative bg-water">
      <div className="container-x">
        <div className="grid gap-8 lg:grid-cols-[1fr_1fr] lg:items-end phone:gap-2.5">
          <div>
            <p className="eyebrow text-river">Services</p>
            <SplitReveal as="h2" id="services-heading" className="t-1 mt-4 font-display font-semibold phone:mt-2">
              Everything wet, <span className="accent font-normal text-petrol">handled.</span>
            </SplitReveal>
          </div>
          <p className="max-w-md text-lg text-slate lg:justify-self-end phone:text-[0.98rem]">
            Nine services, one standard: licensed plumbers, flat prices and a van stocked to finish most jobs on the first visit.
          </p>
        </div>

        <div ref={wrap} className="relative mt-14 phone:mt-3" onPointerMove={onMove} onPointerEnter={onEnter} onPointerLeave={onLeave}>
          <Reveal as="ul" stagger={0.05} y={30} className="border-t border-abyss/10 phone:grid phone:grid-cols-2 phone:gap-2 phone:border-t-0">
            {services.map((s, i) => (
              <li key={s.slug} className="relative border-b border-abyss/10 phone:min-w-0 phone:border-b-0 phone:last:col-span-2">
                <span aria-hidden data-wet className="svc-wet phone:hidden" />
                <span aria-hidden data-joint className="rail-joint pointer-events-none absolute -bottom-[9px] z-[25] hidden h-[18px] w-4 rounded-[5px] phone:!hidden" />
                <Link
                  href={`/services/${s.slug}`}
                  onPointerEnter={() => setHover(i)}
                  onFocus={() => setHover(null)}
                  data-cursor="View"
                  className="group grid grid-cols-[auto_1fr_auto] items-center gap-4 py-5 transition-colors sm:gap-8 lg:py-7 phone:h-full phone:grid-cols-[2.5rem_minmax(0,1fr)] phone:!gap-2 phone:rounded-2xl phone:bg-porcelain phone:!py-1.5 phone:pl-1.5 phone:pr-2"
                >
                  <span className="relative size-16 overflow-hidden rounded-2xl sm:size-20 lg:hidden phone:!size-10 phone:rounded-xl">
                    <Image src={s.image} alt="" fill sizes="80px" quality={60} className="object-cover" />
                  </span>
                  <span className="hidden w-10 font-display text-sm font-semibold text-slate lg:block">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="min-w-0">
                    <span
                      className={clsx(
                        "block font-display text-[1.6rem] font-semibold leading-none tracking-tight transition-[transform,color] duration-500 ease-[var(--ease-out-expo)] sm:text-4xl lg:text-[3.4rem] phone:!text-[0.94rem] phone:!leading-[1.08]",
                        "group-hover:translate-x-3 group-hover:text-petrol",
                      )}
                    >
                      {s.name}
                    </span>
                    <span className="mt-1.5 block text-sm text-slate lg:hidden phone:mt-0 phone:text-[0.78rem] phone:leading-tight">From {s.from}</span>
                  </span>
                  <span className="flex items-center gap-6 phone:hidden">
                    <span className="hidden text-right lg:block">
                      <span className="block text-sm text-slate">From</span>
                      <span className="font-display text-2xl font-semibold tracking-tight">{s.from}</span>
                    </span>
                    <span className="grid size-11 place-items-center rounded-full bg-abyss/5 transition-[background-color,color,transform] duration-500 group-hover:rotate-45 group-hover:bg-petrol group-hover:text-white">
                      <ArrowUpRight size={20} />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </Reveal>

          <div
            ref={float}
            aria-hidden
            className={clsx(
              "pointer-events-none absolute left-0 top-0 z-10 hidden h-[17rem] w-[13rem] transition-opacity duration-300 lg:block",
              hover === null ? "opacity-0" : "opacity-100",
            )}
          >
            <div className="mask-drop relative h-full w-full">
              {services.map((s, i) => (
                <Image
                  key={s.slug}
                  src={s.image}
                  alt=""
                  fill
                  sizes="208px"
                  quality={60}
                  className={clsx(
                    "object-cover transition-[opacity,transform] duration-700 ease-[var(--ease-out-expo)]",
                    hover === i ? "scale-100 opacity-100" : "scale-125 opacity-0",
                  )}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
