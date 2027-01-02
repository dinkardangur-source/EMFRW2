import { useEffect, useRef, useState } from 'react';
import { Globe } from 'lucide-react';
import { RealmEngine } from '../game/engine';
import { sfx } from '../game/audio';
import { MapBookmark } from '../game/bookmarks';
import { GameSnapshot, WORLD_SIZE } from '../game/types';

interface MinimapPanelProps {
  snap: GameSnapshot;
  engine: RealmEngine;
  bookmarks?: MapBookmark[];
  onOpenWorldAtlas?: () => void;
}

const MINI_PX = 98; // Exact half of the previous 196×196 minimap

export function MinimapPanel({
  snap,
  engine,
  bookmarks = [],
  onOpenWorldAtlas,
}: MinimapPanelProps) {
  const baseRef = useRef<HTMLCanvasElement | null>(null);
  const ovrRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (collapsed || !baseRef.current) return;
    const ctx = baseRef.current.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(engine.worldCanvas, 0, 0, MINI_PX, MINI_PX);
  }, [engine, snap.roadsCount, collapsed]);

  useEffect(() => {
    if (collapsed || !ovrRef.current) return;
    const ctx = ovrRef.current.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, MINI_PX, MINI_PX);
    const s = MINI_PX / WORLD_SIZE;

    // Player & enemy buildings
    for (const b of snap.minimapBuildings) {
      ctx.fillStyle = b.isEnemy ? '#ff4757' : b.isCastle ? '#5eead4' : '#60a5fa';
      const sz = b.isCastle ? 3.8 : 2;
      ctx.fillRect(b.x * s - sz / 2, b.z * s - sz / 2, sz, sz);
    }

    // Shrine chain connection lines (C → B → A → Congress)
    const lmById = new Map(snap.minimapLandmarks.map((l) => [l.id, l]));
    const links = engine.getWorldLandmarkLinks();
    ctx.save();
    for (const lk of links) {
      const from = lmById.get(lk.fromId);
      const to = lmById.get(lk.toId);
      if (!from || !to) continue;
      const fromOwned = from.owner === 'player';
      const toOwned = to.owner === 'player';
      ctx.beginPath();
      ctx.setLineDash(fromOwned ? [] : [2, 2]);
      ctx.strokeStyle =
        fromOwned && toOwned
          ? 'rgba(34,197,94,0.9)'
          : fromOwned
            ? to.colorHex
            : 'rgba(148,163,184,0.34)';
      ctx.lineWidth = fromOwned ? 1.15 : 0.6;
      ctx.moveTo(from.x * s, from.z * s);
      ctx.lineTo(to.x * s, to.z * s);
      ctx.stroke();
    }
    ctx.restore();

    // All 14 C Blue, 6 B Purple, 4 A Red Shrines & central Gold Congress diamond
    for (const lm of snap.minimapLandmarks) {
      const mx = lm.x * s;
      const my = lm.z * s;
      const owned = lm.owner === 'player';
      if (lm.tier === 'congress') {
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = lm.colorHex;
        ctx.fillRect(-3.8, -3.8, 7.6, 7.6);
        ctx.strokeStyle = owned ? '#22c55e' : '#0a0f18';
        ctx.lineWidth = owned ? 1.5 : 1.1;
        ctx.strokeRect(-3.8, -3.8, 7.6, 7.6);
        ctx.restore();
      } else {
        const sz = lm.tier === 'A' ? 4.4 : lm.tier === 'B' ? 3.8 : 3.2;
        ctx.fillStyle = lm.colorHex;
        ctx.fillRect(mx - sz / 2, my - sz / 2, sz, sz);
        ctx.strokeStyle = owned ? '#22c55e' : 'rgba(10,15,24,0.7)';
        ctx.lineWidth = owned ? 1.1 : 0.6;
        ctx.strokeRect(mx - sz / 2, my - sz / 2, sz, sz);
      }
      if ((lm.shieldUntil || 0) > Date.now()) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(mx, my, lm.tier === 'congress' ? 7.2 : 4.6, 0, Math.PI * 2);
        ctx.strokeStyle = owned ? 'rgba(74,222,128,0.9)' : 'rgba(250,204,21,0.75)';
        ctx.lineWidth = 0.8;
        ctx.setLineDash([1.6, 1.2]);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Saved Bookmarks
    for (const bm of bookmarks) {
      ctx.fillStyle = bm.colorHex;
      ctx.beginPath();
      ctx.arc(bm.tx * s, bm.ty * s, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Deployed Troops
    for (const t of snap.minimapTroops) {
      ctx.fillStyle = t.selected ? '#5eead4' : '#ffffff';
      ctx.fillRect(t.x * s - 0.8, t.z * s - 0.8, 1.6, 1.6);
    }

    // Camera viewport frame
    const box = Math.max(5, snap.camDist * 1.45 * s);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(snap.camX * s - box / 2, snap.camY * s - box / 2, box, box);
  }, [engine, snap, bookmarks, collapsed]);

  useEffect(() => {
    const up = () => { draggingRef.current = false; };
    window.addEventListener('mouseup', up);
    return () => window.removeEventListener('mouseup', up);
  }, []);

  const jumpFromPointer = (clientX: number, clientY: number) => {
    if (!baseRef.current) return;
    const rect = baseRef.current.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const tx = Math.floor(nx * WORLD_SIZE);
    const ty = Math.floor(ny * WORLD_SIZE);
    engine.teleportTo(tx + 0.5, ty + 0.5);
  };

  return (
    <aside
      className="fixed z-20 hidden sm:flex flex-col gap-0.5 hud-surface rounded-lg p-1 w-[106px]"
      style={{
        top: 'calc(max(6px, env(safe-area-inset-top)) + 42px)',
        right: 'max(8px, env(safe-area-inset-right))',
      }}
    >
      <div className="flex items-center justify-between text-[9.5px] font-semibold px-0.5">
        <span className="text-[#ffe49c] font-display tracking-wide">Map</span>
        <div className="flex items-center gap-1">
          {onOpenWorldAtlas && (
            <button
              type="button"
              onClick={() => { sfx.init(); onOpenWorldAtlas(); }}
              className="text-[#f7d272] hover:text-white cursor-pointer"
              title="Open World Atlas (Shrines & Congress)"
              aria-label="Open World Atlas"
            >
              <Globe className="w-2.5 h-2.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="text-[#c8b08a] hover:text-[#ffe49c] cursor-pointer text-[9px]"
          >
            {collapsed ? 'Show' : 'Hide'}
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
          <div
            className="relative w-[90px] h-[90px] mx-auto rounded border border-[#d6a244]/75 overflow-hidden cursor-crosshair bg-[#0d1822]"
            onMouseDown={(e) => { draggingRef.current = true; jumpFromPointer(e.clientX, e.clientY); }}
            onMouseMove={(e) => { if (draggingRef.current) jumpFromPointer(e.clientX, e.clientY); }}
          >
            <canvas ref={baseRef} width={MINI_PX} height={MINI_PX} className="block w-[90px] h-[90px]" />
            <canvas ref={ovrRef} width={MINI_PX} height={MINI_PX} className="absolute inset-0 w-[90px] h-[90px] pointer-events-none" />
          </div>

          <div className="flex items-center justify-between text-[8.5px] text-[#f7ebd1] font-mono-num px-0.5">
            <span>{snap.camX},{snap.camY}</span>
            <span
              className={
                snap.shrineBuffs.totalHeld >= snap.shrineBuffs.maxAllowed
                  ? 'text-rose-300 font-bold'
                  : 'text-[#f7d272]'
              }
              title="Shrines & Congress held / max allowed"
            >
              {snap.shrineBuffs.totalHeld}/{snap.shrineBuffs.maxAllowed}
            </span>
          </div>
        </>
      )}
    </aside>
  );
}
