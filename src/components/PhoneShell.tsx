import type { ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { tick, useKeyboardOpen, useScrolled } from '../lib/phone';
import { SCREEN_TITLES, type Screen } from '../lib/router';
import { getProcessingMode, switchProcessingMode, useProcessingBusy } from '../lib/processingMode';
import { useTheme } from '../lib/theme';
import type { User } from '../types';
import { Dialog } from './Dialog';

const displayName = (user: User) => user.name || user.email.split('@')[0];
const Icon = ({ name, className }: { name: string; className?: string }) => (
  <span aria-hidden="true" className={cn('material-symbols-outlined', className)}>
    {name}
  </span>
);

interface PhoneHeaderProps {
  screen: Screen;
  /** Shown once the screen's own heading has scrolled away. */
  title?: string;
  user: User | null;
  onSignInClick: () => void;
  onMenuClick: () => void;
  onSearchClick: () => void;
}

/** Slim header: clear over the home screen, glass once content passes under it. */
export function PhoneHeader({ screen, title, user, onSignInClick, onMenuClick, onSearchClick }: PhoneHeaderProps) {
  const scrolled = useScrolled(screen === 'hero' ? 24 : 64);
  const pastHero = useScrolled(window.innerHeight - 90);
  const onInk = screen === 'hero' && !pastHero;
  const heading = scrolled && screen !== 'hero' ? title || TITLES[screen] : 'Doxentra';
  const round = cn(
    'flex items-center justify-center w-10 h-10 rounded-full transition active:scale-90',
    onInk ? 'text-white/90 bg-white/10' : 'text-on-surface-variant bg-slate-500/10',
  );
  return (
    <header
      className={cn(
        'fixed top-0 inset-x-0 z-50 pt-safe transition-colors duration-300',
        !scrolled
          ? 'bg-transparent'
          : onInk
            ? 'bg-[#050a18]/70 backdrop-blur-xl'
            : 'bg-background/80 backdrop-blur-xl border-b border-slate-500/10',
      )}
    >
      <div className="flex items-center gap-2 h-14 px-4">
        <span
          aria-hidden="true"
          className="shrink-0 flex items-center justify-center w-8 h-8 rounded-[11px] bg-gradient-to-br from-[#06b6d4] to-[#7c3aed] text-white shadow-[0_4px_14px_rgba(8,145,178,0.4)]"
        >
          <Icon name="hub" className="text-lg" />
        </span>
        <div className="flex-1 min-w-0 h-7 relative overflow-hidden">
          <AnimatePresence initial={false}>
            <motion.h1
              key={heading}
              initial={{ y: 22, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -22, opacity: 0 }}
              transition={{ duration: 0.22 }}
              className={cn(
                'absolute inset-0 truncate text-lg leading-7 font-headline font-bold tracking-tight',
                onInk ? 'text-white' : 'text-on-surface',
              )}
            >
              {heading}
            </motion.h1>
          </AnimatePresence>
        </div>
        {getProcessingMode() === 'privacy' && (
          <span
            title="High-Privacy Mode is on"
            className="flex items-center gap-1 h-7 px-2.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold"
          >
            <Icon name="lock" className="text-sm" />
            Private
          </span>
        )}
        <button type="button" onClick={onSearchClick} aria-label="Find documents and commands" className={round}>
          <Icon name="search" className="text-xl" />
        </button>
        {user ? (
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Account menu"
            className="w-10 h-10 rounded-full bg-gradient-to-br from-[#0891b2] to-[#7c3aed] text-white text-xs font-bold ring-2 ring-white/25 transition active:scale-90"
          >
            {displayName(user).slice(0, 2).toUpperCase()}
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignInClick}
            className={cn(
              'h-10 px-4 rounded-full text-sm font-bold transition active:scale-95',
              onInk ? 'bg-white text-slate-900' : 'bg-primary text-on-primary',
            )}
          >
            Sign In
          </button>
        )}
      </div>
    </header>
  );
}

/** The tab bar calls History the library, which is what its own heading says. */
const TITLES: Record<Screen, string> = { ...SCREEN_TITLES, upload: 'Scan', history: 'Library' };

const MORE_SCREENS: Screen[] = ['document', 'graph', 'details', 'packets'];

interface PhoneTabBarProps {
  screen: Screen;
  asking: boolean;
  menuOpen: boolean;
  onScreenChange: (screen: Screen) => void;
  onAskClick: () => void;
  onMenuClick: () => void;
}

