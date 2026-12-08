interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type InstallMode =
  | 'installed'
  | 'prompt-available'
  | 'ios-manual'
  | 'browser-menu'
  | 'unsupported';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

/**
 * Must run at startup (before React mounts): Chrome fires
 * `beforeinstallprompt` early and only once per page load.
 */
export function initInstallCapture(): void {
  if (typeof window === 'undefined') return;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notify();
  });
}

export function subscribeInstallState(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const iosStandalone = (navigator as unknown as { standalone?: boolean }).standalone === true;
  return window.matchMedia?.('(display-mode: standalone)').matches === true || iosStandalone;
}

function isIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  // iPadOS 13+ reports as Macintosh.
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}

function isWebKitOnly(): boolean {
  const ua = navigator.userAgent;
  return /WebKit/.test(ua) && !/CriOS|FxiOS|EdgiOS|Chrome|Chromium|Android/.test(ua);
}

export function getInstallMode(): InstallMode {
  if (typeof window === 'undefined') return 'unsupported';
  if (isStandalone()) return 'installed';
  if (deferredPrompt) return 'prompt-available';
  if (isIos()) return isWebKitOnly() ? 'ios-manual' : 'browser-menu';
  if (typeof navigator !== 'undefined' && navigator.onLine !== undefined) return 'browser-menu';
  return 'unsupported';
}

export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) return 'unavailable';
  const event = deferredPrompt;
  deferredPrompt = null;
  notify();
  try {
    await event.prompt();
    const { outcome } = await event.userChoice;
    return outcome;
  } catch {
    return 'unavailable';
  }
}

export function installInstructions(mode: InstallMode, isIosDevice = isIos()): string {
  switch (mode) {
    case 'installed':
      return 'Installed on this device — you are running the standalone app. It works offline.';
    case 'prompt-available':
      return 'Install Folio Ledger for a full-screen app with offline support and a home-screen icon.';
    case 'ios-manual':
      return 'On iPhone or iPad: tap the Share button in Safari, then “Add to Home Screen”.';
    case 'browser-menu':
      return isIosDevice
        ? 'Open this page in Safari, then use Share → “Add to Home Screen”.'
        : 'Open your browser menu (⋮) and choose “Install app” or “Add to Home screen”. If it is missing, reload once — the app must be served over HTTPS.';
    default:
      return 'This browser cannot install web apps. On Android use Chrome, on iPhone use Safari.';
  }
}
