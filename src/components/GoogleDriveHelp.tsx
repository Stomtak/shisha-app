import { useState, type ReactNode } from 'react';
import { Check, CircleHelp, Copy } from 'lucide-react';
import { LanguageTabs, useHelpLanguage, type HelpLanguage } from './LanguageTabs';
import { Modal } from './Modal';

const CONSOLE = 'https://console.cloud.google.com';
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

function Out({ to, children }: { to: string; children: ReactNode }) {
  return (
    <a
      href={to}
      target="_blank"
      rel="noopener"
      className="text-zinc-100 underline underline-offset-2 hover:text-white"
    >
      {children}
    </a>
  );
}

const B = ({ children }: { children: ReactNode }) => (
  <strong className="font-semibold text-zinc-100">{children}</strong>
);

function CopyLine({ text, label, done }: { text: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-2 flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-950 py-1 pl-3 pr-1">
      <code className="min-w-0 flex-1 select-all break-all text-xs text-zinc-100">{text}</code>
      <button
        type="button"
        onClick={() =>
          void navigator.clipboard.writeText(text).then(
            () => setCopied(true),
            () => undefined, // blocked: the text can still be selected
          )
        }
        className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? done : label}
      </button>
    </div>
  );
}

/** Google accepts localhost or a named https address, but no bare IP address. */
export const googleAccepts = ({ protocol, hostname }: Pick<Location, 'protocol' | 'hostname'>) =>
  hostname === 'localhost' ||
  hostname === '127.0.0.1' ||
  (protocol === 'https:' && !/^[\d.]+$|:/.test(hostname));

interface Help {
  title: string;
  intro: string;
  badAddress: string;
  steps: ReactNode[];
  after: string;
  notes: ReactNode[];
}

