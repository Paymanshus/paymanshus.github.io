import type { Metadata } from 'next';
import SoundLab from '@/components/arena/soundlab/SoundLab';
import SiteShell from '@/components/SiteShell';

// Test-only page for comparing arena sound methods. Not linked anywhere and
// kept out of search.
export const metadata: Metadata = {
  title: 'Sound lab',
  robots: { index: false, follow: false },
};

export default function SoundLabPage() {
  return (
    <SiteShell>
      <SoundLab />
    </SiteShell>
  );
}
