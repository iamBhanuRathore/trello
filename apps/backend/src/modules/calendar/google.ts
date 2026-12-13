import { google } from 'googleapis';

type OAuth2Client = InstanceType<typeof google.auth.OAuth2>;
import { env } from '../../lib/env';
import { decryptToken, encryptToken, signState, verifyState } from './crypto';

export { decryptToken, encryptToken, signState, verifyState };

export const GOOGLE_SCOPES = ['openid', 'email', 'https://www.googleapis.com/auth/calendar.events'];

export function isGoogleConfigured(): boolean {
  return !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.CALENDAR_TOKEN_KEY);
}

export function googleRedirectUri(): string {
  return env.GOOGLE_REDIRECT_URI || `${env.API_URL}/v1/calendar/google/callback`;
}

export function oauthClient(): OAuth2Client {
  return new google.auth.OAuth2(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    googleRedirectUri()
  );
}

export function buildAuthUrl(state: string): string {
  return oauthClient().generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: GOOGLE_SCOPES,
    state,
  });
}

export type CalendarApi = ReturnType<typeof google.calendar>;

/** Authenticated Calendar API client from a stored (encrypted) refresh token. */
export function calendarClient(encryptedRefreshToken: string): CalendarApi {
  const auth = oauthClient();
  auth.setCredentials({ refresh_token: decryptToken(encryptedRefreshToken) });
  return google.calendar({ version: 'v3', auth });
}

export async function fetchGoogleEmail(auth: ReturnType<typeof oauthClient>): Promise<{
  sub: string;
  email: string;
}> {
  const oauth2 = google.oauth2({ version: 'v2', auth: auth as any });
  const { data } = await oauth2.userinfo.get();
  return { sub: String(data.id || ''), email: String(data.email || '') };
}
