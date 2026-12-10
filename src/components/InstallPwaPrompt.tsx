import React, { useEffect, useState, useCallback } from 'react';
import {
  Download,
  Share,
  PlusSquare,
  X,
  Smartphone,
  CheckCircle2,
} from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

interface InstallPwaPromptProps {
  variant?: 'banner' | 'header-button';
}

const DISMISS_STORAGE_KEY = 'sppg_pwa_install_dismissed';

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    nav.standalone === true
  );
}

function checkIsIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isIosDevice =
    /iphone|ipad|ipod/i.test(ua) ||
    (window.navigator.platform === 'MacIntel' &&
      window.navigator.maxTouchPoints > 1);
  if (!isIosDevice) return false;
  // Chrome/Firefox on iOS use CriOS/FxiOS and also use Share -> Add to Home Screen,
  // while Safari has the native Share bar at bottom. We support all iOS browsers cleanly.
  return true;
}

// Shared module-level store for beforeinstallprompt so Header and Banner stay synced
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<() => void>();

function notifyPromptListeners() {
  promptListeners.forEach((cb) => cb());
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    notifyPromptListeners();
  });

  window.addEventListener('appinstalled', () => {
    sharedDeferredPrompt = null;
    notifyPromptListeners();
  });
}

export const InstallPwaPrompt: React.FC<InstallPwaPromptProps> = ({
  variant = 'banner',
}) => {
  const [isStandalone, setIsStandalone] = useState<boolean>(() =>
    checkIsStandalone()
  );
  const [isIos] = useState<boolean>(() => checkIsIosSafari());
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(() => sharedDeferredPrompt);
  const [isDismissed, setIsDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(DISMISS_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);

  useEffect(() => {
    const syncPrompt = () => {
      setDeferredPrompt(sharedDeferredPrompt);
      setIsStandalone(checkIsStandalone());
    };
    promptListeners.add(syncPrompt);

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const onDisplayChange = () => setIsStandalone(checkIsStandalone());
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', onDisplayChange);
    }

    const onInstalled = () => {
      sharedDeferredPrompt = null;
      setDeferredPrompt(null);
      setJustInstalled(true);
      setTimeout(() => {
        setJustInstalled(false);
        setIsStandalone(true);
      }, 2200);
    };
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      promptListeners.delete(syncPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      if (typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', onDisplayChange);
      }
    };
  }, []);

  const handleDismiss = useCallback(() => {
    setIsDismissed(true);
    setShowIosGuide(false);
    try {
      sessionStorage.setItem(DISMISS_STORAGE_KEY, '1');
    } catch {
      // ignore storage failure
    }
  }, []);

  const handleInstallClick = useCallback(async () => {
    if (deferredPrompt) {
      try {
        setIsInstalling(true);
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          sharedDeferredPrompt = null;
          setDeferredPrompt(null);
          setJustInstalled(true);
        }
      } catch (err) {
        console.warn('[PWA] Gagal memicu dialog instalasi:', err);
      } finally {
        setIsInstalling(false);
      }
      return;
    }

    if (isIos) {
      setShowIosGuide((prev) => !prev);
    }
  }, [deferredPrompt, isIos]);

  // Never show when already running inside installed standalone PWA
  if (isStandalone && !justInstalled) {
    return null;
  }

  const canInstall = Boolean(deferredPrompt) || isIos;

  if (variant === 'header-button') {
    if (!canInstall && !justInstalled) return null;

    return (
      <>
        <button
          type="button"
          onClick={handleInstallClick}
          disabled={isInstalling}
          title="Instal Aplikasi SPPG ke Layar Utama"
          aria-label="Instal Aplikasi SPPG"
          className="min-h-[44px] md:min-h-0 md:h-9 px-2.5 lg:px-3 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-full text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer shrink-0 whitespace-nowrap print:hidden"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline 2xl:hidden">Instal App</span>
          <span className="hidden 2xl:inline">Instal Aplikasi SPPG</span>
        </button>

        {showIosGuide && (
          <IosInstallModal onClose={() => setShowIosGuide(false)} />
        )}
      </>
    );
  }

  // Banner variant
  if (justInstalled) {
    return (
      <div className="fixed bottom-[84px] md:bottom-5 right-3 left-3 sm:left-auto sm:w-[360px] z-50 bg-emerald-600 text-white rounded-2xl shadow-xl border border-emerald-500 p-3.5 flex items-center gap-3 print:hidden">
        <CheckCircle2 className="w-5 h-5 shrink-0" />
        <div className="text-xs font-semibold">
          Aplikasi SPPG Hafshawaty berhasil terinstal di perangkat Anda.
        </div>
      </div>
    );
  }

  if (!canInstall || isDismissed) {
    return null;
  }

  return (
    <>
      <aside
        aria-label="Pasang Aplikasi SPPG Hafshawaty"
        className="fixed bottom-[84px] md:bottom-5 right-3 left-3 sm:left-auto sm:w-[390px] z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-emerald-200 dark:border-emerald-800/80 rounded-2xl shadow-2xl p-3.5 print:hidden"
      >
        <div className="flex items-start gap-3">
          <img
            src="/pwa-192x192.png"
            alt="Ikon SPPG Hafshawaty"
            className="w-11 h-11 rounded-xl shrink-0 shadow-sm border border-emerald-100 dark:border-emerald-900"
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  Instal Aplikasi SPPG
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                  {isIos && !deferredPrompt
                    ? 'Tambahkan ke Layar Utama iPhone/iPad untuk tampilan layar penuh.'
                    : 'Buka portal lebih cepat tanpa bar browser seperti aplikasi asli.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Tutup banner instalasi"
                className="min-w-[32px] min-h-[32px] -mt-1 -mr-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIos && !deferredPrompt ? (
              <div className="mt-2.5 p-2.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/70 text-[11px] text-slate-700 dark:text-slate-200 space-y-1.5">
                <div className="flex items-center gap-2 font-medium">
                  <Share className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>
                    1. Ketuk ikon <strong>Bagikan (Share)</strong> di Safari
                  </span>
                </div>
                <div className="flex items-center gap-2 font-medium">
                  <PlusSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>
                    2. Pilih <strong>Tambah ke Layar Utama</strong>
                  </span>
                </div>
              </div>
            ) : (
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleInstallClick}
                  disabled={isInstalling}
                  className="min-h-[40px] flex-1 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isInstalling ? 'Memasang...' : 'Instal Aplikasi SPPG'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="min-h-[40px] px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                >
                  Nanti
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {showIosGuide && (
        <IosInstallModal onClose={() => setShowIosGuide(false)} />
      )}
    </>
  );
};

const IosInstallModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 sm:p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Panduan Instalasi Safari iOS"
    >
      <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/pwa-192x192.png"
              alt="SPPG Hafshawaty"
              className="w-10 h-10 rounded-xl border border-emerald-200 dark:border-emerald-800"
            />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Instal di iPhone / iPad
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Panduan Layar Utama Safari
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan"
            className="min-w-[36px] min-h-[36px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Share className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold">1. Ketuk ikon Bagikan (Share)</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Terletak di bagian bawah atau atas bilah Safari.
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <PlusSquare className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold">2. Tambah ke Layar Utama</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Gulir daftar menu lalu pilih{' '}
                <span className="font-semibold">Tambah ke Layar Utama</span>.
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[44px] py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
        >
          Mengerti
        </button>
      </div>
    </div>
  );
};
