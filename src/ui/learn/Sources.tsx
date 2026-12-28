import { useState } from 'react';
import { loadGameConfig } from '../../contract/config';
import { useUi } from '../../contract/uiState';
import { percent } from '../common';
import { inventedRules, SOURCES, technologyFigures, type Figure, type SourceId } from './figures';

function Label({ sources }: { sources: SourceId[] }) {
  if (sources.length === 0) return <p className="learn-label">Game assumption</p>;
  return <p className="learn-label learn-reference">Reference data: {sources.map((id) => `${SOURCES[id].name} [${id}]`).join('; ')}</p>;
}

function Row({ figure }: { figure: Figure }) {
  return (
    <li>
      <strong>{figure.name}</strong>
      {figure.reference === figure.game
        ? <p>{figure.game}</p>
        : <p>Before the game's help: {figure.reference}<br />In this game: {figure.game}</p>}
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
      <p>Some numbers come from published studies of real power stations, mostly in the United States. Others were chosen to make a good game. Every figure says which.</p>
      <div className="note warning">
        <p><strong>Game simplifications at the {difficulty.label} level</strong></p>
        <p>A {percent(difficulty.capitalSubsidy)} subsidy lowers what you pay for new stations. Real equipment does not cost less.</p>
        <p>{difficulty.leadTimeMultiplier === 0.5 ? 'Building times are halved.' : 'Building times are shortened.'} Real projects take longer.</p>
      </div>
      {detailed || asked
        ? technologyFigures().map((technology) => (
          <section key={technology.id} className="card" aria-label={technology.name}>
            <h3>{technology.name}</h3>
            <ul className="learn-figures">{technology.figures.map((figure) => <Row key={figure.name} figure={figure} />)}</ul>
          </section>
        ))
        : <button type="button" className="button primary" onClick={() => setAsked(true)}>Show every figure</button>}
      <section>
        <h3>Rules the game made up</h3>
        <p className="learn-label">Game assumption</p>
        <ul>{inventedRules().map((rule) => <li key={rule}>{rule}</li>)}</ul>
      </section>
      <section>
        <h3>Sources</h3>
        <ul className="learn-links">
          {Object.entries(SOURCES).map(([id, source]) => <li key={id}>[{id}] <a href={source.url} target="_blank" rel="noreferrer">{source.name}</a></li>)}
        </ul>
      </section>
    </>
  );
}
