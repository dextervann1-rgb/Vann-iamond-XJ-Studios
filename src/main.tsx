import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Google Maps Platform two-tier quota-exceeded detection (before React render)
declare global {
  interface Window {
    gm_authFailure?: () => void;
  }
}

const dispatchMapsQuotaEvent = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

window.gm_authFailure = () => {
  dispatchMapsQuotaEvent();
};

const originalConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  try {
    const joined = args.map((a) => (typeof a === 'string' ? a : '')).join(' ');
    if (
      joined.includes('OVER_QUERY_LIMIT') ||
      joined.includes('OverQueryLimit') ||
      joined.includes('QuotaExceeded') ||
      joined.includes('RESOURCE_EXHAUSTED')
    ) {
      dispatchMapsQuotaEvent();
    }
  } catch {
    // ignore
  }
  originalConsoleError(...args);
};

createRoot(document.getElementById('root')!).render(<App />);
