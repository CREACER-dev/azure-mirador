// Enlace a un work item en Azure DevOps (se abre en una pestaña nueva).
// La URL base la fija App al conectar (/api/health); si no hay, cae a texto plano.
let base = '';
export const setUrlBase = (b) => { base = b || ''; };
export const urlWorkItem = (id) => (base ? base + id : null);

export default function WiLink({ id, children, className = 'mono' }) {
  const url = urlWorkItem(id);
  if (!url) return <span className={className}>{children ?? id}</span>;
  return (
    <a
      className={'wi-link ' + className}
      href={url}
      target="_blank"
      rel="noreferrer"
      title={`Abrir #${id} en Azure DevOps`}
    >
      {children ?? id}
    </a>
  );
}
