import { useState, type ReactNode } from 'react';
import { LanguageTabs, useHelpLanguage, type HelpLanguage } from './LanguageTabs';
import { Modal } from './Modal';

/** Who runs this copy of the app. Anyone hosting their own has to change it. */
const OPERATOR = {
  name: 'Stotak',
  telegram: 'https://t.me/stotakfluffy',
  github: 'https://github.com/Stomtak/shisha-app/issues',
};
const UPDATED = '2026-12-27';

interface Text {
  title: string;
  intro: string;
  stored: string;
  storedNote: string;
  items: Array<[what: string, why: string, howLong: string]>;
  others: string;
  otherItems: ReactNode[];
  who: string;
  whoText: ReactNode;
  basis: string;
  basisText: string;
  rights: string;
  rightsText: ReactNode;
  updated: string;
}

const LINK = 'underline underline-offset-2 hover:text-white';
const telegram = (
  <a href={OPERATOR.telegram} target="_blank" rel="noopener" className={LINK}>
    Telegram
  </a>
);
const github = (
  <a href={OPERATOR.github} target="_blank" rel="noopener" className={LINK}>
    GitHub
  </a>
);
const authority = (
  <a href="https://uoou.gov.cz" target="_blank" rel="noopener" className={LINK}>
    uoou.gov.cz
  </a>
);

