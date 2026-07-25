// Resultado de ejecución de un caso de prueba (outcome del test point).
// El orden de las claves es el orden semántico usado en gráficas y leyendas.
export const OUTCOME = {
  passed: { label: 'Passed', color: '#0ca30c' },
  failed: { label: 'Failed', color: '#d03b3b' },
  blocked: { label: 'Blocked', color: '#e0622f' },
  inprogress: { label: 'En ejecución', color: '#2a78d6' },
  na: { label: 'N/A', color: '#9aa0a6' },
  none: { label: 'Sin ejecutar', color: '#8a94a6' },
};

export const ORDEN_OUTCOME = Object.keys(OUTCOME);
export const colorOutcome = (o) => (OUTCOME[o] ? OUTCOME[o].color : 'var(--muted)');
export const COLOR_SIN_PLAN = '#b6bac0';

export default function OutcomeChip({ outcome, texto }) {
  return (
    <span className="oc" style={{ '--qc': colorOutcome(outcome) }}>
      <i className="qa-dot" />{texto || (OUTCOME[outcome] ? OUTCOME[outcome].label : outcome)}
    </span>
  );
}