/** Tab bar within reach of a thumb: scanning in the middle, everything else behind More. */
export function PhoneTabBar({ screen, asking, menuOpen, onScreenChange, onAskClick, onMenuClick }: PhoneTabBarProps) {
  const typing = useKeyboardOpen();
  // Dark glass while the home screen's dark opening is behind it.
  const onInk = !useScrolled(72) && screen === 'hero';
  const go = (fn: () => void) => () => {
    tick();
    fn();
  };
  const active = menuOpen || MORE_SCREENS.includes(screen) ? 'more' : screen === 'insights' ? 'history' : screen;
  return (
    <nav
      aria-label="Screens"
      className={cn(
        'fixed inset-x-3 bottom-dock z-50 max-w-md mx-auto transition duration-200',
        typing && 'translate-y-32 opacity-0 pointer-events-none',
      )}
    >
      <div
        className={cn(
          onInk
            ? 'dark bg-slate-800/70 border-white/15'
            : 'bg-white/90 dark:bg-slate-900/90 border-white/70 dark:border-white/10',
          'grid grid-cols-5 items-center h-[4.25rem] px-1.5 rounded-[28px] backdrop-blur-xl border transition-colors duration-300 shadow-[0_2px_4px_rgba(15,23,42,0.06),0_18px_44px_-10px_rgba(15,23,42,0.35)] dark:shadow-[0_18px_44px_-8px_rgba(0,0,0,0.8)]',
        )}
      >
        <Tab icon="home" label="Home" active={active === 'hero'} onClick={go(() => onScreenChange('hero'))} />
        <Tab
          icon="folder_open"
          label="Library"
          active={active === 'history'}
          onClick={go(() => onScreenChange('history'))}
        />
        <button
          type="button"
          aria-label="Scan a document"
          aria-current={screen === 'upload' ? 'page' : undefined}
          onClick={go(() => onScreenChange('upload'))}
          className="group relative justify-self-center -mt-8 w-[3.9rem] h-[3.9rem] transition active:scale-90"
        >
          <span aria-hidden="true" className="scan-halo absolute -inset-1.5 rounded-[26px]" />
          <span className="absolute inset-0 rounded-[22px] bg-gradient-to-br from-[#06b6d4] via-[#0e7fb8] to-[#7c3aed] shadow-[0_10px_26px_-4px_rgba(8,145,178,0.7),inset_0_1px_0_rgba(255,255,255,0.45)] flex items-center justify-center text-white">
            <Icon name="document_scanner" className="text-[1.75rem]" />
          </span>
        </button>
        <Tab
          icon={screen === 'search' && !asking ? 'search' : 'forum'}
          label={screen === 'search' && !asking ? 'Search' : 'Ask'}
          active={active === 'search'}
          onClick={go(onAskClick)}
        />
        <Tab icon="apps" label="More" active={active === 'more'} onClick={go(onMenuClick)} />
      </div>
    </nav>
  );
}

function Tab({ icon, label, active, onClick }: { icon: string; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'relative h-14 flex flex-col items-center justify-center gap-0.5 rounded-[20px] transition-colors active:scale-95',
        active ? 'text-primary dark:text-[#22d3ee]' : 'text-slate-500 dark:text-slate-300',
      )}
    >
      {active && (
        <motion.span
          layoutId="phone-tab"
          transition={{ type: 'spring', stiffness: 480, damping: 36 }}
          className="absolute inset-0 rounded-[20px] bg-primary/12 dark:bg-[#22d3ee]/15"
        />
      )}
      <Icon name={icon} className="relative text-2xl" />
      <span className="relative text-[11px] font-semibold">{label}</span>
    </button>
  );
}

const TILES: { screen: Screen; icon: string; label: string; note: string; tint: string }[] = [
  {
    screen: 'document',
    icon: 'plagiarism',
    label: 'Extract',
    note: 'Fields and checks',
    tint: 'from-cyan-500 to-sky-600',
  },
  {
    screen: 'graph',
    icon: 'account_tree',
    label: 'Graph',
    note: 'How it connects',
    tint: 'from-violet-500 to-purple-600',
  },
  {
    screen: 'insights',
    icon: 'bar_chart',
    label: 'Insights',
    note: 'Deadlines, totals',
    tint: 'from-amber-500 to-orange-600',
  },
  {
    screen: 'packets',
    icon: 'fact_check',
    label: 'Packets',
    note: 'Review a case',
    tint: 'from-emerald-500 to-teal-600',
  },
  { screen: 'details', icon: 'quiz', label: 'Details', note: 'Roadmap and quiz', tint: 'from-rose-500 to-pink-600' },
  { screen: 'search', icon: 'manage_search', label: 'Search', note: 'Every page', tint: 'from-slate-500 to-slate-700' },
];

interface MoreSheetProps {
  isOpen: boolean;
  onClose: () => void;
  screen: Screen;
  user: User | null;
  masked: boolean;
  onToggleMask: () => void;
  onScreenChange: (screen: Screen) => void;
  onSignInClick: () => void;
  onSignOut: () => void;
  onAccountClick: () => void;
}

