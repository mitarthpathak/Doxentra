import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { motion, AnimatePresence, useDragControls, type PanInfo } from 'motion/react';
import { cn } from '../lib/utils';
import { usePhone } from '../lib/phone';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * On phones a dialog is a sheet that rises from the bottom edge and closes when its
 * handle is pulled down. Spread `motionProps` on the panel and put `handle` first in it.
 */
export function useSheet(onClose: () => void) {
  const phone = usePhone();
  const controls = useDragControls();
  if (!phone) return { phone, handle: null, motionProps: {} };
  return {
    phone,
    handle: (
      <div
        aria-hidden="true"
        onPointerDown={e => controls.start(e)}
        data-testid="sheet-handle"
        className="shrink-0 flex justify-center pt-3 pb-2 touch-none cursor-grab active:cursor-grabbing"
      >
        <span className="h-1.5 w-11 rounded-full bg-slate-300 dark:bg-slate-600" />
      </div>
    ),
    motionProps: {
      initial: { y: '100%' },
      animate: { y: 0 },
      exit: { y: '100%' },
      transition: { type: 'spring' as const, damping: 34, stiffness: 340 },
      drag: 'y' as const,
      dragControls: controls,
      dragListener: false,
      dragConstraints: { top: 0, bottom: 0 },
      dragElastic: { top: 0, bottom: 1 },
      onDragEnd: (_: unknown, info: PanInfo) => {
        if (info.offset.y > 110 || info.velocity.y > 600) onClose();
      },
    },
  };
}

interface DialogProps {
  isOpen: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
  className?: string;
  /** Near the top of the page instead of centred. */
  top?: boolean;
}

/**
 * Modal dialog: focus moves in and stays in, Escape and the backdrop close it,
 * the page behind does not scroll, and focus returns to where it was. A bottom sheet on phones.
 */
export function Dialog({ isOpen, onClose, label, children, className, top = false }: DialogProps) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  const { phone, handle, motionProps } = useSheet(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const focusable = () =>
      [...(panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE) || [])].filter(el => el.offsetParent !== null);
    (panel.current?.querySelector<HTMLElement>('[data-autofocus]') || panel.current)?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusable();
      if (!items.length) return e.preventDefault();
      const [first, last] = [items[0], items[items.length - 1]];
      const inside = panel.current?.contains(document.activeElement);
      if (
        e.shiftKey
          ? document.activeElement === first || document.activeElement === panel.current || !inside
          : document.activeElement === last || !inside
      ) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="dialog"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onMouseDown={e => e.target === e.currentTarget && onClose()}
          className={cn(
            'fixed inset-0 z-[101] flex flex-col items-center p-4 overflow-y-auto bg-black/30 backdrop-blur-sm',
            phone && 'justify-end p-0 overflow-hidden bg-slate-950/55',
          )}
        >
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            {...motionProps}
            className={cn(
              'shrink-0 bg-white dark:bg-slate-800 rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.15)] dark:shadow-[0_20px_60px_rgba(0,0,0,0.5)] w-full max-w-md overflow-hidden border border-slate-100 dark:border-slate-700 outline-none',
              top ? 'mt-[8vh] mb-auto' : 'my-auto',
              className,
              phone && [
                'sheet m-0 max-w-none flex flex-col rounded-t-[32px] rounded-b-none border-0',
                top ? 'h-[90dvh]' : 'max-h-[90dvh]',
              ],
            )}
          >
            {handle}
            <div className={phone ? 'min-h-0 overflow-y-auto overscroll-contain sheet-body' : 'contents'}>
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="Close"
      onClick={onClick}
      className="absolute top-4 right-4 w-9 h-9 sm:w-8 sm:h-8 rounded-full bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 flex items-center justify-center transition-colors"
    >
      <span aria-hidden="true" className="material-symbols-outlined text-slate-500 text-lg">
        close
      </span>
    </button>
  );
}
