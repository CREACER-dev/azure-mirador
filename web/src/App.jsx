import { useCallback, useEffect, useState } from 'react';
import TopBar from './components/TopBar.jsx';
import Resumen from './views/Resumen.jsx';
import Historias from './views/Historias.jsx';
import Bugs from './views/Bugs.jsx';
import Configuracion from './views/Configuracion.jsx';
import { setUrlBase } from './components/WiLink.jsx';
import { setEstadosConfig } from './components/EstadoBug.jsx';
import { getHealth } from './api.js';

export default function App() {
  const [view, setView] = useState('resumen');
  const [conn, setConn] = useState({ estado: 'conectando' });
  const [config, setConfig] = useState(false); // pantalla de configuración abierta
  const [recarga, setRecarga] = useState(0);   // fuerza recargar las vistas

  const comprobar = useCallback(() => {
    setConn({ estado: 'conectando' });
    return getHealth()
      .then((h) => {
        setUrlBase(h.urlWorkItem);
        setEstadosConfig(h.estados);
        setConn({ estado: 'ok', ...h });
        return true;
      })
      .catch((e) => {
        setConn({ estado: 'error', error: e.message, sinConfigurar: /SIN_CONFIGURAR/.test(e.message) });
        return false;
      });
  }, []);

  useEffect(() => { comprobar(); }, [comprobar]);

  // Si nunca se ha configurado, la app arranca directo en la pantalla de conexión.
  const primeraVez = conn.estado === 'error' && conn.sinConfigurar;

  if (config || primeraVez) {
    return (
      <div className="app">
        <Configuracion
          primeraVez={primeraVez}
          onListo={async () => {
            const ok = await comprobar();
            if (ok) { setConfig(false); setRecarga((r) => r + 1); }
          }}
        />
      </div>
    );
  }

  return (
    <div className="app">
      <TopBar view={view} setView={setView} conn={conn} onConfig={() => setConfig(true)} />
      <main className="content">
        {conn.estado === 'error' && (
          <div className="banner error">
            No pude conectar con Azure. <button className="btn ghost sm" onClick={() => setConfig(true)}>Revisar configuración</button>
            <br />
            <span className="muted">{conn.error}</span>
          </div>
        )}
        {view === 'resumen' && <Resumen key={'r' + recarga} />}
        {view === 'historias' && <Historias key={'h' + recarga} />}
        {view === 'bugs' && <Bugs key={'b' + recarga} />}
      </main>
    </div>
  );
}
