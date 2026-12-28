import { useState } from 'react';
import type React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { User } from '../types';
import { login, signup } from '../lib/api';
import { CloseButton, Dialog } from './Dialog';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuth: (user: User) => void;
}

export function AuthModal({ isOpen, onClose, onAuth }: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [age, setAge] = useState('');
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const resetForm = () => {
    setEmail('');
    setPhone('');
    setPassword('');
    setAge('');
    setError('');
  };

  const switchMode = (newMode: 'signin' | 'signup') => {
    setMode(newMode);
    resetForm();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    // Basic validation (the server validates again)
    if (!email.trim() || !password.trim()) {
      setError('Email and password are required.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    // Accounts made before the longer minimum can still sign in.
    if (mode === 'signup' && password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    if (mode === 'signup') {
      if (!phone.trim()) {
        setError('Phone number is required.');
        return;
      }
      const ageNum = Number(age);
      if (!age.trim() || !Number.isInteger(ageNum) || ageNum < 1 || ageNum > 120) {
        setError('Please enter a valid age.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const user =
        mode === 'signup'
          ? await signup({ email: email.trim(), password, phone: phone.trim(), age: Number(age) })
          : await login(email.trim(), password);
      resetForm();
      onAuth(user);
    } catch (err: any) {
      setError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} label={mode === 'signin' ? 'Sign in' : 'Create an account'}>
      {/* Header */}
      <div className="relative p-6 sm:p-8 pb-0 sm:pb-0">
        <CloseButton onClick={onClose} />

        <div className="flex items-center gap-2 mb-6">
          <span aria-hidden="true" className="material-symbols-outlined text-primary">
            hub
          </span>
          <span className="text-lg font-headline font-bold bg-gradient-to-br from-primary to-cyan-800 bg-clip-text text-transparent">
            Doxentra
          </span>
        </div>

        {/* Tab Switcher */}
        <div className="flex bg-slate-100 dark:bg-slate-700 rounded-xl p-1 gap-1">
          <button
            type="button"
            onClick={() => switchMode('signin')}
            aria-pressed={mode === 'signin'}
            className={cn(
              'flex-1 py-2.5 text-sm font-bold rounded-lg transition-all duration-200',
              mode === 'signin'
                ? 'bg-white dark:bg-slate-600 text-on-surface shadow-sm'
                : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200',
            )}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => switchMode('signup')}
            aria-pressed={mode === 'signup'}
            className={cn(
              'flex-1 py-2.5 text-sm font-bold rounded-lg transition-all duration-200',
              mode === 'signup'
                ? 'bg-white dark:bg-slate-600 text-on-surface shadow-sm'
                : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200',
            )}
          >
            Sign Up
          </button>
        </div>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="p-6 sm:p-8 pt-5 sm:pt-6 space-y-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={mode}
            initial={{ opacity: 0, x: mode === 'signup' ? 20 : -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: mode === 'signup' ? -20 : 20 }}
            transition={{ duration: 0.2 }}
            className="space-y-4"
          >
            {/* Email */}
            <div>
              <label
                htmlFor="auth-email"
                className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block"
              >
                Email
              </label>
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-lg"
                >
                  mail
                </span>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  data-autofocus
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl text-base sm:text-sm text-on-surface placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                />
              </div>
            </div>

            {/* Phone — only for signup */}
            {mode === 'signup' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
              >
                <label
                  htmlFor="auth-phone"
                  className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block"
                >
                  Phone Number
                </label>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-lg"
                  >
                    phone
                  </span>
                  <input
                    id="auth-phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl text-base sm:text-sm text-on-surface placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                  />
                </div>
              </motion.div>
            )}

            {/* Password */}
            <div>
              <label
                htmlFor="auth-password"
                className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block"
              >
                Password
              </label>
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-lg"
                >
                  lock
                </span>
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  aria-describedby={mode === 'signup' ? 'auth-password-hint' : undefined}
                  className="w-full pl-10 pr-11 py-3 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl text-base sm:text-sm text-on-surface placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute right-1 sm:right-3 top-1/2 -translate-y-1/2 p-2 sm:p-0 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-lg">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
              {mode === 'signup' && (
                <p id="auth-password-hint" className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                  At least 8 characters
                </p>
              )}
            </div>

            {/* Age — only for signup */}
            {mode === 'signup' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
              >
                <label
                  htmlFor="auth-age"
                  className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 block"
                >
                  Age
                </label>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-lg"
                  >
                    cake
                  </span>
                  <input
                    id="auth-age"
                    type="number"
                    autoComplete="off"
                    value={age}
                    onChange={e => setAge(e.target.value)}
                    placeholder="25"
                    min="1"
                    max="120"
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl text-base sm:text-sm text-on-surface placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                  />
                </div>
              </motion.div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Error */}
        <AnimatePresence>
          {error && (
            <motion.p
              role="alert"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="text-red-500 dark:text-red-300 text-xs font-medium bg-red-50 dark:bg-red-950/40 border border-red-100 dark:border-red-900/60 rounded-lg px-3 py-2 flex items-center gap-2"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-sm">
                error
              </span>
              {error}
            </motion.p>
          )}
        </AnimatePresence>

        {/* Submit */}
        <button
          type="submit"
          disabled={submitting}
          className="w-full disabled:opacity-60 disabled:cursor-wait py-3.5 bg-primary text-on-primary font-bold rounded-xl hover:opacity-90 transition-opacity shadow-[0_4px_16px_rgba(8,145,178,0.25)] flex items-center justify-center gap-2 text-sm"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-lg">
            {mode === 'signin' ? 'login' : 'person_add'}
          </span>
          {submitting ? 'Please wait…' : mode === 'signin' ? 'Sign In' : 'Create Account'}
        </button>

        {/* Footer text */}
        <p className="text-center text-xs text-slate-400 pt-2">
          {mode === 'signin' ? (
            <>
              Don't have an account?{' '}
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className="text-primary font-bold hover:underline"
              >
                Sign up
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="text-primary font-bold hover:underline"
              >
                Sign in
              </button>
            </>
          )}
        </p>
      </form>
    </Dialog>
  );
}
