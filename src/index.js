import React from 'react';
import './assets/scss/main.scss';
import App from './App';
import ReactDOM from 'react-dom/client';
import Toaster from './components/UI_Primitives/toast/Toaster'
import Dialog from './components/UI_Primitives/dialog/Dialog';
import Modal from './components/UI_Primitives/modal/Modal';
import { BrowserRouter } from 'react-router-dom';
import { Provider } from 'react-redux'
import { PersistGate } from 'redux-persist/integration/react';
import { store, persistor } from './redux/app/store'
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/react-query'



// The legacy host is cross-site to Central Auth. Move the browser before starting PKCE.
if (window.location.hostname === 'vessel.alliancedev.in') {
  const destination = new URL('https://vessel.alliancewatersolutions.com');
  if (window.location.pathname !== '/auth/callback') {
    destination.pathname = window.location.pathname;
    destination.search = window.location.search;
    destination.hash = window.location.hash;
  }
  window.location.replace(destination.href);
} else {
  const root = ReactDOM.createRoot(document.getElementById('root'));
  root.render(
    <React.StrictMode>
      <Provider store={store}>
        <PersistGate loading={null} persistor={persistor}>
          <QueryClientProvider client={queryClient}>
            <BrowserRouter>
              <App />
              <Toaster />
              <Dialog />
              <Modal />
            </BrowserRouter>
          </QueryClientProvider>
        </PersistGate>
      </Provider>
    </React.StrictMode>
  );

  window.__TANSTACK_QUERY_CLIENT__ = queryClient;
}
