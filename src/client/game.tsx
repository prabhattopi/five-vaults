import './index.css';

import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  BidAllocation,
  GameStateResponse,
  RiskLevel,
  VaultDefinition,
  VaultId,
} from '../shared/types/game';
import {
  BID_STEP,
  STARTING_COINS,
  VAULT_IDS,
  getDailyVaults,
  getTodayDateKey,
} from '../shared/engine/vaultEngine';
import { soundEngine } from './audio/soundEngine';

const EMPTY_BIDS: BidAllocation = { A: 0, B: 0, C: 0, D: 0, E: 0 };

function getRiskBadgeStyle(risk: RiskLevel): string {
  switch (risk) {
    case 'SAFE':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    case 'TACTICAL':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    case 'HIGH_VOLATILITY':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    case 'CHAOS':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
  }
}

function getHeatBadge(heat: 'COLD' | 'WARM' | 'CROWDED'): {
  label: string;
  classes: string;
} {
  switch (heat) {
    case 'COLD':
      return {
        label: '❄️ COLD',
        classes: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
      };
    case 'CROWDED':
      return {
        label: '🔥 CROWDED',
        classes: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
      };
    case 'WARM':
    default:
      return {
        label: '⚡ WARM',
        classes: 'bg-slate-700/60 text-slate-300 border-slate-600/60',
      };
  }
}

function formatTimeUntilNextUtcMidnight(): string {
  const now = new Date();
  const nextMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  const diffSec = Math.max(0, Math.floor((nextMidnight - now.getTime()) / 1000));
  const hrs = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const secs = String(diffSec % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

function buildSpoilerFreeShareText(state: GameStateResponse): string {
  const evalData = state.evaluation;
  if (!evalData) return '';

  const grid = evalData.vaultOutcomes
    .map((o) => {
      if (o.userBid <= 0) return '⬛';
      return o.triggeredWin ? '🟩' : '🟥';
    })
    .join(' ');

  const netSign = evalData.netProfit >= 0 ? '+' : '';
  const streakPart = state.streak > 0 ? ` • 🔥 ${state.streak}d streak` : '';

  return [
    `🔐 **5 Vaults: Blind Auction** (${state.dateKey}) — **u/${state.username}**`,
    `${evalData.personaBadge} **${evalData.personaTitle}** — **${evalData.totalPayout.toLocaleString()} Coins** (${netSign}${evalData.roiPercentage}% ROI)`,
    `Vault Grid: ${grid} • Beats **${state.percentile}%** of players${streakPart}`,
  ].join('\n\n');
}

function copyTextSafe(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => fallbackTextareaCopy(text));
  }
  return Promise.resolve(fallbackTextareaCopy(text));
}

