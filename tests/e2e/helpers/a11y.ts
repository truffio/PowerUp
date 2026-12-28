/** The two checks of TO-40.1: axe, and with bigger text that no control is cut off. */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

export type Check = (screen: string) => Promise<void>;

export async function axeProblems(page: Page, screen: string): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((item) => item.impact === 'serious' || item.impact === 'critical')
    .map((item) => `${screen}: ${item.id} (${item.impact}) ${item.nodes.slice(0, 3).map((node) => node.target.join(' ')).join(', ')}`);
}

export async function cutOff(page: Page, screen: string): Promise<string[]> {
  return page.evaluate((where) => {
    const problems: string[] = [];
    const nameOf = (element: Element) => `${element.tagName.toLowerCase()}.${element.classList[0] ?? ''} "${(element.getAttribute('aria-label') ?? element.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 50)}"`;
    const report = (element: Element, what: string) => problems.push(`${where}: ${nameOf(element)} ${what}`);
    const visible = (element: Element) => {
      const box = element.getBoundingClientRect();
      return element.checkVisibility({ checkVisibilityCSS: true }) && box.width > 1 && box.height > 1;
    };

    // Nothing that holds text and controls may scroll or spill sideways.
    if (document.documentElement.scrollWidth > innerWidth + 1) problems.push(`${where}: the page is wider than the screen`);
    for (const box of document.querySelectorAll('.panel-head, .panel-body, .panel-foot, .results-root, .start, .shell-top, .shell-nav, .shell-alerts, .learn-card, .learn-card > :first-child, dialog')) {
      if (visible(box) && box.scrollWidth > box.clientWidth + 1) report(box, `is ${box.scrollWidth - box.clientWidth}px too wide`);
    }

    const controls = [...document.querySelectorAll<HTMLElement>('button, a[href], input:not([type="hidden"]), select, [role="switch"], [role="slider"]')].filter(visible);
    for (const control of controls) {
      // Words that do not fit inside the control.
      if (!(control instanceof HTMLInputElement) && !(control instanceof HTMLSelectElement) && control.clientWidth > 0 && control.scrollWidth > control.clientWidth + 1) report(control, 'has words that do not fit');
      // The map can be moved, so a label beyond its edge can be brought into view.
      if (control.classList.contains('map-label')) continue;
      const box = control.getBoundingClientRect();
      let across = false;
      let down = false;
      for (let parent = control.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        const frame = parent.getBoundingClientRect();
        if (!across && /hidden|clip/.test(style.overflowX) && (box.left < frame.left - 1 || box.right > frame.right + 1)) report(control, `is cut off at the side by ${nameOf(parent)}`);
        if (!down && /hidden|clip/.test(style.overflowY) && (box.top < frame.top - 1 || box.bottom > frame.bottom + 1)) report(control, `is cut off above or below by ${nameOf(parent)}`);
        // Beyond a box that scrolls, the control can be scrolled into view.
        across ||= /auto|scroll/.test(style.overflowX) && parent.scrollWidth > parent.clientWidth;
        down ||= /auto|scroll/.test(style.overflowY) && parent.scrollHeight > parent.clientHeight;
      }
      if (!across && (box.left < -1 || box.right > innerWidth + 1)) report(control, 'is off the side of the screen');
      if (!down && (box.top < -1 || box.bottom > innerHeight + 1)) report(control, 'is off the top or bottom of the screen');
    }

    // In the screen on top, every control can be reached once scrolled to: nothing lies over it.
    const dialog = document.querySelector('dialog[open]');
    for (const control of controls) {
      if (dialog ? !dialog.contains(control) : !control.closest('.app-panel, .learn-card, .shell-top, .shell-nav, .results-root, .start')) continue;
      control.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      // The first line of a link that wraps, not the middle of its outline.
      const box = control.getClientRects()[0];
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      // A screen may lie over the buttons behind it until it is closed.
      if (hit && !control.closest('.app-panel') && hit.closest('.app-panel')) continue;
      if (hit && !control.contains(hit) && !hit.closest('label')?.contains(control)) report(control, `is covered by ${nameOf(hit)}`);
    }

    // With no screen open, the fixed boxes of the frame must not hide a place on the map. Alerts and tips can be dismissed.
    if (!dialog && !document.querySelector('.app-panel')) {
      for (const label of controls.filter((control) => control.classList.contains('map-label'))) {
        const box = label.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        const cover = hit?.closest('[data-guide="sources"], .shell-nav button, .shell-top');
        if (cover) report(label, `is covered by ${nameOf(cover)}`);
      }
    }
    return [...new Set(problems)];
  }, screen);
}
