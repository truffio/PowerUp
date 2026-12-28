// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useUi } from '../../../src/contract/uiState';
import { BuildPanel } from '../../../src/ui/build';
import { change, resetScreens, screenText, show } from './support';

resetScreens();

const option = (id: string) => document.querySelector<HTMLButtonElement>(`[data-guide="option-${id}"]`)!;
const confirm = () => document.querySelector<HTMLButtonElement>('[data-guide="build-confirm"]')!;
const choose = async (id: string) => {
  await waitFor(() => expect(option(id)).toBeTruthy());
  fireEvent.click(option(id));
};
/** The price of the chosen number of units has arrived. */
const ready = (label: string) => waitFor(() => { expect(confirm().textContent).toBe(label); expect(confirm().disabled).toBe(false); });

describe('comparing what a plot allows', () => {
  it('states the plot and offers eight choices with size, site, price, time and carbon', async () => {
    show(<BuildPanel plotId="south-meadow" />);
    await waitFor(() => expect(within(screen.getByRole('group', { name: 'What to build' })).getAllByRole('button')).toHaveLength(8));
    expect(screenText()).toContain('Open land · room for 80 MW · sun: good · wind: fair · no river');
    const solar = option('solar').textContent!;
    for (const part of ['Solar', '20 MW', '★★★', 'Good', '$19M', 'Ready in 1 year', 'CO₂: None']) expect(solar).toContain(part);
    expect(option('gas_cc').textContent).toContain('CO₂: Medium');
    expect(option('coal').textContent).toContain('CO₂: High');
  });

  it('says why a choice is too big or too expensive, and still lets the player open it', async () => {
    const { client } = show(<BuildPanel plotId="south-meadow" />);
    await choose('nuclear_smr');
    expect(option('nuclear_smr').textContent).toContain('Needs room for 300 MW. South Meadow has room for 80 MW.');
    expect(option('battery').textContent).toContain('You need $12M more.');
    expect(option('nuclear_smr').getAttribute('aria-pressed')).toBe('true');
    await waitFor(() => expect(confirm().textContent).toContain('Build nuclear for'));
    expect(confirm().disabled).toBe(true);
    const reason = document.getElementById(confirm().getAttribute('aria-describedby')!)!;
    expect(reason.textContent).toContain('Needs room for 300 MW');
    expect(screen.queryByRole('button', { name: 'Save up for this' })).toBeNull();
    fireEvent.click(confirm());
    expect(client.sent).toEqual([]);
  });

  it('shows price, government share, running cost, energy, cash afterwards and opening date', async () => {
    show(<BuildPanel plotId="south-meadow" />);
    await ready('Build solar for $19M');
    const text = screenText();
    expect(text).toContain('Price $29.7M, government pays $10.4M, you pay $19.3M');
    expect(text).toContain('Running cost about $472,000 a year.');
    expect(text).toContain('Makes about 35,000 MWh a year (estimate). Nothing at night.');
    expect(text).toContain('Cash after building: $19M');
    expect(text).toContain('Opens: 12 October, Year 3');
    expect(text).toContain('Good match for this place.');
  });

  it('explains fuel costs, batteries and a dam with no river', async () => {
    show(<BuildPanel plotId="south-meadow" />);
    await choose('gas_cc');
    await waitFor(() => expect(screenText()).toMatch(/a year, plus about \$\d+ for each MWh it makes/));
    await choose('battery');
    await waitFor(() => expect(screenText()).toContain('It stores electricity but does not make any, and loses some on the way. Your dam already covers most evenings, so a battery helps most when you have more sun or wind than you can use.'));
    await choose('hydro');
    await waitFor(() => expect(screenText()).toContain('There is no river here, so a dam makes nothing.'));
  });

  it('counts units up to the plot limit and offers saving when the cash is short', async () => {
    const { client } = show(<BuildPanel plotId="south-meadow" />);
    await ready('Build solar for $19M');
    expect(screen.getByText('up to 4 here')).toBeTruthy();
    const more = () => screen.getByRole<HTMLButtonElement>('button', { name: 'One more' });
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'One fewer' }).disabled).toBe(true);
    for (let step = 0; step < 3; step += 1) fireEvent.click(more());
    await waitFor(() => expect(screenText()).toContain('Solar, 80 MW'));
    expect(more().disabled).toBe(true);
    await waitFor(() => expect(screenText()).toContain('You need $40M more.'));
    expect(confirm().disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Save up for this' }));
    await waitFor(() => expect(client.sent).toEqual([{ type: 'setSavingsTarget', target: { plotId: 'south-meadow', technologyId: 'solar', units: 4 } }]));
  });

  it('links to what stands on a plot that is not free', async () => {
    show(<BuildPanel plotId="north-ridge" />);
    fireEvent.click(screen.getByRole('button', { name: 'Look at North Ridge wind farm' }));
    expect(useUi.getState().open).toEqual({ panel: 'station', assetId: 'a1' });
    expect(document.querySelector('[data-guide="build-confirm"]')).toBeNull();
  });

  it('marks the control the tutorial points at', async () => {
    useUi.setState({ highlight: 'option-onshore_wind' });
    show(<BuildPanel plotId="south-meadow" />);
    await ready('Build solar for $19M');
    expect(option('onshore_wind').getAttribute('data-highlight')).toBe('true');
    expect(option('solar').hasAttribute('data-highlight')).toBe(false);
    expect(confirm().hasAttribute('data-highlight')).toBe(false);
  });
});

