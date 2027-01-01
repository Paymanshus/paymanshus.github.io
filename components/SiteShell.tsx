import type { ReactNode } from 'react';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import { cn } from '@/lib/utils';

type SiteShellProps = {
  children: ReactNode;
  home?: boolean;
  mainClassName?: string;
};

export default function SiteShell({ children, home = false, mainClassName }: SiteShellProps) {
  return (
    <div className={cn(
        'flex flex-col',
        // dvh, not vh: on phones 100vh is taller than the visible area, which
        // left the page a few pixels scrollable. Clip, unlike hidden, can't be
        // scrolled by focus or text selection either.
        home ? 'home-screen h-dvh overflow-clip tiny:[&>nav]:py-3' : 'min-h-screen',
      )}>
      <SiteHeader />
      <main className={cn('relative flex-1', home && 'min-h-0', mainClassName)}>{children}</main>
      {/* The home route is a fixed-height, non-scrolling hero — a footer there
          would be clipped by `overflow-hidden`. Its identity links live in the
          Person JSON-LD instead. */}
      {home ? null : <SiteFooter />}
    </div>
  );
}
