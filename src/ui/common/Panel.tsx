import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useUi } from '../../contract/uiState';
import { tr } from '../../contract/language';

interface PanelProps {
  title: string;
  subtitle?: ReactNode;
  /** `side` sits beside the map (a sheet at the bottom on narrow or upright screens); `wide` covers it. */
  layout?: 'side' | 'wide';
  footer?: ReactNode;
  onClose?: () => void;
  /** An extra class name, so a screen can adjust its own frame. */
  className?: string;
  /** For a screen with nothing to press inside: lets the keyboard scroll it. */
  textOnly?: boolean;
  children: ReactNode;
}

/** Frame shared by every screen that opens over the map. Positioned by `.app-panel` in App.css. */
export function Panel({ title, subtitle, layout = 'side', footer, onClose, className, textOnly = false, children }: PanelProps) {
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const go = useUi((ui) => ui.go);
  // Moves screen readers and the keyboard into the panel when it opens.
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className={`panel app-panel ${layout}${className ? ` ${className}` : ''}`} aria-labelledby={headingId}>
      <header className="panel-head">
        <div>
          <h2 id={headingId} ref={heading} tabIndex={-1} style={{ outline: 'none' }}>{title}</h2>
          {subtitle !== undefined && <p className="muted">{subtitle}</p>}
        </div>
        <button type="button" className="button" aria-label={tr(`Close ${title}`, `Fermer : ${title}`)} onClick={onClose ?? (() => go(null))}>✕</button>
      </header>
      <div className="panel-body" {...(textOnly ? { tabIndex: 0, role: 'group', 'aria-labelledby': headingId } : {})}>{children}</div>
      {footer !== undefined && <footer className="panel-foot">{footer}</footer>}
    </section>
  );
}