/** The screens that are not on the tab bar, and the settings of the app. */
export function MoreSheet({
  isOpen,
  onClose,
  screen,
  user,
  masked,
  onToggleMask,
  onScreenChange,
  onSignInClick,
  onSignOut,
  onAccountClick,
}: MoreSheetProps) {
  const { theme, toggleTheme } = useTheme();
  const busy = useProcessingBusy();
  const privacy = getProcessingMode() === 'privacy';
  // The next dialog opens after this one has given the focus back.
  const then = (fn: () => void) => () => {
    onClose();
    setTimeout(fn);
  };
  return (
    <Dialog isOpen={isOpen} onClose={onClose} label="More">
      <div className="px-4 pb-6 space-y-5" data-testid="more-sheet">
        <div className="flex items-center gap-3 px-1">
          <span
            aria-hidden="true"
            className="shrink-0 w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0891b2] to-[#7c3aed] text-white font-bold flex items-center justify-center"
          >
            {user ? displayName(user).slice(0, 2).toUpperCase() : <Icon name="person" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-headline font-bold text-lg truncate">{user ? displayName(user) : 'Guest'}</p>
            <p className="text-xs text-on-surface-variant truncate">
              {user ? user.email : 'Your documents stay in this browser'}
            </p>
          </div>
          {!user && (
            <button
              type="button"
              onClick={then(onSignInClick)}
              className="h-10 px-4 rounded-full bg-primary text-on-primary text-sm font-bold active:scale-95 transition"
            >
              Sign In
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {TILES.map((t, i) => (
            <motion.button
              key={t.screen}
              type="button"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.06 + i * 0.035, type: 'spring', stiffness: 380, damping: 28 }}
              onClick={() => {
                tick();
                onClose();
                onScreenChange(t.screen);
              }}
              aria-current={screen === t.screen ? 'page' : undefined}
              className={cn(
                'text-left p-3 rounded-[22px] border transition-colors',
                screen === t.screen
                  ? 'bg-primary/10 border-primary/30'
                  : 'bg-slate-50 dark:bg-slate-700/40 border-transparent active:bg-slate-100 dark:active:bg-slate-700',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex items-center justify-center w-10 h-10 rounded-[14px] bg-gradient-to-br text-white mb-2.5',
                  t.tint,
                )}
              >
                <Icon name={t.icon} className="text-xl" />
              </span>
              <span className="block text-sm font-bold">{t.label}</span>
              <span className="block text-[11px] leading-tight text-on-surface-variant mt-0.5">{t.note}</span>
            </motion.button>
          ))}
        </div>

        <div className="rounded-[22px] bg-slate-50 dark:bg-slate-700/40 divide-y divide-slate-200/70 dark:divide-slate-600/50">
          <Row icon="dark_mode" label="Dark mode" on={theme === 'dark'} onClick={toggleTheme} />
          <Row
            icon="lock"
            label="High-Privacy Mode"
            note={busy ? 'Finish the current upload first' : 'Reads documents without cloud AI'}
            on={privacy}
            onClick={switchProcessingMode}
            disabled={busy}
          />
          {!privacy && (
            <Row
              icon="visibility_off"
              label="Mask personal data"
              note="Hide names, IDs and numbers"
              on={masked}
              onClick={onToggleMask}
            />
          )}
        </div>
        <div className="rounded-[22px] bg-slate-50 dark:bg-slate-700/40 divide-y divide-slate-200/70 dark:divide-slate-600/50">
          <Row
            icon="settings"
            label={user ? 'Account and data' : 'Manage workspace data'}
            onClick={then(onAccountClick)}
          />
          {user && <Row icon="logout" label="Sign Out" danger onClick={onSignOut} />}
        </div>
      </div>
    </Dialog>
  );
}

/** One line of settings: a switch when `on` is given, otherwise a button. */
function Row({
  icon,
  label,
  note,
  on,
  danger,
  disabled,
  onClick,
}: {
  icon: string;
  label: string;
  note?: ReactNode;
  on?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role={on === undefined ? undefined : 'switch'}
      aria-checked={on}
      disabled={disabled}
      onClick={() => {
        tick();
        onClick();
      }}
      className={cn(
        'w-full min-h-14 flex items-center gap-3 px-4 py-2.5 text-left disabled:opacity-50',
        danger && 'text-red-600 dark:text-red-300',
      )}
    >
      <Icon name={icon} className={cn('text-xl', !danger && 'text-on-surface-variant')} />
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-semibold">{label}</span>
        {note && <span className="block text-xs text-on-surface-variant">{note}</span>}
      </span>
      {on === undefined ? (
        !danger && <Icon name="arrow_forward" className="text-lg text-slate-400" />
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            'relative shrink-0 w-12 h-7 rounded-full transition-colors',
            on ? 'bg-[#0891b2]' : 'bg-slate-300 dark:bg-slate-600',
          )}
        >
          <span
            className={cn(
              'absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform',
              on && 'translate-x-5',
            )}
          />
        </span>
      )}
    </button>
  );
}
