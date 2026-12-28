import { Button } from "@/components/ui/button";
import { OperationalChart, type ChartRow } from "@/components/OperationalChart";
import { trpc } from "@/lib/trpc";
import { useEffect, useState } from "react";

const moduleLabels = {
  attendance: "Asistencia",
  hino: "Hino-Flete",
  delivery: "Efectividad de entrega",
  plans: "Planes de reparto",
  audit: "Auditoría",
  employees: "Personal creado",
  catalogs: "Catálogos modificados",
  parameters: "Parámetros modificados",
} as const;
type ModuleKey = keyof typeof moduleLabels;

function todayInManagua() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Managua" }).format(new Date());
}

function initialRange() {
  const today = todayInManagua();
  return { fromDate: `${today.slice(0, 7)}-01`, toDate: today };
}

function reportCell(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (Array.isArray(value)) return value.join(" · ");
  if (typeof value === "object") return JSON.stringify(value);
  if (typeof value === "boolean") return value ? "Sí" : "No";
  return String(value);
}

const columnLabels: Record<string, string> = {
  date: "Fecha", exitDate: "Fecha de salida", employeeName: "Colaborador", employeeCode: "Código", center: "Sede", shift: "Turno", entryTime: "Entrada", exitTime: "Salida", workedMinutes: "Minutos laborados", overtimeMinutes: "Minutos extra", overtimeCost: "Costo horas extra", breakfastAllowance: "Desayuno", dinnerAllowance: "Cena", status: "Estado", destination: "Destino", carrierName: "Transportista", unitType: "Unidad", cd: "Ciudad", account: "Cuenta", km: "Kilómetros", projectedFuelCost: "Combustible proyectado", executedFuelCost: "Combustible ejecutado", projectedLiters: "Litros proyectados", executedLiters: "Litros ejecutados", deliveryGroup: "Grupo", hhRoute: "Ruta", clientsCount: "Clientes", completeDeliveries: "Entregas completas", deliveryEffectiveness: "Efectividad", userName: "Usuario", action: "Acción", createdAt: "Fecha de creación", updatedAt: "Fecha de modificación",
};

const reportColumns: Record<ModuleKey, string[]> = {
  attendance: ["date", "exitDate", "employeeName", "employeeCode", "center", "shift", "entryTime", "exitTime", "workedMinutes", "overtimeMinutes", "overtimeCost", "breakfastAllowance", "dinnerAllowance", "status"],
  hino: ["date", "month", "cd", "account", "unitType", "destination", "carrierName", "km", "projectedLiters", "executedLiters", "projectedFuelCost", "executedFuelCost", "totalProjected", "totalExecuted", "savings", "status"],
  delivery: ["date", "cd", "deliveryGroup", "channel", "hhRoute", "destination", "km", "totalMinutes", "litersPerKm", "cpkFreightCost", "clientsCount", "completeDeliveries", "deliveryEffectiveness", "returnAmount", "overtimeMinutes", "totalRouteCost"],
  plans: ["date", "center", "rotators", "vacationCoverage", "assignments", "publishedAt"],
  audit: ["createdAt", "userName", "userRole", "action", "entityType", "entityId", "reason"],
  employees: ["createdAt", "name", "code", "center", "jobTitle", "shift", "isActive"],
  catalogs: ["updatedAt", "category", "code", "name", "city", "account", "isActive"],
  parameters: ["updatedAt", "key", "name", "value", "unit", "scope"],
};

