// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useUi } from '../../../src/contract/uiState';
import { ProjectPanel } from '../../../src/ui/station';
import { change, resetScreens, screenText, show } from './support';

resetScreens();

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const loaded = () => screen.findByText('You paid $39M.');

describe('a project under construction', () => {
  it('shows progress, the opening date and that it makes nothing yet', async () => {
    show(<ProjectPanel projectId="p1" />, 'busy');
    await loaded();
    expect(screen.getByRole<HTMLProgressElement>('progressbar', { name: 'Building progress' }).value).toBe(0.5);
    const text = screenText();
    expect(text).toContain('50% built');
    expect(text).toContain('Opens 13 April, Year 3 (in 6 months)');
    expect(text).toContain('It makes nothing until it opens.');
  });

  it('shows the refund before cancelling, and cancels only when confirmed', async () => {
    const { client } = show(<ProjectPanel projectId="p1" />, 'busy');
    await loaded();
    press('Cancel project');
    expect(screenText()).toContain('You get back $15M of the $39M you paid.');
    press('Keep building');
    expect(client.sent).toEqual([]);
    press('Cancel project');
    press('Cancel the project');
    await waitFor(() => expect(client.sent).toEqual([{ type: 'cancelProject', projectId: 'p1' }]));
    expect((await screen.findByRole('status')).textContent).toContain('$15M is paid back to you.');
    press('Build something else here');
    expect(useUi.getState().open).toEqual({ panel: 'build', plotId: 'south-meadow' });
  });

  it('leads to the station once building is finished', async () => {
    const { client } = show(<ProjectPanel projectId="p1" />, 'busy');
    await loaded();
    change(client, (snapshot) => ({
      projects: [],
      stations: [...snapshot.stations, { ...snapshot.stations[2], id: 'a9', name: 'South Meadow solar farm', plotId: 'south-meadow' }],
      plots: snapshot.plots.map((plot) => (plot.id === 'south-meadow' ? { ...plot, occupant: { kind: 'station', id: 'a9' } } : plot)),
    }));
    expect(screenText()).toContain('Building is finished.');
    expect(screen.queryByRole('button', { name: 'Cancel project' })).toBeNull();
    press('Look at South Meadow solar farm');
    expect(useUi.getState().open).toEqual({ panel: 'station', assetId: 'a9' });
  });
});
