import { useState, type ReactNode } from 'react';
import { PrivacyLink } from './PrivacyModal';
import { ageCookie, parseAgeAnswer, type AgeAnswer } from '../lib/ageCookie';

const NOTICE_KEY = 'shisha-cookie-notice-seen';

function noticeSeen(): boolean {
  try {
    return localStorage.getItem(NOTICE_KEY) === '1';
  } catch {
    return false;
  }
}

function CookieNotice() {
  const [visible, setVisible] = useState(() => !noticeSeen());
  if (!visible) return null;
  return (
    <section
      aria-label="Cookie notice"
      className="fixed inset-x-3 bottom-[4.5rem] z-40 mx-auto flex max-w-2xl items-center justify-between gap-4 rounded-2xl border border-zinc-700 bg-zinc-900 p-4 shadow-2xl md:bottom-4"
    >
      <p className="text-sm text-zinc-300">
        Your diary and settings are stored in this browser, and one cookie remembers your answer to
        the 18+ question. No tracking and no ads.{' '}
        <PrivacyLink className="font-medium text-zinc-100 underline underline-offset-2 hover:text-white">
          Privacy and cookies
        </PrivacyLink>
      </p>
      <button
        type="button"
        onClick={() => {
          try {
            localStorage.setItem(NOTICE_KEY, '1');
          } catch {
            // Storage blocked: the notice simply comes back next time
          }
          setVisible(false);
        }}
        className="shrink-0 rounded-xl bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-white"
      >
        OK
      </button>
    </section>
  );
}

/** Asks for age before anything else is shown, and explains the cookie that remembers it. */
export function AgeGate({ children }: { children: ReactNode }) {
  const [answer, setAnswer] = useState<AgeAnswer | null>(() => parseAgeAnswer(document.cookie));

  const save = (next: AgeAnswer) => {
    document.cookie = ageCookie(next, window.location.protocol === 'https:');
    setAnswer(next);
  };

  if (answer === 'yes') {
    return (
      <>
        {children}
        <CookieNotice />
      </>
    );
  }

  return (
    <>
      <main className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 p-6 pb-44 text-center">
        <img src="./icon.svg" alt="" className="h-20 w-20 rounded-2xl" />
        {answer === 'no' ? (
          <>
            <h1 className="mt-6 text-2xl font-bold text-zinc-100">Come back when you&apos;re 18</h1>
            <p className="mt-2 max-w-sm text-sm text-zinc-400">
              Shisha Diary is about tobacco, so it&apos;s for adults only.
            </p>
            <button
              type="button"
              onClick={() => setAnswer(null)}
              className="mt-6 text-sm text-zinc-300 underline underline-offset-4 hover:text-white"
            >
              I pressed the wrong button
            </button>
          </>
        ) : (
          <>
            <h1 className="mt-6 text-2xl font-bold text-zinc-100">Are you 18 or older?</h1>
            <p className="mt-2 max-w-sm text-sm text-zinc-400">
              Shisha Diary is about tobacco, so it&apos;s for adults only.
            </p>
            <div className="mt-6 flex w-full max-w-xs gap-3">
              <button
                type="button"
                onClick={() => save('no')}
                className="flex-1 rounded-xl border border-zinc-700 px-4 py-3 text-sm font-semibold text-zinc-200 hover:bg-zinc-900"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => save('yes')}
                className="flex-1 rounded-xl bg-rose-600 px-4 py-3 text-sm font-semibold text-white hover:bg-rose-500"
              >
                Yes, I&apos;m 18+
              </button>
            </div>
            {/* A choice may be remembered this long only when it says so right here */}
            <p className="mt-3 max-w-xs text-xs text-zinc-400">
              Your answer is kept in a cookie: Yes for a year, No until you close the browser.
            </p>
          </>
        )}
      </main>
      <CookieNotice />
    </>
  );
}
