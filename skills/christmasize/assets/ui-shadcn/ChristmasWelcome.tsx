import { useRef } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

import { christmasStore, welcomeOpen } from '../store';
import { useChristmas } from './useChristmas';

/**
 * The welcome: a plain dialog shown once, the first time Christmas mode is on. It says
 * what has changed and where to turn it off. Nothing snows until "Let it snow" is pressed;
 * closing it any other way (Escape, the close button) counts the same, and then points at
 * the Christmas mode button (the callout in ChristmasModeMenu). "I don't want it" turns
 * Christmas mode off for this person instead; the button in the top bar still turns it on.
 */
export function ChristmasWelcome() {
  const state = useChristmas();
  const startRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog
      open={welcomeOpen(state)}
      onOpenChange={open => {
        if (!open) christmasStore.finishIntro();
      }}
    >
      <DialogContent
        className="sm:max-w-md"
        onOpenAutoFocus={event => {
          event.preventDefault();
          startRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Christmas is here</DialogTitle>
          <DialogDescription>
            The app has dressed up for the season. Snow settles on the screen, a garland hangs
            along the top and there are ornaments to play with. Everything still works as it
            always does, and you can turn the effects off, or play with them, from the snowflake
            button at the top. Have fun, and Merry Christmas!
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={christmasStore.declineIntro}>
            I don&apos;t want it
          </Button>
          <Button ref={startRef} onClick={christmasStore.finishIntro}>
            Let it snow
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
