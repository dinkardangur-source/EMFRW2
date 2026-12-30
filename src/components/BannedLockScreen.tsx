import { useEffect, useState } from 'react';
import { Copy, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { PlayerBanRecord, formatBanRemaining } from '../game/adminService';

interface BannedLockScreenProps {
  ban: PlayerBanRecord;
  uid: string;
  onRefresh: () => Promise<void>;
  onSignOut: () => void;
}

export function BannedLockScreen({ ban, uid, onRefresh, onSignOut }: BannedLockScreenProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const remainingText = formatBanRemaining(ban, nowMs);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(uid).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  };

  const handleCheck = async () => {
    setChecking(true);
    try {
      await onRefresh();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="ban-screen-title"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#090d14]/95 px-4 py-6 backdrop-blur-md"
    >
      <div className="hud-surface w-full max-w-md rounded-2xl border-2 border-[#ef4444]/70 p-6 text-center shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-[#ef4444]/60 bg-[#450a0a]/80">
          <ShieldAlert className="h-7 w-7 text-[#f87171]" />
        </div>

        <h1
          id="ban-screen-title"
          className="font-display text-2xl font-bold tracking-wide text-[#fecaca]"
        >
          Account Suspended
        </h1>

        <p className="mt-1 text-xs font-mono-num uppercase tracking-widest text-[#fca5a5]">
          {remainingText}
        </p>

        <div className="mt-5 rounded-xl border border-[#7f1d1d]/70 bg-[#1a0d0f]/80 p-3.5 text-left">
          <div className="text-[10px] uppercase tracking-wider text-[#d6b4b4]">
            Reason for Suspension
          </div>
          <p className="mt-1 text-sm leading-relaxed text-[#f8e7e7]">
            {ban.reason || 'Suspended by the kingdom administrator.'}
          </p>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-[#c8a35a]/30 bg-[#110e0b]/80 px-3 py-2 text-left">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-[#bfa67c]">
              Reference UID
            </div>
            <div className="truncate font-mono-num text-xs text-[#f6d37b]">{uid}</div>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="shrink-0 rounded-md border border-[#c8a35a]/40 bg-[#231b13] px-2.5 py-1.5 text-[11px] font-medium text-[#f5dfb3] hover:bg-[#33271b] flex items-center gap-1 cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <div className="mt-5 flex items-center justify-center gap-2.5">
          <button
            type="button"
            disabled={checking}
            onClick={() => void handleCheck()}
            className="ornate-btn-gold flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>Check Status</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="flex items-center gap-1.5 rounded-lg border border-[#c8a35a]/35 bg-[#1b1611] px-4 py-2 text-xs font-semibold text-[#e5cfa8] hover:bg-[#2a2118] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
