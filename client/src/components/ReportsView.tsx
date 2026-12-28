import { Button } from "@/components/ui/button";
import { resolveMetabaseUrl } from "@/lib/api";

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

export function ReportsView({ isAdmin = false }: { isAdmin?: boolean }) {
  const metabaseUrl = resolveMetabaseUrl();
  const availableModules = (Object.keys(moduleLabels) as ModuleKey[]).filter(
    (module) => isAdmin || module !== "plans"
  );

  return <div className="space-y-6">
    <section className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 sm:p-5">
      <h2 className="text-[22px] font-bold text-[#3B0709]">Reportes</h2>
      <p className="mt-1 text-[14px] text-[#7A2A2E]">Los reportes de SIGOL · DIANA se consultan en Metabase, un servicio aparte en Oracle Cloud. Esta pantalla conserva los módulos y el orden de columnas para armar las preguntas.</p>
    </section>

    <section className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-5 shadow-sm">
      {metabaseUrl ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild className="min-h-11 bg-[#FFCD0E] text-[#3B0709] hover:bg-[#F0BE00]">
            <a href={metabaseUrl} target="_blank" rel="noreferrer">Abrir Metabase</a>
          </Button>
          <p className="text-sm text-[#7A2A2E]">Se abre en una pestaña nueva. El acceso lo define la cuenta de Metabase.</p>
        </div>
      ) : (
        <p className="rounded-xl bg-[#FFF1F1] p-3 text-sm text-[#7A2A2E]">Metabase todavía no tiene URL pública. Cuando Israel publique el servicio en Oracle Cloud, configura <span className="font-semibold">VITE_METABASE_URL</span> en el frontend de Cloudflare.</p>
      )}
    </section>

    <section className="space-y-4">
      {availableModules.map((module) => (
        <article key={module} className="overflow-hidden rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] shadow-sm">
          <div className="bg-[#FFF1F1] px-4 py-3"><h3 className="font-bold text-[#3B0709]">{moduleLabels[module]}</h3></div>
          <div className="overflow-x-auto">
            <table className="ops-table w-full min-w-[800px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#F0C9CB]">
                  {reportColumns[module].map((column) => (
                    <th key={column} className="px-2 py-2">{columnLabels[column] ?? column}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="px-2 py-3 text-sm text-[#7A2A2E]" colSpan={reportColumns[module].length}>
                    Consulta este módulo en Metabase. El orden de columnas se mantiene igual al reporte anterior.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </article>
      ))}
    </section>
  </div>;
}
