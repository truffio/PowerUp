import { useSnapshot } from '../../contract/client';
import { Panel, useAnswer } from '../common';
import './goals.css';
import { tr } from '../../contract/language';

export function GoalsPanel() {
  const snapshot = useSnapshot();
  const { answer, error } = useAnswer({ type: 'goals' });
  if (!snapshot) return null;
  const needed = answer?.monthsNeeded ?? 12;
  const done = Math.max(0, Math.min(needed, answer?.monthsInARow ?? 0));
  return (
    <Panel title={tr('Goals', 'Objectifs')} layout="wide" textOnly subtitle={tr(`Meet every goal for ${needed} months in a row to win.`, `Pour gagner, atteignez tous les objectifs pendant ${needed} mois de suite.`)}>
      <div className="goals-root">
        {error && <p className="note warning">{tr('The goals cannot be shown right now.', "Les objectifs ne peuvent pas être affichés pour l'instant.")}</p>}
        {!answer && !error && <p className="muted">{tr('Checking…', 'Vérification…')}</p>}
        {answer && (
          <>
            <ul className="goals-list">
              {answer.goals.map((goal) => (
                <li key={goal.id} className={goal.met ? 'goals-goal goals-met' : 'goals-goal'}>
                  <span className="goals-mark" aria-hidden="true">{goal.met ? '✓' : '✗'}</span>
                  <div>
                    <h3>{goal.title}</h3>
                    <p><strong>{goal.met ? tr('Met:', 'Atteint :') : tr('Not met:', 'Pas atteint :')}</strong> {goal.status}</p>
                    <p className="muted">{tr('Goal: ', 'Objectif : ')}{goal.target}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div>
              <p><strong>{tr(`Months in a row with all goals met: ${done} of ${needed}`, `Mois de suite avec tous les objectifs atteints : ${done} sur ${needed}`)}</strong></p>
              <ol className="goals-months" aria-hidden="true">
                {Array.from({ length: needed }, (_, index) => (
                  <li key={index} className={index < done ? 'goals-done' : undefined}>{index < done ? '✓' : index + 1}</li>
                ))}
              </ol>
            </div>
            {answer.reset && <p className="note warning">{answer.reset}</p>}
            <p className="note"><strong>{tr('Next step:', 'Prochaine étape :')}</strong> {answer.nextStep}</p>
          </>
        )}
      </div>
    </Panel>
  );
}
