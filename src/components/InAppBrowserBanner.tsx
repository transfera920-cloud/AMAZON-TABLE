import React, { useState } from 'react';
import { ExternalLink, Copy, X } from 'lucide-react';

/** 偵測 LINE / Facebook / Instagram 等 App 內建瀏覽器（這些瀏覽器常不支援檔案下載） */
function detectInApp(): { isInApp: boolean; isLine: boolean; isAndroid: boolean; isIOS: boolean } {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent || '';
  const isLine = /\bLine\//i.test(ua);
  const isInApp = isLine || /FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|Messenger|TikTok|BytedanceWebview/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  return { isInApp, isLine, isAndroid, isIOS };
}

/** 產生「用 Chrome 開啟」的超連結 */
function buildChromeHref(env: ReturnType<typeof detectInApp>): string {
  const href = window.location.href;
  const url = new URL(href);
  if (env.isLine) {
    // LINE 官方支援：加上 openExternalBrowser=1 就會跳到手機預設瀏覽器
    url.searchParams.set('openExternalBrowser', '1');
    return url.toString();
  }
  if (env.isAndroid) {
    const rest = `${url.host}${url.pathname}${url.search}${url.hash}`;
    return `intent://${rest}#Intent;scheme=${url.protocol.replace(':', '')};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`;
  }
  if (env.isIOS) {
    const scheme = url.protocol === 'https:' ? 'googlechromes' : 'googlechrome';
    return `${scheme}://${url.host}${url.pathname}${url.search}${url.hash}`;
  }
  return href;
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

  if (!env.isInApp || dismissed) return null;

  const close = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem('inapp_banner_dismissed', '1');
    } catch {
      /* 無痕模式等情況無法儲存，忽略 */
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('請長按複製下面的網址，貼到 Chrome 開啟：', window.location.href);
    }
  };

  return (
    <div className="bg-amber-950/90 border-b border-amber-700/60 text-amber-100 px-3 py-2.5 text-xs sm:text-sm">
      <div className="max-w-7xl mx-auto flex items-start gap-3">
        <div className="flex-1 space-y-2">
          <p className="leading-relaxed">
            目前是在 App 內建瀏覽器開啟，<b>檔案下載、匯出等功能可能無法使用</b>。建議改用 Chrome 開啟。
          </p>
          <div className="flex flex-wrap gap-2">
            <a
              href={buildChromeHref(env)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5"
            >
              <ExternalLink className="w-4 h-4" />
              用 Chrome 開啟
            </a>
            <button
              type="button"
              onClick={copyLink}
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
  );
}
