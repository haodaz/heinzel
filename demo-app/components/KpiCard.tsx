interface KpiCardProps {
  label: string;
  value: string;
}

export function KpiCard({ label, value }: Readonly<KpiCardProps> = { label: "", value: "–" }) {
  return (
    <div className="card">
      <p className="kpi-value">{value}</p>
      <p className="kpi-label">{label}</p>
    </div>
  );
}
