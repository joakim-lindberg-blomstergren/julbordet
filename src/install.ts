import { useEffect, useState } from 'preact/hooks';

/**
 * Chrome offers to install a PWA once, and after a dismissal or uninstall it
 * stays quiet for months. So the offer is held here and shown as a button in
 * the app instead, which works on a first visit and on every visit after.
 * The listener is registered when this module loads, before any component
 * renders, because the event fires early and only once per page load.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let pending: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const cb of listeners) cb();
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // keep the browser's own banner away; the button replaces it
    pending = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    pending = null;
    notify();
  });
}

/** Opens the browser's install dialog. The held offer is spent either way. */
async function install(): Promise<void> {
  const offer = pending;
  if (!offer) return;
  pending = null;
  notify();
  await offer.prompt();
  await offer.userChoice;
}

/** Whether the browser is offering to install right now, and how to accept. */
export function useInstallPrompt(): { canInstall: boolean; install: () => Promise<void> } {
  const [canInstall, setCanInstall] = useState(pending !== null);
  useEffect(() => {
    const update = () => setCanInstall(pending !== null);
    listeners.add(update);
    update();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return { canInstall, install };
}

const DISMISSED_KEY = 'julbordet:install-dismissed';
const DISMISS_DAYS = 14;

/** Whether the install callout was waved away recently on this device. */
export function installDismissed(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISSED_KEY));
    return at > 0 && Date.now() - at < DISMISS_DAYS * 86_400_000;
  } catch {
    return false;
  }
}

export function dismissInstall(): void {
  try {
    localStorage.setItem(DISMISSED_KEY, String(Date.now()));
  } catch {
    // Private mode or storage blocked: the callout simply shows again next time.
  }
}

/**
 * iOS never fires beforeinstallprompt: the only way onto the home screen is
 * the share sheet, which nobody finds unprompted. So iPhones and iPads get a
 * callout that says where to tap. Not shown once installed, and not in the
 * in-app browsers of chat apps, whose share sheets lack the option.
 */
export function needsIosInstallHint(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac; the touch points give it away.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (!ios) return false;
  if (/FBAN|FBAV|Instagram|Line\/|Snapchat/.test(ua)) return false;
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches;
  return !standalone;
}
