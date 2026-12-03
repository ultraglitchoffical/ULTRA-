import React, { useState, useEffect } from 'react';
import { WifiOff, AlertCircle, X } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [dismissed, setDismissed] = useState(false);

  // Reset dismissal when back online
  useEffect(() => {
    if (isOnline) {
      setDismissed(false);
    }
  }, [isOnline]);

  if (isOnline || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 left-4 z-50 flex items-center gap-3 rounded-2xl bg-amber-500/90 text-black px-4 py-2.5 text-xs font-bold shadow-[0_8px_32px_rgba(245,158,11,0.35)] backdrop-blur-xl border border-amber-300/40 animate-in fade-in slide-in-from-bottom-3 duration-200"
    >
      <div className="flex items-center gap-2">
        <WifiOff className="w-4 h-4 shrink-0 animate-pulse text-black" />
        <span>Offline Mode — Cached titles and navigation are active.</span>
      </div>
      <button
        onClick={() => setDismissed(true)}
        className="p-1 rounded-full hover:bg-black/10 transition cursor-pointer text-black"
        title="Dismiss offline banner"
        aria-label="Dismiss offline banner"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
