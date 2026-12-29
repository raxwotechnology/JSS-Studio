import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';

import App from './App.jsx';
import PaperSizeDialog from './components/print/PaperSizeDialog.jsx';
import './index.css';

// Suppress noisy extension/browser errors
window.addEventListener('error', (event) => {
  if (event.message?.includes('No Listener: tabs:outgoing.message.ready')) {
    event.stopImmediatePropagation();
  }
});

// Also handle unhandled promise rejections
window.addEventListener('unhandledrejection', (event) => {
  if (event.reason?.message?.includes('No Listener: tabs:outgoing.message.ready') || 
      event.reason?.includes?.('No Listener: tabs:outgoing.message.ready')) {
    event.stopImmediatePropagation();
    event.preventDefault();
  }
});

// After a new deployment, tabs still open on the old version ask for page chunks that no
// longer exist. Reload once to pick up the new version (at most once a minute, to avoid loops).
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('chunkReloadAt') || 0);
  if (Date.now() - last > 60000) {
    sessionStorage.setItem('chunkReloadAt', String(Date.now()));
    event.preventDefault();
    window.location.reload();
  }
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        if (error.response?.status === 401 || error.response?.status === 403) return false;
        return failureCount < 1;
      },
      staleTime: 5 * 60 * 1000, // 5 minutes
    },
  },
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Toaster position="top-right" />
        <App />
        <PaperSizeDialog />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);