import { describe, expect, it } from 'vitest';
// Next.js's own decision function, so the test checks the behavior the
// server applies, not just the shape of the setting.
import { shouldServeStreamingMetadata } from 'next/dist/server/lib/streaming-metadata';
import nextConfig from '../next.config';

// Decision 246: head metadata is never streamed for a request with a user agent.
const USER_AGENTS = {
  googlebot: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  gptbot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
  claudebot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
  perplexitybot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)',
  chrome:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  screamingFrog: 'Screaming Frog SEO Spider/24.3',
};

describe('next.config htmlLimitedBots (decision 246)', () => {
  const setting = nextConfig.htmlLimitedBots;

  it('is set', () => {
    expect(setting).toBeInstanceOf(RegExp);
  });

  for (const [name, ua] of Object.entries(USER_AGENTS)) {
    it(`puts metadata in <head> for ${name}`, () => {
      expect(shouldServeStreamingMetadata(ua, setting!.source)).toBe(false);
    });
  }

  it('control: without the setting, Next.js streams metadata for Googlebot and GPTBot', () => {
    expect(shouldServeStreamingMetadata(USER_AGENTS.googlebot, undefined)).toBe(true);
    expect(shouldServeStreamingMetadata(USER_AGENTS.gptbot, undefined)).toBe(true);
  });
});
