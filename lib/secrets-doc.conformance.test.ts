/**
 * Conformance test: docs/secrets.md and .env.example record that the Supabase secret key
 * (SUPABASE_SERVICE_ROLE_KEY) is retired. On 2026-12-01 it was removed from Railway, its one
 * Supabase secret key deleted, the upload code removed from biga-mcp (decision 281, Biga
 * decision log), and the Windows PC's Claude Desktop `biga` entry removed (2FI-792).
 *
 *   npx vitest run lib/secrets-doc.conformance.test.ts
 *
 * Written by Claude chat before implementation. Claude Code adds this file unchanged and does
 * not edit it (biga-docs CLAUDE.md, session discipline item 13). If it looks wrong, raise it.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf-8').replace(/\r\n/g, '\n');
const KEY = 'SUPABASE_SERVICE_ROLE_KEY';
const doc = (): string => read('docs/secrets.md');

describe('docs/secrets.md: the key is recorded as retired', () => {
  it('names the key on exactly six lines: last updated, the retired table, two log rows, two ticket lines', () => {
    const lines = doc()
      .split('\n')
      .filter((l) => l.includes(KEY));
    expect(lines).toEqual([
      "**Last updated:** 2026-12-01 (`SUPABASE_SERVICE_ROLE_KEY` retired and the Windows PC's Claude Desktop `biga` entry removed, 2FI-792)",
      '| `SUPABASE_SERVICE_ROLE_KEY` | Supabase secret key (`sb_secret_…`) for Storage uploads by the image tool, which the cutover removed | 2026-12-01 (2FI-792, decision 281): Railway variable removed, the one Supabase secret key deleted, the upload code removed from biga-mcp. Image uploads return with 2FI-768, which brings its own credential if it needs one. |',
      '| 2026-10-23 | `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `MCP_API_KEY_WRITE`, `MCP_API_KEY_READ` (twice), `INDEXNOW_SUBMIT_KEY` | 2FI-642 |',
      '| 2026-12-01 | `SUPABASE_SERVICE_ROLE_KEY` retired: Railway variable removed, the one Supabase secret key deleted, upload code removed from biga-mcp; Claude Desktop `biga` entry and its `.bak` removed from the Windows PC | 2FI-792 |',
      '- 2FI-215 — Image storage (introduced `SUPABASE_SERVICE_ROLE_KEY` need)',
      "- 2FI-792 — Retired `SUPABASE_SERVICE_ROLE_KEY` and the Windows PC's Claude Desktop `biga` entry",
    ]);
  });

  it('has the "Retired (exists nowhere)" table right before "What reads each credential"', () => {
    expect(doc()).toContain(
      [
        '### Retired (exists nowhere)',
        '',
        '| Name | What it was | Retired |',
        '|---|---|---|',
        '| `SUPABASE_SERVICE_ROLE_KEY` | Supabase secret key (`sb_secret_…`) for Storage uploads by the image tool, which the cutover removed | 2026-12-01 (2FI-792, decision 281): Railway variable removed, the one Supabase secret key deleted, the upload code removed from biga-mcp. Image uploads return with 2FI-768, which brings its own credential if it needs one. |',
        '',
        '---',
        '',
        '## What reads each credential',
      ].join('\n'),
    );
  });

  it('the Claude Desktop row under "Retired locations" records the removal', () => {
    expect(doc()).toContain(
      "| Claude Desktop config (`claude_desktop_config.json`, Windows) | `biga` entry removed 2026-12-01 (2FI-792). It held a `DATABASE_URL` value and the Supabase secret key retired that day; `claude_desktop_config.json.bak`, with an older `DATABASE_URL`, was deleted too. Two lines dated 2026-04-08 in `%APPDATA%\\Claude\\logs\\mcp.log` and `mcp-server-Filesystem.log` hold a `DATABASE_URL` with the password reset on 2026-10-23, so they are dead. Local Biga stays retired (2FI-656); don't add the entry back. |",
    );
    expect(doc()).not.toContain('Still holds a stale `DATABASE_URL`.');
  });

  it('the cross-check now says the Secret keys list must be empty', () => {
    expect(doc()).toContain(
      [
        '- Supabase → Project Settings → API Keys → Secret keys MUST be empty.',
        '  Nothing uses a Supabase secret key since 2026-12-01 (2FI-792); a key',
        '  listed there is unaccounted for.',
        '- `DATABASE_URL` on Railway MUST be the SESSION POOLER URL',
      ].join('\n'),
    );
  });

  it('the rotation log ends with the 2026-12-01 row', () => {
    expect(doc()).toContain(
      [
        '| 2026-10-23 | `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `MCP_API_KEY_WRITE`, `MCP_API_KEY_READ` (twice), `INDEXNOW_SUBMIT_KEY` | 2FI-642 |',
        '| 2026-12-01 | `SUPABASE_SERVICE_ROLE_KEY` retired: Railway variable removed, the one Supabase secret key deleted, upload code removed from biga-mcp; Claude Desktop `biga` entry and its `.bak` removed from the Windows PC | 2FI-792 |',
        '',
        '---',
      ].join('\n'),
    );
  });

  it.each([
    ['the rotation note', 'Railway is the only consumer.'],
    ['the upload check', 'call\n  `update_recipe_image` with `force: false`'],
    ['the bad-key symptom', 'Invalid Compact JWS'],
    ['the "what reads it" row', '`src/storage-client.ts`'],
  ])('%s for the key is gone', (_label, text) => {
    expect(doc()).not.toContain(text);
  });

  it('keeps the general "Supabase key identity" check', () => {
    expect(doc()).toContain('- **Supabase key identity:** compare the start of the value with the');
  });
});

describe('the frontend repo names the key nowhere else', () => {
  it('.env.example says no Supabase secret key exists', () => {
    expect(read('.env.example')).toContain(
      [
        '# Supabase project URL — used to compose public image URLs at read time (2FI-215).',
        '# Format: https://[ref].supabase.co',
        '# Public-safe value. No Supabase secret key exists anywhere since 2026-12-01',
        '# (see docs/secrets.md); never add one to the frontend.',
        'NEXT_PUBLIC_SUPABASE_URL=',
      ].join('\n'),
    );
  });

  it(`only docs/secrets.md, this test and its gate name ${KEY}`, () => {
    const out = execFileSync('git', ['grep', '-l', KEY, '--', '.'], { cwd: ROOT, encoding: 'utf-8' });
    expect(out.trim().split('\n').sort()).toEqual([
      'docs/secrets.md',
      'lib/secrets-doc.conformance.test.ts',
      'scripts/gate-retire-secret-key.sh',
    ]);
  });
});
