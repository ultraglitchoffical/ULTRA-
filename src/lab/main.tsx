import React from 'react';
import { createRoot } from 'react-dom/client';
import { DiscoveryLabApp } from './DiscoveryLabApp';
import { LabErrorBoundary } from './components/LabErrorBoundary';
import './lab.css';

const container = document.getElementById('lab-root');
if (container) {
  createRoot(container).render(
    <React.StrictMode>
      <LabErrorBoundary>
        <DiscoveryLabApp />
      </LabErrorBoundary>
    </React.StrictMode>
  );
}
