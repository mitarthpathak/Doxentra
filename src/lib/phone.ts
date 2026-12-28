import { useEffect, useState, useSyncExternalStore } from 'react';

// Exactly below Tailwind's md (48rem): the app shell, sheets and compact cards of a phone.
const QUERY = '(width < 48rem)';

/** Whether the phone layout is shown. */
export const usePhone = () =>
  useSyncExternalStore(
    fn => {
      const mq = window.matchMedia(QUERY);
      mq.addEventListener('change', fn);
      return () => mq.removeEventListener('change', fn);
    },
    () => window.matchMedia(QUERY).matches,
  );

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A short tick under the finger, on phones that support it. */
export const tick = () => {
  if (!prefersReducedMotion()) navigator.vibrate?.(8);
};

/** Whether the page is scrolled further than `offset` pixels. */
export function useScrolled(offset: number) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > offset);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [offset]);
  return scrolled;
}

/** Whether the on-screen keyboard is open: it leaves no room for the tab bar. */
export function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    // Android may shrink the window with the keyboard, so compare with the tallest height seen at this width.
    let tallest = window.innerHeight;
    let width = window.innerWidth;
    const update = () => {
      if (window.innerWidth !== width) [width, tallest] = [window.innerWidth, window.innerHeight];
      tallest = Math.max(tallest, window.innerHeight);
      const typing = document.activeElement?.matches('input, textarea, select') ?? false;
      const keyboard = typing && tallest - viewport.height * viewport.scale > 160;
      document.documentElement.classList.toggle('typing', keyboard);
      setOpen(keyboard);
    };
    viewport.addEventListener('resize', update);
    return () => {
      viewport.removeEventListener('resize', update);
      document.documentElement.classList.remove('typing');
    };
  }, []);
  return open;
}
