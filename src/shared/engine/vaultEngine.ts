import {
  BidAllocation,
  CommunityVaultStats,
  RoundEvaluationResult,
  VaultDefinition,
  VaultId,
  VaultRoundOutcome,
} from '../types/game';

export const VAULT_IDS: VaultId[] = ['A', 'B', 'C', 'D', 'E'];
export const STARTING_COINS = 1000;
export const BID_STEP = 50;

const ARCHETYPE_POOL: Omit<VaultDefinition, 'id'>[] = [
  {
    archetypeId: 'LONE_WOLF',
    codeName: 'THE LONE WOLF',
    riskLevel: 'HIGH_VOLATILITY',
    shortRule: 'Thrives in secrecy. Collapses if the crowd finds it.',
    formulaHint: '3.0x if < 15% of total subreddit coins land here; else 0.5x',
    baseMultiplier: 3.0,
    failMultiplier: 0.5,
  },
  {
    archetypeId: 'BANDWAGON',
    codeName: 'THE HIVEMIND',
    riskLevel: 'TACTICAL',
    shortRule: 'Strength in numbers. Ride the subreddit majority.',
    formulaHint: '2.1x if this finishes as Top #1 or #2 most-funded vault; else 0.7x',
    baseMultiplier: 2.1,
    failMultiplier: 0.7,
  },
  {
    archetypeId: 'GOLDILOCKS',
    codeName: 'THE SWEET SPOT',
    riskLevel: 'TACTICAL',
    shortRule: 'Not too cold, not too hot—precision wins.',
    formulaHint: '2.8x if total coin share is between 15% and 25%; else 0.6x',
    baseMultiplier: 2.8,
    failMultiplier: 0.6,
  },
  {
    archetypeId: 'WHALE_TRAP',
    codeName: 'THE WHALE TRAP',
    riskLevel: 'HIGH_VOLATILITY',
    shortRule: 'Rewards bold 300+ bets, unless too many whales jump in.',
    formulaHint: '2.6x if your bid >= 300 AND vault share <= 28%; else 0.3x',
    baseMultiplier: 2.6,
    failMultiplier: 0.3,
  },
  {
    archetypeId: 'UNDERDOG',
    codeName: 'THE UNDERDOG',
    riskLevel: 'CHAOS',
    shortRule: 'The least-funded vault triggers an emergency jackpot.',
    formulaHint: '3.8x if this vault receives the LOWEST total coins of all 5; else 0.6x',
    baseMultiplier: 3.8,
    failMultiplier: 0.6,
  },
  {
    archetypeId: 'SWISS_BANK',
    codeName: 'THE SWISS VAULT',
    riskLevel: 'SAFE',
    shortRule: 'Immune to crowd psychology. Guaranteed yield.',
    formulaHint: 'Always pays a steady 1.35x regardless of crowd bids',
    baseMultiplier: 1.35,
    failMultiplier: 1.35,
  },
  {
    archetypeId: 'ROBIN_HOOD',
    codeName: 'THE EQUALIZER',
    riskLevel: 'TACTICAL',
    shortRule: 'Punishes greed whenever one vault hoards the pool.',
    formulaHint: '2.4x if the #1 vault holds > 32% of all subreddit coins; else 0.8x',
    baseMultiplier: 2.4,
    failMultiplier: 0.8,
  },
  {
    archetypeId: 'MIRROR_PARITY',
    codeName: 'THE PARITY LOCK',
    riskLevel: 'CHAOS',
    shortRule: 'Flips every time a new player enters this vault.',
    formulaHint: '2.5x if an ODD number of players have bid on this vault; else 0.5x',
    baseMultiplier: 2.5,
    failMultiplier: 0.5,
  },
];

/**
 * Returns today's UTC date string in YYYY-MM-DD format
 */
export function getTodayDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Deterministic hash from string -> 32-bit unsigned integer
 */
function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Mulberry32 deterministic PRNG
 */
function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically generates the 5 vaults for a given YYYY-MM-DD dateKey
 */
