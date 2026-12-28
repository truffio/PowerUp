// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EXAMPLE_HOUR } from '../../../src/contract/fixtures';
import { useUi } from '../../../src/contract/uiState';
import { longDate } from '../../../src/ui/common';
import { StationPanel } from '../../../src/ui/station';
import { changeStation, resetScreens, screenText, show } from './support';

resetScreens();

const guided = (name: string) => document.querySelector<HTMLElement>(`[data-guide="${name}"]`)!;
const loaded = () => screen.findByText('Running cost');
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('what a station does', () => {
  it('gives output as a part of the maximum, with cost, carbon and the last year', async () => {
    show(<StationPanel assetId="coal-plant" />);
    await loaded();
    const text = screenText();
    expect(text).toContain('30 MW of 100 MW at most');
    expect(text).toContain('about $1.4M last month');
    expect(text).toContain('29 tonnes an hour (most in the valley)');
    expect(text).toContain('ran at 25% of maximum');
  });

  it('opens the forecast', async () => {
    show(<StationPanel assetId="coal-plant" />);
    await loaded();
    press('See the winter forecast');
    expect(useUi.getState().open).toEqual({ panel: 'plan' });
  });
});

describe('limiting a station', () => {
  it('moves in 10 MW steps and is applied with a button, after a warning', async () => {
    const { client } = show(<StationPanel assetId="coal-plant" />);
    await loaded();
    const slider = screen.getByRole<HTMLInputElement>('slider', { name: 'Limit how much it runs' });
    expect([slider.min, slider.max, slider.step, slider.value]).toEqual(['0', '100', '10', '100']);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Set limit' }).disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Raise the limit by 10 MW' }).disabled).toBe(true);
    press('Lower the limit by 10 MW');
    press('Lower the limit by 10 MW');
    expect(screenText()).toContain('Up to 80 MW');
    expect(screenText()).toContain('a low limit may cause a shortage');
    expect(client.sent).toEqual([]);
    press('Set limit');
    await waitFor(() => expect(client.sent).toEqual([{ type: 'setLimit', assetId: 'coal-plant', limitMW: 80 }]));
  });

  it('takes a value from the slider and shows the limit in force', async () => {
    const { client } = show(<StationPanel assetId="coal-plant" />);
    await loaded();
    changeStation(client, 'coal-plant', { limitMW: 60 });
    await waitFor(() => expect(screenText()).toContain('Limited to 60 MW'));
    fireEvent.change(screen.getByRole('slider'), { target: { value: '0' } });
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Lower the limit by 10 MW' }).disabled).toBe(true);
    press('Set limit');
    await waitFor(() => expect(client.sent).toEqual([{ type: 'setLimit', assetId: 'coal-plant', limitMW: 0 }]));
  });
});

describe('pausing and restarting', () => {
  it('shows the saving, the 30 days and the shortage before pausing', async () => {
    const { client } = show(<StationPanel assetId="coal-plant" />);
    await loaded();
    expect(screenText()).toContain('Saves about $4.3M a year.');
    expect(screenText()).toContain('starting again takes 30 days');
    expect(screenText()).toContain('Pausing it now could cause a shortage of up to about 45 MW');
    press('Pause this station');
    await waitFor(() => expect(client.sent).toEqual([{ type: 'mothball', assetId: 'coal-plant' }]));
  });

  it('starts a paused station again, giving the date', async () => {
    const { client } = show(<StationPanel assetId="coal-plant" />, 'shortage');
    await loaded();
    expect(screenText()).toContain('Paused');
    expect(screenText()).toContain('Nothing (0 of 100 MW at most)');
    await waitFor(() => expect(screenText()).toContain(`it can run again from ${longDate(EXAMPLE_HOUR + 30 * 24)}`));
    expect(screen.queryByRole('button', { name: 'Pause this station' })).toBeNull();
    expect(screen.queryByRole('slider')).toBeNull();
    press('Start it again');
    await waitFor(() => expect(client.sent).toEqual([{ type: 'reactivate', assetId: 'coal-plant' }]));
  });

  it('shows when a restarting station is ready', async () => {
    const { client } = show(<StationPanel assetId="coal-plant" />, 'shortage');
    changeStation(client, 'coal-plant', { status: 'reactivating', reactivatesAtHour: EXAMPLE_HOUR + 240 });
    await loaded();
    expect(screenText()).toContain('Restarting');
    expect(screenText()).toContain(`It can run again from ${longDate(EXAMPLE_HOUR + 240)}`);
    expect(screen.queryByRole('button', { name: 'Start it again' })).toBeNull();
  });
});