function fallbackTextareaCopy(text: string): boolean {
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

function MiniVaultSvg({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={`w-8 h-8 shrink-0 transition-transform duration-200 ${
        active ? 'scale-105' : 'opacity-70'
      }`}
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="3"
        y="3"
        width="34"
        height="34"
        rx="8"
        fill={active ? '#1E293B' : '#0F172A'}
        stroke={active ? '#F59E0B' : '#334155'}
        strokeWidth="2"
      />
      <circle
        cx="20"
        cy="20"
        r="9"
        stroke={active ? '#FBBF24' : '#475569'}
        strokeWidth="2"
      />
      <circle cx="20" cy="20" r="3" fill={active ? '#F59E0B' : '#64748B'} />
    </svg>
  );
}

export const GameApp = () => {
  const fallbackDate = getTodayDateKey();
  const [gameState, setGameState] = useState<GameStateResponse | null>(null);
  const [vaults, setVaults] = useState<VaultDefinition[]>(() => getDailyVaults(fallbackDate));
  const [bids, setBids] = useState<BidAllocation>(EMPTY_BIDS);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [sharingComment, setSharingComment] = useState<boolean>(false);
  const [commentShared, setCommentShared] = useState<boolean>(false);
  const [copiedCard, setCopiedCard] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(false);
  const [countdown, setCountdown] = useState<string>(() => formatTimeUntilNextUtcMidnight());

  useEffect(() => {
    let active = true;

    async function fetchInitialState() {
      try {
        const res = await fetch('/api/state');
        if (!res.ok) {
          throw new Error('Could not sync vault data.');
        }
        const data = (await res.json()) as GameStateResponse;
        if (!active) return;
        setGameState(data);
        setVaults(data.vaults);
        if (data.userBid) {
          setBids(data.userBid);
        }
      } catch {
        if (!active) return;
        setErrorMsg('Offline preview mode — refresh if server is waking up.');
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void fetchInitialState();

    const timer = window.setInterval(() => {
      setCountdown(formatTimeUntilNextUtcMidnight());
    }, 1000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const handleRefreshLivePool = async () => {
    if (refreshing) return;
    try {
      setRefreshing(true);
      setErrorMsg(null);
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error('Sync failed');
      const data = (await res.json()) as GameStateResponse;
      setGameState(data);
      setVaults(data.vaults);
      soundEngine.playCoinTick(true);
    } catch {
      setErrorMsg('Could not refresh live pool right now.');
    } finally {
      setRefreshing(false);
    }
  };

  const allocatedTotal = VAULT_IDS.reduce((sum, id) => sum + (bids[id] ?? 0), 0);
  const remainingCoins = STARTING_COINS - allocatedTotal;

  const adjustBid = (vaultId: VaultId, delta: number) => {
    if (gameState?.hasSubmitted || submitting) return;
    setErrorMsg(null);

    setBids((prev) => {
      const current = prev[vaultId] ?? 0;
      const prevAllocated = VAULT_IDS.reduce((s, id) => s + (prev[id] ?? 0), 0);
      const prevRemaining = STARTING_COINS - prevAllocated;

      let nextVal: number;
      if (delta > 0) {
        const allowedAdd = Math.min(delta, prevRemaining);
        if (allowedAdd <= 0) return prev;
        nextVal = current + allowedAdd;
        soundEngine.playCoinTick(true);
      } else {
        if (current <= 0) return prev;
        nextVal = Math.max(0, current + delta);
        soundEngine.playCoinTick(false);
      }

      return { ...prev, [vaultId]: nextVal };
    });
  };

  const allocateMaxRemaining = (vaultId: VaultId) => {
    if (gameState?.hasSubmitted || submitting || remainingCoins <= 0) return;
    setErrorMsg(null);
    soundEngine.playCoinTick(true);
    setBids((prev) => ({
      ...prev,
      [vaultId]: (prev[vaultId] ?? 0) + remainingCoins,
    }));
  };

  const applyEvenSplit = () => {
    if (gameState?.hasSubmitted || submitting) return;
    setErrorMsg(null);
    soundEngine.playCoinTick(true);
    setBids({ A: 200, B: 200, C: 200, D: 200, E: 200 });
  };

  const resetAllBids = () => {
    if (gameState?.hasSubmitted || submitting) return;
    setErrorMsg(null);
    soundEngine.playCoinTick(false);
    setBids(EMPTY_BIDS);
  };

  const toggleSound = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    soundEngine.setMuted(nextMuted);
  };

  const handleLockVaults = async () => {
    if (remainingCoins !== 0 || submitting || gameState?.hasSubmitted) return;

    try {
      setSubmitting(true);
      setErrorMsg(null);
      soundEngine.playVaultLock();

      const res = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bids }),
      });

      const payload = (await res.json()) as GameStateResponse & { error?: string };
      if (!res.ok) {
        setErrorMsg(payload.error ?? 'Failed to lock vault bids.');
        return;
      }

      setGameState(payload);
      if (payload.evaluation) {
        soundEngine.playRevealOutcome(payload.evaluation.netProfit >= 0);
      }
    } catch {
      setErrorMsg('Network hiccup while locking vaults. Tap again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleShareToComments = async () => {
    if (!gameState || sharingComment || commentShared) return;
    const text = buildSpoilerFreeShareText(gameState);
    if (!text) return;

    try {
      setSharingComment(true);
      setErrorMsg(null);
      const res = await fetch('/api/share-comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commentText: text }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Could not post comment—try Copy Card instead.');
        return;
      }
      setCommentShared(true);
      soundEngine.playCoinTick(true);
    } catch {
      setErrorMsg('Comment share failed—use Copy Card instead.');
    } finally {
      setSharingComment(false);
    }
  };

  const handleCopyFlexCard = async () => {
    if (!gameState) return;
    const text = buildSpoilerFreeShareText(gameState);
    if (!text) return;

    const ok = await copyTextSafe(text);
    if (ok) {
      setCopiedCard(true);
      soundEngine.playCoinTick(true);
      window.setTimeout(() => setCopiedCard(false), 2500);
    } else {
      setErrorMsg('Clipboard blocked by browser—select and copy manually.');
    }
  };

  const dateKey = gameState?.dateKey ?? fallbackDate;
  const streak = gameState?.streak ?? 0;
  const totalPlayers = gameState?.communityStats.totalPlayers ?? 0;
  const totalPool = gameState?.communityStats.totalCoinsPool ?? 0;

  return (
    <div className="vault-grid-bg flex flex-col h-full min-h-screen max-w-3xl mx-auto px-3 sm:px-5 py-3 overflow-y-auto">
      {/* Top Sticky Control Header */}
      <header className="sticky top-0 z-20 rounded-xl bg-slate-950/95 backdrop-blur-md border border-slate-800 px-3.5 py-2.5 shadow-lg">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-black tracking-tight text-white">
                5 VAULTS <span className="text-amber-400">AUCTION</span>
              </h1>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">{dateKey}</span>
            </div>
            <p className="text-[11px] text-slate-400 tabular-nums">
              {totalPlayers > 0
                ? `${totalPlayers} players • ${totalPool.toLocaleString()} coins in pool`
                : 'Be among the first to set today’s meta'}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {streak > 0 && (
              <span className="px-2 py-1 rounded-lg text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 tabular-nums">
                🔥 {streak}d
              </span>
            )}
            <button
              type="button"
              onClick={toggleSound}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
              title={muted ? 'Unmute Sound' : 'Mute Sound'}
            >
              {muted ? '🔇' : '🔊'}
            </button>
          </div>
        </div>

        {/* Coin Bank Progress Bar (Shown during Bidding Phase) */}
        {!gameState?.hasSubmitted && (
          <div className="mt-2.5 pt-2 border-t border-slate-800/80">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-slate-300 font-medium">
                Bank Left:{' '}
                <strong
                  className={`text-sm font-black tabular-nums ${
                    remainingCoins === 0 ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {remainingCoins}
                </strong>{' '}
                / {STARTING_COINS}
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={applyEvenSplit}
                  className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 cursor-pointer"
                >
                  200×5 Split
                </button>
                <button
                  type="button"
                  onClick={resetAllBids}
                  disabled={allocatedTotal === 0}
                  className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 border border-slate-700 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-200 ${
                  remainingCoins === 0
                    ? 'bg-emerald-400'
                    : 'bg-gradient-to-r from-amber-500 to-yellow-400'
                }`}
                style={{ width: `${(allocatedTotal / STARTING_COINS) * 100}%` }}
              />
            </div>
          </div>
        )}
      </header>

      {/* Error Banner */}
      {errorMsg && (
        <div className="mt-2.5 px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-medium">
          {errorMsg}
        </div>
      )}

      {/* Loading Skeleton */}
      {loading ? (
        <div className="flex-1 flex flex-col items-center justify-center py-12 gap-3 text-slate-400">
          <div className="w-8 h-8 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-medium tracking-wide uppercase">Unlocking Today’s Vaults...</p>
        </div>
      ) : gameState?.hasSubmitted && gameState.evaluation ? (
        /* Post-Lock Reveal Dashboard + Live Community X-Ray + Comment Share */
        <section className="my-3 space-y-3 pb-4">
          {/* Hero Payout & Persona Card */}
          <div className="rounded-2xl bg-slate-900/95 border border-amber-500/40 p-4 text-center shadow-xl">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
              {gameState.evaluation.personaBadge} {gameState.evaluation.personaTitle}
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-white mt-2 tabular-nums">
              {gameState.evaluation.totalPayout.toLocaleString()} COINS
            </h2>
            <p
              className={`text-xs sm:text-sm font-bold mt-0.5 tabular-nums ${
                gameState.evaluation.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {gameState.evaluation.netProfit >= 0 ? '+' : ''}
              {gameState.evaluation.netProfit} Net ({gameState.evaluation.roiPercentage}% ROI) • Beats{' '}
              {gameState.percentile}% of players
            </p>

            {/* Spoiler-Free Emoji Flex Strip */}
            <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/90 border border-slate-800">
              {gameState.evaluation.vaultOutcomes.map((o) => {
                const tile = o.userBid <= 0 ? '⬛' : o.triggeredWin ? '🟩' : '🟥';
                return (
                  <span key={o.vaultId} className="text-sm" title={`Vault ${o.vaultId}`}>
                    {tile}
                  </span>
                );
              })}
              <span className="text-[11px] font-mono text-slate-400 ml-1">SPOILER-FREE CARD</span>
            </div>

            {/* Social Viral Share Buttons */}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={sharingComment || commentShared}
                onClick={() => void handleShareToComments()}
                className={`py-2 px-3 rounded-xl text-xs font-extrabold tracking-wide transition-all cursor-pointer ${
                  commentShared
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md active:scale-[0.98]'
                }`}
              >
                {commentShared
                  ? '✓ Posted in Comments'
                  : sharingComment
                  ? 'Posting...'
                  : '💬 Post Flex Comment'}
              </button>

              <button
                type="button"
                onClick={() => void handleCopyFlexCard()}
                className="py-2 px-3 rounded-xl text-xs font-extrabold tracking-wide bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 cursor-pointer active:scale-[0.98]"
              >
                {copiedCard ? '✓ Copied Card!' : '📋 Copy Flex Card'}
              </button>
            </div>
          </div>

          {/* Live Subreddit Coin Distribution Bars */}
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5">
            <div className="flex items-center justify-between mb-2.5">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-amber-400">
                  Live Subreddit Pool X-Ray
                </h3>
                <p className="text-[11px] text-slate-400">
                  Payouts update live as more Redditors lock bids today
                </p>
              </div>
              <button
                type="button"
                disabled={refreshing}
                onClick={() => void handleRefreshLivePool()}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 cursor-pointer"
              >
                {refreshing ? 'Syncing...' : '↻ Sync Pool'}
              </button>
            </div>

            <div className="space-y-2">
              {gameState.evaluation.vaultOutcomes.map((o) => {
                const bidders = gameState.communityStats.biddersPerVault[o.vaultId] ?? 0;
                return (
                  <div key={o.vaultId} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                      <span className="font-bold text-slate-200">
                        <span className="text-amber-400 mr-1">{o.vaultId}.</span>
                        {o.codeName}
                      </span>
                      <span className="text-slate-300 font-semibold">
                        {o.communitySharePct}% pool ({bidders} {bidders === 1 ? 'bidder' : 'bidders'})
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800/80">
                      <div
                        className={`h-full transition-all duration-500 ${
                          o.triggeredWin ? 'bg-emerald-400' : 'bg-amber-500/80'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(2, o.communitySharePct))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Individual Vault Payout Breakdown */}
          <div className="space-y-2">
            {gameState.evaluation.vaultOutcomes.map((outcome) => {
              const actuallyWonCoins = outcome.userBid > 0 && outcome.triggeredWin;
              const skippedVault = outcome.userBid <= 0;

              return (
                <div
                  key={outcome.vaultId}
                  className={`rounded-xl p-3 border ${
                    actuallyWonCoins
                      ? 'bg-emerald-950/30 border-emerald-500/40'
                      : skippedVault
                      ? 'bg-slate-900/55 border-slate-800/70 opacity-85'
                      : 'bg-rose-950/20 border-rose-500/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-xs font-black text-amber-400">
                        {outcome.vaultId}
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-white truncate">
                        {outcome.codeName}
                      </span>
                      {skippedVault && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-slate-800 text-slate-400">
                          Skipped
                        </span>
                      )}
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <span className="text-xs text-slate-400 mr-1.5">
                        {outcome.userBid} × {outcome.appliedMultiplier}x
                      </span>
                      <span
                        className={`text-sm font-black ${
                          actuallyWonCoins
                            ? 'text-emerald-400'
                            : skippedVault
                            ? 'text-slate-400'
                            : 'text-rose-300'
                        }`}
                      >
                        = {outcome.payout}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-300 mt-1.5">{outcome.verdictReason}</p>
                </div>
              );
            })}
          </div>

          {/* Daily Comeback Reset Countdown Footer */}
          <div className="rounded-xl bg-slate-950/90 border border-slate-800 px-3.5 py-2.5 flex items-center justify-between text-xs tabular-nums">
            <span className="text-slate-400">Next 5 Vaults Reset (UTC)</span>
            <span className="font-mono font-bold text-amber-400">{countdown}</span>
          </div>
        </section>
      ) : (
        /* Interactive 5-Vaults Allocation Cards */
        <main className="flex-1 my-3 space-y-2.5">
          {vaults.map((vault) => {
            const currentBid = bids[vault.id] ?? 0;
            const heatHint = gameState?.liveHeatHints[vault.id] ?? 'WARM';
            const heatBadge = getHeatBadge(heatHint);

            return (
              <article
                key={vault.id}
                className={`rounded-xl p-3 transition-all border ${
                  currentBid > 0
                    ? 'bg-slate-900/95 border-amber-500/50 shadow-[0_0_15px_rgba(245,158,11,0.12)]'
                    : 'bg-slate-900/75 border-slate-800/90'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <MiniVaultSvg active={currentBid > 0} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-black text-amber-400">
                          VAULT {vault.id}
                        </span>
                        <h2 className="text-xs sm:text-sm font-extrabold text-white truncate">
                          {vault.codeName}
                        </h2>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${getRiskBadgeStyle(
                            vault.riskLevel
                          )}`}
                        >
                          {vault.riskLevel.replace('_', ' ')}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${heatBadge.classes}`}
                        >
                          {heatBadge.label}
                        </span>
                      </div>

                      <p className="text-xs text-slate-300 mt-1">{vault.shortRule}</p>
                      <p className="text-[11px] font-medium text-amber-300/90 mt-0.5">
                        {vault.formulaHint}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Bid Controls Row */}
                <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => adjustBid(vault.id, -BID_STEP)}
                      disabled={currentBid <= 0}
                      className="w-8 h-8 rounded-lg font-black text-base bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-white border border-slate-700 cursor-pointer active:scale-95"
                    >
                      −
                    </button>

                    <div className="min-w-[74px] text-center px-2 py-1 rounded-lg bg-slate-950 border border-slate-800">
                      <span className="text-sm font-black text-white tabular-nums">
                        {currentBid}
                      </span>
                      <span className="block text-[9px] uppercase tracking-wider text-slate-400">
                        coins
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => adjustBid(vault.id, BID_STEP)}
                      disabled={remainingCoins <= 0}
                      className="w-8 h-8 rounded-lg font-black text-base bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-35 text-amber-300 border border-amber-500/40 cursor-pointer active:scale-95"
                    >
                      +
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => adjustBid(vault.id, 150)}
                      disabled={remainingCoins <= 0}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 border border-slate-700 cursor-pointer"
                    >
                      +150
                    </button>
                    <button
                      type="button"
                      onClick={() => allocateMaxRemaining(vault.id)}
                      disabled={remainingCoins <= 0}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-amber-300 border border-slate-700 cursor-pointer"
                    >
                      MAX
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </main>
      )}

      {/* Sticky Bottom Lock CTA (Only during Bidding Phase) */}
      {!loading && !gameState?.hasSubmitted && (
        <footer className="sticky bottom-0 z-20 pt-2 pb-1 bg-gradient-to-t from-[#090c12] via-[#090c12] to-transparent">
          <button
            type="button"
            disabled={remainingCoins !== 0 || submitting}
            onClick={() => void handleLockVaults()}
            className={`w-full py-3 px-4 rounded-xl font-black text-sm tracking-wide uppercase transition-all ${
              remainingCoins === 0
                ? 'bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500 text-slate-950 shadow-[0_0_25px_rgba(245,158,11,0.4)] hover:brightness-110 cursor-pointer active:scale-[0.99]'
                : 'bg-slate-800/90 text-slate-400 border border-slate-700 cursor-not-allowed'
            }`}
          >
            {submitting
              ? 'Locking Steel Vaults...'
              : remainingCoins === 0
              ? '🔒 Lock All 5 Vaults & Reveal Payout'
              : `Allocate ${remainingCoins} More Coins to Lock`}
          </button>
        </footer>
      )}
    </div>
  );
};

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <GameApp />
    </StrictMode>
  );
}