const TEXT: Record<HelpLanguage, Text> = {
  en: {
    title: 'Privacy and cookies',
    intro:
      'Your diary stays in your browser. There are no accounts, no ads and no visitor statistics, and we cannot see what you write.',
    stored: 'What is stored on your device',
    storedNote:
      'All of it is needed for the app to do what you ask of it, so the law does not require consent. You can delete everything in your browser, in the site data settings.',
    items: [
      ['Cookie shisha_is_adult', 'Remembers your answer to the 18+ question', 'Yes: 1 year. No: until you close the browser'],
      ['Diary and settings (shisha-diary-db, shisha-diary-data-v1)', 'Tobaccos, mixes, sessions, routines, timers and settings, including sync credentials if you enter them', 'Until you delete them'],
      ['Photos, alarm sound and local sync file link (shisha-diary-db)', 'Tobacco photos (photo:*), your custom alarm sound (alarm-sound), and the browser handle to a chosen local sync file (sync-file, only a reference, not a copy of the file). Photos are also saved to your own storage if you turn on sync', 'Until you delete them'],
      ['Running timers and routine (shisha-active-timers-v1, shisha-routine-v1)', 'Keeps active timers and in-progress routine steps going after a reload', 'Until they end, a routine 12 hours at most'],
      ['Google Drive sign-in token (shisha-gdrive-token-v1)', 'Only stored if you sign in to Google Drive sync, so you stay signed in across reloads', 'About 1 hour until Google expires it, or immediately when you click Sign out'],
      ['Random device ID (shisha-device-id, shisha-device-id-v1)', 'Counts grams accurately when syncing several devices and names this device\u2019s WebDAV sync file (shisha-diary.<id>.json) to avoid lock conflicts. Written into your sync file / WebDAV folder', 'Until you delete the site data; inactive peer WebDAV files are removed after 6 months'],
      ['Small interface choices (shisha-cookie-notice-seen, shisha-spin-muted, shisha-unrated-hidden-until)', 'That you have seen this notice, whether the gamba reel is muted, and when to next remind you about unrated tobaccos', 'Until you delete the site data'],
      ['Offline copy of the app (Cache Storage shisha-app-v2)', 'Cached app files stored by the service worker so it works offline', 'Until it is updated or you delete the site data'],
    ],
    others: 'Who else receives something',
    otherItems: [
      'Cloudflare delivers this site and protects it. It processes your IP address and technical details of the connection, also outside the EU. If it suspects an attack or bot traffic, it may set its own security cookies (such as __cf_bm or cf_clearance).',
      'Google, only if you turn on Google Drive sync. Its sign-in page then loads, Google sets its own cookies, an access token is cached locally for ~1 hour, and your diary and photos are saved in your own Google Drive.',
      'Your own Nextcloud or other WebDAV server, only if you turn on that sync. It receives your per-device diary file and photos, and your server may set its own cookies (such as oc_* or nc_*).',
      'Text on photos of packs is read on your device. Photos never reach us, they only go to your own storage if you turn on sync.',
    ],
    who: 'Who is responsible',
    whoText: <>This site is run by {OPERATOR.name}. Contact: {telegram} or {github}, where messages are public.</>,
    basis: 'Legal basis',
    basisText:
      'Storage on your device: section 89(3) of the Czech Electronic Communications Act, storage necessary for a service you asked for. Connection details and the 18+ answer: legitimate interest in a site that works, is safe and is meant for adults (Article 6(1)(f) GDPR). We make no automated decisions about you beyond the 18+ question.',
    rights: 'Your rights',
    rightsText: (
      <>
        <strong className="font-semibold text-zinc-100">
          We keep no information about you, so there is nothing to change, correct or delete.
        </strong>{' '}
        Your diary is only in your browser and only you can change it. The one thing processed is your
        connection through Cloudflare. For that the GDPR gives you the right to access, correction,
        deletion, restriction and objection, and you can complain to the Czech Office for Personal
        Data Protection, {authority}.
      </>
    ),
    updated: 'Last changed',
  },
  cs: {
    title: 'Soukromí a cookies',
    intro:
      'Tvůj deník zůstává v prohlížeči. Nejsou tu účty, reklamy ani statistiky návštěvnosti a my nevidíme, co si zapisuješ.',
    stored: 'Co se ukládá v tvém zařízení',
    storedNote:
      'Všechno je potřeba k tomu, aby aplikace dělala, co po ní chceš, takže zákon nevyžaduje souhlas. Vše můžeš smazat v prohlížeči v nastavení dat webu.',
    items: [
      ['Cookie shisha_is_adult', 'Pamatuje si odpověď na otázku, jestli ti je 18', 'Ano: 1 rok. Ne: do zavření prohlížeče'],
      ['Deník a nastavení (shisha-diary-db, shisha-diary-data-v1)', 'Tabáky, mixy, sessions, rutiny, časovače a nastavení, včetně přihlášení k synchronizaci, pokud ho zadáš', 'Dokud je nesmažeš'],
      ['Fotky, zvuk budíku a odkaz na lokální sync soubor (shisha-diary-db)', 'Fotky tabáků (photo:*), vlastní zvuk budíku (alarm-sound) a odkaz prohlížeče na vybraný lokální sync soubor (sync-file, jen reference, ne kopie souboru). Při zapnuté synchronizaci se fotky uloží i do tvého úložiště', 'Dokud je nesmažeš'],
      ['Běžící časovače a rutina (shisha-active-timers-v1, shisha-routine-v1)', 'Aby běžící časovače a rozpracovaná rutina po obnovení stránky pokračovaly', 'Do skončení, rutina nejdéle 12 hodin'],
      ['Přihlašovací token Google Drive (shisha-gdrive-token-v1)', 'Ukládá se jen při přihlášení ke Google Drive synchronizaci, abys zůstal přihlášený i po obnovení stránky', 'Zhruba 1 hodinu do vypršení od Googlu, nebo ihned po kliknutí na Sign out'],
      ['Náhodné ID zařízení (shisha-device-id, shisha-device-id-v1)', 'Správně počítá gramy při synchronizaci více zařízení a pojmenovává WebDAV sync soubor tohoto zařízení (shisha-diary.<id>.json), aby nedocházelo ke kolizím zámků. Zapisuje se do sync souboru / složky na WebDAV', 'Dokud nesmažeš data webu; nepoužívané WebDAV soubory jiných zařízení se po 6 měsících smažou'],
      ['Drobné volby rozhraní (shisha-cookie-notice-seen, shisha-spin-muted, shisha-unrated-hidden-until)', 'Že už znáš toto oznámení, jestli je zvuk gamby ztlumený a kdy znovu připomenout nehodnocené tabáky', 'Dokud nesmažeš data webu'],
      ['Offline kopie aplikace (Cache Storage shisha-app-v2)', 'Uložená kopie souborů aplikace přes service worker, aby fungovala offline', 'Do aktualizace nebo smazání dat webu'],
    ],
    others: 'Kdo další něco dostane',
    otherItems: [
      'Cloudflare tento web doručuje a chrání. Zpracovává tvou IP adresu a technické údaje o připojení, a to i mimo EU. Při podezření na útok nebo boty může uložit vlastní bezpečnostní cookies (např. __cf_bm nebo cf_clearance).',
      'Google, jen pokud zapneš synchronizaci přes Google Drive. Načte se jeho přihlášení, Google si uloží vlastní cookies, přístupový token se uloží v prohlížeči zhruba na 1 hodinu a deník i fotky se uloží na tvůj Google Disk.',
      'Tvůj Nextcloud nebo jiný WebDAV server, jen pokud takovou synchronizaci zapneš. Dostane sync soubor tohoto zařízení a fotky, a server může nastavit vlastní cookies (např. oc_* nebo nc_*).',
      'Text na fotkách balení se čte v tvém zařízení. K nám se fotky nedostanou, uloží se jen do tvého úložiště, když zapneš synchronizaci.',
    ],
    who: 'Kdo za to odpovídá',
    whoText: <>Web provozuje {OPERATOR.name}. Kontakt: {telegram} nebo {github}, kde jsou zprávy veřejné.</>,
    basis: 'Právní základ',
    basisText:
      'Ukládání v zařízení: § 89 odst. 3 zákona č. 127/2005 Sb., uložení nezbytné pro službu, kterou si vyžádáš. Údaje o připojení a odpověď na 18+: oprávněný zájem na tom, aby web fungoval, byl bezpečný a sloužil dospělým (čl. 6 odst. 1 písm. f) GDPR). Kromě otázky na 18+ o tobě nic automaticky nerozhoduje.',
    rights: 'Tvoje práva',
    rightsText: (
      <>
        <strong className="font-semibold text-zinc-100">
          Žádné informace o tobě nevedeme, takže není co upravovat, opravovat ani mazat.
        </strong>{' '}
        Deník je jen v tvém prohlížeči a měnit ho můžeš jen ty. Zpracovává se jedině tvoje připojení
        přes Cloudflare. K němu máš podle GDPR právo na přístup, opravu, výmaz, omezení a námitku a
        stížnost můžeš podat u Úřadu pro ochranu osobních údajů, {authority}.
      </>
    ),
    updated: 'Poslední změna',
  },
};

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-sm font-semibold text-zinc-100">{title}</h3>
      {children}
    </section>
  );
}