describe('closing for good', () => {
  const open = async (example: 'main' | 'busy' = 'main') => {
    const view = show(<StationPanel assetId="coal-plant" />, example);
    await loaded();
    press('Close for good');
    return view;
  };

  it('asks again, with the cost, the effect and that it cannot be undone', async () => {
    const { client } = await open();
    const card = screen.getByRole('region', { name: 'Close Coal plant for good?' });
    for (const part of ['Closing costs $5M.', 'It cannot be undone.', 'would cause a shortage of up to about 45 MW', 'Winter evenings would be up to 45 MW short.']) {
      expect(card.textContent).toContain(part);
    }
    expect(client.sent).toEqual([]);
    press('Keep it open');
    expect(screen.queryByRole('region', { name: 'Close Coal plant for good?' })).toBeNull();
    expect(client.sent).toEqual([]);
  });

  it('closes now', async () => {
    const { client } = await open();
    press('Close now');
    await waitFor(() => expect(client.sent).toEqual([{ type: 'retire', assetId: 'coal-plant', atHour: null }]));
  });

  it('closes in some months, on the same day of the month', async () => {
    const { client } = await open();
    press('Close on a date');
    const dates = screen.getByRole('group', { name: 'When to close' });
    expect(within(dates).getAllByRole('button').map((button) => button.textContent)).toEqual([
      'In 3 months: 12 January, Year 3', 'In 6 months: 12 April, Year 3', 'In 12 months: 12 October, Year 3',
    ]);
    press(/In 12 months/);
    await waitFor(() => expect(client.sent).toEqual([{ type: 'retire', assetId: 'coal-plant', atHour: EXAMPLE_HOUR + 8760 }]));
  });

  it('closes when a project opens', async () => {
    const { client } = await open('busy');
    const project = client.getSnapshot()!.projects[0];
    press('Close on a date');
    press(/When South Meadow solar farm opens/);
    await waitFor(() => expect(client.sent).toEqual([{ type: 'retire', assetId: 'coal-plant', atHour: project.opensAtHour }]));
  });

  it('shows a planned closure and can call it off', async () => {
    const { client } = show(<StationPanel assetId="coal-plant" />);
    changeStation(client, 'coal-plant', { retiresAtHour: EXAMPLE_HOUR + 8760 });
    await loaded();
    expect(screenText()).toContain('This station will close for good on 12 October, Year 3.');
    press('Keep it open');
    await waitFor(() => expect(client.sent).toEqual([{ type: 'keepOpen', assetId: 'coal-plant' }]));
  });

  it('offers nothing more for a closed station', () => {
    const { client } = show(<StationPanel assetId="coal-plant" />);
    changeStation(client, 'coal-plant', { status: 'retired', outputMW: 0 });
    expect(screenText()).toContain('closed for good');
    expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Close Coal plant']);
  });

  it('shows a refusal and keeps the question open', async () => {
    show(<StationPanel assetId="coal-plant" />, 'main', (client) => {
      client.send = async () => ({ ok: false, code: 'too_expensive', message: 'You need $5M to close it.' });
    });
    await loaded();
    press('Close for good');
    press('Close now');
    expect((await screen.findByRole('alert')).textContent).toBe('You need $5M to close it.');
    expect(screen.getByRole('button', { name: 'Close now' })).toBeTruthy();
  });

  it('marks the controls the tutorial points at', async () => {
    useUi.setState({ highlight: 'retire' });
    show(<StationPanel assetId="coal-plant" />);
    await loaded();
    expect(guided('retire').dataset.highlight).toBe('true');
    expect(guided('mothball').dataset.highlight).toBeUndefined();
    expect(guided('limit').dataset.highlight).toBeUndefined();
  });
});

describe('batteries and dams', () => {
  it('gives the stored energy and what the battery is doing', async () => {
    const { client } = show(<StationPanel assetId="a2" />, 'busy');
    expect(screenText()).toContain('Stored: 120 MWh of 200 MWh');
    expect(screenText()).toContain('Charging at 8 MW');
    expect(screenText()).toContain('About 15% is lost');
    changeStation(client, 'a2', { outputMW: 25, battery: { storedMWh: 90, capacityMWh: 200, mode: 'supplying', chargingMW: 0 } });
    expect(screenText()).toContain('Stored: 90 MWh of 200 MWh');
    expect(screenText()).toContain('Supplying 25 MW');
    changeStation(client, 'a2', { outputMW: 0, battery: { storedMWh: 0, capacityMWh: 200, mode: 'idle', chargingMW: 0 } });
    expect(screenText()).toContain('Idle');
  });

  it('gives the water left and whether it is rising or falling', () => {
    const { client } = show(<StationPanel assetId="dam" />);
    expect(screenText()).toContain('Water left: 81,600 MWh (68% full)');
    expect(screenText()).toContain('The water level is falling');
    changeStation(client, 'dam', { reservoir: { levelMWh: 90_000, capacityMWh: 120_000, share: 0.75, trend: 'rising' } });
    expect(screenText()).toContain('Water left: 90,000 MWh (75% full)');
    expect(screenText()).toContain('The water level is rising');
  });
});
