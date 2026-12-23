import React from 'react';
import { createRoot } from 'react-dom/client';
import type { GameModule } from '../types/module';
import { ModulePlayer } from './ModulePlayer';

export interface StandaloneAppProps {
  module: GameModule;
}

export const StandaloneApp: React.FC<StandaloneAppProps> = ({ module }) => {
  return (
    <div className="nomag-standalone-shell">
      <ModulePlayer module={module} standalone />
    </div>
  );
};

/**
 * Monte automatiquement un module NoMag en application Web autonome.
 */
export function mountStandaloneModule(module: GameModule, rootId = 'root'): void {
  const container = document.getElementById(rootId);
  if (!container) {
    throw new Error(`Impossible de trouver l'élément #${rootId}`);
  }
  document.title = `${module.name} — NoMag`;
  createRoot(container).render(
    <React.StrictMode>
      <StandaloneApp module={module} />
    </React.StrictMode>
  );
}
