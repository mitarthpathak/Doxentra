import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  changePassword,
  clearGuestWorkspace,
  deleteAccount,
  downloadFile,
  signOutOtherDevices,
  updateProfile,
} from '../lib/api';
import type { User } from '../types';
import { CloseButton, Dialog } from './Dialog';

export const INPUT =
  'w-full px-4 py-3 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl text-base sm:text-sm text-on-surface placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all';
const LABEL = 'text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block';
const SOFT_BUTTON =
  'px-4 py-2 bg-primary/10 text-primary rounded-full text-xs font-bold hover:bg-primary/20 disabled:opacity-50 transition-colors';
const DANGER_BUTTON =
  'px-4 py-2 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-300 rounded-full text-xs font-bold hover:bg-red-100 dark:hover:bg-red-950/70 disabled:opacity-50 transition-colors';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="py-5 border-t border-slate-100 dark:border-slate-700 space-y-3 first:border-t-0">
      <h3 className="text-sm font-bold">{title}</h3>
      {children}
    </section>
  );
}

interface AccountDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Null: the guest workspace of this browser. */
  user: User | null;
  onUserChange: (user: User) => void;
  /** Everything stored was removed: forget it in this browser too. */
  onErased: () => void;
}

/** Profile, password, sessions and data of the account, or the data of a guest workspace. */
export function AccountDialog({ isOpen, onClose, user, onUserChange, onErased }: AccountDialogProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; failed: boolean } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(user?.name || '');
    setPhone(user?.phone || '');
    setCurrent('');
    setNext('');
    setPassword('');
    setConfirming(false);
    setNotice(null);
  }, [isOpen, user?.id]);

  const run = async (action: () => Promise<unknown>, done: string | null) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await action();
      if (done) setNotice({ text: done, failed: false });
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Something went wrong. Please try again.', failed: true });
    } finally {
      setBusy(false);
    }
  };
  const submit = (action: () => Promise<unknown>, done: string | null) => (e: FormEvent) => {
    e.preventDefault();
    void run(action, done);
  };
  const unchanged = name.trim() === (user?.name || '') && phone.trim() === (user?.phone || '');

  return (
    <Dialog isOpen={isOpen} onClose={onClose} label={user ? 'Account and data' : 'Workspace data'} className="max-w-lg">
      <div className="relative p-6 sm:p-8" data-testid="account-dialog">
        <CloseButton onClick={onClose} />
        <h2 className="text-2xl font-headline font-bold pr-12">{user ? 'Account and data' : 'Workspace data'}</h2>
        <p className="text-xs text-on-surface-variant mt-1 mb-3">
          {user ? user.email : 'Documents uploaded without signing in belong to this browser.'}
        </p>

        <div aria-live="polite">
          {notice && (
            <p
              role={notice.failed ? 'alert' : 'status'}
              className={`text-xs font-medium rounded-lg px-3 py-2 mb-2 ${notice.failed ? 'bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-300' : 'bg-tertiary/10 text-emerald-800 dark:text-tertiary'}`}
            >
              {notice.text}
            </p>
          )}
        </div>

        {user && (
          <>
            <Section title="Profile">
              <form
                onSubmit={submit(
                  async () => onUserChange(await updateProfile({ name: name.trim(), phone: phone.trim() })),
                  'Profile saved.',
                )}
                className="space-y-3"
              >
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="account-name" className={LABEL}>
                      Name
                    </label>
                    <input
                      id="account-name"
                      value={name}
                      onChange={e => setName(e.target.value)}
                      maxLength={80}
                      autoComplete="name"
                      className={INPUT}
                    />
                  </div>
                  <div>
                    <label htmlFor="account-phone" className={LABEL}>
                      Phone
                    </label>
                    <input
                      id="account-phone"
                      type="tel"
                      value={phone}
                      onChange={e => setPhone(e.target.value)}
                      maxLength={30}
                      autoComplete="tel"
                      className={INPUT}
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy || unchanged || !name.trim() || !phone.trim()}
                  className={SOFT_BUTTON}
                >
                  Save profile
                </button>
              </form>
            </Section>

            <Section title="Password and sessions">
              <form
                onSubmit={submit(async () => {
                  await changePassword(current, next);
                  setCurrent('');
                  setNext('');
                }, 'Password changed. Other devices were signed out.')}
                className="space-y-3"
              >
                <input type="email" value={user.email} readOnly hidden autoComplete="username" />
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="account-current" className={LABEL}>
                      Current password
                    </label>
                    <input
                      id="account-current"
                      type="password"
                      value={current}
                      onChange={e => setCurrent(e.target.value)}
                      autoComplete="current-password"
                      className={INPUT}
                    />
                  </div>
                  <div>
                    <label htmlFor="account-new" className={LABEL}>
                      New password
                    </label>
                    <input
                      id="account-new"
                      type="password"
                      value={next}
                      onChange={e => setNext(e.target.value)}
                      minLength={8}
                      placeholder="At least 8 characters"
                      autoComplete="new-password"
                      className={INPUT}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="submit" disabled={busy || !current || next.length < 8} className={SOFT_BUTTON}>
                    Change password
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(signOutOtherDevices, 'Every other device was signed out.')}
                    className={SOFT_BUTTON}
                  >
                    Sign out other devices
                  </button>
                </div>
              </form>
            </Section>
          </>
        )}

        <Section title="Your data">
          <p className="text-xs text-on-surface-variant">
            Every document, page text, concept map and case, in one JSON file. Original files can be downloaded from
            each document.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(() => downloadFile('/account/export', 'doxentra-data.json'), 'Your data was downloaded.')
            }
            className={SOFT_BUTTON}
          >
            Download all data
          </button>
        </Section>

        <Section title={user ? 'Delete account' : 'Delete workspace'}>
          <p className="text-xs text-on-surface-variant">
            {user ? 'Permanently removes the account' : 'Permanently removes everything uploaded in this browser'},
            including documents, original files, concept maps and cases. This cannot be undone.
          </p>
          {!confirming ? (
            <button type="button" disabled={busy} onClick={() => setConfirming(true)} className={DANGER_BUTTON}>
              {user ? 'Delete account…' : 'Delete workspace…'}
            </button>
          ) : (
            <form
              onSubmit={submit(async () => {
                await (user ? deleteAccount(password) : clearGuestWorkspace());
                onErased();
              }, null)}
              className="space-y-3"
            >
              {user && (
                <div>
                  <label htmlFor="account-delete" className={LABEL}>
                    Enter your password to confirm
                  </label>
                  <input
                    id="account-delete"
                    type="password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    autoComplete="current-password"
                    autoFocus
                    className={INPUT}
                  />
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={busy || Boolean(user && !password)}
                  className="px-4 py-2 bg-red-600 text-white rounded-full text-xs font-bold hover:bg-red-700 disabled:opacity-50 transition-colors"
                >
                  Delete everything
                </button>
                <button type="button" onClick={() => setConfirming(false)} className={SOFT_BUTTON}>
                  Keep it
                </button>
              </div>
            </form>
          )}
        </Section>
      </div>
    </Dialog>
  );
}
