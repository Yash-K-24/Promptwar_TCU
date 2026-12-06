import { useCallback, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from './layouts/AppLayout';
import { AuditAndHealthPage } from './pages/AuditAndHealthPage';
import { DashboardPage } from './pages/DashboardPage';
import { InventoryPage } from './pages/InventoryPage';
import { LogisticsPage } from './pages/LogisticsPage';
import { NetworkMapPage } from './pages/NetworkMapPage';
import { SimulatorPage } from './pages/SimulatorPage';
import { apiClient } from './services/apiClient';

export function App() {
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [isScenarioLoading, setIsScenarioLoading] = useState(false);
  const [scenarioStatusMessage, setScenarioStatusMessage] = useState(
    'Standard Healthcare Network Demo active.'
  );

  const handleLoadScenario = useCallback(async (scenario: 'default' | 'critical-supply') => {
    setIsScenarioLoading(true);
    try {
      const res = await apiClient.loadDemoScenario(scenario);
      setScenarioStatusMessage(res.message);
      setRefreshSignal((s) => s + 1);
    } catch (err) {
      setScenarioStatusMessage(
        err instanceof Error
          ? `Failed to load scenario: ${err.message}`
          : 'Failed to load scenario.'
      );
    } finally {
      setIsScenarioLoading(false);
    }
  }, []);

  return (
    <BrowserRouter>
      <AppLayout
        scenarioStatusMessage={scenarioStatusMessage}
        isScenarioLoading={isScenarioLoading}
        onLoadScenario={handleLoadScenario}
      >
        <Routes>
          <Route path="/" element={<DashboardPage refreshSignal={refreshSignal} />} />
          <Route path="/inventory" element={<InventoryPage refreshSignal={refreshSignal} />} />
          <Route path="/logistics" element={<LogisticsPage refreshSignal={refreshSignal} />} />
          <Route path="/network" element={<NetworkMapPage refreshSignal={refreshSignal} />} />
          <Route path="/simulator" element={<SimulatorPage refreshSignal={refreshSignal} />} />
          <Route path="/audit" element={<AuditAndHealthPage refreshSignal={refreshSignal} />} />
        </Routes>
      </AppLayout>
    </BrowserRouter>
  );
}

export default App;
