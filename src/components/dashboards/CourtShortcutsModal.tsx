import { useState } from 'react';
import {
  Check,
  CheckCheck,
  Flame,
  Gift,
  MapPin,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  DashboardState,
  EquipSlot,
  INVENTORY_CATALOG,
  computeEquipmentBonuses,
} from '../../game/dashboardSystems';
import { MailCategory, MailItem, formatBundle } from '../../game/kingdomSystems';
import { GameSnapshot, QuestSnapshot, formatCost } from '../../game/types';
import { ItemGlyph } from '../DashboardArt';
import { OrnateModalShell } from '../OrnateModalShell';

export type CourtShortcutView = 'quest' | 'inventory' | 'report';

interface CourtShortcutsModalProps {
  view: CourtShortcutView;
  snap: GameSnapshot;
  dash: DashboardState;
  mail: MailItem[];
  onClaimQuest: (questId: QuestSnapshot['id']) => void;
  onUseInventoryItem: (itemId: string) => void;
  onReadMail?: (id: string) => void;
  onReadAllMail?: () => void;
  onClaimMailGift?: (id: string) => void;
  onDeleteMail?: (id: string) => void;
  onJumpToMailCoords?: (x: number, y: number) => void;
  onClose: () => void;
}

const FESTIVAL_ACCENT: Record<string, { border: string; badge: string; bar: string }> = {
  Dashain: {
    border: 'border-red-400/55 bg-[#2a1210]/85',
    badge: 'bg-red-900/75 border-red-300/60 text-amber-200',
    bar: '#ef4444',
  },
  Tihar: {
    border: 'border-amber-400/60 bg-[#2b1d0b]/85',
    badge: 'bg-amber-900/75 border-amber-300/60 text-yellow-200',
    bar: '#f59e0b',
  },
  'Fagu Purnima': {
    border: 'border-fuchsia-400/55 bg-[#251128]/85',
    badge: 'bg-fuchsia-900/70 border-fuchsia-300/60 text-pink-200',
    bar: '#e879f9',
  },
  'Maghe Sankranti': {
    border: 'border-emerald-400/55 bg-[#102418]/85',
    badge: 'bg-emerald-900/70 border-emerald-300/60 text-emerald-200',
    bar: '#34d399',
  },
  'Bisket Jatra': {
    border: 'border-sky-400/55 bg-[#0f1f2d]/85',
    badge: 'bg-sky-900/70 border-sky-300/60 text-sky-200',
    bar: '#38bdf8',
  },
};

function QuestCard({
  q,
  onClaimQuest,
  festival,
}: {
  q: QuestSnapshot;
  onClaimQuest: (questId: QuestSnapshot['id']) => void;
  festival?: boolean;
}) {
  const pct = Math.min(100, (q.progress / Math.max(1, q.goal)) * 100);
  const accent = q.festivalTag ? FESTIVAL_ACCENT[q.festivalTag] : undefined;
  return (
    <div
      className={`ornate-card rounded-xl p-3 flex flex-col gap-2 ${
        festival && accent ? `border ${accent.border}` : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {festival && q.festivalTag && accent && (
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase tracking-wide mb-1 ${accent.badge}`}
            >
              <Flame className="w-2.5 h-2.5" />
              {q.festivalTag}
            </span>
          )}
          <div className="text-xs font-bold text-[#ffe49c] leading-snug">{q.title}</div>
          <div className="text-[11px] text-[#c8b08a] mt-0.5 leading-snug">{q.desc}</div>
        </div>
        <span className="font-mono-num text-[11px] text-[#f7d272] shrink-0">
          {q.progress}/{q.goal}
        </span>
      </div>
      <div className="w-full h-2 rounded-full bg-[#120b07] border border-[#d6a244]/25 overflow-hidden">
        <div
          className="h-full transition-all duration-300"
          style={{
            width: `${pct}%`,
            backgroundColor: q.claimed || q.complete ? '#4ade80' : accent?.bar || '#d6a244',
          }}
        />
      </div>
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-mono-num text-[#ffe49c]">{formatCost(q.reward)}</span>
        {q.claimed ? (
          <span className="text-[#4ade80] font-bold flex items-center gap-1">
            <Check className="w-3.5 h-3.5" /> Claimed
          </span>
        ) : q.complete ? (
          <button
            type="button"
            onClick={() => onClaimQuest(q.id)}
            className="ornate-btn-gold px-3 py-1 rounded text-xs font-bold cursor-pointer"
          >
            Claim
          </button>
        ) : (
          <span className="text-[#a08968]">In Progress</span>
        )}
      </div>
    </div>
  );
}

