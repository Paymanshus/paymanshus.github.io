# Grid Arena (experiment)

The landing page's red horizon grid, turned into a small arena shooter.
Standalone page: open `index.html` in a browser (needs network for Three.js
from jsDelivr and the Google fonts). Not wired into the Next.js site yet.

- Idle: looks like the home hero. The grid ripples from the centre, follows the
  pointer, and a click sends a ring across the floor.
- `Enter the grid` (or `G`): the camera drops to eye level, pillars rise out of
  the grid, waves of drones (red, rush you) and sentinels (white, shoot) spawn.
- WASD/arrows move, Shift sprints, mouse aims (pointer lock, drag-to-look if the
  lock is refused), click fires, Esc pauses, M mutes. Touch: left thumb stick,
  right thumb aims, FIRE button.

Cost: one Three.js module (~170 KB gz from the CDN), no assets, sounds are
synthesised with WebAudio. One full-screen shader plane plus a few dozen line
meshes.

Merging into the site later: the floor shader and pillar/enemy code are plain
Three.js and can move into a client component that replaces `RippleGrid` in
`components/HeroSection.tsx`, loading `three` only on "Enter the grid".
`window.__arena` exposes state for Playwright checks.