describe('building', () => {
  it('builds a good choice at once and opens the project when it appears', async () => {
    const { client } = show(<BuildPanel plotId="south-meadow" />);
    await ready('Build solar for $19M');
    fireEvent.click(confirm());
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await waitFor(() => expect(screenText()).toContain('Building has started.'));
    expect(client.sent).toEqual([{ type: 'build', plotId: 'south-meadow', technologyId: 'solar', units: 1 }]);
    expect(confirm().disabled).toBe(true);
    change(client, (snapshot) => ({
      projects: [{ id: 'p9', technologyId: 'solar', name: 'South Meadow solar farm', plotId: 'south-meadow', units: 1, ratedMW: 20, startedAtHour: snapshot.hour, opensAtHour: snapshot.hour + 8760, progress: 0 }],
      plots: snapshot.plots.map((plot) => (plot.id === 'south-meadow' ? { ...plot, occupant: { kind: 'project', id: 'p9' } } : plot)),
    }));
    await waitFor(() => expect(useUi.getState().open).toEqual({ panel: 'project', projectId: 'p9' }));
  });

  it('still opens the project when it appears before the command is answered', async () => {
    let answer = () => {};
    const { client } = show(<BuildPanel plotId="south-meadow" />, 'main', (fake) => {
      fake.send = () => new Promise((resolve) => { answer = () => resolve({ ok: true }); });
    });
    await ready('Build solar for $19M');
    fireEvent.click(confirm());
    change(client, (snapshot) => ({
      projects: [{ id: 'p9', technologyId: 'solar', name: 'South Meadow solar farm', plotId: 'south-meadow', units: 1, ratedMW: 20, startedAtHour: snapshot.hour, opensAtHour: snapshot.hour + 8760, progress: 0 }],
      plots: snapshot.plots.map((plot) => (plot.id === 'south-meadow' ? { ...plot, occupant: { kind: 'project', id: 'p9' } } : plot)),
    }));
    await act(async () => answer());
    expect(useUi.getState().open).toEqual({ panel: 'project', projectId: 'p9' });
  });

  it('gives a fair site a short note and no extra step', async () => {
    const { client } = show(<BuildPanel plotId="south-meadow" />);
    await choose('onshore_wind');
    await ready('Build wind for $35M');
    expect(screenText()).toContain('It works here, but other places suit it better.');
    fireEvent.click(confirm());
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await waitFor(() => expect(client.sent).toHaveLength(1));
  });

  it('shows the message of a refusal and changes nothing', async () => {
    show(<BuildPanel plotId="south-meadow" />, 'main', (client) => {
      client.send = async () => ({ ok: false, code: 'occupied', message: 'Something is already there.' });
    });
    await ready('Build solar for $19M');
    fireEvent.click(confirm());
    expect((await screen.findByRole('alert')).textContent).toBe('Something is already there.');
    expect(useUi.getState().open).toBeNull();
    expect(screenText()).not.toContain('Building has started.');
  });
});

describe('a poor site', () => {
  const warn = async () => {
    const view = show(<BuildPanel plotId="town-edge" />);
    await choose('onshore_wind');
    await waitFor(() => expect(confirm().textContent).toContain('Build wind'));
    await waitFor(() => expect(confirm().disabled).toBe(false));
    fireEvent.click(confirm());
    return { ...view, dialog: screen.getByRole('alertdialog') };
  };

  it('explains the consequences before anything is built', async () => {
    const { client, dialog } = await warn();
    expect(client.sent).toEqual([]);
    expect(within(dialog).getByRole('heading', { level: 2 }).textContent).toContain('This is a poor place for a wind farm');
    for (const part of ['Price', 'instead of', 'Neighbours', 'Residents will complain', 'Better place: Riverside Flats', 'it can flood']) {
      expect(dialog.textContent).toContain(part);
    }
  });

  it('leads to the better plot', async () => {
    const { client, dialog } = await warn();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Look at Riverside Flats' }));
    expect(useUi.getState().open).toEqual({ panel: 'build', plotId: 'riverside-flats' });
    expect(client.sent).toEqual([]);
  });

  it('never blocks: the player can build there anyway', async () => {
    const { client, dialog } = await warn();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Build here anyway' }));
    await waitFor(() => expect(client.sent).toEqual([{ type: 'build', plotId: 'town-edge', technologyId: 'onshore_wind', units: 1 }]));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });

  it('can be left without building, by button or Escape', async () => {
    const { client, dialog } = await warn();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.click(confirm());
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(client.sent).toEqual([]);
  });
});
