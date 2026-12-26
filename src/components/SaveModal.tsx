import { useState } from 'react';
import { LogOut, Music, ShieldCheck, Sliders, Volume2, VolumeX, X } from 'lucide-react';
import { sfx } from '../game/audio';
import { RealmEngine } from '../game/engine';
import { GameSnapshot, GraphicsQuality, STORAGE_KEY } from '../game/types';

interface SaveModalProps {
  snap: GameSnapshot;
  engine: RealmEngine;
  userDisplayName?: string | null;
  userEmail?: string | null;
  onSignOff?: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function SaveModal({
  snap,
  engine,
  userDisplayName,
  userEmail,
  onSignOff,
  onClose,
  onToast,
}: SaveModalProps) {
  const [ioText, setIoText] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const rawLen = snap.lastSaveBytes || (() => {
    try { return (window.localStorage.getItem(STORAGE_KEY) || '').length; } catch { return 0; }
  })();
  const sizeKB = (rawLen / 1024).toFixed(2);
  const savedTime = snap.lastSavedAt ? new Date(snap.lastSavedAt).toLocaleString() : 'Not saved yet';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="hud-surface rounded-xl w-full max-w-[440px] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ornate-panel-header px-5 py-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#ffe49c] font-display">
            Settings & Local Save
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-[#c8b08a] hover:text-[#ffe49c] p-1 cursor-pointer"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3.5">
        {userEmail && (
          <div className="ornate-card rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="text-[#86efac] font-semibold flex items-center gap-1 text-[10.5px]">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Cloud Account Connected</span>
              </div>
              <div className="text-[#ffe49c] font-bold truncate">{userDisplayName || 'Ruler'}</div>
              <div className="text-[#c8b08a] text-[10px] truncate">{userEmail}</div>
            </div>
            {onSignOff && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignOff();
                }}
                className="rounded-lg px-3 py-2 bg-[#7f1d1d] hover:bg-[#991b1b] border border-red-300/50 text-red-100 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Off</span>
              </button>
            )}
          </div>
        )}
        {/* Audio Volume & Graphics Quality Controls */}
        <div className="ornate-card rounded-lg p-3 flex flex-col gap-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#ffe49c] font-semibold flex items-center gap-1.5">
              {snap.audioMuted ? <VolumeX className="w-3.5 h-3.5 text-[#c8b08a]" /> : <Volume2 className="w-3.5 h-3.5 text-[#f7d272]" />}
              <span>Audio Volume</span>
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono-num text-[11px] text-[#f7ebd1] w-9 text-right">
                {snap.audioMuted ? 'Mute' : `${Math.round(snap.audioVolume * 100)}%`}
              </span>
              <button
                type="button"
                onClick={() => engine.setAudioMuted(!snap.audioMuted)}
                className="ornate-btn px-2 py-0.5 rounded text-[10px] cursor-pointer"
              >
                {snap.audioMuted ? 'Unmute' : 'Mute'}
              </button>
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(snap.audioVolume * 100)}
            onChange={(e) => {
              const v = Number(e.target.value) / 100;
              if (snap.audioMuted && v > 0) engine.setAudioMuted(false);
              engine.setAudioVolume(v);
            }}
            aria-label="Master audio volume"
            className="w-full h-1.5 rounded-lg appearance-none bg-[#120b07] cursor-pointer"
            style={{ accentColor: '#f7d272' }}
          />

