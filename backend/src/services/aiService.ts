import { config, hasGeminiKey } from '../config';
import { BallEvent, CommentarySource, MatchRecord, ModerationStatus } from '../types';
import { calculateRunRate, formatOvers } from '../db/seedData';

interface GeminiResult {
  text: string | null;
}

async function callGemini(
  systemInstruction: string,
  userPrompt: string,
  timeoutMs = 2200,
  temperature = 0.6
): Promise<GeminiResult> {
  if (!hasGeminiKey()) {
    return { text: null };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      config.geminiModel
    )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature,
          maxOutputTokens: 220,
        },
      }),
    });

    if (!response.ok) {
      return { text: null };
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    return { text };
  } catch {
    return { text: null };
  } finally {
    clearTimeout(timer);
  }
}

function buildTemplateCommentary(ball: Omit<BallEvent, 'commentary' | 'commentarySource'>, match: MatchRecord): string {
  const pick = (items: string[]) => items[ball.seq % items.length];

  if (ball.isWicket) {
    const templates = [
      `OUT! ${ball.bowler} strikes! ${ball.batter} departs (${ball.wicketType || 'caught'}) and the crowd erupts. ${match.battingTeam} now ${ball.scoreAfter}/${ball.wicketsAfter}.`,
      `Huge breakthrough! ${ball.wicketType || 'Caught'} — ${ball.batter} has to walk back! ${ball.bowler} pumps a fist as the score moves to ${ball.scoreAfter}/${ball.wicketsAfter}.`,
      `GONE! Mistimed shot from ${ball.batter} and ${ball.bowler} gets the reward! Big moment at ${ball.oversDisplay}.`,
    ];
    return pick(templates);
  }

  if (ball.extraType === 'WIDE') {
    return pick([
      `Wide ball! ${ball.bowler} drifts down the leg side, an extra run gifted to ${match.battingTeam}.`,
      `Too wide outside off stump! Umpire stretches both arms. ${ball.scoreAfter}/${ball.wicketsAfter}.`,
    ]);
  }

  if (ball.extraType === 'NO_BALL') {
    return pick([
      `No ball! ${ball.bowler} oversteps the popping crease! ${ball.totalRuns} added and a free hit is on the cards.`,
      `Front-foot no ball called! ${ball.batter} picks up ${ball.runsBatter} off the bat and gets an extra delivery.`,
    ]);
  }

  if (ball.extraType === 'BYE' || ball.extraType === 'LEG_BYE') {
    return `${ball.runsExtras} ${ball.extraType === 'BYE' ? 'bye' : 'leg bye'} taken as the ball rolls past the keeper. Smart running by the pair.`;
  }

  if (ball.runsBatter === 6) {
    return pick([
      `SIX! What a monstrous hit from ${ball.batter}! Clears long-on effortlessly off ${ball.bowler}.`,
      `MAXIMUM! Launched into the stands! ${ball.batter} sends ${ball.bowler} soaring over deep mid-wicket.`,
      `BOOM! Pure timing from ${ball.batter}, sailing way over the rope for six! ${ball.scoreAfter}/${ball.wicketsAfter}.`,
    ]);
  }

  if (ball.runsBatter === 4) {
    return pick([
      `FOUR! Cracked through extra cover by ${ball.batter}! No chance for the sweeper.`,
      `FOUR! Short and punished! ${ball.batter} pulls ${ball.bowler} cleanly to the boundary rope.`,
      `FOUR! Threaded delicately behind point for a crisp boundary. ${match.battingTeam} cruising on ${ball.scoreAfter}/${ball.wicketsAfter}.`,
    ]);
  }

  if (ball.runsBatter === 3) {
    return `Superb placement from ${ball.batter}! Pierces the deep gap and they scamper back for three hard-earned runs.`;
  }

  if (ball.runsBatter === 2) {
    return pick([
      `Driven into the deep by ${ball.batter}, sharp running brings back two easy runs.`,
      `Worked neatly off the pads for a couple. Keeps the scoreboard ticking over.`,
    ]);
  }

  if (ball.runsBatter === 1) {
    return pick([
      `Tucked softly to square leg for a quick single. Strike rotated.`,
      `Pushed to long-on by ${ball.batter}, comfortable single taken.`,
      `Guided to third man for one run. Good cricket.`,
    ]);
  }

  return pick([
    `Dot ball! Tight line from ${ball.bowler}, defended solidly by ${ball.batter}.`,
    `No run. Beaten outside the off stump — excellent delivery from ${ball.bowler}!`,
    `Firmly struck straight to mid-off, no run available.`,
  ]);
}

