import type { ReactNode } from 'react';
import type * as Recharts from 'recharts';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppLayout } from '../../client/src/layouts/AppLayout.js';
import { DashboardPage } from '../../client/src/pages/DashboardPage.js';
import { SimulatorPage } from '../../client/src/pages/SimulatorPage.js';
import { apiClient } from '../../client/src/services/apiClient.js';
import { buildDemoDataset } from '../../server/src/data/demoDataset.js';
import {
  DISRUPTION_SCENARIOS,
  runWhatIfSimulation,
} from '../../server/src/engines/simulationEngine.js';
import { SupplyIntelligenceService } from '../../server/src/services/supplyService.js';

vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof Recharts>('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => (
      <div style={{ width: 600, height: 240 }}>{children}</div>
    ),
  };
});

// Recharts relies on ResizeObserver in browser DOM
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverStub;

describe('MediFlow AI UI Components', () => {
  const service = new SupplyIntelligenceService(buildDemoDataset());

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(apiClient, 'getFacilities').mockResolvedValue({
      items: service.getFacilities(),
    });
    vi.spyOn(apiClient, 'getMedicines').mockResolvedValue({
      items: service.getMedicines(),
    });
    vi.spyOn(apiClient, 'getDashboard').mockImplementation(async (filters) =>
      service.getFilteredDashboard(filters)
    );
    vi.spyOn(apiClient, 'getSimulationPresets').mockResolvedValue({
      items: DISRUPTION_SCENARIOS,
    });
    vi.spyOn(apiClient, 'runSimulation').mockImplementation(async (input) =>
      runWhatIfSimulation(service.getDataset(), input)
    );
  });

  it('renders Executive Command Dashboard with live calculated critical alerts and responds to filters', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <DashboardPage refreshSignal={0} />
      </MemoryRouter>
    );

    expect(screen.getByRole('status')).toHaveTextContent(/Running deterministic intelligence/i);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Executive Command Dashboard/i })
      ).toBeInTheDocument();
    });

    // Real critical alerts from deterministic engine appear
    expect(
      screen.getByRole('heading', { name: /Critical & High Stockout Alerts/i })
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Amoxicillin 500mg/i).length).toBeGreaterThan(0);

    // Filter by facility
    const facilitySelect = screen.getByLabelText('Facility');
    await user.selectOptions(facilitySelect, 'fac-a');

    await waitFor(() => {
      expect(apiClient.getDashboard).toHaveBeenCalledWith(
        expect.objectContaining({ facilityId: 'fac-a' })
      );
    });
  });

  it('displays accessible error state with retry when dashboard fetch fails', async () => {
    vi.spyOn(apiClient, 'getDashboard').mockRejectedValueOnce(new Error('Network offline'));

    render(
      <MemoryRouter>
        <DashboardPage refreshSignal={0} />
      </MemoryRouter>
    );

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Network offline/i);
    expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
  });

  it('renders What-If Simulator with disruption presets and Before/After impact comparison', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <SimulatorPage refreshSignal={0} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /What-If Supply Chain Simulator/i })
      ).toBeInTheDocument();
    });

    const surgePresetButton = screen.getByRole('button', { name: /Regional Demand Surge/i });
    await user.click(surgePresetButton);

    await waitFor(() => {
      expect(apiClient.runSimulation).toHaveBeenCalledWith(
        expect.objectContaining({ scenarioPresetId: 'demand-surge' })
      );
    });

    expect(screen.getByText(/Before vs After Impact/i)).toBeInTheDocument();
  });

  it('renders accessible navigation landmarks, skip link, and scenario triggers', async () => {
    const user = userEvent.setup();
    const onLoadScenario = vi.fn();

    render(
      <MemoryRouter>
        <AppLayout
          scenarioStatusMessage="Ready"
          isScenarioLoading={false}
          onLoadScenario={onLoadScenario}
        >
          <div>Content</div>
        </AppLayout>
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: /Skip to main content/i })).toHaveAttribute(
      'href',
      '#main-content'
    );
    expect(screen.getByRole('navigation', { name: /Primary Navigation/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Run Critical Supply Scenario/i }));
    expect(onLoadScenario).toHaveBeenCalledWith('critical-supply');
  });
});
