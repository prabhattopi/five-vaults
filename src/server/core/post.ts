import { reddit, redis } from '@devvit/web/server';
import { getTodayDateKey } from '../../shared/engine/vaultEngine';

export const createPost = async () => {
  const dateKey = getTodayDateKey();
  const post = await reddit.submitCustomPost({
    title: `🔐 5 Vaults: Blind Auction (${dateKey}) — Allocate 1,000 Coins & Outsmart the Crowd`,
  });

  await redis.set(`vaults:${dateKey}:latestPostId`, post.id);
  return post;
};