import { useState } from 'react';
import { loadGameConfig } from '../../contract/config';
import { levelName } from '../../contract/names';
import { useUi } from '../../contract/uiState';
import { percent } from '../common';
import { inventedRules, SOURCES, technologyFigures, type Figure, type SourceId } from './figures';
import { tr } from '../../contract/language';

function Label({ sources }: { sources: SourceId[] }) {
  if (sources.length === 0) return <p className="learn-label">{tr('Game assumption', 'Hypothèse du jeu')}</p>;
  return <p className="learn-label learn-reference">{tr('Reference data: ', 'Données de référence : ')}<span lang="en">{sources.map((id) => `${SOURCES[id].name} [${id}]`).join('; ')}</span></p>;
}

function Row({ figure }: { figure: Figure }) {
  return (
    <li>
      <strong>{figure.name}</strong>
      {figure.reference === figure.game
        ? <p>{figure.game}</p>
        : <p>{tr("Before the game's help: ", "Avant l'aide du jeu : ")}{figure.reference}<br />{tr('In this game: ', 'Dans ce jeu : ')}{figure.game}</p>}
      <Label sources={figure.sources} />
      {figure.note && <p className="muted">{figure.note}</p>}
    </li>
  );
}

export function Sources() {
  const detailed = useUi((ui) => ui.settings.detailedFigures);
  const [asked, setAsked] = useState(false);
  const { difficulty } = loadGameConfig();
  return (
    <>
      <p>{tr('Some numbers come from published studies of real power stations, mostly in the United States. Others were chosen to make a good game. Every figure says which.', "Certains chiffres viennent d'études publiées sur de vraies centrales, surtout aux États-Unis. D'autres ont été choisis pour faire un bon jeu. Chaque chiffre le précise.")}</p>
      <div className="note warning">
        <p><strong>{tr(`Game simplifications at the ${difficulty.label} level`, `Simplifications du jeu au niveau ${levelName(difficulty)}`)}</strong></p>
        <p>{tr(`A ${percent(difficulty.capitalSubsidy)} subsidy lowers what you pay for new stations. Real equipment does not cost less.`, `Une subvention de ${percent(difficulty.capitalSubsidy)} réduit ce que vous payez pour les nouvelles centrales. Le vrai matériel ne coûte pas moins cher.`)}</p>
        <p>{difficulty.leadTimeMultiplier === 0.5 ? tr('Building times are halved.', 'La durée des travaux est divisée par deux.') : tr('Building times are shortened.', 'La durée des travaux est raccourcie.')} {tr('Real projects take longer.', 'Les vrais projets prennent plus de temps.')}</p>
      </div>
      {detailed || asked
        ? technologyFigures().map((technology) => (
          <section key={technology.id} className="card" aria-label={technology.name}>
            <h3>{technology.name}</h3>
            <ul className="learn-figures">{technology.figures.map((figure) => <Row key={figure.name} figure={figure} />)}</ul>
          </section>
        ))
        : <button type="button" className="button primary" onClick={() => setAsked(true)}>{tr('Show every figure', 'Montrer tous les chiffres')}</button>}
      <section>
        <h3>{tr('Rules the game made up', 'Règles inventées pour le jeu')}</h3>
        <p className="learn-label">{tr('Game assumption', 'Hypothèse du jeu')}</p>
        <ul>{inventedRules().map((rule) => <li key={rule}>{rule}</li>)}</ul>
      </section>
      <section>
        <h3>{tr('Sources', 'Sources')}</h3>
        <ul className="learn-links">
          {Object.entries(SOURCES).map(([id, source]) => <li key={id}>[{id}] <a href={source.url} target="_blank" rel="noreferrer" lang="en">{source.name}</a></li>)}
        </ul>
      </section>
    </>
  );
}
