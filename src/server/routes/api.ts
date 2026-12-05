import { Hono } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import {
  BidAllocation,
  CommunityVaultStats,
  GameStateResponse,
  SubmitBidRequest,
  VaultId,
} from '../../shared/types/game';
import {
  STARTING_COINS,
  VAULT_IDS,
  evaluatePlayerRound,
  getDailyVaults,
  getTodayDateKey,
  validateBidAllocation,
} from '../../shared/engine/vaultEngine';

export const api = new Hono();

function getYesterdayDateKey(now: Date = new Date()): string {
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  return getTodayDateKey(yesterday);
}

function getRedisKeys(dateKey: string, username: string) {
  return {
    coinsHash: `vaults:${dateKey}:coins`,
    biddersHash: `vaults:${dateKey}:bidders`,
    playersCount: `vaults:${dateKey}:players`,
    poolTotal: `vaults:${dateKey}:pool`,
    scoresZset: `vaults:${dateKey}:scores`,
    userBid: `vaults:${dateKey}:bid:${username}`,
    userShared: `vaults:${dateKey}:shared:${username}`,
    userStreak: `vaults:streak:${username}`,
  };
}

async function fetchCommunityStats(dateKey: string): Promise<CommunityVaultStats> {
  const keys = getRedisKeys(dateKey, 'system');

  const [coinsMap, biddersMap, playersRaw, poolRaw] = await Promise.all([
    redis.hGetAll(keys.coinsHash),
    redis.hGetAll(keys.biddersHash),
    redis.get(keys.playersCount),
    redis.get(keys.poolTotal),
  ]);

  const totalCoinsPerVault: BidAllocation = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  const biddersPerVault: Record<VaultId, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };

  for (const id of VAULT_IDS) {
    totalCoinsPerVault[id] = Number(coinsMap[id] ?? 0);
    biddersPerVault[id] = Number(biddersMap[id] ?? 0);
  }

  return {
    totalCoinsPerVault,
    biddersPerVault,
    totalPlayers: Number(playersRaw ?? 0),
    totalCoinsPool: Number(poolRaw ?? 0),
  };
}

function computeLiveHeatHints(
  stats: CommunityVaultStats
): Record<VaultId, 'COLD' | 'WARM' | 'CROWDED'> {
  const hints: Record<VaultId, 'COLD' | 'WARM' | 'CROWDED'> = {
    A: 'WARM',
    B: 'WARM',
    C: 'WARM',
    D: 'WARM',
    E: 'WARM',
  };

  if (stats.totalCoinsPool <= 0) {
    return hints;
  }

  for (const id of VAULT_IDS) {
    const sharePct = (stats.totalCoinsPerVault[id] / stats.totalCoinsPool) * 100;
    if (sharePct < 15) {
      hints[id] = 'COLD';
    } else if (sharePct > 25) {
      hints[id] = 'CROWDED';
    } else {
      hints[id] = 'WARM';
    }
  }

  return hints;
}

async function computePercentile(
  scoresZsetKey: string,
  username: string,
  latestScore: number
): Promise<number> {
  await redis.zAdd(scoresZsetKey, { member: username, score: latestScore });
  const [rank, total] = await Promise.all([
    redis.zRank(scoresZsetKey, username),
    redis.zCard(scoresZsetKey),
  ]);

  if (rank === undefined || total <= 1) {
    return 100;
  }

  // zRank is 0-based ascending; convert to "beats X% of players"
  return Math.max(1, Math.min(99, Math.round((rank / (total - 1)) * 100)));
}

async function readActiveStreak(username: string, todayKey: string): Promise<number> {
  const keys = getRedisKeys(todayKey, username);
  const streakData = await redis.hGetAll(keys.userStreak);
  const count = Number(streakData.count ?? 0);
  const lastDate = streakData.lastDate ?? '';

  if (count <= 0) return 0;
  if (lastDate === todayKey || lastDate === getYesterdayDateKey()) {
    return count;
  }
  return 0;
}

async function buildGameState(username: string, dateKey: string): Promise<GameStateResponse> {
  const keys = getRedisKeys(dateKey, username);
  const vaults = getDailyVaults(dateKey);

  const [communityStats, rawUserBid, streak] = await Promise.all([
    fetchCommunityStats(dateKey),
    redis.get(keys.userBid),
    readActiveStreak(username, dateKey),
  ]);

  const liveHeatHints = computeLiveHeatHints(communityStats);

  if (!rawUserBid) {
    return {
      dateKey,
      username,
      vaults,
      hasSubmitted: false,
      userBid: null,
      evaluation: null,
      communityStats,
      streak,
      percentile: 0,
      liveHeatHints,
    };
  }

  const userBid = JSON.parse(rawUserBid) as BidAllocation;
  const evaluation = evaluatePlayerRound(dateKey, userBid, communityStats);
  const percentile = await computePercentile(
    keys.scoresZset,
    username,
    evaluation.totalPayout
  );

  return {
    dateKey,
    username,
    vaults,
    hasSubmitted: true,
    userBid,
    evaluation,
    communityStats,
    streak,
    percentile,
    liveHeatHints,
  };
}

