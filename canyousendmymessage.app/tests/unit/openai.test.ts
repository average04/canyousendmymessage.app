// tests/unit/openai.test.ts
import { describe, it, expect, vi, afterEach } from 'vitest';
import { classifyWithOpenAI } from '@/lib/moderation/openai';

const fetchMock = vi.fn();

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function mockResponse(scores: Record<string, number>) {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => ({
      results: [
        {
          flagged: false,
          category_scores: scores,
          categories: Object.fromEntries(Object.keys(scores).map((k) => [k, false])),
        },
      ],
    }),
  });
}

describe('classifyWithOpenAI', () => {
  it('returns approve for all-clean scores', async () => {
    process.env.OPENAI_API_KEY = 'sk-test';
    mockResponse({ harassment: 0.01, hate: 0.02, sexual: 0.03 });
    const result = await classifyWithOpenAI('hello, friend');
    expect(result.verdict).toBe('approve');
    expect(result.maxScore).toBeLessThan(0.3);
  });

  it('returns review for borderline scores', async () => {
    process.env.OPENAI_API_KEY = 'sk-test';
    mockResponse({ harassment: 0.5 });
    const result = await classifyWithOpenAI('hmm');
    expect(result.verdict).toBe('review');
  });

  it('returns reject for high scores', async () => {
    process.env.OPENAI_API_KEY = 'sk-test';
    mockResponse({ harassment: 0.95 });
    const result = await classifyWithOpenAI('terrible');
    expect(result.verdict).toBe('reject');
  });

  it('throws on missing API key', async () => {
    delete process.env.OPENAI_API_KEY;
    await expect(classifyWithOpenAI('hi')).rejects.toThrow(/OPENAI_API_KEY/);
  });
});
