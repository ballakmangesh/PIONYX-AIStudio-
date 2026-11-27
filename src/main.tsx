import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ensurePiSdkInitialized } from './lib/piSdkInit';
import './index.css';

// Initialize official Pi Network SDK v2.0 (Testnet) exactly once on startup.
// Failures are handled gracefully and surfaced cleanly in the UI.
void ensurePiSdkInitialized().catch(() => undefined);

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
