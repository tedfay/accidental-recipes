import type { NextConfig } from 'next';
import { withSentryConfig } from '@sentry/nextjs';
import bundleAnalyzer from '@next/bundle-analyzer';

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env['ANALYZE'] === 'true',
});

const nextConfig: NextConfig = {
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  /*
   * Title, meta description, robots and canonical go in <head> for every
   * request with a user agent, not only for the crawlers on Next.js's
   * built-in list. Without this, Next.js streams metadata and it can land in
   * <body> depending on timing (decision 246 on the Linear decision log).
   */
  htmlLimitedBots: /.*/,
};

export default withBundleAnalyzer(
  withSentryConfig(nextConfig, {
    /* Source map upload — only runs when SENTRY_AUTH_TOKEN is set (CI). */
    silent: true,
    org: process.env['SENTRY_ORG'],
    project: process.env['SENTRY_PROJECT'],
    widenClientFileUpload: true,
    /* Build-time plugin usage telemetry only; runtime error reporting is unaffected. */
    telemetry: false,
  }),
);
