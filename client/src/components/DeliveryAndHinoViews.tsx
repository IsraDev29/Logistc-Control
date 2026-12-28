import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TablePagination } from "@/components/TablePagination";
import { trpc } from "@/lib/trpc";
import {
  calculateDeliveryRoute,
  calculateHinoTrip,
  DEFAULT_FORMULA_PARAMS,
  DELIVERY_GROUP_PRESETS,
  deriveAccountAndCd,
  HINO_DESTINATION_PRESETS,
  lookupDeliveryGroupPreset,
  lookupHinoDestinationPreset,
  normalizeDestinationKey,
  formatMinutesToDuration,
  TRUCK_CAPACITIES,
} from "@shared/formulas";
import {
  Boxes,
  Check,
  CircleDollarSign,
  Clock3,
  Fuel,
  Gauge,
  PackageCheck,
  Plus,
  Pencil,
  Route,
  TrendingUp,
  Truck,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";

function fmtMoney(n: number | null | undefined) {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return `C$ ${n.toLocaleString("es-NI", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtPct(n: number | null | undefined) {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return `${(n * 100).toFixed(1)}%`;
}

function formatMutationError(message?: string) {
  if (!message) return "";
  try {
    const parsed = JSON.parse(message);
    if (Array.isArray(parsed)) {
      const messages = Array.from(
        new Set(
          parsed
            .map((item) => (item && typeof item.message === "string" ? item.message.trim() : ""))
            .filter(Boolean)
        )
      );
      if (messages.length > 0) return messages.join(". ");
    }
  } catch {
    // Not a JSON validation payload; show original message.
  }
  return message;
}

const createDefaultHinoForm = () => ({
  date: "2026-12-18",
  unitType: "Hino" as "Hino" | "Flete",
  destination: "Cross Jinotega",
  km: 132,
  management: "Norte Cross Docking",
  carrierName: "Rotador (DISMANA)",
  projectedLiters: 50,
  executedLiters: null as number | null,
  projectedFreightCost: 5000,
  executedFreightCost: 0,
  invoiceNumber: "N/A",
  status: "EJECUTADO" as "EJECUTADO" | "PROVISION",
  observations: "",
});

export function HinoFleteView() {
  const utils = trpc.useUtils();
  const [filters, setFilters] = useState({ fromDate: "", toDate: "", search: "", city: "TODOS" });
  const [printMode, setPrintMode] = useState(false);
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [filters]);
  const tripsQuery = trpc.hino.list.useQuery({ ...filters, fromDate: filters.fromDate || undefined, toDate: filters.toDate || undefined, take: printMode ? 10000 : 200, skip: printMode ? 0 : page * 200 });
  const paramsQuery = trpc.parameters.list.useQuery();
  const catalogQuery = trpc.catalogs.list.useQuery();
  const invalidateHinoQueries = () => {
    utils.hino.list.invalidate();
    utils.dashboard.summary.invalidate();
    utils.dashboard.trends.invalidate();
    utils.audit.list.invalidate();
  };
  const createMutation = trpc.hino.create.useMutation({
    onSuccess: () => {
      invalidateHinoQueries();
      setOpen(false);
      setEditingId(null);
      setForm(createDefaultHinoForm());
    },
  });
  const updateMutation = trpc.hino.update.useMutation({
    onSuccess: () => {
      invalidateHinoQueries();
      setOpen(false);
      setEditingId(null);
      setForm(createDefaultHinoForm());
    },
  });
  const deleteMutation = trpc.hino.delete.useMutation({
    onSuccess: () => {
      invalidateHinoQueries();
    },
  });

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(createDefaultHinoForm);

  const openCreateModal = () => {
    createMutation.reset();
    updateMutation.reset();
    setEditingId(null);
    setForm(createDefaultHinoForm());
    setOpen(true);
  };

  const closeModal = () => {
    createMutation.reset();
    updateMutation.reset();
    setOpen(false);
    setEditingId(null);
  };

  const trips = tripsQuery.data ?? [];
  useEffect(() => {
    if (!printMode || !tripsQuery.data) return;
    const timer = window.setTimeout(() => window.print(), 150);
    const finish = () => setPrintMode(false);
    window.addEventListener("afterprint", finish, { once: true });
    return () => { window.clearTimeout(timer); window.removeEventListener("afterprint", finish); };
  }, [printMode, tripsQuery.data]);
  const catalogEntries = catalogQuery.data ?? [];
  const managementEntries = catalogEntries.filter((entry) => entry.category === "management_account");
  const destinations = catalogEntries.filter((entry) => entry.category === "destination");
  const destinationOptions = (() => {
    const seen = new Set<string>();
    const options: Array<{ key: string; name: string; label: string }> = [];
    for (const preset of HINO_DESTINATION_PRESETS) {
      const key = normalizeDestinationKey(preset.destination);
      if (seen.has(key)) continue;
      seen.add(key);
      options.push({
        key,
        name: preset.destination,
        label: `${preset.km} km · ${preset.projectedLiters} L · C$ ${preset.projectedFreightCost.toLocaleString("es-NI")}`,
      });
    }
    for (const entry of destinations) {
      const key = normalizeDestinationKey(entry.name);
      if (seen.has(key)) continue;
      seen.add(key);
      options.push({
        key,
        name: entry.name,
        label: entry.numericValue ? `${entry.numericValue} km · ${entry.code}` : entry.code,
      });
    }
    return options;
  })();

  const matchedPreset = lookupHinoDestinationPreset(form.destination);
  const handleDestinationChange = (value: string) => {
    const preset = lookupHinoDestinationPreset(value);
    if (preset) {
      setForm((prev) => ({
        ...prev,
        destination: value,
        km: preset.km,
        projectedLiters: preset.projectedLiters,
        projectedFreightCost: preset.projectedFreightCost,
        ...(prev.unitType === "Flete"
          ? { executedLiters: preset.projectedLiters, executedFreightCost: preset.projectedFreightCost }
          : editingId === null
            ? { executedLiters: null, executedFreightCost: 0 }
            : { executedLiters: null }),
      }));
      return;
    }
    const key = normalizeDestinationKey(value);
    const catalogDest = destinations.find((entry) => normalizeDestinationKey(entry.name) === key);
    setForm((prev) => ({
      ...prev,
      destination: value,
      ...(catalogDest?.numericValue !== null && catalogDest?.numericValue !== undefined ? { km: catalogDest.numericValue } : {}),
    }));
  };

  const handleUnitTypeChange = (unitType: "Hino" | "Flete") => {
    setForm((prev) => {
      if (unitType === "Flete") {
        return {
          ...prev,
          unitType,
          executedLiters: prev.executedLiters ?? prev.projectedLiters,
          executedFreightCost: !editingId && prev.executedFreightCost === 0 ? prev.projectedFreightCost : prev.executedFreightCost,
        };
      }
      const preset = lookupHinoDestinationPreset(prev.destination);
      return {
        ...prev,
        unitType,
        executedLiters: null,
        executedFreightCost:
          !editingId && preset && prev.executedFreightCost === preset.projectedFreightCost ? 0 : prev.executedFreightCost,
      };
    });
  };

  const fuelPrice = paramsQuery.data?.find((p) => p.key === "precio_litro")?.value ?? DEFAULT_FORMULA_PARAMS.fuelPricePerLiter;
  const hinoYield = paramsQuery.data?.find((p) => p.key === "rendimiento_hino_flete")?.value ?? DEFAULT_FORMULA_PARAMS.hinoYieldKmPerGallon;
  const cpkHino = paramsQuery.data?.find((p) => p.key === "cpk_hino")?.value ?? DEFAULT_FORMULA_PARAMS.cpkHino;
  const preview = calculateHinoTrip(
    {
      date: form.date,
      unitType: form.unitType,
      km: form.km,
      management: form.management,
      projectedLiters: form.projectedLiters,
      executedLiters: form.executedLiters,
      projectedFreightCost: form.projectedFreightCost,
      executedFreightCost: form.executedFreightCost,
    },
    {
      ...DEFAULT_FORMULA_PARAMS,
      fuelPricePerLiter: fuelPrice,
      hinoYieldKmPerGallon: hinoYield,
      cpkHino,
    }
  );
  const previewExecutedLiters = preview.executedLiters;
  const managementEntry = managementEntries.find((entry) => entry.name === form.management || entry.code === form.management);
  const previewAccount = managementEntry
    ? { cd: managementEntry.city ?? deriveAccountAndCd(form.management).cd, account: managementEntry.account ?? deriveAccountAndCd(form.management).account }
    : deriveAccountAndCd(form.management);
  const previewMonth = preview.month;
  const modalError = createMutation.error?.message || updateMutation.error?.message || null;
  const totalSavings = trips.reduce((s, t) => s + t.savings, 0);
  const totalProjected = trips.reduce((s, t) => s + t.totalProjected, 0);
  const totalExecuted = trips.reduce((s, t) => s + t.totalExecuted, 0);
  const totalLiters = trips.reduce((s, t) => s + t.executedLiters, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 text-[#3B0709] sm:flex-row sm:items-center sm:p-5">
        <div>
          <h2 className="text-[22px] font-bold">Distribución Hino-Flete</h2>
          <p className="mt-1 max-w-2xl text-[13px] text-[#7A2A2E]">
            CPK = KM × 15.824 (Hino) o 0 (Flete) · Galones = KM / 15 · Lts = Gal × 3.7854 · Ahorro = Total Proy − CPK − Total Ejec.
          </p>
        </div>
        <Button
          onClick={openCreateModal}
          className="min-h-11 rounded-xl bg-[#FFCD0E] px-4 text-[13px] font-bold text-[#3B0709] hover:bg-[#F0BE00]"
        >
          <Plus className="mr-1.5 h-4 w-4" /> Registrar viaje
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-5 shadow-sm">
          <Route className="h-5 w-5 text-[#7A2A2E]" />
          <p className="mt-3 text-[12px] font-bold text-[#7A2A2E]">Viajes registrados</p>
          <p className="mt-1 text-2xl font-bold text-[#3B0709]">{trips.length}</p>
        </div>
        <div className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-5 shadow-sm">
          <CircleDollarSign className="h-5 w-5 text-emerald-600" />
          <p className="mt-3 text-[12px] font-bold text-[#7A2A2E]">Ahorro neto</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{fmtMoney(totalSavings)}</p>
        </div>
        <div className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-5 shadow-sm">
          <Truck className="h-5 w-5 text-[#3B0709]" />
          <p className="mt-3 text-[12px] font-bold text-[#7A2A2E]">Proy vs Ejec</p>
          <p className="mt-1 text-sm font-bold text-[#3B0709]">
            {fmtMoney(totalProjected)} / {fmtMoney(totalExecuted)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-5 shadow-sm">
          <Fuel className="h-5 w-5 text-[#FFCD0E]" />
          <p className="mt-3 text-[12px] font-bold text-[#7A2A2E]">Combustible ejec.</p>
          <p className="mt-1 text-2xl font-bold text-[#3B0709]">{totalLiters.toFixed(1)} L</p>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 shadow-sm print:hidden">
        <label className="text-xs font-bold text-[#7A2A2E]">Desde<input type="date" value={filters.fromDate} onChange={(e) => setFilters({ ...filters, fromDate: e.target.value })} className="mt-1 block h-9 rounded-lg border border-[#F0C9CB] px-2 text-[#3B0709]" /></label>
        <label className="text-xs font-bold text-[#7A2A2E]">Hasta<input type="date" value={filters.toDate} onChange={(e) => setFilters({ ...filters, toDate: e.target.value })} className="mt-1 block h-9 rounded-lg border border-[#F0C9CB] px-2 text-[#3B0709]" /></label>
        <label className="text-xs font-bold text-[#7A2A2E]">Nombre / destino<input value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} placeholder="Transportista o destino" className="mt-1 block h-9 rounded-lg border border-[#F0C9CB] px-3 text-[#3B0709]" /></label>
        <label className="text-xs font-bold text-[#7A2A2E]">Ciudad<select value={filters.city} onChange={(e) => setFilters({ ...filters, city: e.target.value })} className="mt-1 block h-9 rounded-lg border border-[#F0C9CB] px-3 text-[#3B0709]"><option>TODOS</option><option>MANAGUA</option><option>ESTELI</option></select></label>
        <Button variant="outline" onClick={() => setPrintMode(true)} disabled={printMode} className="h-11 border-[#F0C9CB] bg-[#FFFFFF] text-[12px] font-bold text-[#3B0709]">Exportar PDF del rango</Button>
      </div>

      <div className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 shadow-sm print:border-0 print:p-0 print:shadow-none">
        <p className="mb-3 hidden text-sm font-bold print:block">Reporte Hino-Flete · {filters.fromDate || "Inicio"} a {filters.toDate || "Hoy"} · Ciudad: {filters.city}</p>
        {tripsQuery.isLoading && <p className="p-4 text-sm text-[#7A2A2E]">Cargando viajes…</p>}
        {tripsQuery.isError && <p className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">No se pudieron cargar los viajes. <button className="font-bold underline" onClick={() => tripsQuery.refetch()}>Reintentar</button></p>}
        {deleteMutation.error && <p className="mb-3 rounded-lg bg-rose-50 p-3 text-xs font-semibold text-rose-700">No se pudo eliminar el viaje: {deleteMutation.error.message}</p>}
        {!tripsQuery.isLoading && !tripsQuery.isError && trips.length === 0 && <p className="p-4 text-[14px] text-[#7A2A2E]">No hay viajes{filters.fromDate || filters.toDate || filters.search || filters.city !== "TODOS" ? ` para ciudad ${filters.city}, desde ${filters.fromDate || "el inicio"} hasta ${filters.toDate || "hoy"}${filters.search ? ` y búsqueda “${filters.search}”` : ""}` : ""}. {(filters.fromDate || filters.toDate || filters.search || filters.city !== "TODOS") && <button type="button" className="ml-2 font-bold text-[#3B0709] underline" onClick={() => setFilters({ fromDate: "", toDate: "", search: "", city: "TODOS" })}>Limpiar filtros</button>}</p>}
        <TablePagination page={page} onPageChange={setPage} hasNext={trips.length >= 200} loading={tripsQuery.isFetching} />
        <div className="max-h-[calc(100dvh-18rem)] overflow-auto print:max-h-none print:overflow-visible"><table className="ops-table w-full min-w-[1500px] text-left">
          <thead>
            <tr className="border-b border-[#F0C9CB]">
              <th className="px-3 py-3">Fecha</th>
              <th className="px-3 py-3">Mes</th>
              <th className="px-3 py-3">Ciudad</th>
              <th className="px-3 py-3">Cuenta</th>
              <th className="px-3 py-3">Unidad</th>
              <th className="px-3 py-3">Destino</th>
              <th className="px-3 py-3">KM</th>
              <th className="px-3 py-3">CPK</th>
              <th className="px-3 py-3">Combustible proy.</th>
              <th className="px-3 py-3">Combustible ejec.</th>
              <th className="px-3 py-3">Lts proy.</th>
              <th className="px-3 py-3">Lts ejec.</th>
              <th className="px-3 py-3">Total Proy</th>
              <th className="px-3 py-3">Total Ejec</th>
              <th className="px-3 py-3">Ahorro</th>
              <th className="px-3 py-3">Estado</th>
              <th className="px-3 py-3">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0C9CB]">
            {trips.map((t) => (
              <tr key={t.id} className="hover:bg-[#FFF1F1]">
                <td className="px-3 py-3">
                  <p className="font-bold text-[#3B0709]">{t.date}</p>
                </td>
                <td className="px-3 py-3 font-semibold">{t.month}</td>
                <td className="px-3 py-3 font-semibold">{t.cd}</td>
                <td className="px-3 py-3 font-mono">{t.account}</td>
                <td className="px-3 py-3 font-semibold">{t.unitType}</td>
                <td className="px-3 py-3">
                  <p className="font-semibold text-[#3B0709]">{t.destination}</p>
                  <p className="text-[10px] text-[#7A2A2E]">{t.management} · {t.carrierName}{t.invoiceNumber && t.invoiceNumber !== "N/A" ? ` · Fact. ${t.invoiceNumber}` : ""}</p>
                </td>
                <td className="px-3 py-3 font-semibold">{t.km}</td>
                <td className="px-3 py-3">{fmtMoney(t.cpk)}</td>
                <td className="px-3 py-3">{fmtMoney(t.projectedFuelCost)}</td>
                <td className="px-3 py-3">{fmtMoney(t.executedFuelCost)}</td>
                <td className="px-3 py-3">{t.projectedLiters.toFixed(2)} L</td>
                <td className="px-3 py-3">{t.executedLiters.toFixed(2)} L</td>
                <td className="px-3 py-3">{fmtMoney(t.totalProjected)}</td>
                <td className="px-3 py-3">{fmtMoney(t.totalExecuted)}</td>
                <td className={`px-3 py-3 font-bold ${t.savings >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                  {fmtMoney(t.savings)}
                </td>
                <td className="px-3 py-3">
                  <Badge className={t.status === "EJECUTADO" ? "bg-emerald-50 text-emerald-700" : "bg-[#FFF4C2] text-[#8A0208]"}>
                    {t.status}
                  </Badge>
                </td>
                <td className="whitespace-nowrap px-3 py-3"><button title="Corregir viaje" aria-label={`Corregir viaje ${t.destination} del ${t.date}`} className="mr-2 rounded p-1 text-sky-700 hover:bg-sky-50" onClick={() => { createMutation.reset(); updateMutation.reset(); setEditingId(t.id); setForm({ date: t.date, unitType: t.unitType as "Hino" | "Flete", destination: t.destination, km: t.km, management: t.management, carrierName: t.carrierName, projectedLiters: t.projectedLiters, executedLiters: t.executedLiters, projectedFreightCost: t.projectedFreightCost, executedFreightCost: t.executedFreightCost, invoiceNumber: t.invoiceNumber ?? "N/A", status: t.status as "EJECUTADO" | "PROVISION", observations: t.observations ?? "" }); setOpen(true); }}><Pencil className="h-4 w-4" /></button><button title="Eliminar viaje" aria-label={`Eliminar viaje ${t.destination} del ${t.date}`} disabled={deleteMutation.isPending} className="rounded p-1 text-rose-700 hover:bg-rose-50 disabled:opacity-50" onClick={() => { if (confirm(`¿Eliminar el viaje ${t.destination} del ${t.date}?`)) deleteMutation.mutate({ id: t.id }); }}><Trash2 className="h-4 w-4" /></button></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B0709]/45 p-4 backdrop-blur-sm">
          <div className="sigol-glass-sheet max-h-[90dvh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-3xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#3B0709]">{editingId ? "Corregir viaje Hino-Flete" : "Registrar viaje Hino-Flete"}</h3>
              <button onClick={closeModal} aria-label="Cerrar formulario" className="rounded-lg p-1.5 text-[#7A2A2E] hover:bg-[#FFF1F1]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 text-xs">
              <label className="font-bold text-[#7A2A2E]">
                Fecha
                <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" />
              </label>
              <label className="font-bold text-[#7A2A2E]">
                Unidad
                <select value={form.unitType} onChange={(e) => handleUnitTypeChange(e.target.value as "Hino" | "Flete")} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]">
                  <option value="Hino">Hino (flota propia)</option>
                  <option value="Flete">Flete (externo)</option>
                </select>
              </label>
              <label className="font-bold text-[#7A2A2E]">
                Destino
                <input list="hino-destinations" value={form.destination} onChange={(e) => handleDestinationChange(e.target.value)} placeholder="Selecciona o escribe el destino" className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" />
                <datalist id="hino-destinations">{destinationOptions.map((entry) => <option key={entry.key} value={entry.name}>{entry.label}</option>)}</datalist>
                {matchedPreset && (
                  <span className="mt-1 block text-[10px] font-semibold text-emerald-700">
                    Tarifa Excel: {matchedPreset.km} km · {matchedPreset.projectedLiters} L · {fmtMoney(matchedPreset.projectedFreightCost)}
                  </span>
                )}
              </label>
              <label className="font-bold text-[#7A2A2E]">
                Kilómetros (KM)
                <input type="number" value={form.km} onChange={(e) => setForm({ ...form, km: Number(e.target.value) })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" />
              </label>
              <label className="font-bold text-[#7A2A2E]">
                Gestión
                <select value={form.management} onChange={(e) => setForm({ ...form, management: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]">
                  {managementEntries.length ? managementEntries.map((entry) => <option key={entry.id} value={entry.name}>{entry.name}</option>) : <><option>Norte Cross Docking</option><option>Cross Docking</option><option>Operador Independiente</option><option>Centralizado</option></>}
                </select>
              </label>
              <label className="font-bold text-[#7A2A2E]">
                Estado
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as "EJECUTADO" | "PROVISION" })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]">
                  <option value="EJECUTADO">EJECUTADO</option>
                  <option value="PROVISION">PROVISION</option>
                </select>
              </label>
              <label className="font-bold text-[#7A2A2E]">
                Litros proyectados
                <input type="number" value={form.projectedLiters} onChange={(e) => setForm({ ...form, projectedLiters: Number(e.target.value) })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" />
              </label>
              <label className="font-bold text-[#7A2A2E]">
                Flete proyectado (C$)
                <input type="number" value={form.projectedFreightCost} onChange={(e) => setForm({ ...form, projectedFreightCost: Number(e.target.value) })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" />
              </label>
              <label className="font-bold text-[#7A2A2E] sm:col-span-2">
                Flete ejecutado (C$)
                <input type="number" value={form.executedFreightCost} onChange={(e) => setForm({ ...form, executedFreightCost: Number(e.target.value) })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" />
              </label>
              <label className="font-bold text-[#7A2A2E]">{form.unitType === "Hino" ? "Litros ejecutados (por KM)" : "Litros ejecutados"}<input type="number" min="0" step="any" readOnly={form.unitType === "Hino"} value={form.unitType === "Hino" ? previewExecutedLiters : form.executedLiters ?? ""} onChange={(e) => setForm({ ...form, executedLiters: e.target.value === "" ? null : Number(e.target.value) })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709] read-only:bg-[#FFF1F1]" /></label>
              <label className="font-bold text-[#7A2A2E]">Transportista<input value={form.carrierName} onChange={(e) => setForm({ ...form, carrierName: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" /></label>
              <label className="font-bold text-[#7A2A2E]">Factura<input value={form.invoiceNumber} onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" /></label>
              <label className="font-bold text-[#7A2A2E] sm:col-span-2">Observaciones<input value={form.observations} onChange={(e) => setForm({ ...form, observations: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" /></label>
            </div>
            <div className="mt-4 grid gap-2 rounded-xl bg-[#FFFFFF] p-3 text-xs sm:grid-cols-3">
              <p>Mes: <b>{previewMonth}</b></p><p>Ciudad: <b>{previewAccount.cd}</b></p><p>Cuenta: <b>{previewAccount.account}</b></p>
              <p>CPK: <b>{fmtMoney(preview.cpk)}</b></p><p>Galones: <b>{preview.gallons.toFixed(2)}</b></p><p>Lts (KM): <b>{preview.liters.toFixed(2)} L</b></p>
              <p>Comb. proy.: <b>{fmtMoney(preview.projectedFuelCost)}</b></p><p>Comb. ejec.: <b>{fmtMoney(preview.executedFuelCost)}</b></p><p>Precio/litro: <b>{fmtMoney(fuelPrice)}</b></p>
              <p>Total Proy: <b>{fmtMoney(preview.totalProjected)}</b></p><p>Total Ejec: <b>{fmtMoney(preview.totalExecuted)}</b></p><p className={preview.savings >= 0 ? "text-emerald-700" : "text-rose-600"}>Ahorro: <b>{fmtMoney(preview.savings)}</b></p>
            </div>
            {modalError && <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{modalError}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" onClick={closeModal}>Cancelar</Button>
              <Button onClick={() => editingId ? updateMutation.mutate({ ...form, id: editingId }) : createMutation.mutate(form)} disabled={createMutation.isPending || updateMutation.isPending} className="bg-[#FFCD0E] text-[#3B0709] hover:bg-[#F0BE00]">
                <Check className="mr-1.5 h-4 w-4" /> {editingId ? "Guardar corrección" : "Guardar viaje"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function EfectividadView() {
  const utils = trpc.useUtils();
  const catalogQuery = trpc.catalogs.list.useQuery();
  const paramsQuery = trpc.parameters.list.useQuery();
  const [filters, setFilters] = useState({ fromDate: "", toDate: "", search: "" });
  const [printMode, setPrintMode] = useState(false);
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [filters]);
  const routesQuery = trpc.delivery.list.useQuery({ ...filters, fromDate: filters.fromDate || undefined, toDate: filters.toDate || undefined, take: printMode ? 10000 : 200, skip: printMode ? 0 : page * 200 });
  const channelsQuery = trpc.delivery.kpisByChannel.useQuery();
  const summaryQuery = trpc.dashboard.summary.useQuery();
  const createMutation = trpc.delivery.create.useMutation({
    onSuccess: () => {
      utils.delivery.list.invalidate();
      utils.delivery.kpisByChannel.invalidate();
      utils.dashboard.summary.invalidate(); utils.dashboard.trends.invalidate();
      setOpen(false);
      setEditingId(null);
    },
  });
  const updateMutation = trpc.delivery.update.useMutation({ onSuccess: () => { utils.delivery.list.invalidate(); utils.delivery.kpisByChannel.invalidate(); utils.dashboard.summary.invalidate(); utils.dashboard.trends.invalidate(); setOpen(false); setEditingId(null); } });
  const deleteMutation = trpc.delivery.delete.useMutation({ onSuccess: () => { utils.delivery.list.invalidate(); utils.delivery.kpisByChannel.invalidate(); utils.dashboard.summary.invalidate(); utils.dashboard.trends.invalidate(); } });

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingGroup, setEditingGroup] = useState(false);
  const [form, setForm] = useState({
    date: "2026-12-18",
    cd: "DISMANA",
    deliveryGroup: "Jimy",
    driverCount: 1,
    assistantCount: 2,
    truckType: "HINO" as "HINO" | "ISUZU" | "JAC" | "FLETE" | "FURGON",
    capacity: 350000,
    unitCapacity: 350000,
    sharedWithId: undefined as number | undefined,
    hhRoute: "MANMR12",
    channel: "MAYOREO",
    invoicedPresale: 185000,
    presaleCode: "MANMP02",
    destination: "RUTA 1 - MP02",
    clientsCount: 10,
    routeStart: "05:50",
    routeEnd: "16:30",
    km: 120,
    externalFreightCost: 0,
    returnAmount: 500,
    returnReasonCode: "CO02",
    returnConcept: "Cliente Reduce Pedido",
    returnArea: "Comercial",
    completeDeliveries: 9,
  });
  const sharedCandidates = trpc.delivery.list.useQuery({ fromDate: form.date, toDate: form.date, take: 1000 }, { enabled: open && !editingGroup });
  const candidates = (sharedCandidates.data ?? []).filter((row) => row.id !== editingId && row.cd === form.cd && row.truckType === form.truckType && !row.capacityGroupId);

  const kpis = summaryQuery.data?.delivery;
  const routes = routesQuery.data ?? [];
  useEffect(() => {
    if (!printMode || !routesQuery.data) return;
    const timer = window.setTimeout(() => window.print(), 150);
    const finish = () => setPrintMode(false);
    window.addEventListener("afterprint", finish, { once: true });
    return () => { window.clearTimeout(timer); window.removeEventListener("afterprint", finish); };
  }, [printMode, routesQuery.data]);
  const channels = channelsQuery.data ?? [];
  const catalogEntries = catalogQuery.data ?? [];
  const unitEntries = catalogEntries.filter((entry) => entry.category === "unit");
  const destinationEntries = catalogEntries.filter((entry) => entry.category === "destination");
  const returnReasonEntries = catalogEntries.filter((entry) => entry.category === "return_reason");

  const deliveryGroupOptions = Array.from(
    new Set(DELIVERY_GROUP_PRESETS.map((preset) => preset.deliveryGroup))
  );
  const matchedDeliveryGroup = lookupDeliveryGroupPreset(form.deliveryGroup, form.cd);
  const handleDeliveryGroupChange = (value: string, cdOverride?: string) => {
    const preset = lookupDeliveryGroupPreset(value, cdOverride ?? form.cd);
    if (!preset) {
      setForm((prev) => ({ ...prev, deliveryGroup: value }));
      return;
    }
    setForm((prev) => {
      const keepShared = Boolean(prev.sharedWithId || editingGroup);
      const nextCapacity = keepShared ? Math.min(prev.capacity, preset.capacity) : preset.capacity;
      return {
        ...prev,
        deliveryGroup: value,
        cd: cdOverride ?? preset.cd,
        hhRoute: preset.hhRoute,
        channel: preset.channel,
        truckType: preset.truckType,
        unitCapacity: preset.capacity,
        capacity: nextCapacity,
        sharedWithId: prev.sharedWithId && prev.truckType !== preset.truckType ? undefined : prev.sharedWithId,
        presaleCode: preset.presaleCode,
        driverCount: prev.sharedWithId ? 0 : preset.driverCount,
        assistantCount: prev.sharedWithId ? 0 : preset.assistantCount,
      };
    });
  };
  const handleDeliveryGroupBlur = () => {
    const preset = lookupDeliveryGroupPreset(form.deliveryGroup, form.cd);
    if (preset && form.deliveryGroup !== preset.deliveryGroup) {
      setForm((prev) => ({ ...prev, deliveryGroup: preset.deliveryGroup }));
    }
  };
  const handleCdChange = (cd: string) => {
    const preset = lookupDeliveryGroupPreset(form.deliveryGroup, cd);
    if (preset && preset.cd === cd && normalizeDestinationKey(form.deliveryGroup) === "tercero") {
      handleDeliveryGroupChange(preset.deliveryGroup, cd);
      return;
    }
    setForm((prev) => ({ ...prev, cd }));
  };
  const closeDeliveryModal = () => {
    createMutation.reset();
    updateMutation.reset();
    setOpen(false);
    setEditingId(null);
    setEditingGroup(false);
  };
  const paramMap = new Map((paramsQuery.data ?? []).map((p) => [p.key, p.value]));
  const deliveryPreview = calculateDeliveryRoute(
    {
      date: form.date,
      driverCount: form.sharedWithId ? 0 : form.driverCount,
      assistantCount: form.sharedWithId ? 0 : form.assistantCount,
      truckType: form.truckType,
      capacity: form.capacity,
      invoicedPresale: form.invoicedPresale,
      clientsCount: form.clientsCount,
      routeStart: form.routeStart || null,
      routeEnd: form.routeEnd || null,
      km: form.km,
      externalFreightCost: form.externalFreightCost,
      returnAmount: form.returnAmount,
      completeDeliveries: form.completeDeliveries,
    },
    {
      ...DEFAULT_FORMULA_PARAMS,
      dailyRouteSalary: paramMap.get("salario_diario_ruta") ?? DEFAULT_FORMULA_PARAMS.dailyRouteSalary,
      mealAllowanceAmount: paramMap.get("viatico_alimentacion") ?? DEFAULT_FORMULA_PARAMS.mealAllowanceAmount,
      routeOvertimeHourlyRate: paramMap.get("tarifa_hora_extra_ruta") ?? DEFAULT_FORMULA_PARAMS.routeOvertimeHourlyRate,
      fuelPricePerLiter: paramMap.get("precio_litro") ?? DEFAULT_FORMULA_PARAMS.fuelPricePerLiter,
      deliveryYieldKmPerGallon: paramMap.get("rendimiento_entrega") ?? DEFAULT_FORMULA_PARAMS.deliveryYieldKmPerGallon,
      cpkHino: paramMap.get("cpk_hino") ?? DEFAULT_FORMULA_PARAMS.cpkHino,
      cpkIsuzu: paramMap.get("cpk_isuzu") ?? DEFAULT_FORMULA_PARAMS.cpkIsuzu,
      cpkJac: paramMap.get("cpk_jac") ?? DEFAULT_FORMULA_PARAMS.cpkJac,
      avgBoxPrice: paramMap.get("precio_caja_promedio") ?? DEFAULT_FORMULA_PARAMS.avgBoxPrice,
    }
  );

  const kpiCards = [
    { label: "Efectividad de Entrega", value: fmtPct(kpis?.effectiveness), note: "(Preventa - Dev) / Preventa", icon: PackageCheck },
    { label: "% Capacidad (TruckFill)", value: fmtPct(kpis?.truckFill), note: "Preventa / Capacidad camión", icon: Gauge },
    { label: "OTIF", value: fmtPct(kpis?.otif), note: "Entregas completas / Clientes", icon: Check },
    { label: "Rentabilidad / KM", value: fmtMoney(kpis?.profitabilityPerKm), note: "Ingreso/KM − Costo/KM", icon: TrendingUp },
    { label: "Costo Total de Ruta", value: fmtMoney(kpis?.totalRouteCost), note: "CPK + Comb + Salario + Viát + HE", icon: CircleDollarSign },
    { label: "Costo por Envío", value: fmtMoney(kpis?.costPerDelivery), note: "Costo Total / Clientes", icon: Truck },
    { label: "Costo / KM vs Ingreso / KM", value: `${fmtMoney(kpis?.costPerKm)} / ${fmtMoney(kpis?.revenuePerKm)}`, note: "Eficiencia por kilómetro", icon: Route },
    { label: "Despacho de Cajas / Costo Caja", value: `${(kpis?.totalBoxes ?? 0).toFixed(1)} cj · ${fmtMoney(kpis?.costPerBox)}`, note: "Base C$ 1,600 / caja", icon: Boxes },
    { label: "Tiempo x Entrega", value: kpis?.timePerDelivery ? `${kpis.timePerDelivery.toFixed(0)} min` : "—", note: "Promedio por cliente visitado", icon: Clock3 },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 text-[#3B0709] sm:flex-row sm:items-center sm:p-5">
        <div>
          <h2 className="text-[22px] font-bold">Efectividad de entrega y rentabilidad</h2>
          <p className="mt-1 max-w-2xl text-[13px] text-[#7A2A2E]">
            Flete y furgón sin CPK Hino. Viáticos hasta las 06:00 y desde las 18:00.
          </p>
        </div>
        <Button
          onClick={() => { createMutation.reset(); updateMutation.reset(); setEditingId(null); setEditingGroup(false); setForm((current) => ({ ...current, sharedWithId: undefined, capacity: current.unitCapacity, driverCount: 1, assistantCount: 2 })); setOpen(true); }}
          className="min-h-11 rounded-xl bg-[#FFCD0E] px-4 text-[13px] font-bold text-[#3B0709] hover:bg-[#F0BE00]"
        >
          <Plus className="mr-1.5 h-4 w-4" /> Registrar ruta
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpiCards.map(({ label, value, note, icon: Icon }) => (
          <div key={label} className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-bold text-[#7A2A2E]">{label}</p>
              <Icon className="h-4 w-4 text-[#7A2A2E]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#3B0709]">{value}</p>
            <p className="mt-1 text-[11px] text-[#7A2A2E]">{note}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-5 shadow-sm">
        <h3 className="text-sm font-bold uppercase tracking-wider text-[#3B0709]">
          Comparativo ponderado por canal (Resumen Canales)
        </h3>
        <div className="mt-4 overflow-x-auto">
          <table className="ops-table w-full min-w-[780px] text-left">
            <thead>
              <tr className="border-b border-[#F0C9CB]">
                <th className="px-3 py-2.5">Canal</th>
                <th className="px-3 py-2.5">Viajes</th>
                <th className="px-3 py-2.5">TruckFill</th>
                <th className="px-3 py-2.5">Ventas</th>
                <th className="px-3 py-2.5">Devoluciones</th>
                <th className="px-3 py-2.5">% Dev</th>
                <th className="px-3 py-2.5">Efectividad</th>
                <th className="px-3 py-2.5">OTIF</th>
                <th className="px-3 py-2.5">Costo x Envío</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0C9CB]">
              {channels.map((c) => (
                <tr key={c.channel}>
                  <td className="px-3 py-3 font-bold text-[#3B0709]">{c.channel}</td>
                  <td className="px-3 py-3">{c.trips}</td>
                  <td className="px-3 py-3 font-semibold">{fmtPct(c.truckFill)}</td>
                  <td className="px-3 py-3">{fmtMoney(c.sales)}</td>
                  <td className="px-3 py-3 text-rose-600">{fmtMoney(c.returns)}</td>
                  <td className="px-3 py-3">{fmtPct(c.returnPct)}</td>
                  <td className="px-3 py-3 font-bold text-emerald-700">{fmtPct(c.effectiveness)}</td>
                  <td className="px-3 py-3 font-bold">{fmtPct(c.otif)}</td>
                  <td className="px-3 py-3">{fmtMoney(c.costPerDelivery)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 shadow-sm print:hidden">
        <label className="text-xs font-bold text-[#7A2A2E]">Desde<input type="date" value={filters.fromDate} onChange={(e) => setFilters({ ...filters, fromDate: e.target.value })} className="mt-1 block h-9 rounded-lg border border-[#F0C9CB] px-2 text-[#3B0709]" /></label>
        <label className="text-xs font-bold text-[#7A2A2E]">Hasta<input type="date" value={filters.toDate} onChange={(e) => setFilters({ ...filters, toDate: e.target.value })} className="mt-1 block h-9 rounded-lg border border-[#F0C9CB] px-2 text-[#3B0709]" /></label>
        <label className="text-xs font-bold text-[#7A2A2E]">Nombre / ruta / destino<input value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} className="mt-1 block h-9 rounded-lg border border-[#F0C9CB] px-3 text-[#3B0709]" /></label>
        <Button variant="outline" onClick={() => setPrintMode(true)} disabled={printMode} className="h-11 border-[#F0C9CB] bg-[#FFFFFF] text-[12px] font-bold text-[#3B0709]">Exportar PDF del rango</Button>
      </div>
      <div className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 shadow-sm print:border-0 print:p-0 print:shadow-none">
        <p className="mb-3 hidden text-sm font-bold print:block">Reporte de efectividad · {filters.fromDate || "Inicio"} a {filters.toDate || "Hoy"}</p>
        {routesQuery.isLoading && <p className="p-4 text-sm text-[#7A2A2E]">Cargando rutas…</p>}
        {routesQuery.isError && <p className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">No se pudieron cargar las rutas. <button className="font-bold underline" onClick={() => routesQuery.refetch()}>Reintentar</button></p>}
        {!routesQuery.isLoading && !routesQuery.isError && routes.length === 0 && <p className="p-4 text-[14px] text-[#7A2A2E]">No hay rutas{filters.fromDate || filters.toDate || filters.search ? ` desde ${filters.fromDate || "el inicio"} hasta ${filters.toDate || "hoy"}${filters.search ? ` y búsqueda “${filters.search}”` : ""}` : ""}. {(filters.fromDate || filters.toDate || filters.search) && <button type="button" className="ml-2 font-bold text-[#3B0709] underline" onClick={() => setFilters({ fromDate: "", toDate: "", search: "" })}>Limpiar filtros</button>}</p>}
        <TablePagination page={page} onPageChange={setPage} hasNext={routes.length >= 200} loading={routesQuery.isFetching} />
        <div className="max-h-[calc(100dvh-18rem)] overflow-auto print:max-h-none print:overflow-visible"><table className="ops-table w-full min-w-[1900px] text-left">
          <thead>
            <tr className="border-b border-[#F0C9CB]">
              <th className="px-3 py-3">Fecha / Sem</th>
              <th className="px-3 py-3">CD / Canal</th>
              <th className="px-3 py-3">Unidad</th>
              <th className="px-3 py-3">N.º / código de HH</th>
              <th className="px-3 py-3">Destino</th>
              <th className="px-3 py-3">Código preventa</th>
              <th className="px-3 py-3">Tiempo total</th>
              <th className="px-3 py-3">KM</th>
              <th className="px-3 py-3">Litros / KM</th>
              <th className="px-3 py-3">Costo CPK / flete</th>
              <th className="px-3 py-3">Viáticos D / C</th>
              <th className="px-3 py-3">Horas extra</th>
              <th className="px-3 py-3">Preventa Fact.</th>
              <th className="px-3 py-3">Devolución</th>
              <th className="px-3 py-3">Efectiv. / OTIF / Cap.</th>
              <th className="px-3 py-3">Costo Ruta</th>
              <th className="px-3 py-3">Rentab./KM</th>
              <th className="px-3 py-3">Estado</th>
              <th className="px-3 py-3">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0C9CB]">
            {routes.map((r) => (
              <tr key={r.id} className="hover:bg-[#FFF1F1]">
                <td className="px-3 py-3">
                  <p className="font-bold text-[#3B0709]">{r.date}</p>
                  <p className="text-[10px] text-[#7A2A2E]">Sem {r.week}</p>
                </td>
                <td className="px-3 py-3">
                  <p className="font-semibold">{r.cd}</p>
                  <p className="text-[10px] text-[#7A2A2E]">{r.channel}</p>
                </td>
                <td className="px-3 py-3 font-semibold text-[#3B0709]">{r.truckType} · {r.deliveryGroup}<p className="text-[10px] text-[#7A2A2E]">{fmtMoney(r.capacity)}{r.capacityGroupId ? " · Compartida" : ""}</p><p className="text-[10px] text-[#7A2A2E]">{r.driverCount} conductor(es) · {r.assistantCount} auxiliar(es)</p></td>
                <td className="px-3 py-3 font-bold text-[#3B0709]">{r.hhRoute}</td>
                <td className="px-3 py-3">{r.destination}</td>
                <td className="px-3 py-3 font-mono">{r.presaleCode}</td>
                <td className="px-3 py-3">{formatMinutesToDuration(r.totalMinutes)}</td>
                <td className="px-3 py-3">{r.km.toLocaleString("es-NI")}</td>
                <td className="px-3 py-3">{r.litersPerKm.toFixed(4)} L/km</td>
                <td className="px-3 py-3">{fmtMoney(r.cpkFreightCost)}</td>
                <td className="px-3 py-3"><p>D {fmtMoney(r.breakfastAllowance)}</p><p>C {fmtMoney(r.dinnerAllowance)}</p></td>
                <td className="px-3 py-3"><p>{formatMinutesToDuration(r.overtimeMinutes)}</p><p className="text-[10px] text-[#7A2A2E]">{fmtMoney(r.overtimeCost)}</p></td>
                <td className="px-3 py-3 font-semibold">{fmtMoney(r.invoicedPresale)}</td>
                <td className="px-3 py-3">
                  <p className="font-semibold text-rose-600">{fmtMoney(r.returnAmount)}</p>
                  <p className="text-[10px] text-[#7A2A2E]">{r.returnReasonCode} · {r.returnConcept}</p>
                </td>
                <td className="px-3 py-3">
                  <span className="font-bold text-emerald-700">{fmtPct(r.deliveryEffectiveness)}</span> ·{" "}
                  <span>{fmtPct(r.otif)}</span> ·{" "}
                  <span className="text-[#7A2A2E]">{fmtPct(r.capacityPct)}</span>
                </td>
                <td className="px-3 py-3 font-semibold">{fmtMoney(r.totalRouteCost)}</td>
                <td className="px-3 py-3 font-bold text-[#7A2A2E]">{fmtMoney(r.profitabilityPerKm)}</td>
                <td className="px-3 py-3">
                  <Badge className="bg-[#FFF1F1] text-[#3B0709]">{r.profitabilityStatus || "SIN KM"}</Badge>
                </td>
                <td className="whitespace-nowrap px-3 py-3"><button title="Corregir ruta" className="mr-2 rounded p-1 text-sky-700 hover:bg-sky-50" onClick={() => { createMutation.reset(); updateMutation.reset(); setEditingId(r.id); setEditingGroup(Boolean(r.capacityGroupId)); setForm({ date: r.date, cd: r.cd, deliveryGroup: r.deliveryGroup, driverCount: r.driverCount, assistantCount: r.assistantCount, truckType: r.truckType as typeof form.truckType, capacity: r.capacity, unitCapacity: r.unitCapacity ?? r.capacity, sharedWithId: undefined, hhRoute: r.hhRoute, channel: r.channel, invoicedPresale: r.invoicedPresale, presaleCode: r.presaleCode, destination: r.destination, clientsCount: r.clientsCount, routeStart: r.routeStart ?? "", routeEnd: r.routeEnd ?? "", km: r.km, externalFreightCost: ["FLETE", "FURGON"].includes(r.truckType) ? r.cpkFreightCost : 0, returnAmount: r.returnAmount, returnReasonCode: r.returnReasonCode, returnConcept: r.returnConcept, returnArea: r.returnArea, completeDeliveries: r.completeDeliveries }); setOpen(true); }}><Pencil className="h-4 w-4" /></button><button title="Eliminar ruta" className="rounded p-1 text-rose-700 hover:bg-rose-50" onClick={() => { if (confirm(`¿Eliminar la ruta ${r.destination} del ${r.date}?`)) deleteMutation.mutate({ id: r.id }); }}><Trash2 className="h-4 w-4" /></button></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B0709]/45 p-4 backdrop-blur-sm">
          <div className="sigol-glass-sheet max-h-[90dvh] w-full max-w-4xl overflow-y-auto overscroll-contain rounded-3xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#3B0709]">{editingId ? "Corregir ruta de efectividad" : "Registrar ruta de efectividad"}</h3>
              <button onClick={closeDeliveryModal} aria-label="Cerrar formulario" className="rounded-lg p-1.5 text-[#7A2A2E] hover:bg-[#FFF1F1]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3 text-xs">
              <label className="font-bold text-[#7A2A2E]">
                Fecha
                <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" />
              </label>
              <label className="font-bold text-[#7A2A2E]">
                Grupo de reparto
                <input
                  list="delivery-groups"
                  value={form.deliveryGroup}
                  onChange={(e) => handleDeliveryGroupChange(e.target.value)}
                  onBlur={handleDeliveryGroupBlur}
                  placeholder="Selecciona o escribe el transportista"
                  className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]"
                />
                <datalist id="delivery-groups">
                  {deliveryGroupOptions.map((name) => {
                    const presets = DELIVERY_GROUP_PRESETS.filter((p) => p.deliveryGroup === name);
                    const desc = presets.map((p) => `${p.cd} · ${p.hhRoute} · ${p.truckType} · ${p.channel}`).join(" / ");
                    return <option key={name} value={name}>{desc}</option>;
                  })}
                </datalist>
                {matchedDeliveryGroup && (
                  <span className="mt-1 block text-[10px] font-semibold text-emerald-700">
                    Perfil automático: {matchedDeliveryGroup.cd} · {matchedDeliveryGroup.hhRoute} · {matchedDeliveryGroup.truckType} · {matchedDeliveryGroup.driverCount} cond / {matchedDeliveryGroup.assistantCount} aux
                  </span>
                )}
              </label>
              <label className="font-bold text-[#7A2A2E]">
                Centro de distribución
                <select value={form.cd} onChange={(e) => handleCdChange(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]">
                  <option value="DISMANA">DISMANA</option>
                  <option value="ESTELI">ESTELI</option>
                  {!["DISMANA", "ESTELI"].includes(form.cd) && <option value={form.cd}>{form.cd}</option>}
                </select>
              </label>
              <label className="font-bold text-[#7A2A2E]">
                Canal
                <select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]">
                  <option>MAYOREO</option>
                  <option>MODERNO</option>
                  <option>OPERADORES</option>
                </select>
              </label>
              <label className="font-bold text-[#7A2A2E]">
                Camión
                <select value={form.truckType} onChange={(e) => { const truckType = e.target.value as typeof form.truckType; const capacity = TRUCK_CAPACITIES[truckType] ?? 350000; setForm({ ...form, truckType, capacity, unitCapacity: capacity, sharedWithId: undefined }); }} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]">
                  {(unitEntries.length ? unitEntries.map((entry) => entry.code.toUpperCase()) : ["HINO", "ISUZU", "JAC", "FLETE", "FURGON"]).map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                </select>
              </label>
              {!editingGroup && <label className="font-bold text-[#7A2A2E]">Compartir unidad con otra ruta<select value={form.sharedWithId ?? ""} onChange={(e) => { const linked = candidates.find((row) => row.id === Number(e.target.value)); const unitCapacity = linked?.unitCapacity ?? linked?.capacity ?? form.unitCapacity; setForm({ ...form, sharedWithId: linked?.id, unitCapacity, capacity: linked ? unitCapacity / 2 : unitCapacity, ...(linked ? { driverCount: 0, assistantCount: 0 } : { driverCount: 1, assistantCount: 2 }) }); }} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]"><option value="">Unidad independiente</option>{candidates.map((row) => <option key={row.id} value={row.id}>{row.deliveryGroup} · {row.channel} · {row.hhRoute}</option>)}</select></label>}
              <label className="font-bold text-[#7A2A2E]">Capacidad real de la unidad (C$)<input type="number" min="1" value={form.unitCapacity} onChange={(e) => { const unitCapacity = Number(e.target.value); setForm({ ...form, unitCapacity, capacity: form.sharedWithId || editingGroup ? Math.min(form.capacity, unitCapacity) : unitCapacity }); }} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" /></label>
              {(form.sharedWithId || editingGroup || (editingId && form.capacity !== form.unitCapacity)) && <label className="font-bold text-[#7A2A2E]">Capacidad de este canal (C$)<input type="number" min="0" max={form.unitCapacity} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" /><span className="mt-1 block text-xs text-[#7A2A2E]">{form.sharedWithId || editingGroup ? `El otro canal recibe C$ ${(form.unitCapacity - form.capacity).toLocaleString("es-NI")}.` : "Capacidad histórica sin una segunda ruta vinculada."}</span></label>}
              <label className="font-bold text-[#7A2A2E]">
                Preventa facturada (C$)
                <input type="number" value={form.invoicedPresale} onChange={(e) => setForm({ ...form, invoicedPresale: Number(e.target.value) })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" />
              </label>
              <label className="font-bold text-[#7A2A2E]">
                Devolución (C$)
                <input type="number" value={form.returnAmount} onChange={(e) => setForm({ ...form, returnAmount: Number(e.target.value) })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" />
              </label>
              <label className="font-bold text-[#7A2A2E]">
                KM recorridos
                <input type="number" value={form.km} onChange={(e) => setForm({ ...form, km: Number(e.target.value) })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" />
              </label>
              <label className="font-bold text-[#7A2A2E]">
                Clientes
                <input type="number" value={form.clientsCount} onChange={(e) => setForm({ ...form, clientsCount: Number(e.target.value) })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" />
              </label>
              <label className="font-bold text-[#7A2A2E]">
                Entregas completas
                <input type="number" value={form.completeDeliveries} onChange={(e) => setForm({ ...form, completeDeliveries: Number(e.target.value) })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" />
              </label>
              <label className="font-bold text-[#7A2A2E]">Destino del catálogo<select value="" onChange={(e) => { const entry = destinationEntries.find((item) => item.code === e.target.value); if (!entry) return; const route = /^([A-Z0-9]+)-R\d+$/.exec(entry.code); setForm({ ...form, destination: entry.name, ...(route ? { presaleCode: route[1] } : {}), ...(entry.numericValue !== null && entry.numericValue !== undefined ? { km: entry.numericValue } : {}) }); }} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]"><option value="">Seleccionar destino</option>{destinationEntries.map((entry) => <option key={entry.id} value={entry.code}>{entry.code} · {entry.name}</option>)}</select></label><label className="font-bold text-[#7A2A2E]">Destino<input value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" /></label>
              <label className="font-bold text-[#7A2A2E]">Código de HH<input value={form.hhRoute} onChange={(e) => setForm({ ...form, hhRoute: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" /></label>
              <label className="font-bold text-[#7A2A2E]">Código de preventa<input value={form.presaleCode} onChange={(e) => setForm({ ...form, presaleCode: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" /></label>
              <label className="font-bold text-[#7A2A2E]">Conductores<input type="number" min="0" disabled={Boolean(form.sharedWithId)} value={form.sharedWithId ? 0 : form.driverCount} onChange={(e) => setForm({ ...form, driverCount: Number(e.target.value) })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" /></label>
              <label className="font-bold text-[#7A2A2E]">Auxiliares<input type="number" min="0" disabled={Boolean(form.sharedWithId)} value={form.sharedWithId ? 0 : form.assistantCount} onChange={(e) => setForm({ ...form, assistantCount: Number(e.target.value) })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" /></label>
              <label className="font-bold text-[#7A2A2E]">Código motivo devolución<input list="return-reasons" value={form.returnReasonCode} onChange={(e) => { const entry = returnReasonEntries.find((item) => item.code === e.target.value); setForm({ ...form, returnReasonCode: e.target.value, ...(entry ? { returnConcept: entry.name, returnArea: entry.description ?? form.returnArea } : {}) }); }} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" /><datalist id="return-reasons">{returnReasonEntries.map((entry) => <option key={entry.id} value={entry.code}>{entry.name}</option>)}</datalist></label>
              <label className="font-bold text-[#7A2A2E]">Concepto devolución<input value={form.returnConcept} onChange={(e) => setForm({ ...form, returnConcept: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" /></label>
              <label className="font-bold text-[#7A2A2E]">Área de devolución<input value={form.returnArea} onChange={(e) => setForm({ ...form, returnArea: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" /></label>
              {(["FLETE", "FURGON"].includes(form.truckType)) && <label className="font-bold text-[#7A2A2E]">Costo de flete externo<input type="number" min="0" value={form.externalFreightCost} onChange={(e) => setForm({ ...form, externalFreightCost: Number(e.target.value) })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] px-3 text-[#3B0709]" /></label>}
              <label className="font-bold text-[#7A2A2E] sm:col-span-2">
                Inicio / Fin ruta
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <input type="time" value={form.routeStart} onChange={(e) => setForm({ ...form, routeStart: e.target.value })} className="h-10 w-full rounded-xl border border-[#F0C9CB] px-2 text-[#3B0709]" />
                  <input type="time" value={form.routeEnd} onChange={(e) => setForm({ ...form, routeEnd: e.target.value })} className="h-10 w-full rounded-xl border border-[#F0C9CB] px-2 text-[#3B0709]" />
                </div>
              </label>
            </div>
            <div className="mt-4 grid gap-2 rounded-xl bg-[#FFFFFF] p-3 text-xs sm:grid-cols-3 lg:grid-cols-4">
              <p>Semana: <b>{deliveryPreview.week}</b></p>
              <p>Tiempo total: <b>{formatMinutesToDuration(deliveryPreview.totalMinutes)}</b></p>
              <p>Efectividad: <b>{fmtPct(deliveryPreview.deliveryEffectiveness)}</b></p>
              <p>OTIF / Cap.: <b>{fmtPct(deliveryPreview.otif)} · {fmtPct(deliveryPreview.capacityPct)}</b></p>
              <p>CPK / Flete: <b>{fmtMoney(deliveryPreview.cpkFreightCost)}</b></p>
              <p>Combustible: <b>{fmtMoney(deliveryPreview.fuelCostPerKm)}</b></p>
              <p>Salario base: <b>{fmtMoney(deliveryPreview.baseSalary)}</b></p>
              <p>Viáticos D/C: <b>{fmtMoney(deliveryPreview.breakfastAllowance)} / {fmtMoney(deliveryPreview.dinnerAllowance)}</b></p>
              <p>Horas extra: <b>{fmtMoney(deliveryPreview.overtimeCost)}</b></p>
              <p>Costo ruta: <b>{fmtMoney(deliveryPreview.totalRouteCost)}</b></p>
              <p>Rentab./KM: <b>{fmtMoney(deliveryPreview.profitabilityPerKm)}</b></p>
              <p>Estado: <b>{deliveryPreview.profitabilityStatus || "SIN KM"}</b></p>
            </div>
            {(createMutation.error || updateMutation.error) && <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{formatMutationError(createMutation.error?.message ?? updateMutation.error?.message)}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" onClick={closeDeliveryModal}>Cancelar</Button>
              <Button onClick={() => {
                const payload = {
                  ...form,
                  routeStart: form.routeStart.trim() || null,
                  routeEnd: form.routeEnd.trim() || null,
                };
                if (editingId) {
                  updateMutation.mutate({ ...payload, id: editingId });
                } else {
                  createMutation.mutate(payload);
                }
              }} disabled={createMutation.isPending || updateMutation.isPending} className="bg-[#FFCD0E] text-[#3B0709] hover:bg-[#F0BE00]">
                <Check className="mr-1.5 h-4 w-4" /> {editingId ? "Guardar corrección" : "Guardar ruta"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