function reportChart(module: ModuleKey, rows: Array<Record<string, unknown>>, from: string, to: string) {
  const monthly = (Date.parse(to) - Date.parse(from)) / 86400000 > 62;
  const metrics: Record<ModuleKey, { key: string; label: string; color: string; field?: string; divisor?: number }[]> = {
    attendance: [{ key: "count", label: "Asistencias", color: "#7A2A2E" }],
    hino: [
      { key: "projected", label: "Combustible proyectado (C$)", color: "#7A2A2E", field: "projectedFuelCost" },
      { key: "executed", label: "Combustible ejecutado (C$)", color: "#FFCD0E", field: "executedFuelCost" },
    ],
    delivery: [
      { key: "presale", label: "Preventa (C$)", color: "#7A2A2E", field: "invoicedPresale" },
      { key: "returns", label: "Devoluciones (C$)", color: "#FFCD0E", field: "returnAmount" },
    ],
    plans: [{ key: "count", label: "Planes", color: "#7A2A2E" }],
    audit: [{ key: "count", label: "Eventos", color: "#7A2A2E" }],
    employees: [{ key: "count", label: "Personal creado", color: "#7A2A2E" }],
    catalogs: [{ key: "count", label: "Elementos modificados", color: "#7A2A2E" }],
    parameters: [{ key: "count", label: "Parámetros modificados", color: "#7A2A2E" }],
  };
  const series = metrics[module];
  const buckets = new Map<string, ChartRow>();
  for (const row of rows) {
    const raw = row.date ?? (module === "catalogs" || module === "parameters" ? row.updatedAt : row.createdAt);
    const date = raw instanceof Date ? raw.toISOString().slice(0, 10) : String(raw ?? "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const key = date.slice(0, monthly ? 7 : 10);
    const bucket = buckets.get(key) ?? { label: key };
    for (const metric of series) {
      bucket[metric.key] = Number(bucket[metric.key] ?? 0) + (metric.field ? Number(row[metric.field]) || 0 : 1);
    }
    buckets.set(key, bucket);
  }
  return { rows: [...buckets.values()].sort((a, b) => a.label.localeCompare(b.label)), series };
}

export function ReportsView({ isAdmin = false }: { isAdmin?: boolean }) {
  const initial = initialRange();
  const [fromDate, setFromDate] = useState(initial.fromDate);
  const [toDate, setToDate] = useState(initial.toDate);
  const [modules, setModules] = useState<ModuleKey[]>(["attendance"]);
  const availableModules = (Object.keys(moduleLabels) as ModuleKey[]).filter(
    (module) => isAdmin || module !== "plans"
  );
  const [printAfterLoad, setPrintAfterLoad] = useState(false);
  const [report, setReport] = useState<{ modules: ModuleKey[]; fromDate: string; toDate: string; data: Record<string, unknown[]> } | null>(null);
  const [error, setError] = useState("");
  const [generating, setGenerating] = useState(false);
  const utils = trpc.useUtils();

  useEffect(() => {
    if (!printAfterLoad || !report) return;
    const timer = window.setTimeout(() => window.print(), 150);
    const finish = () => setPrintAfterLoad(false);
    window.addEventListener("afterprint", finish, { once: true });
    return () => { window.clearTimeout(timer); window.removeEventListener("afterprint", finish); };
  }, [printAfterLoad, report]);

  const toggleModule = (module: ModuleKey) => setModules((current) => current.includes(module) ? current.filter((item) => item !== module) : [...current, module]);
  const generate = async () => {
    setPrintAfterLoad(false);
    setGenerating(true);
    setError("");
    try {
      const data = await utils.reports.generate.fetch({ modules, fromDate, toDate });
      setReport({ modules: [...modules], fromDate, toDate, data });
    } catch (err) {
      setReport(null);
      setError(err instanceof Error ? err.message : "No se pudo generar el reporte.");
    } finally { setGenerating(false); }
  };
  const exportPdf = async () => {
    setPrintAfterLoad(true);
  };

  return <div className="space-y-6">
    <section className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 sm:p-5">
      <h2 className="text-[22px] font-bold text-[#3B0709]">Reportes</h2>
      <p className="mt-1 text-[14px] text-[#7A2A2E]">Selecciona los módulos y el intervalo. El reporte puede imprimirse o guardarse como PDF.</p>
    </section>

    <section className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-5 shadow-sm print:hidden">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs font-bold text-[#7A2A2E]">Desde<input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} className="mt-1 block h-10 rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" /></label>
        <label className="text-xs font-bold text-[#7A2A2E]">Hasta<input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} className="mt-1 block h-10 rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" /></label>
      </div>
      <fieldset className="mt-5">
        <legend className="text-[12px] font-bold text-[#3B0709]">Módulos incluidos</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {availableModules.map((module) => <label key={module} className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#F0C9CB] p-3 text-sm font-semibold text-[#3B0709] hover:bg-[#FFF1F1]"><input type="checkbox" checked={modules.includes(module)} onChange={() => toggleModule(module)} className="h-4 w-4 accent-[#7A2A2E]" />{moduleLabels[module]}</label>)}
        </div>
      </fieldset>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button onClick={generate} disabled={!modules.length || !fromDate || !toDate || fromDate > toDate || generating} className="min-h-11 bg-[#FFCD0E] text-[#3B0709] hover:bg-[#F0BE00]">{generating ? "Generando…" : "Generar reporte"}</Button>
        {report && <Button onClick={exportPdf} variant="outline">Exportar PDF</Button>}
      </div>
      {error && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">No se pudo generar el reporte. {error}</p>}
    </section>

    {report && <div className="reports-print-area space-y-5">
      <header className="mb-4"><h1 className="text-[22px] font-bold">Reporte SIGOL · DIANA</h1><p>Período {report.fromDate} a {report.toDate}</p><p>Módulos {report.modules.map((module) => moduleLabels[module]).join(", ")}</p></header>
      {report.modules.map((module) => {
        const rows = (report.data[module] ?? []) as Array<Record<string, unknown>>;
        const columns = rows.length ? reportColumns[module].filter((key) => key in rows[0]) : [];
        const chart = reportChart(module, rows, report.fromDate, report.toDate);
        return <section key={module} className="overflow-hidden rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] shadow-sm print:break-before-page print:rounded-none print:border-0 print:shadow-none">
          <div className="flex justify-between bg-[#FFF1F1] px-4 py-3"><h3 className="font-bold text-[#3B0709]">{moduleLabels[module]}</h3><span className="text-xs font-semibold text-[#7A2A2E]">{rows.length} registros</span></div>
          {chart.rows.length > 0 && <div className="p-4"><OperationalChart title={moduleLabels[module]} subtitle="Evolución del período" rows={chart.rows} series={chart.series}/></div>}
          {rows.length ? <div className="overflow-x-auto"><table className="ops-table w-full min-w-[800px] border-collapse text-left"><thead><tr className="border-b border-[#F0C9CB]">{columns.map((column) => <th key={column} className="px-2 py-2">{columnLabels[column] ?? column}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={`${module}-${index}`} className="border-b border-[#F0C9CB]">{columns.map((column) => <td key={column} className="max-w-64 px-2 py-2 align-top">{reportCell(row[column])}</td>)}</tr>)}</tbody></table></div> : <p className="p-4 text-sm text-[#7A2A2E]">No hay registros en este módulo para el intervalo seleccionado.</p>}
        </section>;
      })}
    </div>}
  </div>;
}