export function getDailyVaults(dateKey: string): VaultDefinition[] {
  const rng = createSeededRandom(hashString(`5-vaults-${dateKey}`));
  const poolCopy = [...ARCHETYPE_POOL];

  // Fisher-Yates deterministic shuffle (strict index safe)
  for (let i = poolCopy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const currentItem = poolCopy[i];
    const swapItem = poolCopy[j];
    if (currentItem && swapItem) {
      poolCopy[i] = swapItem;
      poolCopy[j] = currentItem;
    }
  }

  return VAULT_IDS.map((id, index) => {
    const template = poolCopy[index];
    if (!template) {
      throw new Error(`Missing vault archetype template at index ${index}`);
    }
    return {
      id,
      ...template,
    };
  });
}

/**
 * Validates that a player's bid allocation is legal and cheat-free
 */
export function validateBidAllocation(bids: BidAllocation): {
  valid: boolean;
  error?: string;
} {
  let sum = 0;
  for (const id of VAULT_IDS) {
    const val = bids[id];
    if (typeof val !== 'number' || !Number.isInteger(val) || Number.isNaN(val)) {
      return { valid: false, error: `Invalid bid amount for Vault ${id}.` };
    }
    if (val < 0 || val > STARTING_COINS) {
      return { valid: false, error: `Vault ${id} bid must be between 0 and ${STARTING_COINS}.` };
    }
    if (val % BID_STEP !== 0) {
      return { valid: false, error: `Vault ${id} bid must be a multiple of ${BID_STEP}.` };
    }
    sum += val;
  }

  if (sum !== STARTING_COINS) {
    return {
      valid: false,
      error: `Total allocated coins must equal ${STARTING_COINS} (currently ${sum}).`,
    };
  }

  return { valid: true };
}

/**
 * Evaluates a player's bid against current subreddit community totals
 */
