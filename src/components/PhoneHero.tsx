import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { motion, useMotionValue, useSpring, useTransform, type MotionValue } from 'motion/react';
import { cn } from '../lib/utils';
import { DOC_TYPE_OPTIONS } from '../lib/api';
import { prefersReducedMotion, tick } from '../lib/phone';
import type { HeroScreenProps } from './HeroScreen';

const Icon = ({ name, className }: { name: string; className?: string }) => (
  <span aria-hidden="true" className={cn('material-symbols-outlined', className)}>
    {name}
  </span>
);

/** A drifting network of points that leans towards the finger. Rests while off screen. */
function Constellation() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const still = prefersReducedMotion();
    const colors = ['#22d3ee', '#a78bfa', '#34d399'];
    let w = 0,
      h = 0,
      frame = 0,
      visible = true;
    const finger = { x: -999, y: -999 };
    const points = Array.from({ length: 42 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.0005,
      vy: (Math.random() - 0.5) * 0.0005,
      r: 0.8 + Math.random() * 1.5,
      color: colors[i % 3],
    }));
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const at = points.map(p => {
        const x = p.x * w,
          y = p.y * h;
        const dx = finger.x - x,
          dy = finger.y - y;
        const pull = Math.max(0, 1 - Math.hypot(dx, dy) / 150) * 0.35;
        return { x: x + dx * pull, y: y + dy * pull };
      });
      for (let i = 0; i < at.length; i++) {
        for (let j = i + 1; j < at.length; j++) {
          const near = 1 - Math.hypot(at[i].x - at[j].x, at[i].y - at[j].y) / 105;
          if (near <= 0) continue;
          ctx.strokeStyle = `rgba(125, 211, 252, ${near * 0.3})`;
          ctx.beginPath();
          ctx.moveTo(at[i].x, at[i].y);
          ctx.lineTo(at[j].x, at[j].y);
          ctx.stroke();
        }
        ctx.fillStyle = points[i].color;
        ctx.beginPath();
        ctx.arc(at[i].x, at[i].y, points[i].r, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    const loop = () => {
      for (const p of points) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > 1) p.vx *= -1;
        if (p.y < 0 || p.y > 1) p.vy *= -1;
      }
      draw();
      frame = requestAnimationFrame(loop);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (still) draw();
      else if (visible && !document.hidden) frame = requestAnimationFrame(loop);
    };
    const size = new ResizeObserver(() => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      [w, h] = [canvas.clientWidth, canvas.clientHeight];
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    });
    size.observe(canvas);
    const sight = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      run();
    });
    sight.observe(canvas);
    const move = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      [finger.x, finger.y] = [e.clientX - box.left, e.clientY - box.top];
    };
    const leave = () => {
      finger.x = finger.y = -999;
    };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', leave);
    window.addEventListener('pointercancel', leave);
    document.addEventListener('visibilitychange', run);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      sight.disconnect();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', leave);
      window.removeEventListener('pointercancel', leave);
      document.removeEventListener('visibilitychange', run);
    };
  }, []);
  return <canvas ref={ref} aria-hidden="true" className="absolute inset-0 w-full h-full" />;
}

// What the app reads from the sample invoice in samples/, each value as the beam reaches it.
// Positions belong to a 328 × 300 stage; `from` is the value on the paper.
const FOUND = [
  {
    label: 'Invoice no.',
    value: 'ET/2024-25/0147',
    at: 0.55,
    chip: 'left-0 top-[26px]',
    from: [128, 92],
    to: [74, 72],
    depth: 26,
  },
  {
    label: 'Due date',
    value: '14 Aug 2024',
    at: 1.0,
    chip: 'right-0 top-[78px]',
    from: [206, 116],
    to: [262, 122],
    depth: 38,
  },
  {
    label: 'GSTIN',
    value: 'Format checked',
    at: 1.6,
    chip: 'left-0 top-[164px]',
    from: [124, 150],
    to: [66, 172],
    depth: 34,
  },
  {
    label: 'Total',
    value: '₹18,880.00',
    at: 2.5,
    chip: 'right-0 top-[212px]',
    from: [212, 210],
    to: [264, 222],
    depth: 46,
  },
];