export async function generateBallCommentary(
  ballDraft: Omit<BallEvent, 'commentary' | 'commentarySource'>,
  match: MatchRecord
): Promise<{ commentary: string; source: CommentarySource }> {
  const fallback = buildTemplateCommentary(ballDraft, match);

  // Use Gemini for impactful balls and periodic variety so commentary feels energetic and never stalls the 3s loop
  const isKeyBall =
    ballDraft.isWicket || ballDraft.runsBatter >= 4 || ballDraft.extraType !== null || ballDraft.seq % 3 === 0;

  if (!hasGeminiKey() || !isKeyBall) {
    return { commentary: fallback, source: 'template' };
  }

  const prompt = [
    `Match: ${match.title} (${match.format}) at ${match.venue}`,
    `Innings: ${match.inningsNumber}, Batting: ${match.battingTeam} (${ballDraft.scoreAfter}/${ballDraft.wicketsAfter} after ${ballDraft.oversDisplay})`,
    match.target ? `Target: ${match.target}` : '',
    `Event: ${ballDraft.bowler} to ${ballDraft.batter} -> tag=${ballDraft.eventTag}, totalRuns=${ballDraft.totalRuns}, runsBatter=${ballDraft.runsBatter}, extra=${ballDraft.extraType || 'none'}, wicket=${ballDraft.isWicket ? ballDraft.wicketType || 'out' : 'no'}.`,
    `Write ONE crisp, exciting TV-style cricket commentary line (max 24 words). Stick strictly to these facts.`,
  ]
    .filter(Boolean)
    .join('\n');

  const res = await callGemini(
    'You are an energetic live cricket commentator for Krikbuzz Live. Output only a single short commentary sentence using strictly the provided ball facts. No hashtags or emojis.',
    prompt,
    1800,
    0.75
  );

  if (res.text) {
    return { commentary: res.text.replace(/^["']|["']$/g, '').trim(), source: 'gemini' };
  }

  return { commentary: fallback, source: 'template' };
}

// Deterministic safety checks run before Gemini and serve as fallback
const BLOCKED_TERMS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'slut',
  'idiot',
  'moron',
  'loser',
  'kill yourself',
  'scam',
  'free crypto',
  'telegram link',
  'whatsapp me',
  'fixed match',
  'match fixing',
  'real money bet',
  'betting link',
  'casino bonus',
  'deposit now',
];

function ruleBasedModeration(message: string): { status: ModerationStatus; reason: string | null } {
  const lower = message.toLowerCase();

  for (const term of BLOCKED_TERMS) {
    if (lower.includes(term)) {
      return {
        status: 'blocked',
        reason: `Blocked by community safety filter (disallowed phrase or spam/betting content).`,
      };
    }
  }

  if (/(https?:\/\/|www\.|t\.me\/|bit\.ly\/)/i.test(message)) {
    return {
      status: 'blocked',
      reason: 'External links are not allowed in live fan chat.',
    };
  }

  if (/(.)\1{7,}/.test(message)) {
    return {
      status: 'blocked',
      reason: 'Message looks like repeated-character spam.',
    };
  }

  const alpha = message.replace(/[^a-zA-Z]/g, '');
  if (alpha.length >= 14) {
    const upper = alpha.replace(/[^A-Z]/g, '').length;
    if (upper / alpha.length > 0.85) {
      return {
        status: 'blocked',
        reason: 'Please avoid shouting in all caps.',
      };
    }
  }

  return { status: 'allowed', reason: null };
}

export async function moderateChatMessage(
  message: string
): Promise<{ status: ModerationStatus; reason: string | null; source: 'gemini' | 'rules' }> {
  const ruleCheck = ruleBasedModeration(message);
  if (ruleCheck.status === 'blocked') {
    return { ...ruleCheck, source: 'rules' };
  }

  if (!hasGeminiKey()) {
    return { status: 'allowed', reason: null, source: 'rules' };
  }

  const res = await callGemini(
    'You are a strict live sports fan chat moderator. Reply ONLY with compact JSON: {"allowed":true,"reason":""} or {"allowed":false,"reason":"short polite reason"}. Block harassment, hate speech, profanity, spam, scams, personal attacks, or real-money gambling solicitation. Friendly sports banter and cheering are allowed.',
    `Moderate this cricket fan chat message: ${JSON.stringify(message)}`,
    2500,
    0.1
  );

  if (res.text) {
    try {
      const cleaned = res.text.replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(cleaned) as { allowed?: boolean; reason?: string };
      if (typeof parsed.allowed === 'boolean') {
        return {
          status: parsed.allowed ? 'allowed' : 'blocked',
          reason: parsed.allowed ? null : parsed.reason || 'Flagged by AI moderation.',
          source: 'gemini',
        };
      }
    } catch {
      // Fallback to rule check if Gemini output wasn't valid JSON
    }
  }

  return { status: 'allowed', reason: null, source: 'rules' };
}

function buildMatchDataContext(match: MatchRecord, recentBalls: BallEvent[]): string {
  const runRate = calculateRunRate(match.runs, match.legalBalls);
  const oversDisplay = formatOvers(match.legalBalls);
  const ballsRemaining = Math.max(0, match.oversLimit * 6 - match.legalBalls);
  const runsNeeded =
    match.target !== null && match.inningsNumber === 2 ? Math.max(0, match.target - match.runs) : null;
  const rrr =
    runsNeeded !== null && ballsRemaining > 0 ? Number(((runsNeeded * 6) / ballsRemaining).toFixed(2)) : null;

  const battersText = match.state.batters
    .map(
      (b) =>
        `- ${b.name}: ${b.runs} (${b.balls} balls, ${b.fours}x4, ${b.sixes}x6, ${
          b.isOut ? `OUT: ${b.dismissalText || 'dismissed'}` : 'NOT OUT'
        })`
    )
    .join('\n');

  const bowlersText = match.state.bowlers
    .map(
      (bw) =>
        `- ${bw.name}: ${formatOvers(bw.legalBalls)} ov, ${bw.runsConceded} runs, ${bw.wickets} wkts`
    )
    .join('\n');

  const recentBallsText = recentBalls
    .slice(-18)
    .map((b) => `${b.oversDisplay} (${b.eventTag}): ${b.bowler} to ${b.batter} — ${b.commentary}`)
    .join('\n');

  const fowText =
    match.state.fallOfWickets.length > 0
      ? match.state.fallOfWickets
          .map((f) => `${f.wicketNumber}-${f.runs} (${f.batter}, ${f.oversDisplay} ov)`)
          .join(', ')
      : 'None yet';

  return JSON.stringify(
    {
      match: match.title,
      format: match.format,
      venue: match.venue,
      status: match.status,
      inningsNumber: match.inningsNumber,
      battingTeam: match.battingTeam,
      bowlingTeam: match.bowlingTeam,
      score: `${match.runs}/${match.wickets}`,
      overs: `${oversDisplay} / ${match.oversLimit}.0`,
      currentRunRate: runRate,
      target: match.target,
      runsNeeded,
      ballsRemaining,
      requiredRunRate: rrr,
      firstInningsSummary: match.firstInningsSummary,
      winner: match.winner,
      resultSummary: match.resultSummary,
      striker: match.striker,
      nonStriker: match.nonStriker,
      currentBowler: match.bowler,
      partnership: {
        runs: match.state.partnershipRuns,
        balls: match.state.partnershipBalls,
      },
      extras: match.state.extras,
      fallOfWickets: fowText,
      battersSummary: battersText,
      bowlersSummary: bowlersText,
      recentBalls: recentBallsText,
    },
    null,
    2
  );
}

function answerFromMatchDataLocally(question: string, match: MatchRecord, recentBalls: BallEvent[]): string {
  const q = question.toLowerCase().trim();
  const oversDisplay = formatOvers(match.legalBalls);
  const runRate = calculateRunRate(match.runs, match.legalBalls);
  const ballsRemaining = Math.max(0, match.oversLimit * 6 - match.legalBalls);
  const runsNeeded =
    match.target !== null && match.inningsNumber === 2 ? Math.max(0, match.target - match.runs) : null;
  const rrr =
    runsNeeded !== null && ballsRemaining > 0 ? Number(((runsNeeded * 6) / ballsRemaining).toFixed(2)) : null;

  // Reject out-of-scope questions strictly
  const outOfScopeKeywords = [
    'weather',
    'rain forecast',
    'ticket',
    'price',
    'salary',
    'net worth',
    'wife',
    'girlfriend',
    'biography',
    'who won the 2011',
    'world cup',
    'ipl 20',
    'president',
    'stock',
    'bitcoin',
    'recipe',
    'betting odds',
    'gambling',
  ];
  if (outOfScopeKeywords.some((k) => q.includes(k))) {
    return "I can only answer using the current live match data for this game. That information isn't available in the match scorecard or ball-by-ball feed.";
  }

  if (q.includes('score') || q.includes('status') || q.includes('winning') || q.includes('summary')) {
    if (match.status === 'COMPLETED' && match.resultSummary) {
      return `Match status: COMPLETED. ${match.resultSummary}. Current innings total is ${match.battingTeam} ${match.runs}/${match.wickets} in ${oversDisplay} overs (RR ${runRate}).`;
    }
    const chaseNote =
      runsNeeded !== null && match.target !== null
        ? ` Target is ${match.target}; ${match.battingTeam} need ${runsNeeded} runs from ${ballsRemaining} balls (RRR ${rrr ?? 0}).`
        : '';
    return `${match.battingTeam} are ${match.runs}/${match.wickets} after ${oversDisplay} overs against ${match.bowlingTeam} (CRR ${runRate}).${chaseNote}`;
  }

  if (q.includes('required') || q.includes('target') || q.includes('need') || q.includes('chase') || q.includes('rrr')) {
    if (match.inningsNumber === 1 || match.target === null) {
      return `This is still the 1st innings (${match.battingTeam} ${match.runs}/${match.wickets} in ${oversDisplay} overs), so no target or required run rate has been set yet.`;
    }
    return `Target is ${match.target}. ${match.battingTeam} need ${runsNeeded} runs from ${ballsRemaining} remaining balls with a required run rate of ${rrr ?? 0} (current run rate: ${runRate}).`;
  }

  if (q.includes('run rate') || q.includes('crr') || q.includes('rate')) {
    const extra = rrr !== null ? ` Required run rate is ${rrr}.` : '';
    return `Current run rate for ${match.battingTeam} is ${runRate} (${match.runs} runs in ${oversDisplay} overs).${extra}`;
  }

  if (q.includes('batter') || q.includes('batsman') || q.includes('batting') || q.includes('crease') || q.includes('striker') || q.includes('top scorer')) {
    const topBatter = [...match.state.batters].sort((a, b) => b.runs - a.runs)[0];
    const sr = (r: number, b: number) => (b > 0 ? ((r / b) * 100).toFixed(1) : '0.0');
    return `At the crease: ${match.striker.name}* ${match.striker.runs} (${match.striker.balls}, SR ${sr(match.striker.runs, match.striker.balls)}) and ${match.nonStriker.name} ${match.nonStriker.runs} (${match.nonStriker.balls}). Current partnership: ${match.state.partnershipRuns} off ${match.state.partnershipBalls} balls.${
      topBatter ? ` Top scorer this innings: ${topBatter.name} with ${topBatter.runs} (${topBatter.balls}).` : ''
    }`;
  }

  if (q.includes('bowler') || q.includes('bowling') || q.includes('wicket')) {
    const bestBowler = [...match.state.bowlers].sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)[0];
    const fow =
      match.state.fallOfWickets.length > 0
        ? ` Fall of wickets: ${match.state.fallOfWickets
            .map((f) => `${f.wicketNumber}-${f.runs} (${f.batter}, ${f.oversDisplay})`)
            .join(', ')}.`
        : ' No wickets have fallen yet in this innings.';
    return `Current bowler: ${match.bowler.name} (${formatOvers(match.bowler.legalBalls)}-${match.bowler.runsConceded}-${match.bowler.wickets}).${
      bestBowler ? ` Leading bowler: ${bestBowler.name} (${bestBowler.wickets}/${bestBowler.runsConceded}).` : ''
    }${fow}`;
  }

  if (q.includes('six') || q.includes('four') || q.includes('boundar')) {
    const totalFours = match.state.batters.reduce((sum, b) => sum + b.fours, 0);
    const totalSixes = match.state.batters.reduce((sum, b) => sum + b.sixes, 0);
    return `In the current innings, ${match.battingTeam} have hit ${totalFours} fours and ${totalSixes} sixes so far.`;
  }

  if (q.includes('last over') || q.includes('recent') || q.includes('last ball') || q.includes('over')) {
    const lastOver = match.state.overSummaries[match.state.overSummaries.length - 1];
    const latestBall = recentBalls[recentBalls.length - 1];
    const parts: string[] = [];
    if (latestBall) {
      parts.push(`Latest ball (${latestBall.oversDisplay}): ${latestBall.commentary}`);
    }
    if (lastOver) {
      parts.push(
        `Last completed over (Over ${lastOver.overNumber} by ${lastOver.bowler}): ${lastOver.runs} runs, ${lastOver.wickets} wicket(s) [${lastOver.balls.join(' ')}].`
      );
    }
    if (parts.length > 0) return parts.join(' ');
    return `The match has just started (${match.runs}/${match.wickets} in ${oversDisplay} overs). Wait for the next delivery!`;
  }

  if (q.includes('extra') || q.includes('wide') || q.includes('no ball')) {
    const ex = match.state.extras;
    const total = ex.wides + ex.noBalls + ex.byes + ex.legByes;
    return `Extras conceded in this innings: ${total} total (wides: ${ex.wides}, no-balls: ${ex.noBalls}, byes: ${ex.byes}, leg-byes: ${ex.legByes}).`;
  }

  if (q.includes('partnership')) {
    return `Current partnership between ${match.striker.name} and ${match.nonStriker.name} is ${match.state.partnershipRuns} runs from ${match.state.partnershipBalls} balls.`;
  }

  if (q.includes('venue') || q.includes('where') || q.includes('stadium')) {
    return `This ${match.format} match (${match.title}) is being played at ${match.venue}.`;
  }

  // Generic grounded fallback
  return `Based on live match data: ${match.battingTeam} are ${match.runs}/${match.wickets} in ${oversDisplay} overs (RR ${runRate}) vs ${match.bowlingTeam} at ${match.venue}. Striker: ${match.striker.name}* ${match.striker.runs}(${match.striker.balls}), Bowler: ${match.bowler.name} (${match.bowler.wickets}/${match.bowler.runsConceded}). Ask about score, run rate, batters, bowlers, wickets, boundaries, extras, or last over for more specifics.`;
}

export async function askMatchAI(
  question: string,
  match: MatchRecord,
  recentBalls: BallEvent[]
): Promise<{ answer: string; source: 'gemini' | 'match-data-engine' }> {
  if (hasGeminiKey()) {
    const context = buildMatchDataContext(match, recentBalls);
    const systemPrompt =
      'You are "Ask the Match AI" inside Krikbuzz Live. Answer the user question STRICTLY and ONLY using the JSON match data provided. NEVER invent facts, outside stats, weather, betting odds, player history, or future outcomes. If the answer is not in the provided match data, reply clearly: "That information is not available in the current live match data." Keep answers concise (2-4 sentences).';

    const res = await callGemini(
      systemPrompt,
      `LIVE MATCH DATA:\n${context}\n\nUSER QUESTION: ${question}`,
      6000,
      0.2
    );

    if (res.text) {
      return { answer: res.text, source: 'gemini' };
    }
  }

  return {
    answer: answerFromMatchDataLocally(question, match, recentBalls),
    source: 'match-data-engine',
  };
}