export function evaluatePlayerRound(
  dateKey: string,
  userBid: BidAllocation,
  communityStats: CommunityVaultStats
): RoundEvaluationResult {
  const vaults = getDailyVaults(dateKey);

  // Ensure community stats at least include the current player's bid
  const effectivePool = Math.max(communityStats.totalCoinsPool, STARTING_COINS);

  const shares: Record<VaultId, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  const totalsArray: { id: VaultId; coins: number }[] = [];

  for (const id of VAULT_IDS) {
    const coins = communityStats.totalCoinsPerVault[id] || 0;
    shares[id] = Number(((coins / effectivePool) * 100).toFixed(1));
    totalsArray.push({ id, coins });
  }

  // Sort descending to determine Top 1, Top 2, and Lowest vault (strict index safe)
  const sortedDesc = [...totalsArray].sort((a, b) => b.coins - a.coins);
  const top1 = sortedDesc[0];
  const top2 = sortedDesc[1];
  const lowest = sortedDesc[sortedDesc.length - 1];

  if (!top1 || !top2 || !lowest) {
    throw new Error('Failed to rank daily vault totals.');
  }

  const top2Ids = new Set<VaultId>([top1.id, top2.id]);
  const highestSharePct = shares[top1.id];
  const lowestCoins = lowest.coins;

  const vaultOutcomes: VaultRoundOutcome[] = vaults.map((vault) => {
    const bid = userBid[vault.id] || 0;
    const sharePct = shares[vault.id];
    const vaultCoins = communityStats.totalCoinsPerVault[vault.id] || 0;
    const bidderCount = communityStats.biddersPerVault[vault.id] || 0;

    let triggeredWin = false;
    let verdictReason = '';

    switch (vault.archetypeId) {
      case 'LONE_WOLF':
        triggeredWin = sharePct < 15;
        verdictReason = triggeredWin
          ? `Stealth success! Only ${sharePct}% of pool entered (< 15%).`
          : `Blown cover! ${sharePct}% of pool crowded this vault.`;
        break;

      case 'BANDWAGON':
        triggeredWin = top2Ids.has(vault.id);
        verdictReason = triggeredWin
          ? `Hivemind hit! Ranked Top 2 with ${sharePct}% of total coins.`
          : `Missed the wave—only ${sharePct}% backed this vault.`;
        break;

      case 'GOLDILOCKS':
        triggeredWin = sharePct >= 15 && sharePct <= 25;
        verdictReason = triggeredWin
          ? `Bullseye! Landed right inside the 15%–25% zone (${sharePct}%).`
          : sharePct < 15
          ? `Too cold! Only ${sharePct}% funded (needed 15%+).`
          : `Overheated! ${sharePct}% flooded in (max 25%).`;
        break;

      case 'WHALE_TRAP':
        triggeredWin = bid >= 300 && sharePct <= 28;
        verdictReason =
          bid < 300
            ? `Under-bet (${bid} < 300 min threshold).`
            : sharePct <= 28
            ? `Whale payoff! Big bet held steady at ${sharePct}% crowd share.`
            : `Whale trap sprung! ${sharePct}% overcrowded and sank the vault.`;
        break;

      case 'UNDERDOG':
        triggeredWin = vaultCoins === lowestCoins;
        verdictReason = triggeredWin
          ? `Underdog miracle! Least-funded vault at ${sharePct}%.`
          : `Too popular (${sharePct}%)—another vault finished lower.`;
        break;

      case 'SWISS_BANK':
        triggeredWin = true;
        verdictReason = `Guaranteed 1.35x institutional yield locked in.`;
        break;

      case 'ROBIN_HOOD':
        triggeredWin = highestSharePct > 32;
        verdictReason = triggeredWin
          ? `Greed taxed! Top vault hit ${highestSharePct}% (> 32%).`
          : `Pool stayed balanced (max vault ${highestSharePct}% <= 32%).`;
        break;

      case 'MIRROR_PARITY':
        triggeredWin = bidderCount % 2 === 1;
        verdictReason = triggeredWin
          ? `Odd parity (${bidderCount} total bidders) unlocked the mirror!`
          : `Even parity (${bidderCount} total bidders) jammed the lock.`;
        break;
    }

    const appliedMultiplier = triggeredWin ? vault.baseMultiplier : vault.failMultiplier;
    const payout = Math.round(bid * appliedMultiplier);
    const netProfit = payout - bid;

    return {
      vaultId: vault.id,
      codeName: vault.codeName,
      userBid: bid,
      communitySharePct: sharePct,
      triggeredWin,
      appliedMultiplier,
      payout,
      netProfit,
      verdictReason,
    };
  });

  const totalPayout = vaultOutcomes.reduce((acc, item) => acc + item.payout, 0);
  const netProfit = totalPayout - STARTING_COINS;
  const roiPercentage = Math.round((netProfit / STARTING_COINS) * 100);

  const { personaTitle, personaBadge } = classifyPlayerPersona(
    userBid,
    vaultOutcomes,
    totalPayout
  );

  return {
    dateKey,
    totalSpent: STARTING_COINS,
    totalPayout,
    netProfit,
    roiPercentage,
    personaTitle,
    personaBadge,
    vaultOutcomes,
  };
}

function classifyPlayerPersona(
  userBid: BidAllocation,
  outcomes: VaultRoundOutcome[],
  totalPayout: number
): { personaTitle: string; personaBadge: string } {
  const maxSingleBid = Math.max(...VAULT_IDS.map((id) => userBid[id]));
  const activeVaultsCount = VAULT_IDS.filter((id) => userBid[id] > 0).length;
  const vaultsWonCount = outcomes.filter((o) => o.userBid > 0 && o.triggeredWin).length;

  if (totalPayout >= 2200) {
    return { personaTitle: 'The Puppet Master', personaBadge: '👑' };
  }
  if (vaultsWonCount >= 4) {
    return { personaTitle: 'Vault Clairvoyant', personaBadge: '🔮' };
  }
  if (maxSingleBid >= 600 && totalPayout >= 1400) {
    return { personaTitle: 'Apex Whale', personaBadge: '🐋' };
  }
  if (maxSingleBid >= 600 && totalPayout < 900) {
    return { personaTitle: 'Liquidated Degenerate', personaBadge: '💥' };
  }
  if (activeVaultsCount === 5 && totalPayout >= 1200) {
    return { personaTitle: 'Hedge Fund Tactician', personaBadge: '🧠' };
  }
  if (totalPayout >= 1150) {
    return { personaTitle: 'Crowd Whisperer', personaBadge: '🦊' };
  }
  if (totalPayout >= 950) {
    return { personaTitle: 'Cautious Banker', personaBadge: '🛡️' };
  }
  return { personaTitle: 'Bluffed by the Hivemind', personaBadge: '🎭' };
}