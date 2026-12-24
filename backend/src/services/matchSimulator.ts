import crypto from 'crypto';
import { AppDataStore, BallEvent, ExtraType, MatchRecord } from '../types';
import {
  calculateRunRate,
  createInitialMatchRecord,
  DEFAULT_MATCH_ID,
  formatOvers,
  toMatchSummaryView,
} from '../db/seedData';
import { generateBallCommentary } from './aiService';
import { MatchWebSocketHub } from './wsHub';

interface Outcome {
  runsBatter: number;
  runsExtras: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType: string | null;
  isLegal: boolean;
  eventTag: string;
}

function chooseBallOutcome(overNumber: number, wickets: number): Outcome {
  const isPowerplay = overNumber <= 6;
  const isDeath = overNumber >= 16;
  const roll = Math.random();

  // Slightly higher wickets when aggressive in death overs, slightly lower early on
  const wicketThreshold = isDeath ? 0.085 : wickets >= 7 ? 0.055 : 0.06;
  if (roll < wicketThreshold) {
    const types = ['Caught at mid-off', 'Bowled!', 'LBW', 'Caught behind', 'Caught at long-on', 'Run out'];
    return {
      runsBatter: 0,
      runsExtras: 0,
      extraType: null,
      isWicket: true,
      wicketType: types[Math.floor(Math.random() * types.length)],
      isLegal: true,
      eventTag: 'W',
    };
  }

  // Extras
  if (roll < wicketThreshold + 0.032) {
    return {
      runsBatter: 0,
      runsExtras: 1,
      extraType: 'WIDE',
      isWicket: false,
      wicketType: null,
      isLegal: false,
      eventTag: 'WD',
    };
  }

  if (roll < wicketThreshold + 0.044) {
    const bonusRuns = Math.random() < 0.35 ? 4 : Math.random() < 0.65 ? 1 : 0;
    return {
      runsBatter: bonusRuns,
      runsExtras: 1,
      extraType: 'NO_BALL',
      isWicket: false,
      wicketType: null,
      isLegal: false,
      eventTag: 'NB',
    };
  }

  if (roll < wicketThreshold + 0.056) {
    const extraType: ExtraType = Math.random() < 0.5 ? 'LEG_BYE' : 'BYE';
    return {
      runsBatter: 0,
      runsExtras: 1,
      extraType,
      isWicket: false,
      wicketType: null,
      isLegal: true,
      eventTag: extraType === 'BYE' ? 'B' : 'LB',
    };
  }

  // Scoring shots
  const r = Math.random();
  const sixChance = isDeath ? 0.14 : isPowerplay ? 0.08 : 0.06;
  const fourChance = isDeath ? 0.18 : isPowerplay ? 0.17 : 0.12;
  const dotChance = isDeath ? 0.2 : isPowerplay ? 0.3 : 0.32;

  if (r < sixChance) {
    return { runsBatter: 6, runsExtras: 0, extraType: null, isWicket: false, wicketType: null, isLegal: true, eventTag: '6' };
  }
  if (r < sixChance + fourChance) {
    return { runsBatter: 4, runsExtras: 0, extraType: null, isWicket: false, wicketType: null, isLegal: true, eventTag: '4' };
  }
  if (r < sixChance + fourChance + dotChance) {
    return { runsBatter: 0, runsExtras: 0, extraType: null, isWicket: false, wicketType: null, isLegal: true, eventTag: '0' };
  }
  if (r < sixChance + fourChance + dotChance + 0.29) {
    return { runsBatter: 1, runsExtras: 0, extraType: null, isWicket: false, wicketType: null, isLegal: true, eventTag: '1' };
  }
  if (r < sixChance + fourChance + dotChance + 0.43) {
    return { runsBatter: 2, runsExtras: 0, extraType: null, isWicket: false, wicketType: null, isLegal: true, eventTag: '2' };
  }
  return { runsBatter: 3, runsExtras: 0, extraType: null, isWicket: false, wicketType: null, isLegal: true, eventTag: '3' };
}

export class MatchSimulator {
  private timer: NodeJS.Timeout | null = null;
  private isTicking = false;
  private running = false;
  private hub: MatchWebSocketHub | null = null;

  constructor(
    private store: AppDataStore,
    private intervalMs: number,
    private matchId = DEFAULT_MATCH_ID
  ) {}

  attachHub(hub: MatchWebSocketHub): void {
    this.hub = hub;
  }

  isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.timer = setInterval(() => {
      void this.tick();
    }, this.intervalMs);
    this.emitControlUpdate('resumed');
  }

  pause(): void {
    if (!this.running) return;
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.emitControlUpdate('paused');
  }

  stop(): void {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private emitControlUpdate(event: string): void {
    void this.store.getMatch(this.matchId).then((match) => {
      if (match && this.hub) {
        this.hub.broadcastMatchUpdate(match.id, toMatchSummaryView(match, this.running), event);
      }
    });
  }

  async restartMatch(): Promise<MatchRecord> {
    await this.store.clearMatchBalls(this.matchId);
    const fresh = createInitialMatchRecord(this.matchId);
    await this.store.saveMatch(fresh);

    // Refund any lingering pending predictions on manual reset
    const pending = await this.store.getPendingPredictions(this.matchId);
    for (const pred of pending) {
      const resolved = await this.store.resolvePrediction(
        pred.id,
        'REFUNDED',
        pred.stakePoints,
        'Match restarted — free points refunded'
      );
      if (resolved) {
        await this.store.updateUserPointsAndStats(pred.userId, pred.stakePoints, 0, 0);
      }
    }

    if (this.hub) {
      this.hub.broadcastMatchUpdate(this.matchId, toMatchSummaryView(fresh, this.running), 'restarted');
      const lb = await this.store.getLeaderboard(15);
      this.hub.broadcastLeaderboard(this.matchId, lb);
      if (pending.length > 0) this.hub.broadcastPredictionsResolved(this.matchId, pending.length);
    }

    return fresh;
  }

  async tick(): Promise<BallEvent | null> {
    if (this.isTicking) return null;
    this.isTicking = true;

    try {
      let match = await this.store.getMatch(this.matchId);
      if (!match) {
        match = createInitialMatchRecord(this.matchId);
        await this.store.saveMatch(match);
      }

      // Handle innings break countdown
      if (match.status === 'INNINGS_BREAK') {
        match.state.breakTicksRemaining -= 1;
        if (match.state.breakTicksRemaining <= 0) {
          this.startSecondInnings(match);
          await this.store.saveMatch(match);
          if (this.hub) {
            this.hub.broadcastMatchUpdate(
              match.id,
              toMatchSummaryView(match, this.running),
              'innings_started'
            );
          }
        } else {
          await this.store.saveMatch(match);
        }
        return null;
      }

      // Handle completed match countdown then auto-restart demo match
      if (match.status === 'COMPLETED') {
        match.state.completedTicksRemaining -= 1;
        if (match.state.completedTicksRemaining <= 0) {
          await this.restartMatch();
        } else {
          await this.store.saveMatch(match);
        }
        return null;
      }

      const overNumber = Math.floor(match.legalBalls / 6) + 1;
      const outcome = chooseBallOutcome(overNumber, match.wickets);
      const totalRunsThisBall = outcome.runsBatter + outcome.runsExtras;

      const batterBefore = match.striker.name;
      const bowlerBefore = match.bowler.name;

      // Update score
      match.runs += totalRunsThisBall;
      match.state.currentOverRuns += totalRunsThisBall;
      match.bowler.runsConceded +=
        outcome.extraType === 'BYE' || outcome.extraType === 'LEG_BYE' ? 0 : totalRunsThisBall;
      match.bowler.currentOverRuns +=
        outcome.extraType === 'BYE' || outcome.extraType === 'LEG_BYE' ? 0 : totalRunsThisBall;

      // Extras tally
      if (outcome.extraType === 'WIDE') match.state.extras.wides += outcome.runsExtras;
      if (outcome.extraType === 'NO_BALL') match.state.extras.noBalls += outcome.runsExtras;
      if (outcome.extraType === 'BYE') match.state.extras.byes += outcome.runsExtras;
      if (outcome.extraType === 'LEG_BYE') match.state.extras.legByes += outcome.runsExtras;

      // Batter stats
      match.striker.runs += outcome.runsBatter;
      if (outcome.extraType !== 'WIDE') {
        match.striker.balls += 1;
      }
      if (outcome.runsBatter === 4) match.striker.fours += 1;
      if (outcome.runsBatter === 6) match.striker.sixes += 1;

      // Partnership
      match.state.partnershipRuns += totalRunsThisBall;
      if (outcome.isLegal) {
        match.state.partnershipBalls += 1;
        match.legalBalls += 1;
        match.bowler.legalBalls += 1;
      }

      const ballInOver = outcome.isLegal ? ((match.legalBalls - 1) % 6) + 1 : (match.legalBalls % 6);
      const oversDisplay = formatOvers(match.legalBalls);
      match.state.currentOverBalls.push(outcome.eventTag);

      // Update batter/bowler references in scorecard arrays
      this.syncActivePlayersIntoScorecard(match);

      // Wicket handling
      let dismissedBatter: string | null = null;
      if (outcome.isWicket) {
        match.wickets += 1;
        match.state.currentOverWickets += 1;
        dismissedBatter = match.striker.name;
        match.striker.isOut = true;
        match.striker.dismissalText = `${outcome.wicketType || 'Out'} b ${match.bowler.name}`;
        match.bowler.wickets += 1;
        match.state.fallOfWickets.push({
          wicketNumber: match.wickets,
          runs: match.runs,
          oversDisplay,
          batter: dismissedBatter,
        });
        match.state.partnershipRuns = 0;
        match.state.partnershipBalls = 0;

        this.syncActivePlayersIntoScorecard(match);

        // Bring in next batter if wickets < 10
        if (match.wickets < 10) {
          const battingOrder =
            match.battingTeam === match.teamA ? match.state.battingOrderA : match.state.battingOrderB;
          const nextName = battingOrder[match.state.nextBatterIndex] || `Batter ${match.wickets + 2}`;
          match.state.nextBatterIndex += 1;
          const newBatter = {
            name: nextName,
            runs: 0,
            balls: 0,
            fours: 0,
            sixes: 0,
            isOut: false,
          };
          match.striker = newBatter;
          match.state.batters.push(newBatter);
        }
      } else {
        // Strike rotation on odd runs (runsBatter or byes/leg-byes)
        const runsToRotate =
          outcome.extraType === 'BYE' || outcome.extraType === 'LEG_BYE'
            ? outcome.runsExtras
            : outcome.runsBatter;
        if (runsToRotate % 2 === 1) {
          this.swapStrike(match);
        }
      }

      // Create ball event
      match.lastSeq += 1;
      const ballDraft: Omit<BallEvent, 'commentary' | 'commentarySource'> = {
        id: crypto.randomUUID(),
        matchId: match.id,
        seq: match.lastSeq,
        inningsNumber: match.inningsNumber,
        overNumber,
        ballInOver,
        oversDisplay,
        batter: batterBefore,
        bowler: bowlerBefore,
        runsBatter: outcome.runsBatter,
        runsExtras: outcome.runsExtras,
        totalRuns: totalRunsThisBall,
        extraType: outcome.extraType,
        isWicket: outcome.isWicket,
        wicketType: outcome.wicketType,
        dismissedBatter,
        isLegal: outcome.isLegal,
        eventTag: outcome.eventTag,
        scoreAfter: match.runs,
        wicketsAfter: match.wickets,
        createdAt: new Date().toISOString(),
      };

      const { commentary, source } = await generateBallCommentary(ballDraft, match);
      const ball: BallEvent = { ...ballDraft, commentary, commentarySource: source };

      // Check end of over
      const overCompleted = outcome.isLegal && match.legalBalls > 0 && match.legalBalls % 6 === 0;
      let resolvedAnyPredictions = 0;

      if (overCompleted) {
        if (match.bowler.currentOverRuns === 0) {
          match.bowler.maidens += 1;
        }
        const completedOverNum = match.legalBalls / 6;
        const completedOverSummary = {
          inningsNumber: match.inningsNumber,
          overNumber: completedOverNum,
          runs: match.state.currentOverRuns,
          wickets: match.state.currentOverWickets,
          bowler: match.bowler.name,
          balls: [...match.state.currentOverBalls],
        };
        match.state.overSummaries.push(completedOverSummary);

        // Resolve over-based predictions
        resolvedAnyPredictions += await this.resolveOverPredictions(
          match.id,
          match.inningsNumber,
          completedOverNum,
          completedOverSummary.runs,
          completedOverSummary.wickets
        );

        match.state.currentOverBalls = [];
        match.state.currentOverRuns = 0;
        match.state.currentOverWickets = 0;
        match.bowler.currentOverRuns = 0;
        this.syncActivePlayersIntoScorecard(match);

        // Swap strike & rotate bowler if innings continues
        const totalLimitBalls = match.oversLimit * 6;
        const targetReached =
          match.inningsNumber === 2 && match.target !== null && match.runs >= match.target;
        if (match.legalBalls < totalLimitBalls && match.wickets < 10 && !targetReached) {
          this.swapStrike(match);
          this.rotateBowler(match);
        }
      }

      // Check end of innings or match completion
      const totalLimitBalls = match.oversLimit * 6;
      if (match.inningsNumber === 1 && (match.legalBalls >= totalLimitBalls || match.wickets >= 10)) {
        match.state.firstInnings = {
          inningsNumber: 1,
          battingTeam: match.battingTeam,
          bowlingTeam: match.bowlingTeam,
          runs: match.runs,
          wickets: match.wickets,
          legalBalls: match.legalBalls,
          oversDisplay: formatOvers(match.legalBalls),
          runRate: calculateRunRate(match.runs, match.legalBalls),
          batters: JSON.parse(JSON.stringify(match.state.batters)),
          bowlers: JSON.parse(JSON.stringify(match.state.bowlers)),
          fallOfWickets: JSON.parse(JSON.stringify(match.state.fallOfWickets)),
          overSummaries: JSON.parse(JSON.stringify(match.state.overSummaries)),
        };
        match.target = match.runs + 1;
        match.firstInningsSummary = `${match.teamAShort} ${match.runs}/${match.wickets} (${formatOvers(
          match.legalBalls
        )} ov)`;
        match.status = 'INNINGS_BREAK';
        match.state.breakTicksRemaining = 3; // ~9 seconds
      } else if (match.inningsNumber === 2 && match.target !== null) {
        if (match.runs >= match.target) {
          match.status = 'COMPLETED';
          match.winner = match.battingTeam;
          const wicketsLeft = Math.max(0, 10 - match.wickets);
          match.resultSummary = `${match.battingTeam} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`;
          match.state.completedTicksRemaining = 6; // ~18 seconds celebration before auto-restart
          resolvedAnyPredictions += await this.resolveMatchWinnerPredictions(match.id, match.winner);
        } else if (match.legalBalls >= totalLimitBalls || match.wickets >= 10) {
          match.status = 'COMPLETED';
          if (match.runs === match.target - 1) {
            match.winner = 'TIE';
            match.resultSummary = 'Match tied!';
          } else {
            match.winner = match.bowlingTeam;
            const margin = match.target - 1 - match.runs;
            match.resultSummary = `${match.bowlingTeam} won by ${margin} run${margin === 1 ? '' : 's'}`;
          }
          match.state.completedTicksRemaining = 6;
          resolvedAnyPredictions += await this.resolveMatchWinnerPredictions(match.id, match.winner);
        }
      }

      match.updatedAt = new Date().toISOString();
      await this.store.saveMatch(match);
      await this.store.appendBall(ball);

      if (this.hub) {
        this.hub.broadcastBall(match.id, toMatchSummaryView(match, this.running), ball);
        if (resolvedAnyPredictions > 0) {
          const lb = await this.store.getLeaderboard(15);
          this.hub.broadcastLeaderboard(match.id, lb);
          this.hub.broadcastPredictionsResolved(match.id, resolvedAnyPredictions);
        }
      }

      return ball;
    } catch (err) {
      console.error('[Simulator] Error during tick:', err);
      return null;
    } finally {
      this.isTicking = false;
    }
  }

  private startSecondInnings(match: MatchRecord): void {
    match.status = 'LIVE';
    match.inningsNumber = 2;
    match.battingTeam = match.teamB;
    match.bowlingTeam = match.teamA;
    match.runs = 0;
    match.wickets = 0;
    match.legalBalls = 0;

    const striker = { name: match.state.battingOrderB[0], runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false };
    const nonStriker = { name: match.state.battingOrderB[1], runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false };
    const bowler = {
      name: match.state.bowlingOrderA[0],
      legalBalls: 0,
      runsConceded: 0,
      wickets: 0,
      maidens: 0,
      currentOverRuns: 0,
    };

    match.striker = striker;
    match.nonStriker = nonStriker;
    match.bowler = bowler;
    match.state.nextBatterIndex = 2;
    match.state.currentBowlerIndex = 0;
    match.state.lastBowlerName = null;
    match.state.batters = [striker, nonStriker];
    match.state.bowlers = [bowler];
    match.state.fallOfWickets = [];
    match.state.overSummaries = [];
    match.state.currentOverBalls = [];
    match.state.currentOverRuns = 0;
    match.state.currentOverWickets = 0;
    match.state.extras = { wides: 0, noBalls: 0, byes: 0, legByes: 0 };
    match.state.partnershipRuns = 0;
    match.state.partnershipBalls = 0;
  }

  private swapStrike(match: MatchRecord): void {
    const tmp = match.striker;
    match.striker = match.nonStriker;
    match.nonStriker = tmp;
  }

  private rotateBowler(match: MatchRecord): void {
    const order =
      match.bowlingTeam === match.teamA ? match.state.bowlingOrderA : match.state.bowlingOrderB;
    match.state.lastBowlerName = match.bowler.name;
    match.state.currentBowlerIndex = (match.state.currentBowlerIndex + 1) % order.length;
    let nextName = order[match.state.currentBowlerIndex];
    if (nextName === match.state.lastBowlerName && order.length > 1) {
      match.state.currentBowlerIndex = (match.state.currentBowlerIndex + 1) % order.length;
      nextName = order[match.state.currentBowlerIndex];
    }

    const existing = match.state.bowlers.find((b) => b.name === nextName);
    if (existing) {
      match.bowler = existing;
    } else {
      const created = {
        name: nextName,
        legalBalls: 0,
        runsConceded: 0,
        wickets: 0,
        maidens: 0,
        currentOverRuns: 0,
      };
      match.state.bowlers.push(created);
      match.bowler = created;
    }
  }

  private syncActivePlayersIntoScorecard(match: MatchRecord): void {
    const sIdx = match.state.batters.findIndex((b) => b.name === match.striker.name);
    if (sIdx >= 0) match.state.batters[sIdx] = { ...match.striker };
    const nsIdx = match.state.batters.findIndex((b) => b.name === match.nonStriker.name);
    if (nsIdx >= 0) match.state.batters[nsIdx] = { ...match.nonStriker };
    const bwIdx = match.state.bowlers.findIndex((bw) => bw.name === match.bowler.name);
    if (bwIdx >= 0) match.state.bowlers[bwIdx] = { ...match.bowler };
  }

  private async resolveOverPredictions(
    matchId: string,
    inningsNumber: number,
    overNumber: number,
    overRuns: number,
    overWickets: number
  ): Promise<number> {
    const pending = await this.store.getPendingPredictions(matchId);
    let resolvedCount = 0;

    for (const pred of pending) {
      if (pred.inningsNumber !== inningsNumber || pred.targetOver !== overNumber) continue;

      if (pred.marketType === 'NEXT_OVER_RUNS') {
        const won =
          (pred.selection === 'OVER_8.5' && overRuns >= 9) ||
          (pred.selection === 'UNDER_8.5' && overRuns <= 8);
        const note = `Over ${overNumber} finished with ${overRuns} run${overRuns === 1 ? '' : 's'}.`;
        const resolved = await this.store.resolvePrediction(
          pred.id,
          won ? 'WON' : 'LOST',
          won ? pred.potentialReward : 0,
          note
        );
        if (resolved) {
          await this.store.updateUserPointsAndStats(
            pred.userId,
            won ? pred.potentialReward : 0,
            won ? 1 : 0,
            1
          );
          resolvedCount += 1;
        }
      } else if (pred.marketType === 'NEXT_OVER_WICKET') {
        const wicketFell = overWickets > 0;
        const won =
          (pred.selection === 'YES' && wicketFell) || (pred.selection === 'NO' && !wicketFell);
        const note = `Over ${overNumber} had ${overWickets} wicket${overWickets === 1 ? '' : 's'}.`;
        const resolved = await this.store.resolvePrediction(
          pred.id,
          won ? 'WON' : 'LOST',
          won ? pred.potentialReward : 0,
          note
        );
        if (resolved) {
          await this.store.updateUserPointsAndStats(
            pred.userId,
            won ? pred.potentialReward : 0,
            won ? 1 : 0,
            1
          );
          resolvedCount += 1;
        }
      }
    }

    return resolvedCount;
  }

  private async resolveMatchWinnerPredictions(matchId: string, winner: string): Promise<number> {
    const pending = await this.store.getPendingPredictions(matchId);
    let resolvedCount = 0;

    for (const pred of pending) {
      if (pred.marketType !== 'MATCH_WINNER') {
        // Refund any open over predictions when match ends early
        const resolved = await this.store.resolvePrediction(
          pred.id,
          'REFUNDED',
          pred.stakePoints,
          'Match ended before target over — free points refunded.'
        );
        if (resolved) {
          await this.store.updateUserPointsAndStats(pred.userId, pred.stakePoints, 0, 0);
          resolvedCount += 1;
        }
        continue;
      }

      if (winner === 'TIE') {
        const resolved = await this.store.resolvePrediction(
          pred.id,
          'REFUNDED',
          pred.stakePoints,
          'Match tied — free points refunded.'
        );
        if (resolved) {
          await this.store.updateUserPointsAndStats(pred.userId, pred.stakePoints, 0, 0);
          resolvedCount += 1;
        }
        continue;
      }

      const won = pred.selection === winner;
      const resolved = await this.store.resolvePrediction(
        pred.id,
        won ? 'WON' : 'LOST',
        won ? pred.potentialReward : 0,
        `${winner} won the match.`
      );
      if (resolved) {
        await this.store.updateUserPointsAndStats(
          pred.userId,
          won ? pred.potentialReward : 0,
          won ? 1 : 0,
          1
        );
        resolvedCount += 1;
      }
    }

    return resolvedCount;
  }
}
