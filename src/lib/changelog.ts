export const REPO = 'https://github.com/Stomtak/shisha-app';

/** GitHub names the heading "0.4.0" #040, so this opens the changelog at that version. */
export const changelogLink = (version: string) =>
  `${REPO}/blob/main/CHANGELOG.md#${version.replace(/\./g, '')}`;
