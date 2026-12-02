import {
  CandyCane,
  CloudSnow,
  Gift,
  Lightbulb,
  Power,
  Snowflake,
  TreePine,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

import { christmasStore, countdown, type SnowLevel } from '../store';
import { useChristmas, useSnowLevel } from './useChristmas';

/** One line of the panel: an icon, a title with a short description, and its control. */
function Row({
  icon: Icon,
  title,
  description,
  children,
  footer,
  muted = true,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
  muted?: boolean;
}) {
  return (
    <div className={muted ? 'rounded-md bg-muted/60 px-3 py-2.5' : 'px-3 py-2.5'}>
      <div className="flex items-center gap-3">
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-background text-foreground"
          aria-hidden
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium leading-5">{title}</div>
          <div className="text-xs text-muted-foreground">{description}</div>
        </div>
        <div className="flex shrink-0 items-center gap-2">{children}</div>
      </div>
      {footer ? <div className="mt-2.5">{footer}</div> : null}
    </div>
  );
}

/**
 * The Christmas mode button for the top bar: it turns the mode on and off and holds its
 * few settings. After the welcome closes, a callout points at it once, to show where the
 * effects are changed.
 */
export function ChristmasModeMenu() {
  const { available, enabled, piling, blizzard, decorations, lights, ornaments, hintOpen } =
    useChristmas();
  const snow = useSnowLevel();
  const [menuOpen, setMenuOpen] = useState(false);

  // Not offered (the app's own switch for it is off): no button at all.
  if (!available) return null;

  return (
    <Popover open={hintOpen} modal={false}>
      <PopoverAnchor asChild>
        <span className="inline-flex">
          <Popover
            open={menuOpen}
            onOpenChange={open => {
              setMenuOpen(open);
              if (open) christmasStore.closeHint();
            }}
          >
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Christmas mode"
                title="Christmas mode"
                className={enabled ? 'text-primary' : undefined}
              >
                <Snowflake className="size-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-1.5 p-2">
              <Row icon={CandyCane} title="Christmas mode" description={countdown()} muted={false}>
                <Button
                  variant={enabled ? 'outline' : 'default'}
                  size="sm"
                  onClick={() => christmasStore.setEnabled(!enabled)}
                >
                  <Power />
                  {enabled ? 'Turn off' : 'Turn on'}
                </Button>
              </Row>
              {enabled && (
                <>
                  <Separator />
                  <Row
                    icon={CloudSnow}
                    title="Snow"
                    description="How hard it comes down."
                    footer={
                      <ToggleGroup
                        type="single"
                        variant="outline"
                        size="sm"
                        aria-label="Snow"
                        className="w-full bg-background"
                        value={blizzard ? 'blizzard' : snow}
                        onValueChange={value => {
                          if (value === 'blizzard') {
                            // The blizzard takes the whole page: the panel gets out of its way.
                            setMenuOpen(false);
                            christmasStore.setBlizzard(true);
                          } else if (value) {
                            christmasStore.setSnow(value as SnowLevel);
                          }
                        }}
                      >
                        <ToggleGroupItem value="none" className="flex-1">
                          None
                        </ToggleGroupItem>
                        <ToggleGroupItem value="light" className="flex-1">
                          Light
                        </ToggleGroupItem>
                        <ToggleGroupItem value="heavy" className="flex-1">
                          Heavy
                        </ToggleGroupItem>
                        <ToggleGroupItem value="blizzard" className="flex-1">
                          Blizzard
                        </ToggleGroupItem>
                      </ToggleGroup>
                    }
                  >
                    <Label
                      htmlFor="christmas-piling"
                      className="text-xs font-normal text-muted-foreground"
                    >
                      Piling
                    </Label>
                    <Switch
                      id="christmas-piling"
                      checked={piling}
                      onCheckedChange={christmasStore.setPiling}
                    />
                  </Row>
                  <Row icon={TreePine} title="Garland" description="Fresh pine, nothing to vacuum.">
                    <Switch
                      aria-label="Garland"
                      checked={decorations}
                      onCheckedChange={christmasStore.setDecorations}
                    />
                  </Row>
                  <Row
                    icon={Lightbulb}
                    title="Lights"
                    description="Already untangled. You're welcome."
                  >
                    <Switch
                      aria-label="Lights"
                      checked={lights}
                      onCheckedChange={christmasStore.setLights}
                    />
                  </Row>
                  <Row icon={Gift} title="Ornaments" description="They swing as you pass.">
                    <Switch
                      aria-label="Ornaments"
                      checked={ornaments > 0}
                      onCheckedChange={christmasStore.setOrnamentsShown}
                    />
                  </Row>
                  <Row
                    icon={Snowflake}
                    title="Sweep snow"
                    description="Move the mouse fast, or hold Shift."
                  >
                    <Button variant="outline" size="sm" onClick={christmasStore.sweepAll}>
                      Clear all
                    </Button>
                  </Row>
                </>
              )}
            </PopoverContent>
          </Popover>
        </span>
      </PopoverAnchor>
      <PopoverContent
        role="dialog"
        aria-label="Where to change Christmas mode"
        side="bottom"
        align="end"
        sideOffset={12}
        collisionPadding={16}
        className="w-72 border-primary bg-primary p-5 text-primary-foreground"
        onOpenAutoFocus={event => event.preventDefault()}
        onInteractOutside={event => event.preventDefault()}
        onEscapeKeyDown={christmasStore.closeHint}
      >
        <p className="text-base font-semibold">Change it here</p>
        <p className="mt-1.5 text-xs opacity-80">
          Turn the effects off, or change the snow and the ornaments, from this snowflake at any
          time.
        </p>
        <div className="mt-4 flex justify-end">
          <Button variant="secondary" size="sm" onClick={christmasStore.closeHint}>
            Got it
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
