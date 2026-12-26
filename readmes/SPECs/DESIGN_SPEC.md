# Design Specification

> Living source of truth for the shipped visual system. Update this file whenever the public UI meaningfully changes.

## Current Design Frame

The site is an austere dark portfolio with red used as a precision signal, not a wash. It is route-based rather than tabbed, with four primary sections:

- `hi`
- `experience`
- `what's cooking`
- `thoughts`

The visual mood is still "Austere Neon", but the implementation has settled into something calmer and more editorial than the early stitch explorations.

## Core Principles

- Keep the layout left-governed rather than centered by default.
- Use red to indicate system energy, active state, prompts, and progress. When in doubt about whether to add red somewhere: don't.
- Let typography carry hierarchy; avoid decorative chrome when structure can do the job.
- Preserve a quiet, high-contrast reading experience on blog pages.
- Motion should feel deliberate and fast, never floaty.
- **Dark mode is the primary experience. Light mode is a first-class alternate, not an afterthought** — it is not yet implemented but should be designed toward, not against.

## Color System

Current values come from `app/globals.css`.

| Role | Value | Usage |
| --- | --- | --- |
| Background | `#050505` | Global page background |
| Surface | `#0a0a0a` | Panels, mode containers |
| Border | `#1a1a1a` | Frames, separators |
| Text Primary | `#f5f5f5` | Main foreground |
| Text Secondary | `#8a8a8a` | Muted copy and metadata |
| Brand Red | `#ff2a2a` | Active state, prompts, progress, grid |
| Glow | `rgba(255, 42, 42, 0.15)` | Soft halo only |
| Tron Glow | `rgba(255, 42, 42, 0.3)` | Stronger accent glow only |

### Color rules

- The interface should still read as black/charcoal first, red second.
- Borders and spacing should define surfaces more often than background fills.
- Red should stay sparse enough that the progress bar, prompt, nav indicator, and grid feel intentional.

### Blog figures

Blog posts carry diagrams as inline SVG inside a `.post-figure` panel — bordered
in `#1a1a1a` on `#0a0a0a` surface, with a monospace caption below a top divider.
This reuses the site's frame language rather than introducing a chart aesthetic.

Within a figure, red marks the single quantity the figure exists to show and
nothing else; everything structural is `#242424`/`#2e2e2e` with `#8a8a8a` labels.
That keeps the same "red second" discipline as the rest of the site.

Full conventions, tokens and pipeline constraints: the `blog-figures` skill, or
`readmes/SPECs/BLOG_VISUALS.md` if the skill isn't loaded. Tables, blockquotes
and figures are styled in `app/globals.css` under the blog-post section.

### Blog lead-ins and lists

