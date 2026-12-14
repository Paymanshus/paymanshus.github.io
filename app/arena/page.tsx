import type { Metadata } from 'next';
import HeroSection from '@/components/HeroSection';
import SiteShell from '@/components/SiteShell';
import { createMetadata } from '@/lib/site';

// A shareable link straight to the game: same hero and floor as the home
// page, with a "Play" call to action in place of the usual links. Browsers
// only allow sound and mouse capture after a click, so the game can't start
// by itself; one click (or P) launches it.
export const metadata: Metadata = createMetadata({
  title: 'Grid Arena',
  description: 'A tiny arena shooter hidden in the floor of paymanshu.com. Desktop, keyboard and mouse (or keys alone).',
  path: '/arena',
  keywords: ['browser game', 'arena shooter', 'three.js'],
});

export default function ArenaPage() {
  return (
    <SiteShell home>
      <HeroSection arena />
    </SiteShell>
  );
}
