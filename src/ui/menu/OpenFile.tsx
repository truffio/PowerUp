import { useRef, useState, type ChangeEvent } from 'react';
import { useClient } from '../../contract/client';

/** A button that opens a game kept as a file. */
export function OpenFile({ onLoaded }: { onLoaded: () => void }) {
  const client = useClient();
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const open = async (event: ChangeEvent<HTMLInputElement>) => {
    const field = event.target;
    const file = field.files?.[0];
    if (!file) return;
    setProblem(null);
    try {
      const result = await client.importGame(await file.text());
      if (result.ok) onLoaded();
      else setProblem(result.message);
    } catch {
      setProblem('This file could not be read. Your saved games are not affected.');
    }
    // So that choosing the same file again is noticed.
    field.value = '';
  };

  return (
    <>
      <button type="button" className="button" onClick={() => input.current?.click()}>Open a file</button>
      <input ref={input} type="file" accept=".json,application/json" hidden aria-label="Saved game file" onChange={(event) => void open(event)} />
      {problem && <p className="note danger menu-wide" role="alert">{problem}</p>}
    </>
  );
}
