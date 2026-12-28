import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { cn } from '../lib/utils';
import { tick } from '../lib/phone';

export interface Section {
  id: string;
  label: string;
  count?: number;
  alert?: boolean;
}

/** Phones: the parts of a long page, one tap apart, under the header while it scrolls. */
export function SectionTabs({ sections, label }: { sections: Section[]; label: string }) {
  const [current, setCurrent] = useState(sections[0]?.id);
  const row = useRef<HTMLDivElement>(null);
  const ids = sections.map(s => s.id).join();

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = (row.current?.getBoundingClientRect().bottom ?? 120) + 40;
      const passed = ids
        .split(',')
        .filter(id => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= line);
      setCurrent(passed[passed.length - 1] ?? ids.split(',')[0]);
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
    };
  }, [ids]);

  // Keep the current tab in sight without moving the page.
  useEffect(() => {
    const tab = row.current?.querySelector<HTMLElement>('[aria-current]');
    if (tab && row.current)
      row.current.scrollTo({
        left: tab.offsetLeft - row.current.clientWidth / 2 + tab.offsetWidth / 2,
        behavior: 'smooth',
      });
  }, [current]);

  return (
    <nav aria-label={label} className="sticky top-phone-header z-30 -mx-4 bg-background/85 backdrop-blur-xl">
      <div ref={row} className="relative no-scrollbar flex gap-1 overflow-x-auto px-4 py-2">
        {sections.map(s => (
          <button
            key={s.id}
            type="button"
            aria-current={s.id === current ? 'true' : undefined}
            onClick={() => {
              tick();
              document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className={cn(
              'relative shrink-0 h-10 px-4 rounded-full text-sm font-semibold transition-colors',
              s.id === current ? 'text-background' : 'text-on-surface-variant',
            )}
          >
            {s.id === current && (
              <motion.span
                layoutId={`tab-${label}`}
                transition={{ type: 'spring', stiffness: 480, damping: 38 }}
                className="absolute inset-0 rounded-full bg-on-surface"
              />
            )}
            <span className="relative flex items-center gap-1.5">
              {s.label}
              {s.count != null && (
                <span
                  className={cn(
                    'text-xs tabular-nums',
                    s.alert && s.id !== current ? 'text-red-600 dark:text-red-300 font-bold' : 'opacity-65',
                  )}
                >
                  {s.count}
                </span>
              )}
            </span>
          </button>
        ))}
      </div>
    </nav>
  );
}
