import { useTheme } from '../theme.jsx';
import { Logo, IconSystem, IconSun, IconMoon, IconGear } from './Icons.jsx';

const NAV = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'historias', label: 'Historias' },
  { id: 'bugs', label: 'Bugs' },
];

export default function TopBar({ view, setView, conn, onConfig }) {
  const { mode, cycle } = useTheme();
  const ThemeIcon = mode === 'system' ? IconSystem : mode === 'light' ? IconSun : IconMoon;
  const label =
    conn.estado === 'ok' ? `${conn.usuario} · ${conn.project}`
    : conn.estado === 'error' ? 'Sin conexión al backend'
    : 'Conectando…';

  return (
    <header className="topbar">
      <div className="brand">
        <span className="logo"><Logo /></span>
        <div className="brand-text">
          <strong>Azure Mirador</strong>
          <span className={'conn ' + conn.estado} title={label}>
            <i className="dot" />{label}
          </span>
        </div>
      </div>

      <nav className="nav" role="tablist" aria-label="Módulos">
        {NAV.map((n) => (
          <button
            key={n.id}
            role="tab"
            aria-selected={view === n.id}
            className={'nav-pill' + (view === n.id ? ' active' : '')}
            onClick={() => setView(n.id)}
          >
            {n.label}
          </button>
        ))}
      </nav>

      <div className="tools">
        <button
          className="icon-btn"
          onClick={onConfig}
          title="Configuración (cambiar de proyecto)"
          aria-label="Configuración"
        >
          <IconGear />
        </button>
        <button
          className="icon-btn"
          onClick={cycle}
          title={`Tema: ${mode} (clic para cambiar: sistema → claro → oscuro)`}
          aria-label={`Cambiar tema (actual: ${mode})`}
        >
          <ThemeIcon />
        </button>
      </div>
    </header>
  );
}
