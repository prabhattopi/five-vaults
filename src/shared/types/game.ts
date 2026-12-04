export type VaultId = 'A' | 'B' | 'C' | 'D' | 'E';

export type VaultArchetypeId =
  | 'LONE_WOLF'
  | 'BANDWAGON'
  | 'GOLDILOCKS'
  | 'WHALE_TRAP'
  | 'UNDERDOG'
  | 'SWISS_BANK'
  | 'ROBIN_HOOD'
  | 'MIRROR_PARITY';

export type RiskLevel = 'SAFE' | 'TACTICAL' | 'HIGH_VOLATILITY' | 'CHAOS';

export interface VaultDefinition {
  id: VaultId;
  archetypeId: VaultArchetypeId;
  codeName: string;       // e.g., "THE LONE WOLF"
  riskLevel: RiskLevel;
  shortRule: string;      // Crisp 1-line rule shown on the vault card
  formulaHint: string;    // Exact payout condition
  baseMultiplier: number; // Win multiplier (e.g., 3.0x)
  failMultiplier: number; // Loss/crowded multiplier (e.g., 0.5x)
}

export type BidAllocation = Record<VaultId, number>;

export interface CommunityVaultStats {
  totalCoinsPerVault: BidAllocation;
  biddersPerVault: Record<VaultId, number>;
  totalPlayers: number;
  totalCoinsPool: number;
}

export interface VaultRoundOutcome {
  vaultId: VaultId;
  codeName: string;
  userBid: number;
  communitySharePct: number; // 0 to 100 (rounded to 1 decimal)
  triggeredWin: boolean;
  appliedMultiplier: number;
  payout: number;
  netProfit: number;
  verdictReason: string;     // Explains WHY it won or failed
}

export interface RoundEvaluationResult {
  dateKey: string;
  totalSpent: number;
  totalPayout: number;
  netProfit: number;
  roiPercentage: number;
  personaTitle: string;
  personaBadge: string;
  vaultOutcomes: VaultRoundOutcome[];
}

export interface GameStateResponse {
  dateKey: string;
  username: string;
  vaults: VaultDefinition[];
  hasSubmitted: boolean;
  userBid: BidAllocation | null;
  evaluation: RoundEvaluationResult | null;
  communityStats: CommunityVaultStats;
  streak: number;
  percentile: number;
  liveHeatHints: Record<VaultId, 'COLD' | 'WARM' | 'CROWDED'>;
}

export interface SubmitBidRequest {
  bids: BidAllocation;
}