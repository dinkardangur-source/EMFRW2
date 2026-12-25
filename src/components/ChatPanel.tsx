import { useEffect, useRef, useState } from 'react';
import { Globe, MapPin, MessageSquare, Send, Shield, X } from 'lucide-react';
import { RealmEngine } from '../game/engine';
import { sfx } from '../game/audio';
import { GameSnapshot } from '../game/types';
import {
  ChatChannel,
  ChatMessage,
  PLAYER_ALLIANCE_TAG,
  PLAYER_NAME,
  parseCoordsFromText,
  sanitizeChatText,
} from '../game/worldSearch';

interface ChatPanelProps {
  snap: GameSnapshot;
  engine: RealmEngine;
  messages: ChatMessage[];
  activeChannel: ChatChannel;
  onChannelChange: (ch: ChatChannel) => void;
  onSendMessage: (channel: ChatChannel, text: string, coords?: { x: number; y: number; label?: string }) => void;
  onClose: () => void;
}

function fmtTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ChatPanel({
  snap,
  engine,
  messages,
  activeChannel,
  onChannelChange,
  onSendMessage,
  onClose,
}: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const listEndRef = useRef<HTMLDivElement | null>(null);

  const visibleMessages = messages.filter((m) => m.channel === activeChannel);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, activeChannel]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = sanitizeChatText(draft);
    if (!clean) return;
    sfx.init();
    const parsed = parseCoordsFromText(clean);
    onSendMessage(activeChannel, clean, parsed ? { x: parsed.x, y: parsed.y } : undefined);
    setDraft('');
  };

  const handleShareCoords = () => {
    sfx.init();
    const sel = snap.selected;
    if (sel && sel.tx !== undefined && sel.ty !== undefined) {
      const msg = `Check out ${sel.name} at (${sel.tx}, ${sel.ty})!`;
      onSendMessage(activeChannel, msg, { x: sel.tx, y: sel.ty, label: sel.name });
    } else {
      const msg = `I'm scouting (${snap.camX}, ${snap.camY}) — ${snap.biomeName}.`;
      onSendMessage(activeChannel, msg, { x: snap.camX, y: snap.camY, label: snap.biomeName });
    }
  };

  const handleJumpCoord = (x: number, y: number) => {
    sfx.init();
    if (snap.viewMode === 'kingdom') {
      engine.setViewMode('world');
    }
    engine.teleportTo(x + 0.5, y + 0.5);
  };

  return (
    <section
      aria-label="Alliance and World chat"
      className="fixed inset-x-3 top-3 bottom-3 sm:inset-auto sm:left-3 sm:top-[96px] sm:bottom-[64px] z-30 sm:w-[376px] hud-surface rounded-xl flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="ornate-panel-header px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-4 h-4 text-[#5eead4] shrink-0" />
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-[#ffe49c] leading-tight truncate">
              Kingdom Chat
            </h2>
            <p className="text-[10px] text-slate-400 truncate">
              [{PLAYER_ALLIANCE_TAG}] {PLAYER_NAME} · Power {snap.kingdomPower.toLocaleString()}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-slate-400 hover:text-white p-1 rounded cursor-pointer shrink-0"
          aria-label="Close chat"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* World / Alliance Tabs */}
      <div className="px-2.5 py-2 border-b border-[#d6a244]/25 grid grid-cols-2 gap-1.5 bg-[#160f0a]/90">
        <button
          type="button"
          onClick={() => {
            sfx.init();
            onChannelChange('world');
          }}
          className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            activeChannel === 'world'
              ? 'bg-[#193047] border-[#38bdf8] text-[#e0f2fe]'
              : 'ornate-btn text-[#c8b08a]'
          }`}
        >
          <Globe className="w-3.5 h-3.5 text-[#38bdf8]" />
          <span>World</span>
        </button>
        <button
          type="button"
          onClick={() => {
            sfx.init();
            onChannelChange('alliance');
          }}
          className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            activeChannel === 'alliance'
              ? 'bg-[#2a2113] border-[#f7d06b] text-[#fff3cc]'
              : 'ornate-btn text-[#c8b08a]'
          }`}
        >
          <Shield className="w-3.5 h-3.5 text-[#f7d06b]" />
          <span>Alliance [{PLAYER_ALLIANCE_TAG}]</span>
        </button>
      </div>

      {/* Message Feed */}
      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2.5 bg-[#0b111c]/60">
        {visibleMessages.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-400">
            No messages yet in {activeChannel} chat. Say hello or share coordinates!
          </div>
        ) : (
          visibleMessages.map((m) => {
            const coord = m.coords || parseCoordsFromText(m.text);
            return (
              <div
                key={m.id}
                className={`rounded-lg px-2.5 py-2 border text-xs leading-relaxed ${
                  m.isSystem
                    ? 'bg-[#1c1a14] border-[#d6b26a]/40 text-[#fde68a]'
                    : m.isPlayer
                      ? 'bg-[#132934] border-[#5eead4]/40 text-[#f0fdfa] ml-4'
                      : 'bg-[#101827] border-white/10 text-slate-200 mr-2'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2 mb-0.5">
                  <span className="font-semibold text-[11px] truncate">
                    <span
                      className="mr-1 font-mono-num"
                      style={{
                        color: m.isSystem
                          ? '#facc15'
                          : m.allianceTag === PLAYER_ALLIANCE_TAG
                            ? '#5eead4'
                            : '#93c5fd',
                      }}
                    >
                      [{m.allianceTag}]
                    </span>
                    {m.sender}
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono-num shrink-0">
                    {fmtTime(m.timestamp)}
                  </span>
                </div>
                <p className="text-[11px] break-words">{m.text}</p>
                {coord && (
                  <button
                    type="button"
                    onClick={() => handleJumpCoord(coord.x, coord.y)}
                    className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1f2c42] hover:bg-[#2a3c59] border border-sky-400/40 text-[10px] font-mono-num text-sky-200 cursor-pointer transition-colors"
                  >
                    <MapPin className="w-3 h-3 text-sky-300" />
                    <span>
                      {'label' in coord && coord.label ? `${coord.label} · ` : ''}({coord.x}, {coord.y})
                    </span>
                  </button>
                )}
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-2.5 border-t border-white/10 bg-[#0d1421] flex items-center gap-1.5"
      >
        <button
          type="button"
          onClick={handleShareCoords}
          className="px-2 py-2 rounded-md bg-[#131d2f] hover:bg-[#1e2d47] border border-white/15 text-sky-300 cursor-pointer shrink-0"
          title="Share selected or current coordinates"
          aria-label="Share coordinates"
        >
          <MapPin className="w-4 h-4" />
        </button>
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={`Message ${activeChannel === 'world' ? 'World' : 'Alliance'}...`}
          aria-label={`Message ${activeChannel} chat`}
          className="flex-1 min-w-0 bg-[#080d16] text-[#f3efe6] border border-[#d6b26a]/30 rounded-md px-2.5 py-1.5 text-xs select-text focus:outline-none focus:border-[#5eead4]"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="px-3 py-2 rounded-md bg-[#0f766e] hover:bg-[#0d9488] disabled:bg-[#132229] disabled:text-slate-500 text-white border border-teal-300/45 cursor-pointer disabled:cursor-not-allowed shrink-0 transition-colors"
          aria-label="Send message"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </section>
  );
}
