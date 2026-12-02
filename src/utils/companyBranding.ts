import { useState, useEffect } from 'react';
import { subscribeSetting, saveSetting } from '../services/googleSheetsClient';

export interface CompanyBrandingConfig {
  customLogoUrl: string;
  darkHeaderBg: 'transparent' | 'white';
  updatedAt?: string;
  updatedBy?: string;
}

const BRANDING_STORAGE_KEY = 'seikou_hrga_branding_v2';

const DEFAULT_BRANDING: CompanyBrandingConfig = {
  customLogoUrl: '',
  darkHeaderBg: 'transparent',
};

function loadCachedBranding(): CompanyBrandingConfig {
  try {
    const raw = localStorage.getItem(BRANDING_STORAGE_KEY);
    if (!raw) return DEFAULT_BRANDING;
    const parsed = JSON.parse(raw) as Partial<CompanyBrandingConfig>;
    return {
      customLogoUrl: typeof parsed.customLogoUrl === 'string' ? parsed.customLogoUrl : '',
      darkHeaderBg: parsed.darkHeaderBg === 'white' ? 'white' : 'transparent',
      updatedAt: parsed.updatedAt,
      updatedBy: parsed.updatedBy,
    };
  } catch {
    return DEFAULT_BRANDING;
  }
}

function saveCachedBranding(config: CompanyBrandingConfig): void {
  try {
    localStorage.setItem(BRANDING_STORAGE_KEY, JSON.stringify(config));
  } catch (e) {
    console.error('Failed to cache branding config:', e);
  }
}

let currentBrandingState: CompanyBrandingConfig = loadCachedBranding();
const listeners = new Set<(cfg: CompanyBrandingConfig) => void>();
let remoteUnsub: (() => void) | null = null;

function ensureBrandingSubscription() {
  if (remoteUnsub) return;
  try {
    remoteUnsub = subscribeSetting<Partial<CompanyBrandingConfig>>('branding', (data) => {
      if (!data) return;
      const serverLogo = typeof data.customLogoUrl === 'string' ? data.customLogoUrl : '';
      if (!serverLogo && data.updatedBy === 'Sistem' && currentBrandingState.customLogoUrl) {
        void saveSetting('branding', currentBrandingState).catch(() => {});
        return;
      }
      const next: CompanyBrandingConfig = {
        customLogoUrl: serverLogo,
        darkHeaderBg: data.darkHeaderBg === 'white' ? 'white' : 'transparent',
        updatedAt: data.updatedAt,
        updatedBy: data.updatedBy,
      };
      currentBrandingState = next;
      saveCachedBranding(next);
      listeners.forEach((fn) => fn(next));
    });
  } catch (e) {
    console.warn('Could not subscribe to branding settings:', e);
  }
}

export function useCompanyBranding(): CompanyBrandingConfig {
  const [branding, setBranding] = useState<CompanyBrandingConfig>(() => currentBrandingState);

  useEffect(() => {
    ensureBrandingSubscription();
    setBranding(currentBrandingState);
    const handler = (cfg: CompanyBrandingConfig) => setBranding(cfg);
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, []);

  return branding;
}

export async function saveCompanyBranding(
  next: CompanyBrandingConfig
): Promise<void> {
  const cleaned: CompanyBrandingConfig = {
    customLogoUrl: (next.customLogoUrl || '').trim(),
    darkHeaderBg: next.darkHeaderBg === 'white' ? 'white' : 'transparent',
    updatedAt: next.updatedAt || new Date().toISOString(),
    updatedBy: next.updatedBy || 'Admin HRGA',
  };
  currentBrandingState = cleaned;
  saveCachedBranding(cleaned);
  listeners.forEach((fn) => fn(cleaned));

  await saveSetting('branding', cleaned);
}

/**
 * Processes an uploaded image file (PNG, SVG, WEBP, JPG) into a clean Data URL
 * while preserving alpha transparency and keeping size reasonable (< 700 KB).
 */
export function processLogoImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Format file harus berupa gambar (PNG, SVG, JPG, atau WEBP).'));
      return;
    }

    // Sanitize vector SVG (strip scripts, foreignObjects, and inline event handlers) if reasonably sized
    if (file.type === 'image/svg+xml' && file.size <= 450 * 1024) {
      const textReader = new FileReader();
      textReader.onload = () => {
        const rawSvg = String(textReader.result || '');
        const cleanSvg = rawSvg
          .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
          .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
          .replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, '')
          .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, '')
          .replace(/javascript\s*:/gi, '');
        const encoded = btoa(unescape(encodeURIComponent(cleanSvg)));
        resolve(`data:image/svg+xml;base64,${encoded}`);
      };
      textReader.onerror = () => reject(new Error('Gagal membaca file SVG.'));
      textReader.readAsText(file);
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar logo.'));
    reader.onload = () => {
      const srcDataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('File gambar tidak valid atau rusak.'));
      img.onload = () => {
        const maxWidth = 720;
        const maxHeight = 260;
        let width = img.naturalWidth || img.width || 320;
        let height = img.naturalHeight || img.height || 120;

        const ratio = Math.min(1, maxWidth / width, maxHeight / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(srcDataUrl);
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        // Export PNG first to preserve full transparency
        let output = canvas.toDataURL('image/png');
        if (output.length > 700_000) {
          // Fallback to WebP (also supports transparency with much smaller size)
          output = canvas.toDataURL('image/webp', 0.9);
        }
        if (output.length > 750_000) {
          reject(
            new Error(
              'Ukuran gambar terlalu besar setelah dikompresi. Gunakan file PNG/SVG dengan resolusi wajar.'
            )
          );
          return;
        }
        resolve(output);
      };
      img.src = srcDataUrl;
    };
    reader.readAsDataURL(file);
  });
}
