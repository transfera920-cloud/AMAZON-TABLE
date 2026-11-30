import React, { useEffect, useState } from 'react';
import { ExternalLink, Copy, X, Download } from 'lucide-react';

/** 偵測 LINE / Facebook / Instagram 等 App 內建瀏覽器（這些瀏覽器常不支援檔案下載） */
function detectInApp(): { isInApp: boolean; isLine: boolean; isAndroid: boolean; isIOS: boolean } {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent || '';
  const isLine = /\bLine\//i.test(ua) || /\bLIFF\b/i.test(ua);
  const isInApp = isLine || /FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|Messenger|TikTok|BytedanceWebview/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  return { isInApp, isLine, isAndroid, isIOS };
}

type Env = ReturnType<typeof detectInApp>;

/** 這類連結在 App 內建瀏覽器多半無法下載或預覽，點擊時要提示改用 Chrome */
function isFileLike(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  if (/(^|\.)drive\.google\.com$|(^|\.)docs\.google\.com$|(^|\.)drive\.usercontent\.google\.com$|(^|\.)dropbox\.com$|(^|\.)dl\.dropboxusercontent\.com$/.test(host)) {
    return true;
  }
  return /\.(gpx|kml|kmz|xlsx?|csv|pdf|docx?|pptx?|zip|rar|7z|apk)$/i.test(url.pathname);
}

/** Google 雲端硬碟「檢視」連結 → 直接下載連結（在 Chrome 開啟後會直接開始下載） */
function toDirectDownload(url: URL): URL {
  if (url.hostname.toLowerCase() !== 'drive.google.com') return url;
  const m = url.pathname.match(/^\/file\/d\/([^/]+)/);
  const id = m ? m[1] : url.searchParams.get('id');
  if (!id) return url;
  return new URL(`https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`);
}

/** LINE 官方支援：加上 openExternalBrowser=1 就會跳到手機預設瀏覽器 */
function withExternalFlag(url: URL): string {
  const u = new URL(url.toString());
  u.searchParams.set('openExternalBrowser', '1');
  return u.toString();
}

/** 產生「用 Chrome 開啟」的超連結 */
function buildChromeHref(target: string, env: Env): string {
  const url = new URL(target);
  if (env.isAndroid) {
    // Android：直接叫起 Chrome，失敗時退回預設瀏覽器
    const fallback = env.isLine ? withExternalFlag(url) : target;
    const rest = `${url.host}${url.pathname}${url.search}${url.hash}`;
    return `intent://${rest}#Intent;scheme=${url.protocol.replace(':', '')};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(fallback)};end`;
  }
  if (env.isLine) return withExternalFlag(url);
  if (env.isIOS) {
    const scheme = url.protocol === 'https:' ? 'googlechromes' : 'googlechrome';
    return `${scheme}://${url.host}${url.pathname}${url.search}${url.hash}`;
  }
  return target;
}

async function copyText(text: string, onDone: () => void) {
  try {
    await navigator.clipboard.writeText(text);
    onDone();
  } catch {
    window.prompt('請長按複製下面的網址，貼到 Chrome 開啟：', text);
  }
}

export function InAppBrowserBanner() {
  const [env] = useState(detectInApp);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem('inapp_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [copied, setCopied] = useState(false);
  // 點到檔案／雲端硬碟連結時，跳出的詢問視窗
  const [pendingLink, setPendingLink] = useState<string | null>(null);
  const [dialogCopied, setDialogCopied] = useState(false);

  // 攔截頁面上所有「檔案類」外部連結（Google 雲端硬碟、.gpx、.pdf 等）
  useEffect(() => {
    if (!env.isInApp) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.hasAttribute('data-inapp-skip')) return;
      let url: URL;
      try {
        url = new URL(a.href, window.location.href);
      } catch {
        return;
      }
      if (!/^https?:$/.test(url.protocol) || url.origin === window.location.origin) return;
      if (!isFileLike(url)) return;
      e.preventDefault();
      setDialogCopied(false);
      setPendingLink(url.toString());
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [env.isInApp]);

  if (!env.isInApp) return null;

  const close = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem('inapp_banner_dismissed', '1');
    } catch {
      /* 無痕模式等情況無法儲存，忽略 */
    }
  };

  const pageUrl = window.location.href;

  let dialogTarget = '';
  if (pendingLink) {
    try {
      dialogTarget = toDirectDownload(new URL(pendingLink)).toString();
    } catch {
      dialogTarget = pendingLink;
    }
  }

  return (
    <>
      {!dismissed && (
        <div className="bg-amber-950/90 border-b border-amber-700/60 text-amber-100 px-3 py-2.5 text-xs sm:text-sm">
          <div className="max-w-7xl mx-auto flex items-start gap-3">
            <div className="flex-1 space-y-2">
              <p className="leading-relaxed">
                目前是在 App 內建瀏覽器開啟，<b>下載檔案等功能可能無法使用</b>。建議改用 Chrome 開啟，使用起來會更順暢喔。
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href={buildChromeHref(pageUrl, env)}
                  data-inapp-skip
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5"
                >
                  <ExternalLink className="w-4 h-4" />
                  用 Chrome 開啟
                </a>
                <button
                  type="button"
                  onClick={() => copyText(pageUrl, () => { setCopied(true); setTimeout(() => setCopied(false), 2500); })}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-600/70 hover:bg-amber-900/60 px-3 py-1.5"
                >
                  <Copy className="w-4 h-4" />
                  {copied ? '已複製，請貼到 Chrome' : '複製連結'}
                </button>
              </div>
            </div>
            <button type="button" onClick={close} aria-label="關閉提示" className="p-1 rounded-lg hover:bg-amber-900/60">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {pendingLink && (
        <div
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/70 p-3"
          onClick={() => setPendingLink(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 p-5 space-y-4 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-emerald-600/20 text-emerald-300 p-2">
                <Download className="w-5 h-5" />
              </div>
              <div className="flex-1 space-y-1">
                <h3 className="font-bold text-base">這個檔案建議用 Chrome 開啟</h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  App 內建瀏覽器不支援下載檔案，改用 Chrome 開啟後，就能直接把檔案存到手機囉。
                </p>
              </div>
              <button type="button" onClick={() => setPendingLink(null)} aria-label="關閉" className="p-1 rounded-lg hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <a
                href={buildChromeHref(dialogTarget, env)}
                data-inapp-skip
                onClick={() => setTimeout(() => setPendingLink(null), 300)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2.5"
              >
                <ExternalLink className="w-4 h-4" />
                用 Chrome 開啟並下載
              </a>
              <button
                type="button"
                onClick={() => copyText(dialogTarget, () => setDialogCopied(true))}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-600 hover:bg-slate-800 px-4 py-2.5"
              >
                <Copy className="w-4 h-4" />
                {dialogCopied ? '已複製，請貼到 Chrome 網址列' : '複製連結，自己貼到 Chrome'}
              </button>
              <a
                href={pendingLink}
                data-inapp-skip
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setPendingLink(null)}
                className="text-center text-xs text-slate-400 hover:text-slate-200 underline py-1"
              >
                仍要在這裡開啟（可能無法下載）
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
