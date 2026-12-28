import { useEffect } from 'react';
import { useClient, type GameClient } from '../../contract/client';
import type { Speed } from '../../contract/snapshot';
import { useUi } from '../../contract/uiState';

const PANELS = { p: 'plan', m: 'money', g: 'goals' } as const;
const NOT_TYPING = ['button', 'checkbox', 'radio', 'range', 'file', 'submit', 'reset', 'color'];
/** Things that Space presses when they have the keyboard. */
const PRESSABLE = 'button, a[href], summary, input, [role="button"], [role="switch"], [role="tab"]';

const isTyping = (element: Element | null): boolean => element !== null && (
  element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement
  || (element instanceof HTMLInputElement && !NOT_TYPING.includes(element.type))
  || element.closest('[contenteditable]:not([contenteditable="false"])') !== null
);

/** Space pause or resume, 1 2 3 speed, P M G open and close screens, Esc closes. */
function listen(client: GameClient): () => void {
  let resume: Speed = client.getSnapshot()?.speed || 1;
  const remember = () => { resume = client.getSnapshot()?.speed || resume; };
  const unsubscribe = client.subscribe(remember);
  // What was last clicked or tapped. Space on it means "pause", not "click it again";
  // a control reached with the Tab key is pressed by Space as usual.
  let clicked: Node | null = null;
  let usedSpace = false;

  const pointerdown = (event: Event) => { clicked = event.target as Node; };
  const keydown = (event: KeyboardEvent) => {
    if (event.key === 'Tab') clicked = null;
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const focused = document.activeElement;
    if (isTyping(focused)) return;
    const ui = useUi.getState();
    // Time stays stopped while the menu is open.
    const timeLocked = ui.open?.panel === 'menu';
    const key = event.key.toLowerCase();
    if (key === ' ') {
      const control = focused?.closest(PRESSABLE);
      if (control && !(clicked && control.contains(clicked))) return;
      event.preventDefault();
      usedSpace = true;
      const speed = client.getSnapshot()?.speed;
      if (!event.repeat && !timeLocked && speed !== undefined) client.setSpeed(speed === 0 ? resume : 0);
    } else if (key === '1' || key === '2' || key === '3') {
      if (!timeLocked) client.setSpeed(Number(key) as Speed);
    } else if (key === 'p' || key === 'm' || key === 'g') {
      const panel = PANELS[key];
      if (!event.repeat) ui.go(ui.open?.panel === panel ? null : { panel });
    } else if (key === 'escape' && ui.open) {
      event.preventDefault();
      ui.go(null);
    }
  };
  // Some browsers press the focused button when Space is let go.
  const keyup = (event: KeyboardEvent) => {
    if (event.key !== ' ' || !usedSpace) return;
    usedSpace = false;
    event.preventDefault();
  };

  window.addEventListener('pointerdown', pointerdown, true);
  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup, true);
  return () => {
    unsubscribe();
    window.removeEventListener('pointerdown', pointerdown, true);
    window.removeEventListener('keydown', keydown);
    window.removeEventListener('keyup', keyup, true);
  };
}

export function useShortcuts(): void {
  const client = useClient();
  useEffect(() => listen(client), [client]);
}
