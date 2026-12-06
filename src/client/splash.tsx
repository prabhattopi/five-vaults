import './index.css';

import { context, requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GameStateResponse, VaultDefinition } from '../shared/types/game';
import { getDailyVaults, getTodayDateKey } from '../shared/engine/vaultEngine';

function VaultDialIcon() {
  return (
    <svg
      viewBox="0 0 64 64"
      className="w-11 h-11 shrink-0 drop-shadow-[0_0_12px_rgba(245,158,11,0.35)]"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="29" fill="#111622" stroke="#F59E0B" strokeWidth="2.5" />
      <circle
        cx="32"
        cy="32"
        r="21"
        stroke="#334155"
        strokeWidth="2"
        strokeDasharray="4 4"
      />
      <circle cx="32" cy="32" r="10" fill="#1E293B" stroke="#FBBF24" strokeWidth="2" />
      <line x1="32" y1="6" x2="32" y2="14" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="32" y1="50" x2="32" y2="58" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="6" y1="32" x2="14" y2="32" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="50" y1="32" x2="58" y2="32" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export const Splash = () => {
  const fallbackDate = getTodayDateKey();
  const [vaults, setVaults] = useState<VaultDefinition[]>(() => getDailyVaults(fallbackDate));
  const [state, setState] = useState<GameStateResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/state')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: GameStateResponse | null) => {
        if (!active || !data) return;
        setState(data);
        setVaults(data.vaults);
      })
      .catch(() => {
        // Fallback deterministic vaults remain active if offline/loading
      });

    return () => {
      active = false;
    };
  }, []);

  const dateKey = state?.dateKey ?? fallbackDate;
  const totalPlayers = state?.communityStats.totalPlayers ?? 0;
  const totalPool = state?.communityStats.totalCoinsPool ?? 0;
  const hasSubmitted = state?.hasSubmitted ?? false;
  const payout = state?.evaluation?.totalPayout ?? 0;
  const streak = state?.streak ?? 0;

  return (
    <div className="vault-grid-bg flex flex-col justify-between h-full min-h-[310px] max-h-screen px-4 py-3.5 overflow-hidden">
      {/* Top Status Strip */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wider uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
            Daily Blind Auction
          </span>
          <span className="text-xs font-mono text-slate-400 tabular-nums">{dateKey}</span>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-300 tabular-nums">
          {streak > 0 && (
            <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
              🔥 {streak}d
            </span>
          )}
          <span className="px-2 py-0.5 rounded-md bg-slate-800/90 border border-slate-700/80 text-slate-300">
            {totalPlayers > 0
              ? `${totalPlayers} Players • ${totalPool.toLocaleString()} Pool`
              : `u/${context.username ?? 'Player'}`}
          </span>
        </div>
      </header>

      {/* Center Hero Title & 5-Vault Teaser Strip */}
      <main className="flex flex-col items-center text-center my-auto py-2 gap-2.5">
        <div className="flex items-center gap-3">
          <VaultDialIcon />
          <div className="text-left">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white leading-none">
              5 VAULTS: <span className="text-amber-400">BLIND AUCTION</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Split <span className="font-bold text-amber-300">1,000 Coins</span> across 5 game-theory vaults. Outsmart the subreddit crowd.
            </p>
          </div>
        </div>

        {/* 5 Vaults Lineup Preview Pills */}
        <div className="grid grid-cols-5 gap-1.5 w-full max-w-xl mt-1">
          {vaults.map((v) => (
            <div
              key={v.id}
              className="flex flex-col items-center justify-between px-1.5 py-2 rounded-lg bg-slate-900/90 border border-slate-700/80 shadow-inner"
            >
              <span className="text-[10px] font-bold tracking-widest text-amber-400">
                VAULT {v.id}
              </span>
              <span className="text-[10px] sm:text-[11px] font-semibold text-slate-200 leading-tight line-clamp-1 my-0.5">
                {v.codeName.replace('THE ', '')}
              </span>
              <span className="text-xs font-extrabold text-emerald-400 tabular-nums">
                {v.baseMultiplier}x
              </span>
            </div>
          ))}
        </div>
      </main>

      {/* Primary Action CTA */}
      <footer className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
          className="w-full max-w-md py-2.5 px-5 rounded-xl font-extrabold text-sm tracking-wide uppercase cursor-pointer transition-all active:scale-[0.98] bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500 text-slate-950 shadow-[0_0_20px_rgba(245,158,11,0.35)] hover:brightness-110"
        >
          {hasSubmitted
            ? `Vaults Locked • View Payout (${payout.toLocaleString()} Coins) →`
            : 'Enter Vault Arena • Allocate 1,000 Coins →'}
        </button>
      </footer>
    </div>
  );
};

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <Splash />
    </StrictMode>
  );
}