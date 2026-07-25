import { useEffect, useState } from 'react';
import { getConfig, saveConfig } from '../api.js';
import { Logo } from '../components/Icons.jsx';

// Pantalla de conexión: 3 datos y listo. Se guarda en el archivo .env local
// de quien usa la app; el token nunca sale de su equipo.
export default function Configuracion({ onListo, primeraVez }) {
  const [org, setOrg] = useState('');
  const [project, setProject] = useState('');
  const [pat, setPat] = useState('');
  const [patPuesto, setPatPuesto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    getConfig()
      .then((c) => { setOrg(c.org || ''); setProject(c.project || ''); setPatPuesto(c.patPuesto); })
      .catch(() => {});
  }, []);

  async function guardar(e) {
    e.preventDefault();
    setGuardando(true); setMsg(null);
    try {
      const r = await saveConfig({ org: org.trim(), project: project.trim(), pat: pat.trim() });
      setMsg({ tipo: 'ok', texto: `✔ Conectado como ${r.usuario} · ${r.project}` });
      setPat(''); setPatPuesto(true);
      setTimeout(() => onListo && onListo(), 900);
    } catch (err) {
      setMsg({ tipo: 'error', texto: err.message });
    } finally { setGuardando(false); }
  }

  const urlTokens = org.trim()
    ? `https://dev.azure.com/${encodeURIComponent(org.trim())}/_usersSettings/tokens`
    : 'https://dev.azure.com/';

  return (
    <div className="cfg">
      <div className="cfg-card">
        <div className="cfg-head">
          <span className="logo"><Logo size={34} /></span>
          <div>
            <h1>{primeraVez ? '¡Bienvenido a Azure Mirador!' : 'Configuración'}</h1>
            <p className="muted">
              {primeraVez
                ? 'Conecta tu proyecto de Azure DevOps. Son 3 datos y solo se hace una vez.'
                : 'Cambia el proyecto que estás viendo. Los datos se recargan al guardar.'}
            </p>
          </div>
        </div>

        {msg && <div className={'banner ' + (msg.tipo === 'ok' ? 'ok' : 'error')}>{msg.texto}</div>}

        <form onSubmit={guardar} className="cfg-form">
          <label className="cfg-campo">
            <span className="cfg-lab">1 · Organización</span>
            <input className="input" value={org} onChange={(e) => setOrg(e.target.value)}
              placeholder="Ej: mi-organizacion" required autoFocus />
            <span className="cfg-ayuda">
              Está en la dirección de Azure: <code>dev.azure.com/<b>ESTO</b>/MiProyecto</code>
            </span>
          </label>

          <label className="cfg-campo">
            <span className="cfg-lab">2 · Proyecto</span>
            <input className="input" value={project} onChange={(e) => setProject(e.target.value)}
              placeholder="Ej: Mi Proyecto" required />
            <span className="cfg-ayuda">
              El nombre exacto, tal cual aparece en Azure (con espacios y mayúsculas).
            </span>
          </label>

          <label className="cfg-campo">
            <span className="cfg-lab">3 · Token personal (PAT)</span>
            <input className="input" type="password" value={pat} onChange={(e) => setPat(e.target.value)}
              placeholder={patPuesto ? '•••••••• (ya guardado — déjalo vacío para conservarlo)' : 'Pega aquí tu token'}
              required={!patPuesto} />
            <span className="cfg-ayuda">
              ¿No tienes uno? <a className="link" href={urlTokens} target="_blank" rel="noreferrer">Créalo aquí ↗</a>{' '}
              → <b>New Token</b> → marca <b>Work Items (Read &amp; Write)</b> y <b>Test Management (Read &amp; Write)</b> → copia y pégalo.
            </span>
          </label>

          <div className="cfg-acciones">
            <button className="btn primary" type="submit" disabled={guardando}>
              {guardando ? 'Conectando…' : 'Conectar y guardar'}
            </button>
            {!primeraVez && (
              <button className="btn ghost" type="button" onClick={() => onListo && onListo()}>Cancelar</button>
            )}
          </div>
        </form>

        <p className="cfg-nota">
          🔒 Tu token se guarda solo en <code>server/.env</code>, en <b>tu</b> computador. No se envía a
          ningún servidor externo: la app habla directo con Azure DevOps.
        </p>
      </div>
    </div>
  );
}
