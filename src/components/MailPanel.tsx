import { useState } from 'react';
import { CheckCheck, MapPin, Trash2, X } from 'lucide-react';
import { sfx } from '../game/audio';
import { RealmEngine } from '../game/engine';
import { MailCategory, MailItem, formatBundle } from '../game/kingdomSystems';
import { GameSnapshot } from '../game/types';
import { FantasyIcon } from './FantasyIcon';

interface MailPanelProps {
  snap: GameSnapshot;
  engine: RealmEngine;
  mail: MailItem[];
  onRead: (id: string) => void;
  onReadAll: () => void;
  onClaimGift: (id: string) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

const FILTER_TABS: Array<{ id: MailCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'battle', label: 'Battle' },
  { id: 'reward', label: 'Rewards' },
  { id: 'alliance', label: 'Alliance' },
  { id: 'system', label: 'Realm' },
];

export function MailPanel({
  snap,
  engine,
  mail,
  onRead,
  onReadAll,
  onClaimGift,
  onDelete,
  onClose,
}: MailPanelProps) {
  const [filter, setFilter] = useState<MailCategory | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(mail[0]?.id ?? null);

  const items = filter === 'all' ? mail : mail.filter((m) => m.category === filter);
  const active = items.find((m) => m.id === selectedId) || items[0] || null;

  const jumpToCoords = (x: number, y: number) => {
    sfx.init();
    if (snap.viewMode === 'kingdom') engine.setViewMode('world');
    engine.teleportTo(x + 0.5, y + 0.5);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-3 sm:p-5"
      onClick={onClose}
    >
      <section
        aria-label="Kingdom Mail"
        onClick={(e) => e.stopPropagation()}
        className="hud-surface rounded-xl w-full max-w-[680px] max-h-[86vh] flex flex-col overflow-hidden"
      >
        <div className="ornate-panel-header px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <FantasyIcon name="mail" size={30} />
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-[#ffe49c] leading-tight truncate">
                Royal Mail & Battle Reports
              </h2>
              <p className="text-[11px] text-[#c8b08a] truncate">
                {mail.filter((m) => !m.read).length} Unread · {mail.length} Messages
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                sfx.init();
                onReadAll();
              }}
              className="ornate-btn px-2.5 py-1 rounded-md text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <CheckCheck className="w-3.5 h-3.5 text-[#f7d272]" />
              <span>Mark All Read</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-[#c8b08a] hover:text-[#ffe49c] p-1 rounded cursor-pointer"
              aria-label="Close mail"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="px-3.5 py-2 border-b border-[#d6a244]/25 flex flex-wrap gap-1.5 bg-[#160f0a]">
          {FILTER_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                sfx.init();
                setFilter(t.id);
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                filter === t.id ? 'ornate-btn-active' : 'ornate-btn'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Two-pane inbox */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-[240px_1fr] min-h-[300px]">
          {/* List */}
          <div className="border-b sm:border-b-0 sm:border-r border-[#d6a244]/25 overflow-y-auto ornate-scroll p-2 flex flex-col gap-1.5 max-h-[200px] sm:max-h-[420px]">
            {items.length === 0 ? (
              <div className="text-center py-8 px-3 text-xs text-[#c8b08a]">
                No messages in this folder.
              </div>
            ) : (
              items.map((m) => {
                const isSel = active?.id === m.id;
                const hasUnclaimed = Boolean(m.gift && !m.giftClaimed);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      sfx.init();
                      setSelectedId(m.id);
                      if (!m.read) onRead(m.id);
                    }}
                    className={`w-full text-left rounded-lg px-2.5 py-2 cursor-pointer transition-colors ${
                      isSel
                        ? 'bg-[#3d2914] border border-[#f7d272]'
                        : 'ornate-card hover:border-[#d6a244]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-xs truncate ${m.read ? 'text-[#e3cfa9]' : 'text-[#fff3cc] font-bold'}`}>
                        {m.title}
                      </span>
                      {hasUnclaimed && <FantasyIcon name="gift" size={14} />}
                    </div>
                    <div className="text-[10px] text-[#c8b08a] truncate mt-0.5">
                      {m.sender} · {new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Detail Reader */}
          <div className="p-4 flex flex-col justify-between gap-3">
            {active ? (
              <>
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-semibold text-[#ffe49c]">
                        {active.title}
                      </h3>
                      <p className="text-[10.5px] text-[#c8b08a] mt-0.5">
                        From {active.sender} · {new Date(active.ts).toLocaleString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        sfx.init();
                        onDelete(active.id);
                      }}
                      className="ornate-btn-danger p-1.5 rounded-md cursor-pointer shrink-0"
                      aria-label="Delete message"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <p className="text-xs text-[#f7ebd1] leading-relaxed whitespace-pre-line">
                    {active.body}
                  </p>

                  {active.coords && (
                    <button
                      type="button"
                      onClick={() => jumpToCoords(active.coords!.x, active.coords!.y)}
                      className="self-start ornate-btn px-2.5 py-1.5 rounded-md text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#38bdf8]" />
                      <span>
                        Jump to {active.coords.label || `(${active.coords.x}, ${active.coords.y})`} ({active.coords.x}, {active.coords.y})
                      </span>
                    </button>
                  )}
                </div>

                {active.gift && (
                  <div className="rounded-lg p-3 bg-[#322010] border border-[#d6a244]/55 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FantasyIcon name="gift" size={32} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#ffe49c]">
                          Attached Royal Gift
                        </div>
                        <div className="text-[10.5px] font-mono-num text-[#8fd16f] truncate">
                          {formatBundle(active.gift)}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(active.giftClaimed)}
                      onClick={() => {
                        sfx.init();
                        onClaimGift(active.id);
                      }}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 ${
                        active.giftClaimed
                          ? 'bg-[#1d140d] text-[#8fd16f] border border-[#4ade80]/30 cursor-default'
                          : 'ornate-btn-gold cursor-pointer'
                      }`}
                    >
                      {active.giftClaimed ? 'Claimed' : 'Claim Gift'}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-[#c8b08a]">
                Select a message to read.
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
