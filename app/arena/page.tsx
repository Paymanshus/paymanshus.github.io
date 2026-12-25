import type { Metadata } from 'next';
import HeroSection from '@/components/HeroSection';
import SiteShell from '@/components/SiteShell';
import { absoluteUrl, createMetadata } from '@/lib/site';

// A spare address for the home page with its own share card. It shows exactly
// the home hero: the game stays an easter egg (hold the floor, or press P),
// never the call to action. Canonical points home so search sees one page.
export const metadata: Metadata = {
  ...createMetadata({
    title: 'Grid Arena',
    description: 'A tiny arena shooter hidden in the floor of paymanshu.com. Desktop, keyboard and mouse (or keys alone).',
    path: '/arena',
    keywords: ['browser game', 'arena shooter', 'three.js'],
  }),
  alternates: { canonical: absoluteUrl('/') },
};

export default function ArenaPage() {
  return (
    <SiteShell home>
      <HeroSection />
    </SiteShell>
  );
}