/** The sample invoice under a scanning beam, giving up its values one by one. */
function Scanner({ tiltX, tiltY }: { tiltX: MotionValue<number>; tiltY: MotionValue<number> }) {
  const rotateY = useTransform(tiltX, [-1, 1], [-26, 4]);
  const rotateX = useTransform(tiltY, [-1, 1], [22, 2]);
  return (
    <div
      role="img"
      aria-label="A sample invoice being scanned: its number, due date, GSTIN and total are read"
      className="hero-stage relative w-[328px] h-[300px] shrink-0 [perspective:900px]"
    >
      <div className="absolute left-1/2 top-[262px] -translate-x-1/2 w-56 h-10 rounded-[100%] bg-cyan-400/35 blur-2xl" />
      <motion.div
        style={{ rotateX, rotateY, rotateZ: -3 }}
        className="absolute left-[88px] top-[36px] w-[152px] h-[214px] [transform-style:preserve-3d]"
      >
        <div className="absolute inset-0 rounded-xl bg-white/15 translate-x-3 translate-y-3" />
        <div className="absolute inset-0 rounded-xl bg-gradient-to-b from-white to-slate-100 shadow-[0_30px_60px_-12px_rgba(0,0,0,0.8)] overflow-hidden p-3.5 text-slate-800">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-[9px] font-black tracking-wide">TAX INVOICE</p>
              <p className="text-[6px] text-slate-500">Example Traders Pvt Ltd, Pune</p>
            </div>
            <span className="w-5 h-5 rounded-md bg-cyan-600/90" />
          </div>
          <p className="hero-value mt-2.5 w-fit text-[7px] font-mono" style={{ animationDelay: '0.55s' }}>
            ET/2024-25/0147
          </p>
          <p className="hero-value mt-1.5 w-fit text-[7px] font-mono" style={{ animationDelay: '1s' }}>
            Due 14/08/2024
          </p>
          <div className="mt-2 h-px bg-slate-300" />
          <p className="hero-value mt-2 w-fit text-[7px] font-mono" style={{ animationDelay: '1.6s' }}>
            GSTIN 27ABCDE1234F1Z5
          </p>
          {[82, 64, 74].map(width => (
            <div key={width} className="flex justify-between mt-2">
              <span className="h-1.5 rounded bg-slate-200" style={{ width: `${width - 20}%` }} />
              <span className="h-1.5 w-6 rounded bg-slate-300" />
            </div>
          ))}
          <div className="mt-3 pt-2 border-t border-slate-300 flex justify-between items-center">
            <span className="text-[7px] font-bold">TOTAL</span>
            <span className="hero-value text-[10px] font-black" style={{ animationDelay: '2.5s' }}>
              ₹18,880.00
            </span>
          </div>
          <div className="hero-beam absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-transparent to-cyan-400/45 border-b-2 border-cyan-400 shadow-[0_6px_24px_rgba(34,211,238,0.9)]" />
        </div>
      </motion.div>
      <svg className="absolute inset-0 overflow-visible" width="328" height="300">
        {FOUND.map(f => {
          const [x1, y1] = f.from,
            [x2, y2] = f.to;
          return (
            <path
              key={f.label}
              pathLength={1}
              className="hero-line"
              style={{ animationDelay: `${f.at}s` }}
              d={`M${x1} ${y1} C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`}
              fill="none"
              stroke="#22d3ee"
              strokeWidth="1.5"
            />
          );
        })}
      </svg>
      {FOUND.map(f => (
        <Chip key={f.label} {...f} tiltX={tiltX} tiltY={tiltY} />
      ))}
    </div>
  );
}

function Chip({
  label,
  value,
  at,
  chip,
  depth,
  tiltX,
  tiltY,
}: (typeof FOUND)[number] & { tiltX: MotionValue<number>; tiltY: MotionValue<number> }) {
  const x = useTransform(tiltX, v => (v * depth) / 3);
  const y = useTransform(tiltY, v => (v * depth) / 4);
  return (
    <motion.div style={{ x, y }} className={cn('absolute', chip)}>
      <div
        className="hero-chip rounded-2xl bg-slate-900/90 border border-white/15 pl-2.5 pr-3 py-2 shadow-[0_16px_32px_-8px_rgba(0,0,0,0.8)] flex items-center gap-2"
        style={{ animationDelay: `${at + 0.15}s` }}
      >
        <Icon name="check_circle" className="text-base text-emerald-400" />
        <div>
          <p className="text-[9px] leading-tight text-slate-400">{label}</p>
          <p className="text-[11px] leading-tight font-bold text-white whitespace-nowrap">{value}</p>
        </div>
      </div>
    </motion.div>
  );
}

const ease = [0.22, 1, 0.36, 1] as const;
const Rise = ({ delay, className, children }: { delay: number; className?: string; children: ReactNode }) => (
  <motion.div
    initial={{ opacity: 0, y: 26 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay, duration: 0.7, ease }}
    className={className}
  >
    {children}
  </motion.div>
);