const help = (origin: string): Record<HelpLanguage, Help> => ({
  en: {
    title: 'Sync with Google Drive',
    intro:
      'You do this once, on a computer, in about 10 steps. It is free. You get a Client ID, which tells Google that this page may ask you for access.',
    badAddress:
      'This page is open under an address that Google does not accept. Set it up on the real address of the app instead.',
    steps: [
      <>Open <Out to={`${CONSOLE}/projectcreate`}>Google Cloud Console</Out>, sign in and create a project. Any name will do, for example <B>Shisha Diary</B>.</>,
      <>Turn on the <Out to={`${CONSOLE}/apis/library/drive.googleapis.com`}>Google Drive API</Out>: check that your new project is selected at the top and press <B>Enable</B>.</>,
      <>Open the <Out to={`${CONSOLE}/auth/branding`}>Google Auth Platform</Out> and press <B>Get started</B>. Fill in the app name and your email, choose <B>External</B> as the audience, enter your email as the contact and press <B>Create</B>.</>,
      <>Under <Out to={`${CONSOLE}/auth/scopes`}>Data Access</Out> press <B>Add or remove scopes</B>. Scroll down to <B>Manually add scopes</B>, paste this and press <B>Add to table</B>, <B>Update</B> and then <B>Save</B>. The app then only sees its own hidden folder, not your files.<CopyLine text={SCOPE} label="Copy" done="Copied" /></>,
      <>Under <Out to={`${CONSOLE}/auth/audience`}>Audience</Out> press <B>Publish app</B>. Without it only the test users you list can sign in, and their permission runs out after 7 days.</>,
      <>Under <Out to={`${CONSOLE}/auth/clients`}>Clients</Out> press <B>Create client</B> and choose <B>Web application</B>.</>,
      <>Under <B>Authorized JavaScript origins</B> add exactly this address, without a slash at the end. Leave the redirect URIs empty.<CopyLine text={origin} label="Copy" done="Copied" /></>,
      <>Press <B>Create</B> and copy the <B>Client ID</B>. It ends with <code>.apps.googleusercontent.com</code>. You don&apos;t need the client secret, so don&apos;t put it anywhere.</>,
      <>Close this help, paste the Client ID into the field and press <B>Sync Now</B>. Sign in and allow access. If nothing opens, allow pop-ups for this page.</>,
      <>On your other devices choose Google Drive too and enter <B>the same Client ID</B>. With another one they would not see each other&apos;s data.</>,
    ],
    after: 'Good to know',
    notes: [
      'Your diary is in a hidden folder, so you won\'t find it among your files in Drive.',
      'Google gives access for about an hour. If automatic sync then reports an error, press Sync Now.',
      <>Error <B>redirect_uri_mismatch</B> or <B>origin_mismatch</B>: the address in step 7 is not exactly the same. A change can take a few minutes to start working.</>,
      <>You can leave the links and <B>Authorized domains</B> on the Branding page empty. If you do fill them in, enter the domain without https://, for example <code>example.com</code>. Localhost doesn&apos;t belong there.</>,
      <>You can take the permission back at any time in <Out to="https://myaccount.google.com/connections">your Google account</Out>.</>,
    ],
  },
  cs: {
    title: 'Synchronizace přes Google Drive',
    intro:
      'Děláš to jen jednou, na počítači, asi v 10 krocích. Je to zdarma. Získáš Client ID, podle kterého Google pozná, že tě tahle stránka smí požádat o přístup.',
    badAddress:
      'Stránka je otevřená pod adresou, kterou Google nepřijme. Nastav to na skutečné adrese aplikace.',
    steps: [
      <>Otevři <Out to={`${CONSOLE}/projectcreate`}>Google Cloud Console</Out>, přihlas se a vytvoř projekt. Název může být libovolný, třeba <B>Shisha Diary</B>.</>,
      <>Zapni <Out to={`${CONSOLE}/apis/library/drive.googleapis.com`}>Google Drive API</Out>: zkontroluj, že je nahoře vybraný tvůj nový projekt, a stiskni <B>Enable (Povolit)</B>.</>,
      <>Otevři <Out to={`${CONSOLE}/auth/branding`}>Google Auth Platform</Out> a stiskni <B>Get started</B>. Vyplň název aplikace a svůj e-mail, jako publikum zvol <B>External</B>, do kontaktu dej svůj e-mail a stiskni <B>Create</B>.</>,
      <>V části <Out to={`${CONSOLE}/auth/scopes`}>Data Access</Out> stiskni <B>Add or remove scopes</B>. Sjeď dolů na <B>Manually add scopes</B>, vlož tohle a stiskni <B>Add to table</B>, <B>Update</B> a nakonec <B>Save</B>. Aplikace pak vidí jen svou skrytou složku, ne tvoje soubory.<CopyLine text={SCOPE} label="Kopírovat" done="Zkopírováno" /></>,
      <>V části <Out to={`${CONSOLE}/auth/audience`}>Audience</Out> stiskni <B>Publish app</B>. Bez toho se přihlásí jen vypsaní testovací uživatelé a oprávnění jim po 7 dnech vyprší.</>,
      <>V části <Out to={`${CONSOLE}/auth/clients`}>Clients</Out> stiskni <B>Create client</B> a zvol <B>Web application</B>.</>,
      <>Do <B>Authorized JavaScript origins</B> přidej přesně tuhle adresu, bez lomítka na konci. Redirect URIs nech prázdné.<CopyLine text={origin} label="Kopírovat" done="Zkopírováno" /></>,
      <>Stiskni <B>Create</B> a zkopíruj <B>Client ID</B>. Končí na <code>.apps.googleusercontent.com</code>. Client secret nepotřebuješ, nikam ho nevkládej.</>,
      <>Zavři návod, vlož Client ID do políčka a stiskni <B>Sync Now</B>. Přihlas se a povol přístup. Když se nic neotevře, povol téhle stránce vyskakovací okna.</>,
      <>Na dalších zařízeních zvol taky Google Drive a zadej <B>stejné Client ID</B>. S jiným by navzájem svoje data neviděla.</>,
    ],
    after: 'Dobré vědět',
    notes: [
      'Deník je ve skryté složce, takže ho mezi soubory na Disku nenajdeš.',
      'Google dává přístup asi na hodinu. Když pak automatická synchronizace ohlásí chybu, stiskni Sync Now.',
      <>Chyba <B>redirect_uri_mismatch</B> nebo <B>origin_mismatch</B>: adresa z kroku 7 není úplně stejná. Změna může začít platit až za pár minut.</>,
      <>Odkazy a <B>Authorized domains</B> na stránce Branding můžeš nechat prázdné. Když je vyplníš, piš doménu bez https://, třeba <code>example.com</code>. Localhost tam nepatří.</>,
      <>Oprávnění můžeš kdykoliv odebrat ve <Out to="https://myaccount.google.com/connections">svém účtu Google</Out>.</>,
    ],
  },
});

export function GoogleDriveHelp() {
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useHelpLanguage();
  const t = help(window.location.origin)[language];
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
      >
        <CircleHelp className="h-4 w-4" /> How to set it up
      </button>
      {open && (
        <Modal title={t.title} onClose={() => setOpen(false)}>
          <div lang={language} className="space-y-4 text-sm leading-relaxed text-zinc-300">
            <LanguageTabs value={language} onChange={setLanguage} />
            <p>{t.intro}</p>
            {!googleAccepts(window.location) && (
              <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-amber-200">
                {t.badAddress}
              </p>
            )}
            <ol className="space-y-3">
              {t.steps.map((step, i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-5 shrink-0 text-right font-semibold tabular-nums text-zinc-100">
                    {i + 1}.
                  </span>
                  <div className="min-w-0 flex-1">{step}</div>
                </li>
              ))}
            </ol>
            <section className="border-t border-zinc-800 pt-4">
              <h3 className="mb-1.5 font-semibold text-zinc-100">{t.after}</h3>
              <ul className="list-disc space-y-1.5 pl-5">
                {t.notes.map((note, i) => (
                  <li key={i}>{note}</li>
                ))}
              </ul>
            </section>
          </div>
        </Modal>
      )}
    </>
  );
}
