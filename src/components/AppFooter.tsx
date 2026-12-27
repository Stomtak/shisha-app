import { changelogLink, REPO } from '../lib/changelog';
import { PrivacyLink } from './PrivacyModal';

const LINK = 'underline underline-offset-2 hover:text-zinc-200';

export function AppFooter() {
  return (
    <footer className="flex flex-wrap gap-x-3 gap-y-1 px-2 text-xs text-zinc-400">
      <span className="w-full">
        Shisha Diary v{__APP_VERSION__} ({__BUILD_DATE__})
      </span>
      <a href={`${REPO}/blob/main/LICENSE`} target="_blank" rel="noopener" className={LINK}>
        License: Unlicense
      </a>
      <a href={REPO} target="_blank" rel="noopener" className={LINK}>
        GitHub
      </a>
      <a href={changelogLink(__APP_VERSION__)} target="_blank" rel="noopener" className={LINK}>
        Changelog
      </a>
      <PrivacyLink className={LINK}>Privacy and cookies</PrivacyLink>
    </footer>
  );
}
