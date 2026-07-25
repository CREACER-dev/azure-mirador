export default function Loader({ texto = 'Cargando desde Azure…' }) {
  return (
    <div className="loader">
      <div className="spinner" />
      <span>{texto}</span>
    </div>
  );
}