export function PrivacyModal({ onClose }: { onClose: () => void }) {
  const [language, setLanguage] = useHelpLanguage();
  const t = TEXT[language];
  return (
    <Modal title={t.title} onClose={onClose}>
      <div lang={language} className="space-y-5 text-sm leading-relaxed text-zinc-300">
        <LanguageTabs value={language} onChange={setLanguage} />
        <p>{t.intro}</p>
        <Part title={t.stored}>
          <p>{t.storedNote}</p>
          <dl className="mt-3 divide-y divide-zinc-800 border-y border-zinc-800">
            {t.items.map(([what, why, howLong]) => (
              <div key={what} className="py-2.5">
                <dt className="font-medium text-zinc-100">{what}</dt>
                <dd>{why}.</dd>
                <dd className="text-xs text-zinc-400">{howLong}.</dd>
              </div>
            ))}
          </dl>
        </Part>
        <Part title={t.others}>
          <ul className="list-disc space-y-1.5 pl-5">
            {t.otherItems.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </Part>
        <Part title={t.who}>
          <p>{t.whoText}</p>
        </Part>
        <Part title={t.basis}>
          <p>{t.basisText}</p>
        </Part>
        <Part title={t.rights}>
          <p>{t.rightsText}</p>
        </Part>
        <p className="text-xs text-zinc-400">
          {t.updated}: {UPDATED}
        </p>
      </div>
    </Modal>
  );
}

/** Link-like button that opens it. */
export function PrivacyLink({ children, className }: { children: ReactNode; className: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {children}
      </button>
      {open && <PrivacyModal onClose={() => setOpen(false)} />}
    </>
  );
}