/**
 * GET /api/state
 * Loads today's 5 vaults, live subreddit heat hints, and player's bid/result if locked
 */
api.get('/state', async (c) => {
  try {
    const username = (await reddit.getCurrentUsername()) ?? 'AnonymousRedditor';
    const dateKey = getTodayDateKey();
    const state = await buildGameState(username, dateKey);
    return c.json(state);
  } catch (error) {
    console.error('Error in GET /api/state:', error);
    return c.json({ error: 'Failed to load daily vault state.' }, 500);
  }
});

/**
 * POST /api/submit
 * Validates and atomically locks a player's 1,000-coin bid across the 5 vaults
 */
api.post('/submit', async (c) => {
  try {
    const username = await reddit.getCurrentUsername();
    if (!username) {
      return c.json({ error: 'You must be logged into Reddit to lock vault bids.' }, 401);
    }

    const dateKey = getTodayDateKey();
    const keys = getRedisKeys(dateKey, username);

    // Prevent double-bidding on the same day
    const existingBid = await redis.get(keys.userBid);
    if (existingBid) {
      return c.json({ error: 'Your vaults are already locked for today!' }, 409);
    }

    const body = (await c.req.json()) as Partial<SubmitBidRequest>;
    if (!body.bids) {
      return c.json({ error: 'Missing bids payload.' }, 400);
    }

    const validation = validateBidAllocation(body.bids);
    if (!validation.valid) {
      return c.json({ error: validation.error ?? 'Invalid bid allocation.' }, 400);
    }

    const bids = body.bids;

    // 1. Lock user's bid first
    await redis.set(keys.userBid, JSON.stringify(bids));

    // 2. Atomically increment subreddit-wide pools and bidder counts
    const atomicOps: Promise<unknown>[] = [
      redis.incrBy(keys.playersCount, 1),
      redis.incrBy(keys.poolTotal, STARTING_COINS),
    ];

    for (const id of VAULT_IDS) {
      const amount = bids[id];
      if (amount > 0) {
        atomicOps.push(redis.hIncrBy(keys.coinsHash, id, amount));
        atomicOps.push(redis.hIncrBy(keys.biddersHash, id, 1));
      }
    }

    await Promise.all(atomicOps);

    // 3. Update daily play streak
    const streakData = await redis.hGetAll(keys.userStreak);
    const prevCount = Number(streakData.count ?? 0);
    const prevDate = streakData.lastDate ?? '';
    const nextStreak = prevDate === getYesterdayDateKey() ? prevCount + 1 : 1;

    await redis.hSet(keys.userStreak, {
      count: String(nextStreak),
      lastDate: dateKey,
    });

    // 4. Return freshly evaluated game state
    const updatedState = await buildGameState(username, dateKey);
    return c.json(updatedState);
  } catch (error) {
    console.error('Error in POST /api/submit:', error);
    return c.json({ error: 'Failed to lock vault bids.' }, 500);
  }
});

/**
 * POST /api/share-comment
 * Posts a spoiler-free flex card to the Reddit post comments on behalf of the player
 */
api.post('/share-comment', async (c) => {
  try {
    const username = await reddit.getCurrentUsername();
    if (!username) {
      return c.json({ error: 'Login required to share result.' }, 401);
    }

    const postId = context.postId;
    if (!postId) {
      return c.json({ error: 'No active Reddit post context found.' }, 400);
    }

    const dateKey = getTodayDateKey();
    const keys = getRedisKeys(dateKey, username);

    const alreadyShared = await redis.get(keys.userShared);
    if (alreadyShared) {
      return c.json({ error: 'You already posted your flex card in the comments today!' }, 409);
    }

    const body = (await c.req.json()) as { commentText?: string };
    const commentText = body.commentText?.trim();
    if (!commentText || commentText.length > 600) {
      return c.json({ error: 'Invalid share card text.' }, 400);
    }

    await reddit.submitComment({
      id: postId,
      text: commentText,
    });

    await redis.set(keys.userShared, '1');
    return c.json({ ok: true });
  } catch (error) {
    console.error('Error in POST /api/share-comment:', error);
    return c.json({ error: 'Could not auto-post comment—use Copy Card instead.' }, 500);
  }
});