          <div className="pt-1.5 border-t border-[#d6a244]/25 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#ffe49c] font-semibold flex items-center gap-1.5">
                <Music className={`w-3.5 h-3.5 ${snap.musicMuted ? 'text-[#c8b08a]' : 'text-[#f7d06b]'}`} />
                <span>Background Music</span>
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono-num text-[11px] text-[#f7ebd1] w-9 text-right">
                  {snap.musicMuted ? 'Off' : `${Math.round(snap.musicVolume * 100)}%`}
                </span>
                <button
                  type="button"
                  onClick={() => engine.setMusicMuted(!snap.musicMuted)}
                  className="ornate-btn px-2 py-0.5 rounded text-[10px] cursor-pointer"
                >
                  {snap.musicMuted ? 'Play' : 'Mute'}
                </button>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(snap.musicVolume * 100)}
              onChange={(e) => {
                const v = Number(e.target.value) / 100;
                if (snap.musicMuted && v > 0) engine.setMusicMuted(false);
                engine.setMusicVolume(v);
              }}
              aria-label="Background music volume"
              className="w-full h-1.5 rounded-lg appearance-none bg-[#120b07] cursor-pointer"
              style={{ accentColor: '#f7d06b' }}
            />
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  if (snap.audioMuted) engine.setAudioMuted(false);
                  if (snap.musicMuted) engine.setMusicMuted(false);
                  sfx.playThemeNow();
                }}
                className="py-1 rounded bg-[#2d2110] hover:bg-[#3f2e16] border border-[#f7d272]/50 text-[10px] font-semibold text-[#ffe49c] cursor-pointer"
              >
                Play Himalayan Theme
              </button>
              <button
                type="button"
                onClick={() => {
                  if (snap.audioMuted) engine.setAudioMuted(false);
                  if (snap.musicMuted) engine.setMusicMuted(false);
                  sfx.coronationFanfare();
                }}
                className="py-1 rounded bg-[#2c1a40] hover:bg-[#3b2356] border border-[#e9d5ff]/50 text-[10px] font-semibold text-[#f5d0fe] cursor-pointer"
              >
                Play Fanfare
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => { sfx.init(); sfx.swordHit(); }}
                className="py-1 rounded bg-[#3a1612] hover:bg-[#4e1d18] border border-red-400/40 text-[10px] font-medium text-red-200 cursor-pointer"
              >
                Test Attack
              </button>
              <button
                type="button"
                onClick={() => { sfx.init(); sfx.mine('gold'); }}
                className="py-1 rounded bg-[#2d2110] hover:bg-[#3f2e16] border border-amber-400/40 text-[10px] font-medium text-amber-200 cursor-pointer"
              >
                Test Mine
              </button>
              <button
                type="button"
                onClick={() => { sfx.init(); sfx.marchStep(true, true, 16); }}
                className="py-1 rounded bg-[#17283a] hover:bg-[#1f364e] border border-sky-400/40 text-[10px] font-medium text-sky-200 cursor-pointer"
              >
                Test March
              </button>
            </div>
          </div>

          <div className="pt-1.5 border-t border-[#d6a244]/25 flex flex-col gap-1.5">
            <span className="text-[#ffe49c] font-semibold flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-[#f7d06b]" />
              <span>Graphics Quality</span>
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => engine.setGraphicsQuality(q)}
                  className={`py-1.5 rounded text-[11px] font-semibold capitalize cursor-pointer ${
                    snap.graphicsQuality === q
                      ? 'ornate-btn-active'
                      : 'ornate-btn text-[#c8b08a]'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="ornate-card grid grid-cols-2 gap-2.5 rounded-lg p-3 text-xs">
          <div>
            <div className="text-[#c8b08a] text-[10px]">Storage Key</div>
            <div className="font-mono-num text-[#fde68a] font-medium truncate">{STORAGE_KEY}</div>
          </div>
          <div>
            <div className="text-slate-400 text-[10px]">Save Size</div>
            <div className="font-mono-num text-[#fde68a] font-medium">{sizeKB} KB</div>
          </div>
          <div>
            <div className="text-slate-400 text-[10px]">Buildings & Citadels</div>
            <div className="font-mono-num text-slate-100 font-medium">
              {snap.buildingsCount} ({snap.castlesCount} citadel{snap.castlesCount === 1 ? '' : 's'})
            </div>
          </div>
          <div>
            <div className="text-slate-400 text-[10px]">Troops (Cap · Out)</div>
            <div className="font-mono-num text-slate-100 font-medium">
              {snap.troopCount}/{snap.garrisonCapacity} ({snap.deployedCount + snap.queuedCount} out)
            </div>
          </div>
          <div>
            <div className="text-slate-400 text-[10px]">Roads Painted</div>
            <div className="font-mono-num text-slate-100 font-medium">{snap.roadsCount} tiles</div>
          </div>
          <div>
            <div className="text-slate-400 text-[10px]">Monsters Slain</div>
            <div className="font-mono-num text-slate-100 font-medium">{snap.kills}</div>
          </div>
        </div>

        <p className="text-[11px] text-slate-300 leading-relaxed">
          Last saved: <span className="text-[#ffe49c] font-mono-num">{savedTime}</span>. Progress auto-saves on every build, upgrade, road tile, defeat, and every 8 seconds.
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => engine.saveGameNow(true)}
            className="flex-1 min-w-[100px] py-2 px-3 rounded-lg text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-400/50 cursor-pointer"
          >
            Save Now
          </button>
          <button
            type="button"
            onClick={() => {
              setIoText(engine.exportSaveJSON());
              onToast('Save JSON exported below.');
            }}
            className="flex-1 min-w-[100px] py-2 px-3 rounded-lg text-xs font-semibold bg-sky-700 hover:bg-sky-600 text-white border border-sky-400/50 cursor-pointer"
          >
            Export JSON
          </button>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="flex-1 min-w-[100px] py-2 px-3 rounded-lg text-xs font-semibold bg-red-800 hover:bg-red-700 text-white border border-red-400/50 cursor-pointer"
            >
              Reset World
            </button>
          ) : (
            <button
              type="button"
              onClick={() => engine.resetWorld()}
              className="flex-1 min-w-[100px] py-2 px-3 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 text-white border border-red-200 cursor-pointer"
            >
              Confirm Reset
            </button>
          )}
        </div>

        <textarea
          value={ioText}
          onChange={(e) => setIoText(e.target.value)}
          placeholder="Click Export JSON to copy your save, or paste saved JSON here to import."
          className="ornate-input w-full h-20 text-[#8fd16f] font-mono-num text-[10px] rounded-lg p-2 resize-none select-text"
        />

        {ioText.trim().length > 0 && (
          <button
            type="button"
            onClick={() => {
              const res = engine.importSaveJSON(ioText);
              if (!res.ok) onToast(`Import failed: ${res.error}`);
            }}
            className="w-full py-2 rounded-lg text-xs font-semibold bg-sky-700 hover:bg-sky-600 text-white border border-sky-400/50 cursor-pointer"
          >
            Import and Reload Save
          </button>
        )}
        </div>
      </div>
    </div>
  );
}