/**
 * Standalone ornate modal for the bottom-right HUD shortcuts (Quest, Inventory, Report).
 * Kept separate from ProfileDashboardModal so those tabs remain permanently removed from Profile.
 */
export function CourtShortcutsModal({
  view,
  snap,
  dash,
  mail,
  onClaimQuest,
  onUseInventoryItem,
  onReadMail,
  onReadAllMail,
  onClaimMailGift,
  onDeleteMail,
  onJumpToMailCoords,
  onClose,
}: CourtShortcutsModalProps) {
  const [invFilter, setInvFilter] = useState<'all' | 'resources' | 'speedups' | 'scrolls' | 'equipment' | 'materials'>('all');
  const [reportFilter, setReportFilter] = useState<MailCategory | 'all'>('all');

  const eqBonus = computeEquipmentBonuses(dash.equipped);
  const unreadReports = mail.filter((m) => !m.read).length;
  const ownedItems = Object.entries(dash.inventory)
    .filter(([, count]) => count > 0)
    .map(([id, count]) => ({ def: INVENTORY_CATALOG[id], count }))
    .filter((x) => !!x.def && (invFilter === 'all' || x.def.category === invFilter));

  const festivalQuests = snap.quests.filter((q) => q.category === 'festival');
  const kingdomQuests = snap.quests.filter((q) => q.category !== 'festival');

  const title =
    view === 'quest'
      ? 'Quests & Festival Events'
      : view === 'inventory'
        ? 'Royal Inventory'
        : 'Reports & Royal Mail';
  const subtitle =
    view === 'quest'
      ? 'Nepalese festival events and royal kingdom objectives'
      : view === 'inventory'
        ? 'Equipped relics, resource crates, scrolls, and speedups'
        : 'Battle dispatches, royal announcements, and reward mail';

  return (
    <OrnateModalShell
      title={title}
      subtitle={subtitle}
      accent="gold"
      maxWidthClass="max-w-[920px]"
      onClose={onClose}
    >
      {view === 'quest' && (
        <div className="flex flex-col gap-4">
          {festivalQuests.length > 0 && (
            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <h3 className="font-display text-sm font-bold text-[#ffe49c] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#f7d272]" />
                  <span>Nepalese Festival Events</span>
                </h3>
                <span className="font-mono-num text-[10.5px] text-[#e5cfa8]">
                  {festivalQuests.filter((q) => q.claimed).length}/{festivalQuests.length} Claimed
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {festivalQuests.map((q) => (
                  <QuestCard key={q.id} q={q} onClaimQuest={onClaimQuest} festival />
                ))}
              </div>
            </section>
          )}

          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h3 className="font-display text-sm font-bold text-[#ffe49c]">
                Kingdom Quests
              </h3>
              <span className="font-mono-num text-[10.5px] text-[#c8b08a]">
                {kingdomQuests.filter((q) => q.claimed).length}/{kingdomQuests.length} Claimed
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {kingdomQuests.map((q) => (
                <QuestCard key={q.id} q={q} onClaimQuest={onClaimQuest} />
              ))}
            </div>
          </section>
        </div>
      )}

      {view === 'inventory' && (
        <div className="flex flex-col gap-3">
          {/* Equipped Gear Strip */}
          <div className="ornate-card rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <Shield className="w-4 h-4 text-[#f7d272]" />
              <span className="font-display font-bold text-[#ffe49c]">Equipped Gear:</span>
              <span className="font-mono-num text-[#4ade80]">
                +{eqBonus.atk} ATK · +{eqBonus.def} DEF · +{eqBonus.hp} HP · +{eqBonus.power} Power
              </span>
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {(['helm', 'armor', 'weapon', 'amulet'] as EquipSlot[]).map((slot) => {
                const eqId = dash.equipped[slot];
                const def = eqId ? INVENTORY_CATALOG[eqId] : null;
                return (
                  <div key={slot} className="px-2 py-1 rounded bg-[#140e09] border border-[#d6a244]/40 text-[10px] flex items-center gap-1">
                    <span className="uppercase text-[#a08968]">{slot}:</span>
                    <span className="text-[#ffe49c] font-semibold">{def ? def.name : 'Empty'}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex gap-1.5 overflow-x-auto dock-scroll pb-1">
            {(['all', 'resources', 'speedups', 'scrolls', 'equipment', 'materials'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setInvFilter(cat)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize whitespace-nowrap cursor-pointer ${
                  invFilter === cat ? 'ornate-btn-gold' : 'ornate-btn'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {ownedItems.length === 0 ? (
            <div className="ornate-card rounded-xl p-6 text-center text-xs text-[#c8b08a]">
              No items in this category yet. Visit the Carvern Shop or Treasure Summon House!
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {ownedItems.map(({ def, count }) => {
                const isEquipped = def.equipSlot && dash.equipped[def.equipSlot] === def.id;
                const usable =
                  def.category === 'resources' ||
                  def.category === 'speedups' ||
                  def.category === 'equipment' ||
                  def.id === 'mat_equip_chest';
                return (
                  <div key={def.id} className="ornate-card rounded-xl p-2.5 flex flex-col gap-1.5 justify-between">
                    <div className="flex items-start gap-2">
                      <div className="w-10 h-10 rounded-lg bg-[#120b07] border border-[#d6a244]/40 flex items-center justify-center shrink-0">
                        <ItemGlyph iconKey={def.iconKey} size={24} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-[#ffe49c] leading-tight">
                          {def.name}
                        </div>
                        <div className="text-[10px] font-mono-num text-[#c8b08a]">×{count}</div>
                      </div>
                    </div>
                    <p className="text-[10px] text-[#d9c19c] leading-snug">{def.desc}</p>
                    {usable && (
                      <button
                        type="button"
                        onClick={() => onUseInventoryItem(def.id)}
                        className={`w-full py-1 rounded text-[10.5px] font-bold cursor-pointer ${
                          isEquipped
                            ? 'bg-[#173623] border border-[#4ade80] text-[#86efac]'
                            : 'ornate-btn-gold'
                        }`}
                      >
                        {def.equipSlot
                          ? isEquipped ? 'Unequip' : 'Equip'
                          : def.id === 'mat_equip_chest'
                            ? 'Open Chest'
                            : 'Use'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {view === 'report' && (() => {
        const filteredMail = reportFilter === 'all' ? mail : mail.filter((m) => m.category === reportFilter);
        return (
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5 overflow-x-auto dock-scroll pb-0.5">
                {([
                  ['all', 'All'],
                  ['battle', 'Battle'],
                  ['reward', 'Rewards'],
                  ['alliance', 'Alliance'],
                  ['system', 'Realm'],
                ] as const).map(([cat, label]) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setReportFilter(cat)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                      reportFilter === cat ? 'ornate-btn-gold' : 'ornate-btn'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {onReadAllMail && unreadReports > 0 && (
                <button
                  type="button"
                  onClick={onReadAllMail}
                  className="ornate-btn px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <CheckCheck className="w-3.5 h-3.5 text-[#f7d272]" />
                  <span>Mark All Read</span>
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2 max-h-[430px] overflow-y-auto ornate-scroll pr-1">
              {filteredMail.length === 0 ? (
                <div className="ornate-card rounded-xl p-6 text-center text-xs text-[#c8b08a]">
                  No reports recorded in this category yet.
                </div>
              ) : (
                filteredMail.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => {
                      if (!item.read && onReadMail) onReadMail(item.id);
                    }}
                    className={`ornate-card rounded-xl p-3 flex flex-col gap-1.5 cursor-pointer transition-colors ${
                      !item.read ? 'border-[#38bdf8]/70 bg-[#14202b]/85' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#ffe49c] flex items-center gap-1.5 min-w-0">
                        {!item.read && (
                          <span className="w-2 h-2 rounded-full bg-[#38bdf8] shrink-0" aria-label="Unread" />
                        )}
                        <Sparkles className="w-3.5 h-3.5 text-[#f7d272] shrink-0" />
                        <span className="truncate">{item.title}</span>
                      </span>
                      <span className="font-mono-num text-[10px] text-[#a08968] shrink-0">
                        {new Date(item.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#e5cfa8] leading-snug">{item.body}</div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="text-[10px] text-[#93c5fd] uppercase font-semibold">
                        {item.category} · {item.sender}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {item.gift && !item.giftClaimed && onClaimMailGift && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onClaimMailGift(item.id);
                            }}
                            className="ornate-btn-gold px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Gift className="w-3 h-3" />
                            <span>Claim {formatBundle(item.gift)}</span>
                          </button>
                        )}
                        {item.gift && item.giftClaimed && (
                          <span className="text-[10px] text-[#4ade80] font-semibold">Claimed</span>
                        )}
                        {item.coords && onJumpToMailCoords && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onJumpToMailCoords(item.coords!.x, item.coords!.y);
                              onClose();
                            }}
                            className="ornate-btn px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <MapPin className="w-3 h-3 text-[#f7d272]" />
                            <span>{item.coords.x}, {item.coords.y}</span>
                          </button>
                        )}
                        {onDeleteMail && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteMail(item.id);
                            }}
                            className="p-1 rounded hover:bg-[#581813] text-[#c8b08a] hover:text-red-200 cursor-pointer"
                            aria-label="Delete report"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        );
      })()}
    </OrnateModalShell>
  );
}
