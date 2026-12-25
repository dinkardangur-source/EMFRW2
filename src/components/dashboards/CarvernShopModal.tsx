import { useEffect, useState } from 'react';
import { CalendarDays, Gift, RefreshCw, ShoppingBag, Store, Tag, Ticket } from 'lucide-react';
import {
  DashboardState,
  LIMITED_TIME_OFFER,
  SHOP_CATEGORIES,
  SHOP_DEALS,
  ShopCategory,
  ShopDealDef,
  computeResearchBonuses,
  formatDuration,
} from '../../game/dashboardSystems';
import { GameSnapshot } from '../../game/types';
import { ItemGlyph } from '../DashboardArt';
import { FantasyIcon } from '../FantasyIcon';
import { OrnateModalShell } from '../OrnateModalShell';

interface CarvernShopModalProps {
  snap: GameSnapshot;
  dash: DashboardState;
  onBuyDeal: (deal: ShopDealDef) => void;
  onBuyLimitedOffer: () => void;
  onRefreshShop: (instant: boolean) => void;
  onRedeemCode: (code: string) => { ok: boolean; message: string };
  onClose: () => void;
}

export function CarvernShopModal({
  snap,
  dash,
  onBuyDeal,
  onBuyLimitedOffer,
  onRefreshShop,
  onRedeemCode,
  onClose,
}: CarvernShopModalProps) {
  const [category, setCategory] = useState<ShopCategory>('all');
  const [dailyOnly, setDailyOnly] = useState(false);
  const [showRedeem, setShowRedeem] = useState(false);
  const [promoInput, setPromoInput] = useState('');
  const [promoFeedback, setPromoFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const savingsPct = Math.min(35, computeResearchBonuses(dash.techLevels).shopSavingsPct);

  const visibleDeals = SHOP_DEALS.filter((d) => {
    if (dailyOnly && !d.isDaily) return false;
    if (category !== 'all' && d.category !== category) return false;
    return true;
  });

  const refreshRemMs = Math.max(0, dash.shopRefreshAt - now);
  const ltoEndMs = Math.max(0, (dash.shopRefreshAt + 1000 * 60 * 60 * 12) - now);

  const handleRedeemSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onRedeemCode(promoInput);
    setPromoFeedback({ ok: res.ok, msg: res.message });
    if (res.ok) setPromoInput('');
  };

  return (
    <OrnateModalShell title="Carvern Shop" maxWidthClass="max-w-[1080px]" onClose={onClose}>
      <div className="flex flex-col gap-3">
        {/* Merchant Welcome Banner */}
        <div className="relative overflow-hidden rounded-xl border border-[#d6a244]/70 bg-gradient-to-r from-[#3a2010] via-[#1f446b] to-[#3a2010] px-4 py-2.5 flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-gradient-to-b from-[#992c24] to-[#5e1510] border-2 border-[#f7d272] flex items-center justify-center shrink-0">
            <Store className="w-6 h-6 text-[#ffe49c]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="inline-block rounded-lg bg-[#f3e3c3] text-[#2b1a0c] px-3 py-1 text-xs font-semibold border border-[#c8963e] shadow-sm">
              Welcome to the Carvern Shop! Get the best items here.
            </div>
            {savingsPct > 0 && (
              <span className="ml-2 text-[11px] font-mono-num text-[#86efac]">
                Merchant Charter -{savingsPct}%
              </span>
            )}
          </div>
          <div className="hidden sm:flex items-center gap-1.5 font-mono-num text-xs text-[#9ee8ff] bg-[#140e09]/85 border border-[#d6a244]/50 rounded-lg px-2.5 py-1 shrink-0">
            <FantasyIcon name="crystal" size={18} />
            <span>{Math.floor(snap.res.crystal)}</span>
          </div>
        </div>

        {/* Main 3-Column Market Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[175px_1fr_235px] gap-3">
          {/* LEFT: Category Navigation */}
          <div className="flex lg:flex-col gap-1.5 overflow-x-auto dock-scroll pb-1 lg:pb-0">
            {SHOP_CATEGORIES.map((cat) => {
              const active = !dailyOnly && category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setDailyOnly(false);
                    setCategory(cat.id);
                  }}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 text-left flex items-center gap-2 cursor-pointer transition-colors ${
                    active
                      ? 'bg-gradient-to-b from-[#2563eb] to-[#1e40af] border border-[#93c5fd] text-white'
                      : 'ornate-btn text-[#e5cfa8]'
                  }`}
                >
                  <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          {/* CENTER: Purchasable Deal Grid */}
          <div className="ornate-card rounded-xl p-2.5">
            {dailyOnly && (
              <div className="mb-2 px-2.5 py-1 rounded bg-[#2a1d0d] border border-[#f7d272]/45 text-[11px] font-semibold text-[#ffe49c] flex items-center justify-between">
                <span>Daily Shop — Discounted Rotation</span>
                <button
                  type="button"
                  onClick={() => setDailyOnly(false)}
                  className="text-[10px] underline cursor-pointer"
                >
                  Show All
                </button>
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {visibleDeals.map((deal) => {
                const bought = dash.shopPurchases[deal.id] || 0;
                const soldOut = bought >= deal.stockLimit;
                const finalCost = Math.max(1, Math.round(deal.costCrystal * (1 - savingsPct / 100)));
                const affordable = snap.res.crystal >= finalCost;
                return (
                  <div
                    key={deal.id}
                    className={`relative rounded-xl p-2 flex flex-col items-center gap-1.5 text-center border transition-colors ${
                      soldOut
                        ? 'bg-[#140e09]/70 border-slate-700/60 opacity-55'
                        : 'bg-gradient-to-b from-[#261a11] to-[#150e09] border-[#d6a244]/40 hover:border-[#f7d272]'
                    }`}
                  >
                    {deal.discountPct && (
                      <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-[#992c24] text-[9px] font-bold text-[#ffe49c]">
                        -{deal.discountPct}%
                      </span>
                    )}
                    <div className="text-[10.5px] font-semibold text-[#f7ebd1] leading-tight min-h-[26px] flex items-center">
                      {deal.title}
                    </div>
                    <div className="w-11 h-11 rounded-lg bg-[#120b07] border border-[#d6a244]/35 flex items-center justify-center relative">
                      <ItemGlyph iconKey={deal.iconKey} size={28} />
                      <span className="absolute -bottom-1 -right-1 px-1 rounded bg-[#18100a] border border-[#d6a244]/60 text-[9px] font-mono-num text-[#ffe49c]">
                        ×{deal.qty}
                      </span>
                    </div>
                    <div className="text-[9.5px] font-mono-num text-[#c8b08a]">
                      Left: {Math.max(0, deal.stockLimit - bought)}/{deal.stockLimit}
                    </div>
                    <button
                      type="button"
                      disabled={soldOut || !affordable}
                      onClick={() => onBuyDeal(deal)}
                      className="ornate-btn-gold w-full py-1 rounded-md text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <FantasyIcon name="crystal" size={13} />
                      <span className="font-mono-num">{soldOut ? 'Sold' : `${finalCost} Buy`}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Limited Time Offer */}
          <div className="relative overflow-hidden rounded-xl border-2 border-[#f7d272] bg-gradient-to-b from-[#3b1557] via-[#21103d] to-[#130a24] p-3 flex flex-col items-center justify-between text-center gap-2.5">
            <div className="w-full py-1 rounded-lg bg-gradient-to-r from-[#8f1f18] via-[#b82a20] to-[#8f1f18] border border-[#f7d272] text-[11px] font-display font-bold text-[#ffe49c]">
              Limited Time Offer
            </div>

            <div className="relative my-1">
              <div className="w-24 h-24 rounded-2xl bg-gradient-to-b from-[#5b21b6]/60 to-[#1e1b4b] border-2 border-[#f7d272] shadow-[0_0_28px_rgba(168,85,247,0.55)] flex items-center justify-center">
                <Gift className="w-12 h-12 text-[#fde047]" />
              </div>
              <span className="absolute -top-2 -right-3 px-2 py-0.5 rounded-full bg-[#dc2626] border border-[#ffe49c] text-[10px] font-bold text-white shadow">
                {LIMITED_TIME_OFFER.discountPct}% OFF
              </span>
            </div>

            <div>
              <div className="font-display text-sm font-bold text-[#ffe49c]">
                {LIMITED_TIME_OFFER.title}
              </div>
              <p className="text-[10.5px] text-[#e9d5ff] mt-0.5">
                {LIMITED_TIME_OFFER.subtitle}
              </p>
            </div>

            <div className="flex items-center gap-2 font-mono-num">
              <span className="text-xs text-slate-400 line-through">
                {LIMITED_TIME_OFFER.originalCrystal}
              </span>
              <span className="text-lg font-bold text-[#fde047] flex items-center gap-1">
                <FantasyIcon name="crystal" size={18} />
                {LIMITED_TIME_OFFER.saleCrystal}
              </span>
            </div>

            <button
              type="button"
              disabled={dash.ltoPurchased || snap.res.crystal < LIMITED_TIME_OFFER.saleCrystal}
              onClick={onBuyLimitedOffer}
              className="ornate-btn-gold w-full py-2 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {dash.ltoPurchased ? 'Claimed' : 'Buy Now'}
            </button>

            <div className="text-[10px] font-mono-num text-[#d8b4fe] flex items-center gap-1">
              <Tag className="w-3 h-3" />
              <span>{formatDuration(ltoEndMs)}</span>
            </div>
          </div>
        </div>

        {/* Inline Redeem Code Drawer */}
        {showRedeem && (
          <form
            onSubmit={handleRedeemSubmit}
            className="ornate-card rounded-xl p-2.5 flex flex-wrap items-center gap-2"
          >
            <Ticket className="w-4 h-4 text-[#f7d272] shrink-0" />
            <input
              type="text"
              value={promoInput}
              onChange={(e) => setPromoInput(e.target.value)}
              placeholder="Enter promo code (NEPAL2026, GURKHA100, TOWER50)"
              className="ornate-input flex-1 min-w-[200px] rounded-lg px-3 py-1.5 text-xs uppercase select-text"
            />
            <button
              type="submit"
              className="ornate-btn-gold px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
            >
              Claim Code
            </button>
            {promoFeedback && (
              <span className={`text-[11px] font-medium w-full ${promoFeedback.ok ? 'text-[#86efac]' : 'text-red-300'}`}>
                {promoFeedback.msg}
              </span>
            )}
          </form>
        )}

        {/* BOTTOM BAR: Refresh + Timer + Redeem Code + Daily Shop */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onRefreshShop(refreshRemMs > 0)}
              className="px-3.5 py-2 rounded-lg bg-gradient-to-b from-[#2563eb] to-[#1e40af] hover:brightness-110 border border-[#93c5fd]/60 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{refreshRemMs > 0 ? 'Refresh (5 C)' : 'Refresh Free'}</span>
            </button>
            <div className="px-2.5 py-1.5 rounded-lg bg-[#120b07] border border-[#d6a244]/40 font-mono-num text-xs text-[#ffe49c]">
              {formatDuration(refreshRemMs)}
            </div>
          </div>

          <span className="hidden md:inline text-xs font-display text-[#e5cfa8]">
            Good items. Good fortune!
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRedeem((v) => !v)}
              className="px-3.5 py-2 rounded-lg bg-gradient-to-b from-[#3b8a2f] to-[#235c1a] hover:brightness-110 border border-[#86efac]/60 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Gift className="w-3.5 h-3.5" />
              <span>Redeem Code</span>
            </button>
            <button
              type="button"
              onClick={() => setDailyOnly((v) => !v)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                dailyOnly
                  ? 'ornate-btn-gold'
                  : 'bg-gradient-to-b from-[#1e4e8c] to-[#12325c] border border-[#7dd3fc]/60 text-white hover:brightness-110'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Daily Shop</span>
            </button>
          </div>
        </div>
      </div>
    </OrnateModalShell>
  );
}
