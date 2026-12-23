import { useEffect, useState } from 'react';
import { getNoMagTheme, subscribeNoMagTheme, type NoMagThemeColors } from './theme';

/**
 * Hook React retournant le thème couleur NoMag actif et se mettant à jour
 * automatiquement dès qu'un changement de thème est appliqué.
 */
export function useNoMagTheme(): NoMagThemeColors {
  const [theme, setTheme] = useState<NoMagThemeColors>(() => getNoMagTheme());

  useEffect(() => {
    setTheme(getNoMagTheme());
    return subscribeNoMagTheme((next) => {
      setTheme({ ...next });
    });
  }, []);

  return theme;
}
