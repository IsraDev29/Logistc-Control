import { Button } from "@/components/ui/button";
import { loadUserScopedCache, saveUserScopedCache } from "@/lib/offlineDb";
import { trpc } from "@/lib/trpc";
import { CalendarDays, ClipboardList, MapPin, Plus, Send, Trash2, Truck, UsersRound } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

type Center = "MANAGUA" | "ESTELI";
type Channel = "MAYOREO" | "MODERNO" | "OPERADORES";
type Assignment = {
  channel: Channel;
  presaleCode: string;
  handheldCode: string;
  driverName: string;
  assistants: string[];
  clientCount: number;
  amount: number;
  destination: string;
};
type Plan = {
  date: string;
  center: Center;
  rotators: string[];
  vacationCoverage: string[];
  createdBy: string;
  updatedBy: string;
  publishedAt: Date;
  assignments: Array<Assignment & { id: number }>;
};

function todayInManagua() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Managua",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function blankAssignment(channel: Channel = "MAYOREO"): Assignment {
  return { channel, presaleCode: "", handheldCode: "", driverName: "", assistants: [], clientCount: 0, amount: 0, destination: "" };
}

function money(value: number) {
  return `C$ ${value.toLocaleString("es-NI", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-0 text-[11px] font-bold text-slate-500">{label}{children}</label>;
}

function textInput(value: string, onChange: (value: string) => void, list?: string) {
  return <input value={value} list={list} onChange={(event) => onChange(event.target.value)} className="mt-1 h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-[#102A43] outline-none focus:border-[#2C7A9B]" />;
}

function DynamicPeopleFields({ title, personLabel, people, onChange, employeeListId }: { title: string; personLabel: string; people: string[]; onChange: (people: string[]) => void; employeeListId: string }) {
  return <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    <Field label={`Cantidad · ${title}`}><input type="number" min="0" max="20" step="1" value={people.length} onChange={(event) => { const count = Math.min(20, Math.max(0, Number(event.target.value) || 0)); onChange(Array.from({ length: count }, (_, index) => people[index] ?? "")); }} className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-semibold text-[#102A43]"/></Field>
    <div className="grid gap-3 sm:grid-cols-2">{people.map((person, index) => <Field key={index} label={`${personLabel} ${index + 1}`}>{textInput(person, (value) => onChange(people.map((current, currentIndex) => currentIndex === index ? value : current)), employeeListId)}</Field>)}</div>
  </section>;
}

export function AdminDeliveryPlansView() {
  const utils = trpc.useUtils();
  const [center, setCenter] = useState<Center>("MANAGUA");
  const [date, setDate] = useState(todayInManagua);
  const [rows, setRows] = useState<Assignment[]>([blankAssignment()]);
  const [rotators, setRotators] = useState<string[]>([]);
  const [vacationCoverage, setVacationCoverage] = useState<string[]>([]);
  const planQuery = trpc.deliveryPlans.forAdmin.useQuery({ center, date });
  const recipientsQuery = trpc.deliveryPlans.recipients.useQuery({ center });
  const employeesQuery = trpc.attendance.employees.useQuery();
  const publish = trpc.deliveryPlans.publish.useMutation({
    onSuccess: async () => {
      await utils.deliveryPlans.forAdmin.invalidate();
      await utils.deliveryPlans.myPlan.invalidate();
    },
  });
  const plan = planQuery.data as Plan | null | undefined;
  const suggestions = useMemo(() => (employeesQuery.data ?? [])
    .filter((employee) => employee.center === center && employee.isActive && /repart|conductor|repartidor/i.test(employee.jobTitle))
    .map((employee) => employee.name), [employeesQuery.data, center]);
  const employeeListId = `delivery-employees-${center.toLowerCase()}`;

  useEffect(() => {
    if (planQuery.data !== undefined) {
      setRows(plan?.assignments.length ? plan.assignments.map(({ id: _id, ...assignment }) => assignment) : [blankAssignment()]);
      setRotators(plan?.rotators ?? []);
      setVacationCoverage(plan?.vacationCoverage ?? []);
    }
  }, [planQuery.data, center, date]);

  const updateRow = <K extends keyof Assignment>(index: number, key: K, value: Assignment[K]) => {
    setRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, [key]: value } : row));
  };
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (plan && !confirm(`¿Actualizar y volver a publicar el plan de ${center === "MANAGUA" ? "Managua" : "Estelí"} para el ${date}?`)) return;
    publish.mutate({ center, date, rotators, vacationCoverage, assignments: rows });
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col justify-between gap-4 rounded-2xl bg-[#102A43] p-6 text-white sm:flex-row sm:items-center">
        <div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#F2B134]">Jefatura de Reparto · Planificación diaria</p><h2 className="mt-1 text-2xl font-extrabold">Planes de reparto</h2><p className="mt-2 max-w-2xl text-xs text-slate-300">Al publicar, todas las cuentas de Reparto de la sede seleccionada podrán consultar el plan del día.</p></div>
        <div className="flex gap-2 rounded-xl bg-white/10 p-3 text-xs"><Truck className="h-5 w-5 text-[#F2B134]"/><span>{plan ? `Publicado por ${plan.updatedBy}` : "Sin plan publicado"}</span></div>
      </section>

      <form onSubmit={submit} className="space-y-5">
        <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2">
          <Field label="Sede del plan"><select value={center} onChange={(event) => { setCenter(event.target.value as Center); setRows([blankAssignment()]); setRotators([]); setVacationCoverage([]); }} className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold text-[#102A43]"><option value="MANAGUA">Managua</option><option value="ESTELI">Estelí</option></select></Field>
          <Field label="Fecha del plan"><input required type="date" value={date} onChange={(event) => { setDate(event.target.value); setRows([blankAssignment()]); setRotators([]); setVacationCoverage([]); }} className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold text-[#102A43]" /></Field>
          <p className="text-xs text-slate-500 sm:col-span-2">{planQuery.isLoading ? "Consultando plan…" : plan ? `Plan actual publicado el ${new Date(plan.publishedAt).toLocaleString("es-NI")}.` : "Todavía no hay plan para esta sede y fecha. Completa las rutas y publícalo."} {recipientsQuery.data && <span className="font-bold text-[#2C7A9B]">Se mostrará a {recipientsQuery.data.length} cuenta(s) activas de Reparto de {center === "MANAGUA" ? "Managua" : "Estelí"}.</span>}</p>
        </section>

        <datalist id={employeeListId}>{suggestions.map((name) => <option key={name} value={name} />)}</datalist>
        <div className="grid gap-4 lg:grid-cols-2">
          <DynamicPeopleFields title="Rotadores" personLabel="Rotador" people={rotators} onChange={setRotators} employeeListId={employeeListId} />
          <DynamicPeopleFields title="Personal a cuenta de vacaciones" personLabel="Colaborador" people={vacationCoverage} onChange={setVacationCoverage} employeeListId={employeeListId} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-lg font-extrabold text-[#102A43]">Rutas del día</h3><Button type="button" variant="outline" onClick={() => setRows((current) => [...current, blankAssignment(current.at(-1)?.channel ?? "MAYOREO")])}><Plus className="mr-2 h-4 w-4"/>Agregar ruta</Button></div>

        <div className="space-y-4">
          {rows.map((row, index) => (
            <section key={index} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex items-center justify-between"><h4 className="font-extrabold text-[#102A43]">Ruta {index + 1}</h4><button type="button" disabled={rows.length === 1} onClick={() => setRows((current) => current.filter((_, rowIndex) => rowIndex !== index))} className="rounded-lg p-2 text-rose-700 hover:bg-rose-50 disabled:opacity-40" title="Quitar ruta"><Trash2 className="h-4 w-4"/></button></div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Field label="Canal"><select value={row.channel} onChange={(event) => updateRow(index, "channel", event.target.value as Channel)} className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-semibold text-[#102A43]"><option value="MAYOREO">Mayoreo</option><option value="MODERNO">Moderno</option><option value="OPERADORES">Operadores</option></select></Field>
                <Field label="Preventa">{textInput(row.presaleCode, (value) => updateRow(index, "presaleCode", value))}</Field>
                <Field label="Código Hand Held">{textInput(row.handheldCode, (value) => updateRow(index, "handheldCode", value))}</Field>
                <Field label="Repartidor">{textInput(row.driverName, (value) => updateRow(index, "driverName", value), employeeListId)}</Field>
                <Field label="Número de auxiliares"><input type="number" min="0" max="20" step="1" value={row.assistants.length} onChange={(event) => { const count = Math.min(20, Math.max(0, Number(event.target.value) || 0)); updateRow(index, "assistants", Array.from({ length: count }, (_, assistantIndex) => row.assistants[assistantIndex] ?? "")); }} className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-semibold text-[#102A43]"/></Field>
                {row.assistants.map((assistant, assistantIndex) => <Field key={assistantIndex} label={`Auxiliar ${assistantIndex + 1}`}>{textInput(assistant, (value) => updateRow(index, "assistants", row.assistants.map((current, currentIndex) => currentIndex === assistantIndex ? value : current)), employeeListId)}</Field>)}
                <Field label="Número de clientes"><input type="number" min="0" step="1" value={row.clientCount} onChange={(event) => updateRow(index, "clientCount", Number(event.target.value))} className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-semibold text-[#102A43]"/></Field>
                <Field label="Monto facturado (C$)"><input type="number" min="0" step="0.01" value={row.amount} onChange={(event) => updateRow(index, "amount", Number(event.target.value))} className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-semibold text-[#102A43]"/></Field>
                <Field label="Destino">{textInput(row.destination, (value) => updateRow(index, "destination", value))}</Field>
              </div>
            </section>
          ))}
        </div>
        {publish.error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{publish.error.message}</p>}
        <div className="flex justify-end"><Button type="submit" disabled={publish.isPending || planQuery.isLoading} className="bg-[#102A43] px-5"><Send className="mr-2 h-4 w-4"/>{publish.isPending ? "Publicando…" : plan ? "Guardar y republicar plan" : "Publicar plan para Reparto"}</Button></div>
      </form>
    </div>
  );
}

export function MyDeliveryPlanView({ user, online }: { user: { openId: string; center: string; jobTitle?: string | null }; online: boolean }) {
  const [date, setDate] = useState(todayInManagua);
  const [cachedPlan, setCachedPlan] = useState<Plan | null>(null);
  const eligible = /reparto/i.test(user.jobTitle ?? "");
  const validCenter = user.center === "MANAGUA" || user.center === "ESTELI";
  const query = trpc.deliveryPlans.myPlan.useQuery({ date }, { enabled: online && eligible && validCenter, refetchInterval: online ? 60_000 : false });
  const plan = (query.data as Plan | null | undefined) ?? cachedPlan;
  const cacheKey = `delivery-plan:${user.openId}:${date}`;

  useEffect(() => {
    if (query.data) void saveUserScopedCache(cacheKey, query.data);
    else if (!online) void loadUserScopedCache<Plan>(cacheKey).then((entry) => setCachedPlan(entry?.data ?? null));
  }, [query.data, online, cacheKey]);

  const groups = useMemo(() => {
    const items = (plan?.assignments ?? []) as Plan["assignments"];
    return (["MAYOREO", "MODERNO", "OPERADORES"] as const).map((channel) => ({ channel, items: items.filter((item) => item.channel === channel) })).filter((group) => group.items.length > 0);
  }, [plan]);
  const rotators = plan?.rotators ?? [];
  const vacationCoverage = plan?.vacationCoverage ?? [];

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-[#102A43] p-6 text-white"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#F2B134]">Instrucciones de tu sede</p><h2 className="mt-1 text-2xl font-extrabold">Plan diario de reparto</h2><p className="mt-2 text-sm text-slate-300">{user.center === "ESTELI" ? "Estelí" : user.center === "MANAGUA" ? "Managua" : user.center} · {date}</p></section>
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4"><label className="text-xs font-bold text-slate-500"><span className="flex items-center gap-1"><CalendarDays className="h-4 w-4"/>Fecha</span><input type="date" value={date} onChange={(event) => { setDate(event.target.value); setCachedPlan(null); }} className="mt-1 h-10 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-[#102A43]"/></label><span className={`rounded-full px-3 py-2 text-xs font-bold ${online ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{online ? "En línea" : cachedPlan ? "Plan guardado sin conexión" : "Sin conexión"}</span></div>
      {!eligible && <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">Esta sección está habilitada para colaboradores cuyo perfil corresponde a Reparto.</section>}
      {eligible && !validCenter && <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">Tu perfil está asociado a la sede {user.center}. Pide a Administración que corrija tu sede a Managua o Estelí para recibir el plan correspondiente.</section>}
      {eligible && validCenter && query.isLoading && !plan && <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">Cargando el plan de tu sede…</p>}
      {eligible && validCenter && !query.isLoading && !plan && <section className="rounded-2xl border border-slate-200 bg-white p-6 text-center"><ClipboardList className="mx-auto h-8 w-8 text-slate-400"/><h3 className="mt-3 font-bold text-[#102A43]">Todavía no se publica el plan</h3><p className="mt-1 text-sm text-slate-500">Cuando la jefatura publique las rutas de {user.center === "ESTELI" ? "Estelí" : "Managua"}, aparecerán aquí.</p></section>}
      {plan && <>
        {!online && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Mostrando la última versión guardada en este dispositivo.</p>}
        {(rotators.length > 0 || vacationCoverage.length > 0) && <section className="grid gap-4 sm:grid-cols-2">{rotators.length > 0 && <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><h3 className="font-extrabold text-[#102A43]">Rotadores ({rotators.length})</h3><p className="mt-2 text-sm text-slate-600">{rotators.filter(Boolean).join(" · ")}</p></div>}{vacationCoverage.length > 0 && <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><h3 className="font-extrabold text-[#102A43]">A cuenta de vacaciones ({vacationCoverage.length})</h3><p className="mt-2 text-sm text-slate-600">{vacationCoverage.filter(Boolean).join(" · ")}</p></div>}</section>}
        {groups.map(({ channel, items }) => <section key={channel} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><h3 className="bg-[#21551B] px-4 py-3 text-center text-sm font-extrabold uppercase tracking-wide text-white">Canal {channel}</h3><div className="divide-y divide-slate-100">{items.map((item) => <article key={item.id} className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4"><p className="text-sm"><span className="block text-[10px] font-bold uppercase text-slate-400">Preventa / Hand Held</span><b className="text-[#102A43]">{item.presaleCode} · {item.handheldCode}</b></p><p className="text-sm"><span className="block text-[10px] font-bold uppercase text-slate-400">Repartidor</span><b className="text-[#102A43]">{item.driverName}</b></p><p className="text-sm"><span className="block text-[10px] font-bold uppercase text-slate-400">Auxiliares ({item.assistants.length})</span><b className="text-[#102A43]">{item.assistants.filter(Boolean).join(" · ") || "—"}</b></p><p className="text-sm"><span className="block text-[10px] font-bold uppercase text-slate-400">Clientes / monto</span><b className="text-[#102A43]">{item.clientCount} · {money(item.amount)}</b></p><p className="flex items-start gap-1 text-sm sm:col-span-2 xl:col-span-4"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#2C7A9B]"/><span><b className="text-[#102A43]">Destino:</b> {item.destination}</span></p></article>)}</div></section>)}
        <p className="flex items-center gap-2 text-xs text-slate-500"><UsersRound className="h-4 w-4"/>Publicado por {plan.updatedBy} · {new Date(plan.publishedAt).toLocaleString("es-NI")}</p>
      </>}
    </div>
  );
}
