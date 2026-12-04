# Accidental Recipes — Frontend CLAUDE.md

Last updated: 2026-11-05
Last updated: 2026-11-30

> Read this file completely before writing any code, creating any files,
> or running any commands. These are constraints, not suggestions.
> Also read the cross-repo Biga CLAUDE.md in `tedfay/biga-docs`
> (attach that repo to the session when you need it).

---

## Don't skip past blockers

When a verification step, acceptance criterion, or deployment path can't
be satisfied with what's available — don't propose a workaround that
abandons the original goal. "Use curl instead of Claude Chat" is not
equivalent to "Claude Chat works." If the real goal is Claude Chat
connectivity and OAuth is missing, the answer is: name the gap, file a
follow-up ticket, and tell the user the original goal is not yet met.

This applies to:
- Acceptance criteria where one path fails (e.g. "or" criteria — pick the
  intended path, not the easy one)
- Capability gaps in third-party services (auth, protocol versions, rate
  limits) — investigate before assuming, then surface the gap explicitly
- "It works locally" verifications that don't exercise the production path
- Tests passing on a code path that isn't the one production uses

The bar: never report a task as verified when the verification didn't
test the path that matters. If unsure which path matters, ask.

---

## Source Verification

Before proposing architecture or implementation, follow the **Required source verification** gate in [`tedfay/biga-docs` CLAUDE.md](https://github.com/tedfay/biga-docs/blob/main/CLAUDE.md#required-source-verification). Key points for this repo: the MCP server (`tedfay/biga-mcp`) is the data source — inspect it before making claims about available tools or auth behavior; do not infer system-wide absence from this checkout alone; report what was actually verified.

---

## What Biga Is

> Headless moves content to surfaces. Biga makes content intelligent enough
> that it doesn't need scaffolding to be understood when it arrives. The
> intelligence travels with the content through the graph, not around it.

Use this to orient any decision about where logic lives. If it is scaffolding
around content, it is wrong. If it is intelligence inside the content, it
is right.

---

## What this repo is

Next.js frontend for accidentalrecipes.com. Replaces the existing Blogger site.
Deployed to Netlify. Part of the Biga platform — a content intelligence
infrastructure project where content is a typed, enriched data object,
not an HTML document.

This site is the reference implementation of that thesis. It should be
visually and architecturally distinct from a standard recipe site. The
reaction from a developer, SEO professional, or cook encountering it
for the first time should be: "what is this — this is interesting."

---

## Brand system

**Fonts:**
- Inter (400, 500, 600) + system-ui fallback — used throughout
- `font-display` and `font-body` Tailwind classes both resolve to Inter
- Playfair Display was evaluated and dropped — Inter throughout is the decision
- Self-hosted via `next/font/local` in `lib/fonts.ts` (file + OFL license in
  `app/fonts/`). Do not switch back to `next/font/google`: it fetches from
  Google Fonts at build time and broke production builds (vercel/next.js#99114)

**Color tokens** (CSS vars in `:root`, swap automatically for dark mode):
- `canvas` / `canvas-raised` — page and surface backgrounds
- `ink` / `ink-secondary` / `ink-muted` — text hierarchy
- `sage` / `sage-light` / `sage-muted` — accent, links, interactive cues
- `border` / `border-subtle` — dividers, card edges, input borders

**Usage rules:**
- Components use Tailwind classes (`text-ink`, `bg-canvas`, `border-border`)
- Custom CSS uses CSS vars (`var(--color-ink)`)
- Never hardcode hex values in components
- No `dark:` prefix needed for brand colors — CSS vars handle the swap

**WCAG link requirement:**
- Links must use sage accent color, not default blue or muted gray
- Shared link classes in globals.css: `link-underline`, `link-secondary`, `link-content`

**Do not:**
- Use any colors from the 2findmarketing.com palette (Deep Sapphire,
  Signal Green, Accent Orange)
- Add gradients or box shadows
- Use script or decorative fonts
- Hardcode hex values in components — always use Tailwind classes or CSS vars
- Add a dark mode toggle — `prefers-color-scheme` media query only

---

## Stack

- **Framework**: Next.js (App Router)
- **Deploy**: Netlify
- **Data source**: Biga-MCP server only — no direct database access, ever
- **Language**: TypeScript, strict mode
- **Styling**: Tailwind CSS (utility classes only — no custom CSS unless
  absolutely necessary; if added, document with a comment explaining why)
- **Color scheme**: Light default, `prefers-color-scheme: dark` respected throughout

---

## Absolute constraints — do not violate these

**MCP server is the only data source.**
Never query Postgres directly. Never import from Biga Technical.
All data comes through the generic Biga-MCP read tools, called only through
the wrappers in `lib/mcp-client.ts` (step 2g2, 2FI-789):
- `get_content({ id } | { url } | { type, slug })`: one record, as
  `{ record, siteDefaults, references }`. `references` summarizes every record
  this one points to (type, name, url, Wikidata ID, category Terms); pages take
  names and links from it and never look records up themselves (decision 222).
- `search_content({ query?, type?, limit?, linksTo?, notLinksTo? })`: live,
  listed records only, at most 200; each result is
  `{ record, siteDefaults, references }` (decision 237). `linksTo` and
  `notLinksTo` take record ids (decision 207).
- `get_jsonld({ id } | { url } | { type, slug })`: the record's JSON-LD.
- `count_links({ type, sourceType? })`: for each live, listed record of that type, how many
  live, listed records link to it or to anything beneath it (decisions 208, 350); `sourceType`
  counts only linking records of that type (decision 356).

A body `{ error: 'not found' }` throws `McpNotFoundError` (pages answer 404);
any other `error` throws `McpToolError` (pages render `McpError`), decision 230.
The old recipe tools (`get_recipe`, `get_seo_metadata`, `list_ingredients` and
the rest) are retired; a source guard test fails if any file names them.
Client components never import `lib/mcp-client.ts` (it reaches
`node:child_process` through the transport); the browser goes through
`/api/mcp`, which allows only `search_content` and `count_links` (decision 231).

**MCP transport is dual-mode (2FI-100, resolved Session 9).**
- **Production (Netlify):** `MCP_SERVER_URL` set → `lib/mcp-transport.ts`
  calls Railway `/tools/call` endpoint directly via HTTP POST.
- **Local dev:** `MCP_SERVER_URL` not set → `lib/mcp-transport.ts` spawns
  MCP server as a stdio child process.

Server components call `mcp-transport.ts` directly via `mcp-client.ts`.
They do NOT self-fetch through the API route — Netlify serverless
functions cannot reach `localhost`. The `/api/mcp` route exists solely
as a proxy for browser-originated requests from client components.

**Biga-MCP HTTP auth (2FI-205, 2FI-241).**
Both authenticated endpoints require an `x-api-key` header.
- `/tools/call` — per-tool permission map. Read tools accept either
  `MCP_API_KEY_READ` or `MCP_API_KEY_WRITE`; write tools require
  `MCP_API_KEY_WRITE`. The Next.js bridge uses this with the read key.
- `/mcp` (Streamable HTTP, MCP-native clients like Claude Chat) — exposes
  the full toolkit including writes, so requires `MCP_API_KEY_WRITE`.
  Read-only MCP-native sessions are not supported on this path; route
  read-only clients through `/tools/call` instead.
- `/health` — no auth.

Returns 401 when the key is missing or invalid; 403 when a valid key
lacks the required permission level. On the live site a rejected key
does not look like an error: recipe pages show "Page not found" and
Railway logs nothing.

**Credentials: read `docs/secrets.md` first.**
It is the single inventory of every credential, every place it lives
(Railway, Netlify, the Claude Code cloud environment, local files), how
to rotate it, and how to verify it without printing it. Start any
rotation, env var change, or credential audit there. Never build the
list from memory, and never write a credential value into any file,
ticket, or chat. Values live only in the password manager and the
platforms that use them.

**Key files:**
- `lib/mcp-transport.ts` — transport selection (HTTP vs stdio)
- `lib/mcp-client.ts` — typed wrappers, all tool functions
- `app/api/mcp/route.ts` — thin proxy for browser fetches only
- `lib/env.ts` — env validation (skips DATABASE_URL on Netlify)
- `components/McpError.tsx` — error state when MCP unreachable

**Content objects, not pages.**
Components receive typed data objects. They never parse strings to
extract meaning. A recipe is not a blob of text — it has typed fields.
An ingredient is not a string — it has a name, quantity, unit,
preparation note, optional flag, and Wikidata entity link.

**Render what you receive.**
The frontend does not assemble, augment, or infer data. If a field is
null or absent in the MCP response, it is absent from the page. No
fallback content, no placeholder text, no client-side enrichment.

**Null field rule.**
Never render a null value. Never serialize null into JSON-LD. If a field
is null or absent in the MCP response, omit the element entirely — no
empty tags, no blank sections, no placeholder text. Schema.org validators
penalize invalid values; they do not penalize absent optional fields.

**SEO fluff is not load-bearing.**
The headnote/prose is one field among many. Do not design pages around
it as the primary content container. Structured fields come first.

**Unit strings come from the data layer.**
Never hardcode "cups", "tbsp", or other unit strings in components.
Pass them through from the MCP response. This enables a future metric
toggle without component changes.

**No lock-in.**
No vendor-specific APIs, no Anthropic SDK, no platform-specific
features that would prevent the same frontend pattern from being
reproduced on another stack.

**`wikidata_id` is nullable.**
NULL means the ingredient could not be resolved to a Wikidata entity.
It does not mean the data is missing or incomplete. Do not treat null
`wikidata_id` as an error. Do not attempt to resolve it at runtime.

**Wikidata entity validation — P31/P279 required.**
When running the linker, the top result from `wbsearchentities` must be
validated against P31 (instance of) or P279 (subclass of) before
acceptance. Do not write the top result blindly. If validation fails,
write null rather than a wrong entity.

**Biga-MCP lives in its own repo.**
The MCP server is `tedfay/biga-mcp` at `C:\dev\biga-mcp\`. This frontend
repo is a pure consumer — it calls Railway over HTTP. Never edit MCP source
here. Railway auto-deploys `main` of `tedfay/biga-mcp` (2FI-193, 2026-05-18).

**JSONB insertion pattern — `sql.json()` only.**
Always use `sql.json(value)` for JSONB columns in postgres.js tagged
templates. Never use `JSON.stringify(value)::jsonb` — this double-encodes
and stores a JSON string instead of a JSON object/array. Postgres accepts
it silently, but reads return a string instead of a parsed object.
Reference: `execute-import.ts` uses `t.json()`, `backfill-signals.ts`
uses `sql.json()` — both correct. The `::jsonb` cast is unnecessary
when using `sql.json()`.

**Spawned child processes require explicit env passing.**
Any code that spawns a child process must pass `env: { ...process.env }`
in spawn options. Omitting this causes DATABASE_URL and other environment
variables to be absent three layers downstream.

**JSON-LD is injected, not constructed.**
Every page that renders a record (recipe, ingredient, Term) injects the
object returned by `get_jsonld` into `<script type="application/ld+json">`
through `components/JsonLd.tsx`, the only file that writes a JSON-LD script
tag or uses `dangerouslySetInnerHTML` (a test in `components/JsonLd.test.tsx`
enforces this; the `/id/{uuid}` route may name the `application/ld+json`
media type for its response, decision 229). It does not modify the object,
merge additional fields, or construct JSON-LD from `get_content` data
(decision 227). The MCP server owns the JSON-LD shape. `JsonLd` serializes with `serializeJsonLd`
(`lib/json-ld.ts`), which writes every `<` as the JSON Unicode escape
for `<`, so text in a field cannot close the script tag; the parsed
JSON-LD is unchanged. Known gap: Wikidata `sameAs` links not yet present
in output (2FI-124 — parallel track, do not compensate in frontend).

---

## Page attributes from a record (step 2g2, decisions 224 to 226)

Every record page takes these from the record through `lib/record-page.ts`:

| Output | Source |
|--------|--------|
| URL / route | `slug` — always, never derived from title |
| `<title>` tag | titleOverride → title → slug humanized |
| `<h1>` | title → titleOverride → slug humanized |
| `<meta name="description">` | headnote as plain text (Markdown stripped) — omit entirely if null |
| JSON-LD `name` | titleOverride → title |
| JSON-LD `description` | headnote as plain text (Markdown stripped) — omit entirely if null |

**Headnote is Markdown (decided 2026-11-05, 2FI-626; not built yet).**
Prose fields are rendered as Markdown with raw HTML disabled. Internal
links stay relative and open in the same tab; external links open in a
new tab with `rel="noopener noreferrer"` and a visible and screen-reader
indication, set by rule, never by the author. Images need alt text. No
`class`, `id` or `style` from content. Full rule: biga-docs `CLAUDE.md` →
"Decided 2026-11-05". Until this ships, the recipe page prints the
headnote as plain text, so Markdown in a headnote shows up raw.
| Record lookup | `get_content({ url: recordUrlFor(path) })`: the site host plus the page's own path |
| Links to other pages | `pagePath(record.url)`: the path only, so local copies and previews link to themselves |
| `<title>` tag | `seoTitle`, else `name`; the layout adds the site name. No slug fallback |
| `<h1>` | `name` |
| `<meta name="description">` | first present of `metaDescription`, `narrative.description`, `narrative.summary`, `narrative.body`, Markdown stripped. None: `description: null`, so the layout's site description is not inherited (decision 214) |
| Canonical | `record.canonical`, absolute |
| Robots | `record.noindex`, else `siteDefaults.noindex`; true renders `noindex, follow`; otherwise no robots tag |
| JSON-LD | `get_jsonld`, through `<JsonLd>` |

---

## Architecture patterns

**LinkerConfig is domain-agnostic.**
Domain knowledge (known bad mappings, entity type constraints, fallback
strategies) lives in LinkerConfig, not in linker code. The linker itself
is a general-purpose resolution mechanism. Do not embed food-domain
assumptions in the algorithm.

**EnrichmentProvider interface.**
All enrichment sources (Wikidata, USDA FoodData Central, future sources)
will implement a standard EnrichmentProvider interface being formalized
in 2FI-112. Do not build new enrichment scripts outside this pattern
once 2FI-112 is resolved. Wikidata enrichment is the reference
implementation.

---

## Page architecture

### Home — `/`

Recipe grid as primary surface. 56 recipes in catalog as of 2026-04-02.

**Recipe grid**: Default entry point for all audiences. Each card shows
the name, headnote preview (omit if null), ingredient count. No images on
cards. Links to the path of the record's `url`.

**Search**: Single text input. Calls `search_content` with `type: 'Recipe'`
on submit or debounced input. Results replace the grid. Postgres
full-text against titles and headnotes — not semantic search. Do not
describe it as anything more than it is. Empty query: show full grid.
No results: clean empty state, no fallback suggestions.

**Browse by ingredient**: Secondary surface. Lists Entities with
`search_content({ type: 'Entity', limit: 200 })`, grouped under the category
names in each result's `references`, with counts from
`count_links({ type: 'Entity', sourceType: 'Recipe' })`. Filtering sends Entity ids as `linksTo` /
`notLinksTo`. This surface demonstrates the knowledge graph. Keep it visually
secondary to the recipe grid.

The ingredient box narrows the list to ingredients whose name or alternate name contains the text. Return selects the ingredient whose name or alternate name is typed exactly, or the only one whose name or alternate name contains the text; otherwise a message says how many match or that none does (`lib/ingredient-filter.ts`, decisions 300 and 303). Category names match the order list in that file ignoring case, spaces and underscores, and a category not on the list follows the listed ones (decision 299).

Applied filters show in one row under the recipe search box, on mobile and desktop, whenever a filter is applied: each filter is a button with its type and value that removes it, followed by "Clear all", which removes every filter and keeps the recipe search text (`components/AppliedFilters.tsx`, `lib/applied-filters.ts`, decisions 304 and 305). After a removal, focus moves to the next filter, else the previous one, else the recipe search box.

What the home page must NOT have: hero banner, featured recipe carousel,
editorial content, personalization UI (sessionStorage structure may exist
from prior sessions — do not remove it, but do not build UI against it now).

### Recipe — `/recipes/[slug]`

Two MCP calls on page load: `get_content({ url })` and `get_jsonld({ url })`.

Three zones, rendered in this order:

**Primary zone** — `<h1>` title, hero image or styled placeholder,
headnote (if non-null). Hero images not yet populated — render a styled
placeholder that holds the visual weight of the zone. Title overlaid on
placeholder is acceptable. This is an intentional design state, not a bug.
The placeholder component must accept an `imageSrc` prop for future use.

**Structured data zone** — Ingredients and instructions rendered from
typed fields. Each ingredient line shows its stored `text` as authored
(decision 223). Its item's name, category and link come from `references`
through the progressive disclosure below. Instructions
as numbered typed steps, not a prose blob. Design step component with
an empty optional image slot per step — do not render it now.

**Signal zone** — Enrichment confidence, entity resolution count
("X of Y ingredients resolved"), enrichment signals from
`enrichment.signals`. Collapsed by default, user-toggled open.
Uses `aria-expanded` / `aria-controls`. Expansion affordance must be
prominent. A collapsed section that isn't obviously expandable is invisible.

Key meal facts (prep time, cook time, difficulty, dietary highlights):
not in current data shape — omit zone entirely. Do not placeholder.
Design so the zone can be inserted between primary and structured data
zones later without restructuring.

### Browse / index — filterable
Filterable by ingredient entity, category, enrichment confidence.
Session-aware browsing state via `sessionStorage`. Not a static grid.

### Ingredient entity page — `/ingredients/[wikidataId]`
A page for each ingredient (Entity record). The route segment is whatever the
record's url ends with: a Q-number until step 3 (decision 198), or a slug for
the Entities with no Wikidata ID. Shows:
- The name, with alternate names alongside where the record has them
  (e.g. "coriander / cilantro"), both in the same element, not a tooltip
- The Wikidata ID
- The category, named from `references` and linked to its Term page
- All recipes using it: `search_content({ type: 'Recipe', linksTo: [id] })`

This page makes the knowledge graph visible. No other recipe site has it.
Treat it as a first-class deliverable, not an afterthought.

### Term page — `/terms/[slug]` (decisions 202, 228)
The Term's name and the Entities in it
(`search_content({ type: 'Entity', linksTo: [id] })`). `noindex, follow` from
`siteDefaults`; not in the sitemap.

### Author page — `/about/[slug]` (decisions 277, 278)
A Person record's page. Shows the name (H1), the bio (`narrative.body`, rendered as
Markdown by `components/MarkdownBody.tsx`, no raw HTML), the `sameAs` links under
"Other profiles", and the recipes that credit the Person
(`search_content({ type: 'Recipe', linksTo: [id] })`) under "Recipes by {name}".
Indexable unless the record says noindex; in the sitemap. Recipe pages link to it
through a byline taken from the recipe's `references`. No other Person field is
shown until decided.

### Identity route — `/id/[uuid]` (decisions 201, 229)
Reads the record by id with the read key: 303 to its `url`; with no url,
200 with its JSON-LD as `application/ld+json`; drafts, unknown and malformed
ids 404; any other error 500.

---

## Progressive disclosure — Wikidata entity tags

Each ingredient line shows a subtle visual indicator (small dot or tag)
when its `item` is in the record's `references`. On tap or hover, expands to
show: the name, category and Wikidata ID, and a link to the ingredient page
when the summary has a `url`.

A line with no `item`, or whose item is not in `references` (a draft, or an
outside address), renders as plain text. A summary with no `url` gets no
link: never a link built from a missing value such as `/ingredients/null`
(decision 220).

**Accessibility requirements — non-negotiable:**
- Keyboard accessible: focus + Enter/Space triggers disclosure
- `aria-expanded="false"` / `"true"` on the trigger element
- `aria-controls` pointing to the disclosure panel ID
- Disclosure panel has `role="region"` and `aria-label`
- Graceful degradation without JS: render as a link to the entity page

---

## Accessibility — WCAG 2.2 AA (2FI-104)

Design accessible interaction patterns first. Do not add accessibility
attributes to finished components as a second pass.

### Contrast
- 4.5:1 ratio minimum for body text, 3:1 for large text and UI components.
- Also run APCA contrast checks on body text. If something passes WCAG 2.x
  but reads thin, fix the weight or size. Do not just hit the number.

### Focus and keyboard navigation
- **Focus rings**: visible, not suppressed. Use `:focus-visible`, not `:focus`.
- **Focus not obscured** (WCAG 2.2 new): if a sticky header exists, set
  `scroll-padding-top` to prevent focused elements hiding behind it.
- **Keyboard navigation must be fully functional** on all pages, with explicit
  focus management between relationship groups on ingredient entity pages.
- **Label in name**: visible button/link text must match its accessible name.

### Motion
- **`prefers-reduced-motion` is required, not optional.** All motion behind:
  `@media (prefers-reduced-motion: no-preference) { ... }`

### Information density and progressive disclosure
- Ingredient entity pages carry significant information density. Relationship
  groups must be visually separated with a clear hierarchy.
- Use progressive disclosure if a group would otherwise overwhelm the page.

### Unit display
- Build the display layer to accept a unit preference. Toggle UI deferred.

### Regional ingredient names
- Surface regional variants where Wikidata provides them.
  "Cilantro / coriander" is the model. Comprehension issue, not cosmetic.

### Page structure and neurodiversity
- Get to content immediately. No narrative padding before recipe content.
- Steps are discrete chunks, not prose.
- Consistent navigation: no layout shifts between pages.
- UI labels: clear and literal. No jargon. No metaphor in interactive labels.
- Alt text: describe image content. Do not assume cultural context.
- `aria-live="polite"` on any region that updates without page navigation.

---

## Privacy and compliance — GDPR/CCPA (2FI-103)

**Cookie consent banner** — shown on first visit.
- Not a dark pattern. Decline must be as prominent as accept.
- Consent state stored in `localStorage` under key `biga_consent`.
- Shape: `{ analytics: boolean, functional: boolean, personalization: boolean, version: string, timestamp: string }`
- `functional` and `personalization` stubbed as `false` — do not omit them.
- Banner respects `prefers-color-scheme`.

**Analytics events** — only fire when `consent.analytics === true`.
Every event payload must include `consent_given: boolean`.
Event properties use snake_case — BigQuery-bound.

Core events:
- `page_view` — `{ page_type, slug, referrer }`
- `recipe_view` — `{ slug, source }` (source: browse | search | direct)
- `ingredient_entity_click` — `{ ingredient_name, wikidata_id, recipe_slug }`
- `signal_zone_toggle` — `{ state, recipe_slug }` (state: open | close)
- `search_query` — `{ query, result_count }`
- `browse_filter_applied` — `{ filter_type, filter_value }`

**Session state** — `sessionStorage` only. Key: `biga_session`.
Shape: `{ viewed: string[], ingredient_affinity: string[] }`
Clears on tab close. No consent required.

---

## Design references

- **NYT Cooking**: editorial confidence, clean hierarchy, readable type
- **Fastmail**: purposeful, no decorative chrome, actions are obvious
- **Acme Weather**: data-rich but warm — density as a feature, not a problem
- **CHI311**: structured information, navigable by facet

Through-line: information density is a feature. Whitespace creates
hierarchy, not decoration. The site should feel like a tool that
respects the user's intelligence.

---

## Neurodiverse and culturally diverse audiences

- No time-pressure UI patterns
- Consistent navigation structure on every page
- Sufficient whitespace between content zones
- Signal zone toggle reduces visual complexity — secondary purpose beyond
  deferring technical detail
- Ingredient names: canonical alongside colloquial where they differ —
  both visible in same element, not hidden in tooltip
- Unit strings: from data layer only, never hardcoded
- No culturally specific idioms in UI copy

---

## Data population reality — do not treat as bugs

| Field | State | Behavior |
|-------|-------|----------|
| Hero image | Not populated | Styled placeholder, title overlaid |
| Headnote | ~60–70% populated | Omit zone entirely when null |
| Cook time / prep time / difficulty | Not in data shape | Zone omitted entirely |
| Nutrition / dietary / allergy | Not in data shape | Zone omitted entirely |
| Step-level images | Not in data shape | Empty optional slot in step component |
| Wikidata `sameAs` in JSON-LD | From the record's `wikidataId` | Inject what `get_jsonld` returns |
| Content relationships (isPartOf, isBasedOn etc.) | Not yet in data shape | Zone omitted entirely — do not construct from frontend |
| prepTime / cookTime / totalTime | Not yet in data shape | Zone omitted entirely when null |
| JSON-LD `datePublished` | Comes from `created_at`, not the go-live date, until `published_at` ships (decided 2026-11-05, 2FI-626) | Inject what `get_seo_metadata` returns; do not compute a date in the frontend |

---

## Sitemap and IndexNow

**Sitemap** (`app/sitemap.ts`): MCP-driven, lastmod-only.
- Uses `searchContent({ type: 'Recipe', limit: 200 })`: each recipe's `url`, plus `/` and `/ingredients`
- Uses `searchContent({ type: 'Person', limit: 200 })` too: each indexable, self-canonical Person page (decision 277 D)
- A recipe that is noindex, or whose canonical is not its own url, is left out
- Ingredient and Term pages are omitted: they are noindex
- `lastmod` from `dateModified`, else `datePublished`
- **No `changeFrequency` or `priority`** — Google ignores both entirely
- Static entries (`/`, `/ingredients`) use the most recent recipe timestamp
- MCP failures are logged via `console.error`; a failed search leaves out only its own records

**robots.txt** (`app/robots.ts`) — dynamic, environment-aware.
- Uses `siteConfig.url` for the sitemap URL — correct across staging/production
- Do NOT create a `public/robots.txt` — it will shadow the dynamic route

**IndexNow** — proactive URL submission to Bing/Yandex/Seznam/Naver.
- API key file: `public/{key}.txt` (key value = filename without extension)
- Submission library: `lib/indexnow.ts` — fire-and-forget, never throws
- Webhook: `POST /api/indexnow` accepts `{ urls: string[] }`, every entry an
  https URL on this site's host (decision 232), auth via
  `Bearer INDEXNOW_SUBMIT_KEY` header
- MCP hook: `createIndexNowNotifier` in `src/hooks/notify-indexnow.ts` in
  `tedfay/biga-mcp` posts `{ urls }` to the site settings file's `pageHost`
  plus `/api/indexnow` (decision 209), after publish, unpublish and an update
  of a live record. `create_content` does not fire it: new records are drafts
- Config in `lib/site-config.ts` under `indexNow` block

**Env vars for IndexNow:**
- `INDEXNOW_API_KEY` — the key (same value as key filename), set on Netlify
- `INDEXNOW_SUBMIT_KEY` — shared secret for webhook auth, set on both
  Netlify and Railway (MCP server)
- `FRONTEND_URL` is retired: biga-mcp reads the host from its site settings
  file (decision 209). Ted removes the Railway variable after the window.

**For new Biga sites:** generate a UUID key, create `public/{key}.txt`,
set the 2 env vars. No code changes needed.

---

## Deferred — do not build these now

| Ticket | Feature | Notes |
|--------|---------|-------|
| 2FI-101 | "Start Cooking" mode | Step-level timers, decluttered UI |
| 2FI-102 | "What is this?" guided tour | Audience selector with contextual overlays |
| — | Ingredient graph / natural language search | See roadmap doc in Linear |
| 2FI-763 | Identity / login / personalization | Phase 3+. Reader login brings `visibility: private` (members-only content), decided 2026-11-25 |
| — | Metric unit toggle | Structure supports it; UI not required yet |
| — | HTTP MCP transport | **RESOLVED** (2FI-100, Session 9) — Railway + /tools/call |
| — | Static generation / generateStaticParams | HTTP transport resolved; generateStaticParams can now be implemented |
| — | Related recipes | Future rev |
| — | Step-level timer extraction | Future rev |
| TBD | Content relationships display | isPartOf, hasPart, isBasedOn, isRelatedTo — will come from MCP get_relationships tool. Do not construct in frontend. |
| TBD | isBasedOn / isPartOf in JSON-LD | Emitted by `get_jsonld` from the record's derivation and relations. Do not add to frontend JSON-LD construction. |

---

## Related repos

This repo (Next.js frontend):
```
C:\dev\biga\                   ← this repo
├── CLAUDE.md                  ← this file
├── app\                       ← Next.js App Router
└── ...
```

Biga-MCP server (canonical, separate repo — 2FI-193, 2026-05-18):
```
C:\dev\biga-mcp\               ← tedfay/biga-mcp
├── CLAUDE.md                  ← MCP server context
├── src\                       ← TypeScript source
└── dist\                      ← compiled output (gitignored; build locally with npm run build)
```
Railway auto-deploys `main` to project `adequate-renewal`, service `accidental-recipes-mcp`
→ https://mcp.accidentalrecipes.com (the old `accidental-recipes-production.up.railway.app`
host still answers but nothing uses it; 2FI-659)

Related repos (the OneDrive `Biga` folder was removed 2026-10-28):
- `tedfay/biga-docs` — design docs and the cross-repo CLAUDE.md (read this too)
- `tedfay/biga-ingest` — ingestion pipeline (was `biga-technical`) — do not import from it
- The original Blogger export lives in OneDrive at
  `2 Find Marketing/Accidental Recipes/Blogger Takeout` (source data, not in any repo)