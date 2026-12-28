import { useEffect, useId, useRef } from 'react';
import './confirm.css';

interface ConfirmProps {
  question: string;
  detail?: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** A question asked inside the page, in place of the browser's own pop-up. Esc answers no. */
export function Confirm({ question, detail, confirmLabel, cancelLabel, onConfirm, onCancel }: ConfirmProps) {
  const questionId = useId();
  const detailId = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  // The safe answer gets the keyboard.
  useEffect(() => cancel.current?.focus(), []);
  return (
    <div
      className="note warning common-confirm" role="alertdialog" aria-labelledby={questionId} aria-describedby={detail ? detailId : undefined}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        onCancel();
      }}
    >
      <p id={questionId}><strong>{question}</strong></p>
      {detail && <p id={detailId}>{detail}</p>}
      <div className="common-confirm-buttons">
        <button type="button" className="button danger" onClick={onConfirm}>{confirmLabel}</button>
        <button type="button" className="button" ref={cancel} onClick={onCancel}>{cancelLabel}</button>
      </div>
    </div>
  );
}
