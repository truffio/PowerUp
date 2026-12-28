import { useSnapshot } from '../../contract/client';
import { Panel, useAnswer } from '../common';
import './goals.css';

export function GoalsPanel() {
  const snapshot = useSnapshot();
  const { answer, error } = useAnswer({ type: 'goals' });
  if (!snapshot) return null;
  const needed = answer?.monthsNeeded ?? 12;
  const done = Math.max(0, Math.min(needed, answer?.monthsInARow ?? 0));
  return (
    <Panel title="Goals" layout="wide" textOnly subtitle={`Meet every goal for ${needed} months in a row to win.`}>
      <div className="goals-root">
        {error && <p className="note warning">The goals cannot be shown right now.</p>}
        {!answer && !error && <p className="muted">Checking…</p>}
        {answer && (
          <>
            <ul className="goals-list">
              {answer.goals.map((goal) => (
                <li key={goal.id} className={goal.met ? 'goals-goal goals-met' : 'goals-goal'}>
                  <span className="goals-mark" aria-hidden="true">{goal.met ? '✓' : '✗'}</span>
                  <div>
                    <h3>{goal.title}</h3>
                    <p><strong>{goal.met ? 'Met' : 'Not met'}:</strong> {goal.status}</p>
                    <p className="muted">Goal: {goal.target}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div>
              <p><strong>Months in a row with all goals met: {done} of {needed}</strong></p>
              <ol className="goals-months" aria-hidden="true">
                {Array.from({ length: needed }, (_, index) => (
                  <li key={index} className={index < done ? 'goals-done' : undefined}>{index < done ? '✓' : index + 1}</li>
                ))}
              </ol>
            </div>
            {answer.reset && <p className="note warning">{answer.reset}</p>}
            <p className="note"><strong>Next step:</strong> {answer.nextStep}</p>
          </>
        )}
      </div>
    </Panel>
  );
}
