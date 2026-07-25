import { createContext, useContext, useEffect, useState, useCallback } from 'react';

const ThemeCtx = createContext(null);
export const MODES = ['system', 'light', 'dark']; // ciclo del botón

function resolve(mode) {
  if (mode === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return mode;
}

export function ThemeProvider({ children }) {
  const [mode, setMode] = useState(() => localStorage.getItem('mirador-theme-mode') || 'system');
  const [resolved, setResolved] = useState(() => resolve(mode));

  // Aplica el tema resuelto al <html> y lo persiste.
  useEffect(() => {
    localStorage.setItem('mirador-theme-mode', mode);
    const r = resolve(mode);
    setResolved(r);
    document.documentElement.setAttribute('data-theme', r);
  }, [mode]);

  // Si el modo es "system", reacciona a los cambios del sistema operativo.
  useEffect(() => {
    if (mode !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      const r = mq.matches ? 'dark' : 'light';
      setResolved(r);
      document.documentElement.setAttribute('data-theme', r);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [mode]);

  const cycle = useCallback(
    () => setMode((m) => MODES[(MODES.indexOf(m) + 1) % MODES.length]),
    [],
  );

  return (
    <ThemeCtx.Provider value={{ mode, resolved, setMode, cycle }}>
      {children}
    </ThemeCtx.Provider>
  );
}

export const useTheme = () => useContext(ThemeCtx);
