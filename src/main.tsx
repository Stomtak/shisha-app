import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { AgeGate } from './components/AgeGate';
import { loadCatalogLines } from './lib/catalog';
import './index.css';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });
  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => reg.update())
      .catch(() => undefined);
  });
}

// Fetch the flavor list early so suggestions also work offline later
window.addEventListener('load', () => void loadCatalogLines().catch(() => undefined));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AgeGate>
      <App />
    </AgeGate>
  </StrictMode>,
);
