type ChartSeries = { key: string; label: string; color: string };
export type ChartRow = { label: string; [key: string]: string | number };

function compact(value: number) {
  return new Intl.NumberFormat("es-NI", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export function OperationalChart({ title, subtitle, rows, series }: {
  title: string; subtitle: string; rows: ChartRow[]; series: ChartSeries[];
}) {
  const width = 640, height = 245, left = 64, right = 14, top = 12, bottom = 37;
  const values = rows.flatMap((row) => series.map(({ key }) => Number(row[key]) || 0));
  const min = Math.min(0, ...values), rawMax = Math.max(0, ...values);
  const max = rawMax === min ? min + 1 : rawMax;
  const span = max - min;
  const plotHeight = height - top - bottom, plotWidth = width - left - right;
  const y = (value: number) => top + (max - value) / span * plotHeight;
  const group = plotWidth / Math.max(rows.length, 1);
  const barWidth = group * 0.72 / Math.max(series.length, 1);
  const labelStep = Math.max(1, Math.ceil(rows.length / 8));
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm print:break-inside-avoid">
    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#2C7A9B]">{subtitle}</p>
    <h3 className="mt-1 text-lg font-bold text-[#102A43]">{title}</h3>
    {rows.length ? <>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title} className="mt-3 w-full overflow-visible">
        {Array.from({ length: 5 }, (_, i) => {
          const value = min + span * i / 4;
          return <g key={i}><line x1={left} x2={width - right} y1={y(value)} y2={y(value)} stroke="#e2e8f0"/>
            <text x={left - 8} y={y(value) + 4} textAnchor="end" fontSize="11" fill="#64748b">{compact(value)}</text></g>;
        })}
        {rows.map((row, i) => <g key={row.label}>
          {series.map((item, j) => {
            const value = Number(row[item.key]) || 0;
            return <rect key={item.key} x={left + i * group + group * 0.14 + j * barWidth} y={Math.min(y(value), y(0))}
              width={Math.max(0, barWidth - 1)} height={Math.abs(y(value) - y(0))} rx="2" fill={item.color}>
              <title>{row.label} · {item.label} · {value.toLocaleString("es-NI")}</title>
            </rect>;
          })}
          {i % labelStep === 0 && <text x={left + (i + 0.5) * group} y={height - 12} textAnchor="middle" fontSize="11" fill="#64748b"><title>{row.label}</title>{row.label.length > 12 ? row.label.slice(0, 10) + "…" : row.label}</text>}
        </g>)}
      </svg>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">{series.map((item) => <span key={item.key} className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: item.color }}/>{item.label}</span>)}</div>
    </> : <p className="py-10 text-center text-sm text-slate-500">Sin datos para este período.</p>}
  </section>;
}