const STORY: { title: string; text: string; className: string; art: ReactNode }[] = [
  {
    title: 'Proof, not guesses',
    text: 'Tap a value to see the line it was read from, with a confidence score.',
    className: 'bg-gradient-to-br from-cyan-600 to-sky-800',
    art: (
      <div className="w-full space-y-2.5">
        <p className="h-2 w-3/4 rounded bg-white/25" />
        <p className="w-fit rounded-md bg-white text-sky-900 text-sm font-bold px-2.5 py-1.5 -rotate-1 shadow-xl">
          Total ₹18,880.00
        </p>
        <p className="h-2 w-5/6 rounded bg-white/25" />
        <p className="h-2 w-1/2 rounded bg-white/25" />
      </div>
    ),
  },
  {
    title: 'Catches mistakes',
    text: 'Totals that do not add up, dates that clash, names that differ between documents.',
    className: 'bg-gradient-to-br from-[#be1f5b] to-[#b8430f]',
    art: (
      <div className="w-full grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <p className="rounded-2xl bg-white/15 p-3 text-center text-sm font-bold">
          <span className="block text-[11px] font-medium text-white/75">Aadhaar</span>12 Mar 2004
        </p>
        <span className="w-9 h-9 rounded-full bg-white text-rose-600 text-lg font-black flex items-center justify-center shadow-xl">
          !
        </span>
        <p className="rounded-2xl bg-white/15 p-3 text-center text-sm font-bold">
          <span className="block text-[11px] font-medium text-white/75">Marksheet</span>21 Mar 2004
        </p>
      </div>
    ),
  },
  {
    title: 'Ask it anything',
    text: 'In English or Hindi. Answers name the document and page they came from.',
    className: 'bg-gradient-to-br from-violet-600 to-indigo-800',
    art: (
      <div className="w-full space-y-2 text-sm">
        <p className="ml-auto w-fit rounded-2xl rounded-br-md bg-white text-indigo-900 font-semibold px-3.5 py-2">
          कुल राशि कितनी है?
        </p>
        <p className="w-fit rounded-2xl rounded-bl-md bg-white/15 px-3.5 py-2 font-medium">
          ₹18,880.00 <span className="ml-1 rounded bg-white/25 px-1.5 text-xs">p. 1</span>
        </p>
      </div>
    ),
  },
  {
    title: 'See it connect',
    text: 'Turn a document into a map you can pinch, explore and quiz yourself on.',
    className: 'bg-gradient-to-br from-emerald-600 to-teal-800',
    art: (
      <svg viewBox="0 0 240 110" className="w-full">
        <g stroke="white" strokeOpacity="0.45" strokeWidth="2">
          <path d="M120 55 40 22M120 55 205 26M120 55 58 92M120 55 190 92" />
        </g>
        {[
          [40, 22, 11],
          [205, 26, 14],
          [58, 92, 13],
          [190, 92, 10],
        ].map(([x, y, r]) => (
          <circle key={x} cx={x} cy={y} r={r} fill="white" fillOpacity="0.35" />
        ))}
        <circle cx="120" cy="55" r="23" fill="white" />
        <circle cx="120" cy="55" r="9" fill="#059669" />
      </svg>
    ),
  },
];

