/**
 * Dual-mode Google Identity Services (GIS) & Google Drive appDataFolder client.
 * - Works only when VITE_GOOGLE_CLIENT_ID is provided via .env or GitHub Actions secret.
 * - Keeps Google Sign-In and Google Drive backup permissions strictly separate (FR-110–114).
 * - Never exposes tokens in URLs or logs (NFR-003).
 */

export const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim();
export const IS_GOOGLE_CONFIGURED = GOOGLE_CLIENT_ID.length > 0;

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const DRIVE_BACKUP_FILENAME = 'money-tracker-backup-latest.json';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            prompt?: string;
            callback: (resp: { access_token?: string; error?: string; error_description?: string }) => void;
          }) => { requestAccessToken: (override?: { prompt?: string }) => void };
          revoke: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

let cachedDriveToken: string | null = null;
let scriptPromise: Promise<void> | null = null;

function loadGisScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Identity script.')));
      return;
    }
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load Google Identity Services. Check your internet connection.'));
    document.head.appendChild(script);
  });

  return scriptPromise;
}

export async function requestGoogleSignInProfile(): Promise<{
  googleSub: string;
  email: string;
  displayName: string;
}> {
  if (!IS_GOOGLE_CONFIGURED) {
    throw new Error('VITE_GOOGLE_CLIENT_ID is not configured. Use Local/Demo Mode or add your OAuth Client ID to .env.');
  }
  await loadGisScript();
  const token = await new Promise<string>((resolve, reject) => {
    const client = window.google!.accounts!.oauth2!.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: 'openid email profile',
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || 'Google sign-in was cancelled or denied.'));
          return;
        }
        resolve(resp.access_token);
      },
    });
    client.requestAccessToken({ prompt: 'select_account' });
  });

  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Unable to fetch Google user profile.');
  const info = (await res.json()) as { sub: string; email: string; name?: string };
  return {
    googleSub: info.sub,
    email: info.email,
    displayName: info.name || info.email.split('@')[0],
  };
}

export async function requestGoogleDriveAccess(): Promise<void> {
  if (!IS_GOOGLE_CONFIGURED) {
    throw new Error('VITE_GOOGLE_CLIENT_ID is not configured.');
  }
  await loadGisScript();
  const token = await new Promise<string>((resolve, reject) => {
    const client = window.google!.accounts!.oauth2!.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || 'Google Drive permission was denied.'));
          return;
        }
        resolve(resp.access_token);
      },
    });
    client.requestAccessToken({ prompt: 'consent' });
  });
  cachedDriveToken = token;
}

export function revokeGoogleDriveAccess(): void {
  if (cachedDriveToken && window.google?.accounts?.oauth2) {
    window.google.accounts.oauth2.revoke(cachedDriveToken);
  }
  cachedDriveToken = null;
}

export function hasActiveDriveToken(): boolean {
  return Boolean(cachedDriveToken);
}

export async function uploadBackupToDrive(payload: unknown): Promise<{ fileId: string; sizeBytes: number; fileName: string }> {
  if (!cachedDriveToken) {
    await requestGoogleDriveAccess();
  }
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const fileName = `money-tracker-backup-${timestamp}.json`;
  const json = JSON.stringify(payload);
  const metadata = {
    name: fileName || DRIVE_BACKUP_FILENAME,
    parents: ['appDataFolder'],
    mimeType: 'application/json',
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', new Blob([json], { type: 'application/json' }));

  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,size,name', {
    method: 'POST',
    headers: { Authorization: `Bearer ${cachedDriveToken}` },
    body: form,
  });

  if (!res.ok) {
    throw new Error('Google Drive backup failed. Please reconnect Drive access and retry.');
  }

  const file = (await res.json()) as { id: string; size?: string; name?: string };
  return {
    fileId: file.id,
    sizeBytes: Number(file.size ?? json.length),
    fileName: file.name ?? fileName,
  };
}

export async function listDriveBackups(): Promise<Array<{ id: string; name: string; createdTime: string; size?: string }>> {
  if (!cachedDriveToken) {
    await requestGoogleDriveAccess();
  }
  const query = encodeURIComponent("name contains 'money-tracker-backup' and trashed = false");
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${query}&orderBy=createdTime desc&fields=files(id,name,createdTime,size)`,
    { headers: { Authorization: `Bearer ${cachedDriveToken}` } }
  );
  if (!res.ok) throw new Error('Unable to list Google Drive backups.');
  const data = (await res.json()) as { files?: Array<{ id: string; name: string; createdTime: string; size?: string }> };
  return data.files ?? [];
}

export async function downloadDriveBackup(fileId: string): Promise<unknown> {
  if (!cachedDriveToken) {
    await requestGoogleDriveAccess();
  }
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { Authorization: `Bearer ${cachedDriveToken}` },
  });
  if (!res.ok) throw new Error('Unable to download backup from Google Drive.');
  return res.json();
}
