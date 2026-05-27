// lib/moderation/openai.ts
export type ModerationVerdict = 'approve' | 'review' | 'reject';

export interface ModerationResult {
  verdict: ModerationVerdict;
  maxScore: number;
  rawScores: Record<string, number>;
}

const REVIEW_THRESHOLD = 0.3;
const REJECT_THRESHOLD = 0.85;

export async function classifyWithOpenAI(text: string): Promise<ModerationResult> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY environment variable is required');
  }

  const res = await fetch('https://api.openai.com/v1/moderations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ model: 'omni-moderation-latest', input: text }),
  });

  if (!res.ok) {
    throw new Error(`OpenAI moderation HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    results: Array<{ category_scores: Record<string, number> }>;
  };

  const scores = data.results[0]?.category_scores ?? {};
  const maxScore = Math.max(0, ...Object.values(scores));

  let verdict: ModerationVerdict = 'approve';
  if (maxScore >= REJECT_THRESHOLD) verdict = 'reject';
  else if (maxScore >= REVIEW_THRESHOLD) verdict = 'review';

  return { verdict, maxScore, rawScores: scores };
}
