import { useEffect, useState } from 'react';
import { Castle, Check, Crown, Lock, Shield, Sparkles, Swords, X } from 'lucide-react';
import {
  CASTLE_SKINS,
  CastleSkinDef,
  CastleSkinState,
  MAX_CASTLE_ENCHANT_LEVEL,
  formatCastleBuffSummary,
  getCastleSkinDef,
  getEnchantPotencyMultiplier,
  getEnchantUpgradeCost,
  getSkinEffectiveBuffs,
} from '../../game/castleSkins';
import { GameSnapshot, Resources, formatCost, getUpgradeDurationSec } from '../../game/types';

export type CastleModalTab = 'skins' | 'info';

interface CastleSkinsModalProps {
  snap: GameSnapshot;
  skinState: CastleSkinState;
  initialTab: CastleModalTab;
  onUnlockSkin: (skin: CastleSkinDef) => void;
  onEquipSkin: (skinId: string) => void;
  onEnchantSkin: (skinId: string) => void;
  onEnterKingdom: () => void;
  onUpgradeCastle: () => void;
  onClose: () => void;
}

export function CastleSkinsModal({
  snap,
  skinState,
  initialTab,
  onUnlockSkin,
  onEquipSkin,
  onEnchantSkin,
  onEnterKingdom,
  onUpgradeCastle,
  onClose,
}: CastleSkinsModalProps) {
  const [tab, setTab] = useState<CastleModalTab>(initialTab);
  const [previewId, setPreviewId] = useState<string>(skinState.equippedId);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const activeSkin = getCastleSkinDef(skinState.equippedId);
  const activeEnchant = skinState.enchantLevels[activeSkin.id] || 0;
  const activeBuffs = getSkinEffectiveBuffs(activeSkin.id, activeEnchant);
  const activeBuffLines = formatCastleBuffSummary(activeBuffs);

  const previewSkin = getCastleSkinDef(previewId);
  const previewUnlocked = skinState.unlockedIds.includes(previewSkin.id);
  const previewEquipped = skinState.equippedId === previewSkin.id;
  const previewEnchant = skinState.enchantLevels[previewSkin.id] || 0;
  const previewPotency = getEnchantPotencyMultiplier(previewEnchant);
  const previewBuffs = getSkinEffectiveBuffs(previewSkin.id, previewEnchant);
  const previewNextBuffs =
    previewEnchant < MAX_CASTLE_ENCHANT_LEVEL
      ? getSkinEffectiveBuffs(previewSkin.id, previewEnchant + 1)
      : null;
  const enchantCost: Partial<Resources> = getEnchantUpgradeCost(previewEnchant);

  const canAfford = (cost: Partial<Resources>) => {
    for (const [k, v] of Object.entries(cost)) {
      if ((snap.res[k as keyof Resources] || 0) < (v || 0)) return false;
    }
    return true;
  };

  const canAffordUnlock = canAfford(previewSkin.unlockCost);
  const canAffordEnchant = canAfford(enchantCost);
  const upgradeGoldCost = 35 * snap.citadelLevel;
  const upgradeSec = getUpgradeDurationSec(snap.citadelLevel);
  const upgradingCastle = snap.upgradeJobs.some((j) => j.kind === 'kingdom_castle');
  const totalGarrison = snap.garrison.magar + snap.garrison.limbu + snap.garrison.thakuri;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-2 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Royal Castle Skins, Enchanting and Detail Info"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[920px] max-h-[90vh] flex flex-col rounded-2xl overflow-hidden bg-[#16100b] border-2 border-[#d6a244]/85 shadow-[0_24px_64px_rgba(0,0,0,0.88)]"
      >
        {/* Header */}
        <div className="px-4 py-3 bg-gradient-to-r from-[#5c1616] via-[#2b1d12] to-[#5c1616] border-b-2 border-[#facc15]/70 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Crown className="w-5 h-5 text-[#fde047] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-black text-[#ffe49c] truncate">
                Royal Castle · Lv.{snap.citadelLevel} ({activeSkin.name}
                {activeEnchant > 0 ? ` +${activeEnchant}` : ''})
              </h2>
              <p className="text-[10.5px] text-amber-100/80 font-mono-num">
                Gold: {Math.floor(snap.res.gold).toLocaleString()} · Crystals: {Math.floor(snap.res.crystal).toLocaleString()}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#0f172a]/70 hover:bg-[#1e293b] text-[#ffe49c] cursor-pointer"
            aria-label="Close Castle Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="flex border-b border-[#d6a244]/35 bg-[#110c08]">
          <button
            type="button"
            onClick={() => setTab('skins')}
            className={`flex-1 py-2.5 text-xs font-black uppercase tracking-wide inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'skins'
                ? 'bg-[#2a1d10] text-[#fde047] border-b-2 border-[#facc15]'
                : 'text-[#c8b08a] hover:text-[#ffe49c]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" /> Skins &amp; Enchant (5)
          </button>
          <button
            type="button"
            onClick={() => setTab('info')}
            className={`flex-1 py-2.5 text-xs font-black uppercase tracking-wide inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'info'
                ? 'bg-[#2a1d10] text-[#fde047] border-b-2 border-[#facc15]'
                : 'text-[#c8b08a] hover:text-[#ffe49c]'
            }`}
          >
            <Shield className="w-3.5 h-3.5" /> Detail Info
          </button>
        </div>

        {/* Body */}
        {tab === 'skins' ? (
          <div className="flex-1 min-h-0 overflow-y-auto ornate-scroll p-3 sm:p-4 grid grid-cols-1 md:grid-cols-[290px_1fr] gap-3">
            {/* Left: 5 Nepalese Skins List */}
            <div className="flex flex-col gap-2">
              {CASTLE_SKINS.map((skin) => {
                const unlocked = skinState.unlockedIds.includes(skin.id);
                const equipped = skinState.equippedId === skin.id;
                const lv = skinState.enchantLevels[skin.id] || 0;
                const selected = previewSkin.id === skin.id;
                return (
                  <button
                    key={skin.id}
                    type="button"
                    onClick={() => setPreviewId(skin.id)}
                    className={`rounded-xl p-2.5 text-left flex items-center gap-2.5 border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#2c1f12] border-[#facc15]'
                        : 'bg-[#1f160e] border-[#d6a244]/30 hover:border-[#d6a244]/70'
                    }`}
                  >
                    <div
                      className="w-10 h-10 rounded-lg border-2 flex items-center justify-center shrink-0 shadow-inner"
                      style={{
                        background: `linear-gradient(145deg, ${skin.swatchPrimary}, #0f172a)`,
                        borderColor: skin.swatchAccent,
                      }}
                    >
                      <Castle className="w-5 h-5" style={{ color: skin.swatchAccent }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#ffe49c] truncate flex items-center gap-1.5">
                        <span className="truncate">{skin.name}</span>
                        {!unlocked && <Lock className="w-3 h-3 text-slate-400 shrink-0" />}
                      </div>
                      <div className="text-[10px] text-[#d6bfa0] truncate">
                        {skin.nepali} · {equipped ? 'Equipped' : unlocked ? `Owned · +${lv}` : `Lv.${skin.unlockCastleLv}+`}
                      </div>
                    </div>
                    {equipped && <Check className="w-4 h-4 text-[#4ade80] shrink-0" />}
                  </button>
                );
              })}
            </div>

            {/* Right: Skin Preview, 3D Aura Swatch & Enchant Controls */}
            <div className="rounded-xl bg-[#1f160e] border border-[#d6a244]/40 p-4 flex flex-col justify-between gap-4">
              <div className="flex flex-col gap-3">
                {/* Visual Swatch Emblem */}
                <div
                  className="rounded-xl p-4 border flex items-center gap-4 shadow-inner"
                  style={{
                    background: `radial-gradient(circle at 22% 50%, ${previewSkin.swatchAccent}33, #110c08 70%)`,
                    borderColor: `${previewSkin.swatchAccent}88`,
                  }}
                >
                  <div
                    className="w-16 h-16 rounded-2xl border-2 flex items-center justify-center shrink-0 shadow-[0_0_24px_rgba(0,0,0,0.6)]"
                    style={{
                      background: `linear-gradient(160deg, ${previewSkin.swatchPrimary}, #111827)`,
                      borderColor: previewSkin.swatchAccent,
                      boxShadow: `0 0 ${10 + previewEnchant * 2}px ${previewSkin.swatchAccent}88`,
                    }}
                  >
                    <Castle className="w-8 h-8" style={{ color: previewSkin.swatchAccent }} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-base font-black text-[#ffe49c]">
                      {previewSkin.name}{' '}
                      <span className="text-xs font-semibold text-amber-200/80">({previewSkin.nepali})</span>
                    </div>
                    <p className="text-[11px] text-[#e5cfa8] leading-snug mt-0.5">{previewSkin.description}</p>
                    <div className="text-[10.5px] font-mono-num text-[#7dd3fc] mt-1">
                      Enchant Lv.{previewEnchant}/{MAX_CASTLE_ENCHANT_LEVEL} · Potency {previewPotency.toFixed(2)}× (+{Math.round((previewPotency - 1) * 100)}%)
                    </div>
                  </div>
                </div>

                {/* Live Buffs & Next Enchant Delta */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="rounded-lg bg-[#140d08] border border-[#d6a244]/30 p-3">
                    <div className="text-[10px] font-bold uppercase text-[#c8b08a] mb-1">
                      Current Buffs (+{previewEnchant})
                    </div>
                    {formatCastleBuffSummary(previewBuffs).map((line) => (
                      <div key={line} className="text-xs font-bold text-[#4ade80]">
                        {line}
                      </div>
                    ))}
                  </div>
                  <div className="rounded-lg bg-[#140d08] border border-[#d6a244]/30 p-3">
                    <div className="text-[10px] font-bold uppercase text-[#c8b08a] mb-1">
                      {previewNextBuffs ? `Next Enchant (+${previewEnchant + 1})` : 'Max Enchant Reached'}
                    </div>
                    {previewNextBuffs ? (
                      formatCastleBuffSummary(previewNextBuffs).map((line) => (
                        <div key={line} className="text-xs font-bold text-[#fde047]">
                          {line}
                        </div>
                      ))
                    ) : (
                      <div className="text-xs font-bold text-[#facc15]">Radiant Maximum Aura!</div>
                    )}
                  </div>
                </div>

                {/* Enchant Progress Bar */}
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[10.5px] font-mono-num text-[#e5cfa8]">
                    <span>3D Aura Intensity &amp; Enchant Level</span>
                    <span>{previewEnchant}/{MAX_CASTLE_ENCHANT_LEVEL}</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-[#0d0805] border border-[#d6a244]/40 overflow-hidden">
                    <div
                      className="h-full transition-all duration-200"
                      style={{
                        width: `${(previewEnchant / MAX_CASTLE_ENCHANT_LEVEL) * 100}%`,
                        background: `linear-gradient(90deg, ${previewSkin.swatchPrimary}, ${previewSkin.swatchAccent})`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#d6a244]/30">
                {!previewUnlocked ? (
                  <>
                    <div className="text-[11px] font-mono-num text-[#e5cfa8]">
                      Unlock: Castle Lv.{previewSkin.unlockCastleLv} or {formatCost(previewSkin.unlockCost)}
                    </div>
                    <button
                      type="button"
                      disabled={!canAffordUnlock && snap.citadelLevel < previewSkin.unlockCastleLv}
                      onClick={() => onUnlockSkin(previewSkin)}
                      className="ornate-btn-gold px-4 py-2 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-45"
                    >
                      {snap.citadelLevel >= previewSkin.unlockCastleLv
                        ? 'Unlock Free (Level Met)'
                        : `Unlock (${formatCost(previewSkin.unlockCost)})`}
                    </button>
                  </>
                ) : (
                  <div className="w-full flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={previewEquipped}
                      onClick={() => onEquipSkin(previewSkin.id)}
                      className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                        previewEquipped
                          ? 'bg-[#14532d] border border-[#4ade80]/70 text-[#bbf7d0] cursor-default'
                          : 'ornate-btn text-[#ffe49c]'
                      }`}
                    >
                      {previewEquipped ? 'Equipped on 3D Castle' : 'Equip Skin'}
                    </button>

                    <button
                      type="button"
                      disabled={previewEnchant >= MAX_CASTLE_ENCHANT_LEVEL || !canAffordEnchant}
                      onClick={() => onEnchantSkin(previewSkin.id)}
                      className="ornate-btn-gold px-4 py-2 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-45"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {previewEnchant >= MAX_CASTLE_ENCHANT_LEVEL
                        ? 'MAX (+10)'
                        : `Enchant +${previewEnchant + 1} (${formatCost(enchantCost)})`}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* DETAIL INFO TAB */
          <div className="flex-1 min-h-0 overflow-y-auto ornate-scroll p-4 flex flex-col gap-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="rounded-xl bg-[#1f160e] border border-[#d6a244]/35 p-3">
                <div className="text-[10px] uppercase text-[#c8b08a]">Castle Level</div>
                <div className="font-mono-num text-lg font-black text-[#fde047]">Lv.{snap.citadelLevel}</div>
              </div>
              <div className="rounded-xl bg-[#1f160e] border border-[#d6a244]/35 p-3">
                <div className="text-[10px] uppercase text-[#c8b08a]">Castle HP</div>
                <div className="font-mono-num text-lg font-black text-[#4ade80]">
                  {(1200 * snap.citadelLevel).toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl bg-[#1f160e] border border-[#d6a244]/35 p-3">
                <div className="text-[10px] uppercase text-[#c8b08a]">Garrison</div>
                <div className="font-mono-num text-lg font-black text-[#7dd3fc]">
                  {totalGarrison}/{snap.garrisonCapacity}
                </div>
              </div>
              <div className="rounded-xl bg-[#1f160e] border border-[#d6a244]/35 p-3">
                <div className="text-[10px] uppercase text-[#c8b08a]">March Limit</div>
                <div className="font-mono-num text-lg font-black text-[#fca5a5]">{snap.marchLimit}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Active Skin & Shrine Buffs */}
              <div className="rounded-xl bg-[#1f160e] border border-[#d6a244]/35 p-3.5 flex flex-col gap-2">
                <div className="text-xs font-bold text-[#ffe49c] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#fde047]" /> Active Castle Skin Buffs
                </div>
                <div className="text-[11px] text-[#e5cfa8]">
                  Equipped: <strong>{activeSkin.name}</strong> ({activeSkin.nepali}) · Enchant +{activeEnchant}
                </div>
                <div className="flex flex-col gap-1 pt-1">
                  {activeBuffLines.map((line) => (
                    <div key={line} className="text-xs font-bold text-[#4ade80]">
                      {line}
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setTab('skins')}
                  className="self-start mt-1 text-[11px] font-bold text-[#7dd3fc] hover:underline cursor-pointer"
                >
                  Change Skin or Enchant →
                </button>
              </div>

              {/* Realm Power & Shrine Defense */}
              <div className="rounded-xl bg-[#1f160e] border border-[#d6a244]/35 p-3.5 flex flex-col gap-2">
                <div className="text-xs font-bold text-[#ffe49c] flex items-center gap-1.5">
                  <Swords className="w-4 h-4 text-[#fb923c]" /> Kingdom Power &amp; Garrison
                </div>
                <div className="text-xs text-[#e5cfa8] space-y-1 font-mono-num">
                  <div>Total Kingdom Power: <strong className="text-[#fde047]">{snap.kingdomPower.toLocaleString()}</strong></div>
                  <div>Magar Infantry: <strong>{snap.garrison.magar}</strong></div>
                  <div>Limbu Archers: <strong>{snap.garrison.limbu}</strong></div>
                  <div>Thakuri Cavalry: <strong>{snap.garrison.thakuri}</strong></div>
                  <div>Shrine Bonus: <strong className="text-[#4ade80]">+{snap.shrineBuffs.atkBonusPct}% ATK · +{snap.shrineBuffs.rateBonusPct}% Gather</strong></div>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[#1f160e] border border-[#d6a244]/35 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#ffe49c]">
                  Next Level: Lv.{snap.citadelLevel + 1}
                </div>
                <div className="text-[11px] text-[#c8b08a] font-mono-num">
                  March {snap.marchLimit + 50} · Cap {snap.garrisonCapacity + 150} · Unlocks 3 plots · {upgradeSec}s
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onEnterKingdom();
                    onClose();
                  }}
                  className="ornate-btn px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer"
                >
                  {snap.viewMode === 'kingdom' ? 'View World Map' : 'Enter Kingdom'}
                </button>
                <button
                  type="button"
                  disabled={upgradingCastle || snap.res.gold < upgradeGoldCost}
                  onClick={onUpgradeCastle}
                  className="ornate-btn-gold px-4 py-2 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-45"
                >
                  {upgradingCastle ? 'Upgrading...' : `Upgrade Castle (${upgradeGoldCost} G)`}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
