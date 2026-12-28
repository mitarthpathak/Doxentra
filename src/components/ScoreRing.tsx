import { motion } from 'motion/react';
import { cn } from '../lib/utils';
import { confidenceBand, percent } from '../lib/api';

const COLOR = { high: '#10b981', medium: '#f59e0b', low: '#ef4444' } as const;
const RADIUS = 20;
const LENGTH = 2 * Math.PI * RADIUS;

/** A confidence score as a ring that fills up; the number inside says it in words. */
export function ScoreRing({
  value,
  className,
  showValue = true,
}: {
  value: number | null | undefined;
  className?: string;
  showValue?: boolean;
}) {
  return (
    <span className={cn('relative inline-flex items-center justify-center shrink-0', className)}>
      <svg viewBox="0 0 48 48" aria-hidden="true" className="absolute inset-0 w-full h-full -rotate-90">
        <circle cx="24" cy="24" r={RADIUS} fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="4.5" />
        <motion.circle
          cx="24"
          cy="24"
          r={RADIUS}
          fill="none"
          stroke={COLOR[confidenceBand(value)]}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={LENGTH}
          initial={{ strokeDashoffset: LENGTH }}
          animate={{ strokeDashoffset: LENGTH * (1 - Math.min(1, value ?? 0)) }}
          transition={{ duration: 1.1, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      {showValue && (
        <span className="text-xs font-bold tabular-nums" aria-label={`${percent(value)} confidence`}>
          {percent(value)}
        </span>
      )}
    </span>
  );
}