Bold in post text is Space Grotesk 600 against Lora body. Bold that opens a
paragraph or list item is a lead-in (`lib/blog.ts` tags it): 700 weight, and in
a list item a label-style lead-in ("**Privacy:** …", or a bold-only item) sits on
its own line as a small heading with its colon dropped. Lists keep their markers
(Tailwind's preflight removes them), set small in muted mono so the lead-in text
is what the eye lands on.

### Blog pull quotes and stat callouts

Raw-HTML asides in post markdown, used sparingly (one or two per post) to break
long text runs. Both repeat the text, so they carry `aria-hidden="true"`.

- `<aside class="pull-quote"><p>…</p></aside>` — a verbatim line from the post in
  Instrument Serif italic, under the 120×3px red rule. Kept apart from section
  headings by the serif face.
- `<aside class="post-stat">` with `p.post-stat-figure` (big Space Grotesk
  number, `span.post-stat-to` in red for the result) and `p.post-stat-label`
  (muted mono caption; use `&#8209;` so terms like 4-bit don't break).

## Typography

Current fonts are loaded in `app/layout.tsx`.

| Role | Font | Usage |
| --- | --- | --- |
| Display / UI Sans | Space Grotesk | Hero, headings, UI labels |
| Editorial Accent Serif | Instrument Serif | Thoughts excerpts and selective supporting text |
| Reading Serif | Lora | Thought post body copy |
| Monospace | JetBrains Mono | Nav, metadata, terminal, system labels |

### Forbidden fonts

Do not use: Inter, Plus Jakarta Sans, Outfit, DM Sans, Manrope, Figtree, Sora, Poppins, Nunito, General Sans, Cabinet Grotesk, or any system default. These are explicitly off the table regardless of context.

### Typography rules

- `Instrument Serif` is not the long-form reading face anymore.
  It works as an editorial accent, but it is too stylized for dense body copy at reading sizes.
- Thought post body copy should stay on the reading serif with generous line-height and moderate measure.
- Mono text should remain compact and uppercase only where it improves system tone.
- The hero name should stay heavy, compressed, and sharply tracked.

## Global Layout

- The site uses a shared centered shell with a `max-w-7xl` outer bound (1280px) and route-specific inner measures.
- Layout is 12-column grid with generous gutters.
- All spacing is in multiples of 8px.
- Default alignment is left. Centering is reserved for singular moments of emphasis.
- Hierarchy is established through scale and position, not background color or decoration.
- Home is intentionally fullscreen and non-scrolling.
- Experience and thoughts pages scroll within the same shell.
- The top navigation is always present and anchors the site identity.

## Navigation

Current shipped behavior:

- Left: `PS`
- Right: `hi`, `experience`, `what's cooking`, `thoughts`
- Below `sm` (phones) the third item reads `cooking` and nav tracking drops from `0.28em` to `0.16em`, so all four fit inside the 24px gutters at 375px
- `experience` carries a small dictionary-style `(v)` after it (italic, `0.7em`,
  `text-text-secondary/70`, `aria-hidden`): experience the verb, i.e. go try the
  talking resume, rather than a list of past jobs. Shown from `sm` up only; on
  phones the nav has no room left for it.
- Active route: thin red underline with motion layout transition

Nav should stay light and structural. It is not meant to become a thick masthead.

## Footer

`components/SiteFooter.tsx`, rendered by `SiteShell` on every route **except home**
— the home hero is a fixed-height, non-scrolling composition (`h-screen
overflow-hidden`) and a footer there would be clipped. Home carries a small,
dimmed row of the profile links inside the hero instead (see Home below).

Composition: a hairline `border-t`, then two columns — identity on the left (name
in mono caps, one line of role copy, email), and two link stacks on the right
(site routes + RSS, and external profiles). All links are mono, uppercase, wide
tracking (`0.18em`), `text-text-secondary` resting, `brand-red` on hover, matching
the nav's restraint. No logos, no social icons, no background fill.

The external links carry `rel="me"` — load-bearing for SEO, not decoration: they
are what ties the external profiles to this domain as one identity. They come
from `profileLinks` in `lib/site.ts` (order: GitHub, LinkedIn, X, Kaggle, Hugging
Face), which also feeds `sameAs` in `personJsonLd()`.

## Home / "Hi"

### Current composition

- Two-line hero name:
  `PAYMANSHU`
  `SHARMA`
  Sized `clamp(2.5rem, min(6.5vw, 12vh), 5.75rem)`: big enough to lead, small
  enough that the CTAs below carry the weight.
- Descriptor line:
  `ML Engineer / Product Engineer`
- Two intro lines in the UI sans (Space Grotesk), `max-w-xl`. No serif here.
  - `Stirring the pile until it starts looking right` (`text-base sm:text-lg
    md:text-2xl`, `text-text-primary/80`): the owner's motto, from xkcd 1838. The whole line is
    a link to https://xkcd.com/1838/ styled as plain text (no underline or
    colour change; it only brightens slowly on hover). Use the motto only here.
  - `PS: also open to quick chats, AI-agent first (check the experience out)`
    (`text-sm md:text-base`, `text-text-secondary`), with `experience` linking to
    `/experience`.
- Two CTAs, full width and stacked on phones:
  `Initialize Experience` is the primary: solid `brand-red` with bold near-black
  mono and `glow-box`, white on hover. The only solid red fill on the page.
  `Read Thoughts` is the secondary: smaller, `white/25` outline, red on hover.
- One fixed screen that never scrolls (`.home-screen` on the shell, `h-dvh`).
  Anything added must fit: the `short` (640px high) and `tiny` (460px high)
  variants in `globals.css` tighten the layout, and `tiny` drops the intro lines
  and profile links.
- Profile links pinned to the bottom-left of the hero: mono caps at `0.6rem`,
  `0.18em` tracking, `text-text-secondary/60`, `brand-red` on hover, wrapping on
  phones. Deliberately smaller and dimmer than anything else on the page.

The intro line and profile row are there for search: without them home is ~40
words with no outbound identity links, and Google crawled it but declined to
index it (GSC, Nov 2026). Keep them quieter than the name and
the primary CTA.

### Background system

- The hero uses a fixed layered background.
- `HorizonGrid` draws the floor as a real 3D plane under a perspective camera
  (no CSS transform), so the horizon, fade and ripples stay correct at any size.
- Hover pulses the grid, a click rings out from the cursor, a held press
  draws a ring closing in on the cursor; a tap rings out on phones.
- A neutral dark vignette sits above the grid but remains non-interactive.

### Motion

- Character stagger on initial hero load
- Subtle descriptor and CTA reveal
- Continuous ripple animation in the floor
- Pointer-reactive grid behavior

### Grid Arena (hidden game)

- Entry on the home page is deliberate and unlabelled: hold on the floor
  (~0.8s) or press P, desktop only. The game is an easter egg: the hero's copy
  and buttons never change for it, on `/` or `/arena`.
- `/experience` has an Arena pill left of the mode toggle, invisible until the
  mouse crosses that area (or it gets keyboard focus).
- Black and red only. Hierarchy comes from geometry, not colour: tall pillars
  are hollow red edges; blocks you can stand on carry a dark-red fill and an
  inset outline on top; enemies gain faces as they gain threat (tetrahedron
  swarmer, icosahedron drone, octahedron sentinel, dodecahedron brute); shields
  are a faint geodesic shell; solid red is kept for health and power icons.
- HUD reuses the site's mono uppercase labels; the shield bar is a hollow,
  segmented version of the HP bar; each weapon has its own crosshair shape.
- The Overseer boss is the top of that ladder: a geodesic (detail-1) icosahedron
  with a counter-spinning octahedron shell, three orbiting plates and a solid
  core hanging underneath (its weak spot). Its bar is the only wide bar, top
  centre, with the same hollow segmented strip for its shield.
- Power drops are solid red icons (three rounds, half-cut shield, bolt, blood
  drop, ghost) on a dark hexagon plate that always faces the player, inside a
  turning hexagon and a column of light. The same icon sits by the power's bar
  above the weapon; invulnerable pulses a red frame.
- Medals (`icons.ts`): hexagon badges that stamp in below the crosshair, name
  underneath. Common ones are red line on black; rare ones (quad and up,
  collateral, flawless) are struck solid red with a black drawing.
- Controls are taught with drawings, one at a time: move, aim, shoot. The rest
  is in the pause menu. Banners never say what a wave contains.
- Chain meter, top centre: a big Space Grotesk number with the red multiplier
  and a thin bar to the next tier. It pops on a kill, jumps on a new tier and
  shakes red when a hit breaks it.
- Scoreboard (hold Tab, and atop the pause menu): one mono table, "This run" vs
  "Your best". End screen: the wave reached leads in red and larger than the score
  and time survived, then six stat cells, a red score-over-time
  line with wave ticks (the one red idea), and grey kill bars with an outline
  glyph per enemy.

The home route should feel atmospheric but still disciplined enough that the typography remains dominant.

## Experience

### Current structure

- Pill toggle for `resume`, `chat`, `voice` (full width with equal segments on phones; icons drop under 360px)
- Default mode on route entry: `chat`
- Shared framed panel below the toggle; on phones, picking a mode scrolls the whole panel into view
- Panel height is `80svh`, not `vh`, so it fits inside a phone screen with the browser bars showing

### Resume mode

- The owner's HTML resume (`public/assets/Paymanshu_Sharma_Resume.html`, his own export) in a same-origin iframe sized to its content, so it scrolls with the page instead of as a box inside the panel
- The file is dropped in unchanged; screen-only CSS is injected on load: transparent paper so it sits flush on the panel, 1.12× on wide screens, and reflow on phones (rows wrap, contact separators can break)
- Links inside it open in a new tab (web) or at the top level (mail/phone), never inside the frame
- Red outlined "Get the PDF" action above it, lined up with the resume's own margins — opens the PDF in a new tab, not a download
- The PDF stays at its standalone URL (`paymanshu.com/assets/Paymanshu_Sharma_Resume.pdf`; the old github.io URL redirects) so it can be shared with recruiters and on profiles without exposing the full site
- The iframe is **never** `loading="lazy"`: the panel sits below the fold, and a lazy iframe stayed blank until the visitor happened to scroll

### Chat mode

- Black terminal surface, always dark regardless of any future light-mode toggle
- Monospace throughout — no sans or serif type anywhere in this surface
- Red `>` prompt with glow
- Boot sequence on first load
- Static command map for fast-path commands (`help`, `about`, `skills`, …)
- Free-form questions go to the live LLM backend (`POST /api/chat`, Gemini with BM25 resume context); keyword-matched offline fallback when unreachable or rate-limited
- When no agent is configured for the build, the terminal makes **no request at all** and answers from the cached keyword map. Header reads `[LOCAL MODE] Answering from cached resume data` rather than `[OFFLINE MODE] LLM unavailable` — nothing is broken, so nothing should claim to be
- The `help` free-form line matches what the build can deliver: it promises an LLM answer only when an agent is actually configured
- Keyword patterns use open-ended stems (`\bskill`, not `\bskill\b`) so plurals match. A trailing `\b` silently broke "what are your skills" — the single most likely question, and one the `help` text invites
- `PROCESSING QUERY` pulse line while awaiting the LLM
- Blinking red cursor follows typed text
- Up/Down arrows recall previously submitted commands (shell-style history buffer; consecutive duplicates skipped)
- Touch screens: no autofocus (it would raise the keyboard on page load), and the hidden input is 16px so iOS doesn't zoom the page on focus
- Plain text responses only — no GUI elements, no cards, no markdown rendering, no icons

The chat should feel like Claude Code, Gemini CLI, or a modern TUI program — not a chatbot widget.

### Voice mode

Now a live LiveKit WebRTC session, no longer a scripted demo.

- Connection flow: idle view (`> START VOICE`) → themed mic-permission modal (with animated arrow pointing at the browser prompt) → connecting → live session
- Pre-connection idle view now renders the same particle field behind the START VOICE button in its quiet `idle` state (gentle drift, low-intensity red center), with a single pulsing red dot at the core — "a still surface just before something breaks through it". The field is `pointer-events-none` so it never intercepts the button; amplitude readers are inert (idle drift samples no audio)
- Black canvas field with dense structured particles (squares, crosses, pixels — not organic blobs)
- Audio-reactive states, driven by real amplitude from Web Audio `AnalyserNode`:
  - **User speaking (recording)**: inward contraction, **red** accent at center — red = recording, on-theme with the site. While the mic level is up, thin dotted red rings fall in toward the core (the inward counterpart of the agent's burst), and the status dot swells with the level. The mic is read as RMS on a dB scale so a quiet room reads as zero and speech clearly moves the field
  - **Agent speaking (responding)**: outward expansion proportional to TTS amplitude, **green** accent at center
  - **Thinking**: slow inward spiral, dim amber accent
  - **Idle**: gentle drift, low-intensity red center
- Accent color crossfades gradually between states (no hard color snaps)
- Top-left session status dot + label (listening = red, speaking = green, thinking = amber). LLM fallback and TTS degraded add a 6px amber square next to that label (`title`/`aria-label` = "fallback model" or "fallback voice") — no full-width banner on greeting-turn failover
- While thinking: a rotating quirky-but-not-cartoony verb ("Rummaging…",
  "Cross-referencing…", "Jogging my memory…") pulses under the field —
  Claude Code register, one word picked per thinking episode
- Live rolling monospace transcript below the field: agent lines `#f5f5f5` with red `>` prefix, user lines `#8a8a8a` with `~` prefix. Consecutive STT chunks from one speaker merge into a single flowing line — never bullet-like fragments; a new line starts only on turn change. Model control tokens (`<|…|>`) are stripped
- The live call is one column in normal flow: status row, field (takes the remaining height), reserved thinking line, transcript (fixed height, older lines fade out at the top), disconnect. Nothing is absolutely positioned over anything else, so text can never cover the disconnect control
- No text in the voice views is smaller than 11px or dimmer than `#777`
- TTS down is the one remaining banner: "voice output unavailable — provider limits hit. try the chat tab"
- The mic-permission modal appears only on the first ever connect on a device; afterwards Start Voice connects directly
- `[ ESC TO DISCONNECT ]` in its own row at the bottom — both the key and the label work. Touch screens show `[ END CALL ]` instead

## Thoughts Index

Current list design:

- Large section title
- Serif italic intro sentence
- Post rows with date, title, excerpt, and reading time
- Hover translates the text block slightly and shifts title color toward red

The list should read as a writing archive, not as card-heavy marketing content.

## What's Cooking

A grid of project cards; each card opens into a large detail view that carries the long-form writeup. It is mobile-first, so every decision was checked at 375px before desktop.

### Page and cards

- Header matches Experience: light `text-4xl` title, red mono `// ON THE STOVE RIGHT NOW` eyebrow, then a serif italic intro line
- Grid: 1 column on phones, 2 from `sm`, 3 from `xl`
- Card: square-cornered, hairline frame on `surface`, 16:9 thumbnail, then a mono meta row (`01`, status, date on the right), a light sans title, a 3-line summary, and the links row (`> live`, `> source` plus a GitHub mark) with `[ OPEN ]` on the right
- **Magnet tilt.** The pointer is a magnet and the card a weighted metal plate: the part under the pointer lifts toward the viewer and the opposite edge dips (max 9°, sprung, slight 1.025 scale). The shadow falls away from the lifted side. On touch it follows the finger and settles back on release
- **Lit grid.** A faint grey 24px grid sits behind the card text. On hover the same grid lights soft red in a ~200px circle around the pointer, crossing the thumbnail too, with a very low red wash. It echoes the home horizon grid at a whisper
- Red on a resting card: only the 6px square before `BUILDING`. Hover adds the lit grid and a red title, both transient
- Missing visuals get a placeholder frame, not stock imagery: `[ VISUAL PENDING ]` top-left and the project name in `#2e2e2e` bottom-left

### Detail view (modal)

- Opens by morphing the card itself (shared layout) into a large panel, so the card reads as lifting off the grid toward the viewer. Its contents then rise in with a short stagger
- Sizing: on laptops about 88dvh tall and up to `max-w-6xl`; on phones almost full screen. The panel scrolls inside itself while the page behind is locked
- "Hackerman" kept clean: a mono header path `> ~/cooking/<slug>` (red chevron), `[ ESC ] CLOSE`, grey L-shaped corner ticks like a viewfinder, and a single red scan line that sweeps once on open. Nothing loops
- Body: hero image, then the writeup set in the blog's reading styles (Lora, `.thought-post-content`) in 8 of 12 columns, beside a sticky fact column of hairline-ruled blocks (status, last touched, stack as square mono chips, links)
- Screens: a fixed 16:10 letterboxed stage with square `<` `>` buttons, the caption plus an `NN / NN` counter, and a thumbnail row where the selected thumbnail has a red frame. Native horizontal scrollers are not used anywhere on this page
- Ends with `// END OF FILE`

### Visuals for projects with no UI

Made with the `ps-redblack-visuals` skill at site fidelity: black ground, structural greys, one red idea. CereBro's traces a single r/nvidia opinion in red through a field of 41 into a 23-pro / 18-con ledger, and stays as its detail-view hero after real screenshots arrive. Keep graphic text at 30px or more on the 1200×675 canvas so it stays legible at phone card width.

No demo videos or motion graphics yet; they are a later pass.

## Thought Reading View

### Current reading model

- Narrow editorial column
- Fixed red `2px` progress bar at the top
- Route-based article pages
- Large title, restrained metadata, italic excerpt
- Long-form body set in `Lora`

### Reading rules

- Body measure should stay around a comfortable book/article width, not full-shell width.
- Body serif should prioritize legibility over stylization.
- Paragraph rhythm should be open but not so loose that text loses cohesion.
- Headings can remain sans-serif for contrast.
- Blockquotes should feel quieter and more literary than the terminal surfaces.

### Why the current body style changed

The earlier reading view relied too much on `Instrument Serif`, which behaves more like a display/editorial face than a durable reading face. The current reading view keeps the same dark editorial mood but uses a more legible book serif for article text, closer to the better stitch reading references.

## Motion Guidelines

- **All animations must run at 60fps or be removed. No exceptions.**
- Route-local transitions may fade + translate, but should remain brief.
- Nav indicator motion should stay springy and thin.
- Continuous animation is acceptable only for:
  - hero grid
  - terminal cursor (blink only)
  - voice particle field
- If a motion effect adds latency or makes the interface feel sticky, remove or defer it.

## Public Information Architecture

Public IA currently consists of:

- home hero
- experience route
- what's cooking route
- thoughts index
- thought detail routes
- downloadable/openable PDF asset

Repo-only docs under `readmes/` are not part of the public IA and should not influence visible page chrome or navigation.

## Deployment-Sensitive Design Constraints

Because the site is statically exported for GitHub Pages:

- Every public route must be build-time safe.
- Thought posts must remain renderable from local content files.
- Public assets must live in `public/`.
- Design decisions should avoid depending on a live backend for baseline rendering.

The future FastAPI backend should enhance chat/voice behavior without changing the core visual system or the static readability of the site.

