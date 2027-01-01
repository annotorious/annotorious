import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app';

import '@annotorious/image/style.css';
import '../image-openseadragon/style.css';
import './style.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
