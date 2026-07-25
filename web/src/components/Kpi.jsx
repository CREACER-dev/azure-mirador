export default function Kpi({ label, value, sub }) {
  return (
    <div className="kpi">
      <div className="kpi-accent" />
      <div className="kpi-value">{value}</div>
      <div className="kpi-label">{label}</div>
      {sub && <div className="kpi-sub">{sub}</div>}
    </div>
  );
}
