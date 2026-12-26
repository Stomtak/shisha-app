export type AgeAnswer = 'yes' | 'no';

const COOKIE_NAME = 'shisha_is_adult';
const YEAR_SECONDS = 365 * 24 * 60 * 60;

export function parseAgeAnswer(cookies: string): AgeAnswer | null {
  for (const part of cookies.split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === COOKIE_NAME && (value === 'yes' || value === 'no')) return value;
  }
  return null;
}

/** "Yes" is remembered for a year, "no" until the browser is closed. */
export function ageCookie(answer: AgeAnswer, secure: boolean): string {
  return [
    `${COOKIE_NAME}=${answer}`,
    'Path=/',
    'SameSite=Lax',
    ...(answer === 'yes' ? [`Max-Age=${YEAR_SECONDS}`] : []),
    ...(secure ? ['Secure'] : []),
  ].join('; ');
}