function Story() {
  const [index, setIndex] = useState(0);
  const row = useRef<HTMLUListElement>(null);
  const step = () => {
    const [a, b] = row.current?.children as unknown as HTMLElement[];
    return b.offsetLeft - a.offsetLeft;
  };
  return (
    <section aria-label="What it does" className="space-y-4">
      <ul
        ref={row}
        onScroll={e => setIndex(Math.min(STORY.length - 1, Math.round(e.currentTarget.scrollLeft / step())))}
        className="no-scrollbar flex gap-3 overflow-x-auto snap-x snap-mandatory px-5 scroll-px-5"
      >
        {STORY.map(s => (
          <li
            key={s.title}
            className={cn('snap-start shrink-0 w-[82%] rounded-[32px] p-6 text-white flex flex-col gap-6', s.className)}
          >
            <div aria-hidden="true" className="h-32 flex items-center">
              {s.art}
            </div>
            <div>
              <h3 className="text-2xl font-headline font-bold tracking-tight">{s.title}</h3>
              <p className="mt-1.5 text-[15px] leading-snug text-white/85">{s.text}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex justify-center gap-1.5">
        {STORY.map((s, i) => (
          <button
            key={s.title}
            type="button"
            aria-label={`Show “${s.title}”`}
            aria-current={i === index ? 'true' : undefined}
            onClick={() => row.current?.scrollTo({ left: i * step(), behavior: 'smooth' })}
            className="py-3 px-0.5"
          >
            <span
              className={cn(
                'block h-1.5 rounded-full transition-all duration-300',
                i === index ? 'w-7 bg-primary' : 'w-1.5 bg-slate-400/50',
              )}
            />
          </button>
        ))}
      </div>
    </section>
  );
}

/** Home on a phone: one full screen that shows the product at work, then what it can do. */
export function PhoneHero({ onStartJourney, onOpenSaved, isSignedIn }: HeroScreenProps) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const tiltX = useSpring(x, { stiffness: 90, damping: 16 });
  const tiltY = useSpring(y, { stiffness: 90, damping: 16 });

  // Tilting the phone tilts the paper (where the browser shares the sensor without asking).
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    const tilt = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      x.set(clamp(e.gamma / 28));
      y.set(clamp((e.beta - 45) / 32));
    };
    window.addEventListener('deviceorientation', tilt);
    return () => window.removeEventListener('deviceorientation', tilt);
  }, [x, y]);

  const start = () => {
    tick();
    onStartJourney();
  };
  return (
    <div className="-mx-4 -mt-phone-header space-y-9" data-testid="phone-hero">
      <section
        onPointerMove={e => {
          if (prefersReducedMotion()) return;
          x.set((e.clientX / window.innerWidth) * 2 - 1);
          y.set((e.clientY / window.innerHeight) * 2 - 1);
        }}
        className="relative overflow-hidden rounded-b-[40px] bg-[#050a18] text-white min-h-[calc(100svh+2.5rem)] flex flex-col pt-phone-header pb-40 px-5"
      >
        <div aria-hidden="true" className="hero-aurora absolute -inset-1/4" />
        <Constellation />
        <div className="relative text-center pt-3">
          <h2 className="font-headline font-bold tracking-[-0.045em] leading-[0.92] text-[clamp(2.9rem,15.2vw,4.4rem)]">
            {['Uncover the', 'Hidden Links'].map((line, i) => (
              <span key={line} className="block overflow-hidden pb-[0.14em] -mb-[0.06em]">
                <motion.span
                  initial={{ y: '110%' }}
                  animate={{ y: 0 }}
                  transition={{ delay: 0.1 + i * 0.12, duration: 0.9, ease }}
                  className={cn('block', i === 1 && 'hero-gradient')}
                >
                  {line}
                </motion.span>
              </span>
            ))}
          </h2>
          <Rise delay={0.45} className="mt-3 text-base leading-snug text-slate-300 max-w-[20rem] mx-auto">
            Photograph any document. Get the facts, catch the mistakes, ask it questions.
          </Rise>
        </div>
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.35, duration: 1, ease }}
          className="relative flex-1 flex items-center justify-center"
        >
          <Scanner tiltX={tiltX} tiltY={tiltY} />
        </motion.div>
        <Rise delay={0.7} className="relative space-y-1">
          <button
            type="button"
            onClick={start}
            className="hero-cta relative w-full h-[3.75rem] rounded-[22px] overflow-hidden bg-white text-slate-950 text-lg font-bold flex items-center justify-center gap-2.5 active:scale-[0.97] transition-transform"
          >
            <Icon name="document_scanner" className="text-2xl" />
            Scan a document
          </button>
          <button
            type="button"
            onClick={onOpenSaved}
            className="w-full h-11 text-sm font-semibold text-slate-300 active:text-white"
          >
            {isSignedIn ? 'Open Saved Maps' : 'Sign In to Save Maps'}
          </button>
        </Rise>
      </section>

      <div className="space-y-3">
        <h3 className="px-5 text-[1.7rem] font-headline font-bold tracking-tight leading-tight">
          One photo in.
          <br />
          <span className="text-on-surface-variant">Everything out.</span>
        </h3>
        <Story />
      </div>

      <div
        aria-label="Documents it reads"
        role="group"
        className="overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]"
      >
        <div className="hero-marquee flex w-max">
          {[0, 1].map(copy => (
            <ul key={copy} aria-hidden={copy === 1} className="flex gap-2.5 pr-2.5">
              {DOC_TYPE_OPTIONS.filter(o => o.id !== 'other').map(o => (
                <li
                  key={o.id}
                  className="px-4 py-2.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold whitespace-nowrap"
                >
                  {o.label}
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>

      <section className="mx-5 rounded-[32px] p-6 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-600/15">
        <span
          aria-hidden="true"
          className="flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-600 text-white mb-4"
        >
          <Icon name="lock" />
        </span>
        <h3 className="text-2xl font-headline font-bold tracking-tight">Private when it matters</h3>
        <p className="mt-1.5 text-[15px] leading-snug text-on-surface-variant">
          Switch on High-Privacy Mode and documents are read on this app’s own server, without cloud AI. Find it under
          More.
        </p>
      </section>
    </div>
  );
}
