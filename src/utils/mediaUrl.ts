export function extractGoogleDriveFileId(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed.includes('drive.google.com') && !trimmed.includes('googleusercontent.com')) {
    return null;
  }

  // Matches ?id=FILE_ID or &id=FILE_ID (thumbnail, uc, open)
  const queryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,120})/);
  if (queryMatch?.[1]) return queryMatch[1];

  // Matches /file/d/FILE_ID/ or /d/FILE_ID
  const pathMatch = trimmed.match(/\/(?:file\/)?d\/([a-zA-Z0-9_-]{10,120})/);
  if (pathMatch?.[1]) return pathMatch[1];

  return null;
}

export function resolveMediaDisplayUrl(url?: string | null): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.startsWith('/api/media/')) {
    return trimmed;
  }

  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    return `/api/media/drive/${encodeURIComponent(driveId)}`;
  }

  return trimmed;
}

export function isMediaDriveSynced(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  return (
    url.includes('driveId=') ||
    url.includes('/api/media/drive/') ||
    url.includes('drive.google.com')
  );
}

export function openMediaInNewTab(url?: string | null): void {
  if (!url) return;
  const resolved = resolveMediaDisplayUrl(url);
  if (!resolved) return;

  if (resolved.startsWith('data:')) {
    try {
      const [header, b64] = resolved.split(',');
      const mimeMatch = header.match(/data:([^;]+);base64/);
      const mime = mimeMatch?.[1] || 'application/octet-stream';
      const byteString = atob(b64 || '');
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
      }
      const blob = new Blob([ab], { type: mime });
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(objUrl), 60_000);
      return;
    } catch {
      // Fallback below
    }
  }

  const a = document.createElement('a');
  a.href = resolved;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
