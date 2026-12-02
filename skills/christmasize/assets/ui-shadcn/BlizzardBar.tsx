import { Wind } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';

import { Button } from '@/components/ui/button';

import { christmasConfig } from '../config';
import { christmasStore } from '../store';
import { BlizzardFarewell } from './BlizzardFarewell';

/**
 * The way out of the blizzard: a small bar at the bottom of the window, in front of the
 * page as it comes apart. The button or Escape ends the blizzard and the app is back as it
 * was. It is added to the end of <body> with the same z-index as the blizzard's copy of the
 * page, which is what keeps it in front of that copy.
 * `cleared`: nothing is left on the page, so it says the only thing left to say.
 */
export function BlizzardBar({ cleared }: { cleared: boolean }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') christmasStore.setBlizzard(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return createPortal(
    <>
      {cleared && <BlizzardFarewell />}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-6 flex justify-center"
        style={{ zIndex: christmasConfig.zIndex }}
      >
        <div
          role="status"
          className="pointer-events-auto flex items-center gap-3 rounded-xl border bg-background py-2 pl-4 pr-2 text-foreground shadow-lg"
        >
          <Wind className="size-4 text-muted-foreground" aria-hidden />
          <span className="text-sm font-medium">Blizzard</span>
          <Button size="sm" autoFocus onClick={() => christmasStore.setBlizzard(false)}>
            Switch off blizzard
          </Button>
        </div>
      </div>
    </>,
    document.body
  );
}
