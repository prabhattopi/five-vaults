import {
  evaluatePlayerRound,
  getDailyVaults,
  getTodayDateKey,
  validateBidAllocation,
} from './vaultEngine';
import { BidAllocation, CommunityVaultStats } from '../types/game';

const today = getTodayDateKey();
console.log(`\n=== 5 VAULTS: DAILY LINEUP (${today}) ===`);

const vaults = getDailyVaults(today);
vaults.forEach((v) => {
  console.log(`[Vault ${v.id}] ${v.codeName} (${v.riskLevel}) -> ${v.formulaHint}`);
});

const myBid: BidAllocation = { A: 350, B: 250, C: 200, D: 150, E: 50 };
console.log('\nValidation Check:', validateBidAllocation(myBid));

const mockCommunity: CommunityVaultStats = {
  totalCoinsPerVault: { A: 1200, B: 4500, C: 2100, D: 1800, E: 400 },
  biddersPerVault: { A: 5, B: 11, C: 7, D: 6, E: 3 },
  totalPlayers: 10,
  totalCoinsPool: 10000,
};

const result = evaluatePlayerRound(today, myBid, mockCommunity);
console.log('\n=== PLAYER RESULT ===');
console.log(`Total Payout: ${result.totalPayout} Coins (Net: ${result.netProfit >= 0 ? '+' : ''}${result.netProfit})`);
console.log(`Earned Persona: ${result.personaBadge} ${result.personaTitle}`);
result.vaultOutcomes.forEach((o) => {
  console.log(
    `  Vault ${o.vaultId} (${o.codeName}): Bid ${o.userBid} -> ${o.appliedMultiplier}x = ${o.payout} | ${o.verdictReason}`
  );
});