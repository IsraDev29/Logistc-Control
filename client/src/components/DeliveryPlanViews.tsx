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
  return <label className="block min-w-0 text-[11px] font-bold text-[#3E4A54]">{label}{children}</label>;
}

function textInput(value: string, onChange: (value: string) => void, list?: string) {
  return <input value={value} list={list} onChange={(event) => onChange(event.target.value)} className="mt-1 h-10 w-full min-w-0 rounded-xl border border-[#D5D0C6] bg-[#F7F4EE] px-3 text-sm font-semibold text-[#1B242C] outline-none focus:border-[#3E4A54]" />;
}

function DynamicPeopleFields({ title, personLabel, people, onChange, employeeListId }: { title: string; personLabel: string; people: string[]; onChange: (people: string[]) => void; employeeListId: string }) {
  return <section className="space-y-3 rounded-2xl border border-[#D5D0C6] bg-[#F7F4EE] p-4 shadow-sm">
    <Field label={`Cantidad · ${title}`}><input type="number" min="0" max="20" step="1" value={people.length} onChange={(event) => { const count = Math.min(20, Math.max(0, Number(event.target.value) || 0)); onChange(Array.from({ length: count }, (_, index) => people[index] ?? "")); }} className="mt-1 h-10 w-full rounded-xl border border-[#D5D0C6] px-3 text-sm font-semibold text-[#1B242C]"/></Field>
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
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-[#D5D0C6] bg-[#F7F4EE] p-4 text-[#1B242C] sm:flex-row sm:items-center sm:p-5">
        <div><h2 className="text-[22px] font-bold">Planes de reparto</h2><p className="mt-1 max-w-2xl text-[13px] text-[#3E4A54]">Al publicar, las cuentas de Reparto de la sede seleccionada consultan el plan del día.</p></div>
        <div className="flex items-center gap-2 rounded-xl border border-[#D5D0C6] bg-[#EFEBE3] px-3 py-2 text-[13px]"><Truck className="h-5 w-5"/><span>{plan ? `Publicado por ${plan.updatedBy}` : "Sin plan publicado"}</span></div>
      </section>

      <form onSubmit={submit} className="space-y-5">
        <section className="grid gap-3 rounded-2xl border border-[#D5D0C6] bg-[#F7F4EE] p-4 shadow-sm sm:grid-cols-2">
          <Field label="Sede del plan"><select value={center} onChange={(event) => { setCenter(event.target.value as Center); setRows([blankAssignment()]); setRotators([]); setVacationCoverage([]); }} className="mt-1 h-11 w-full rounded-xl border border-[#D5D0C6] bg-[#EFEBE3] px-3 text-sm font-bold text-[#1B242C]"><option value="MANAGUA">Managua</option><option value="ESTELI">Estelí</option></select></Field>
          <Field label="Fecha del plan"><input required type="date" value={date} onChange={(event) => { setDate(event.target.value); setRows([blankAssignment()]); setRotators([]); setVacationCoverage([]); }} className="mt-1 h-11 w-full rounded-xl border border-[#D5D0C6] bg-[#EFEBE3] px-3 text-sm font-bold text-[#1B242C]" /></Field>
          <p className="text-xs text-[#3E4A54] sm:col-span-2">{planQuery.isLoading ? "Consultando plan…" : plan ? `Plan actual publicado el ${new Date(plan.publishedAt).toLocaleString("es-NI")}.` : "Todavía no hay plan para esta sede y fecha. Completa las rutas y publícalo."} {recipientsQuery.data && <span className="font-bold text-[#3E4A54]">Se mostrará a {recipientsQuery.data.length} cuenta(s) activas de Reparto de {center === "MANAGUA" ? "Managua" : "Estelí"}.</span>}</p>
        </section>

        <datalist id={employeeListId}>{suggestions.map((name) => <option key={name} value={name} />)}</datalist>
        <div className="grid gap-4 lg:grid-cols-2">
          <DynamicPeopleFields title="Rotadores" personLabel="Rotador" people={rotators} onChange={setRotators} employeeListId={employeeListId} />
          <DynamicPeopleFields title="Personal a cuenta de vacaciones" personLabel="Colaborador" people={vacationCoverage} onChange={setVacationCoverage} employeeListId={employeeListId} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-lg font-bold text-[#1B242C]">Rutas del día</h3><Button type="button" variant="outline" onClick={() => setRows((current) => [...current, blankAssignment(current.at(-1)?.channel ?? "MAYOREO")])}><Plus className="mr-2 h-4 w-4"/>Agregar ruta</Button></div>

        <div className="space-y-4">
          {rows.map((row, index) => (
            <section key={index} className="space-y-4 rounded-2xl border border-[#D5D0C6] bg-[#F7F4EE] p-4 shadow-sm sm:p-5">
              <div className="flex items-center justify-between"><h4 className="font-bold text-[#1B242C]">Ruta {index + 1}</h4><button type="button" disabled={rows.length === 1} onClick={() => setRows((current) => current.filter((_, rowIndex) => rowIndex !== index))} className="rounded-lg p-2 text-rose-700 hover:bg-rose-50 disabled:opacity-40" title="Quitar ruta"><Trash2 className="h-4 w-4"/></button></div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Field label="Canal"><select value={row.channel} onChange={(event) => updateRow(index, "channel", event.target.value as Channel)} className="mt-1 h-10 w-full rounded-xl border border-[#D5D0C6] px-3 text-sm font-semibold text-[#1B242C]"><option value="MAYOREO">Mayoreo</option><option value="MODERNO">Moderno</option><option value="OPERADORES">Operadores</option></select></Field>
                <Field label="Preventa">{textInput(row.presaleCode, (value) => updateRow(index, "presaleCode", value))}</Field>
                <Field label="Código Hand Held">{textInput(row.handheldCode, (value) => updateRow(index, "handheldCode", value))}</Field>
                <Field label="Repartidor">{textInput(row.driverName, (value) => updateRow(index, "driverName", value), employeeListId)}</Field>
                <Field label="Número de auxiliares"><input type="number" min="0" max="20" step="1" value={row.assistants.length} onChange={(event) => { const count = Math.min(20, Math.max(0, Number(event.target.value) || 0)); updateRow(index, "assistants", Array.from({ length: count }, (_, assistantIndex) => row.assistants[assistantIndex] ?? "")); }} className="mt-1 h-10 w-full rounded-xl border border-[#D5D0C6] px-3 text-sm font-semibold text-[#1B242C]"/></Field>
                {row.assistants.map((assistant, assistantIndex) => <Field key={assistantIndex} label={`Auxiliar ${assistantIndex + 1}`}>{textInput(assistant, (value) => updateRow(index, "assistants", row.assistants.map((current, currentIndex) => currentIndex === assistantIndex ? value : current)), employeeListId)}</Field>)}
                <Field label="Número de clientes"><input type="number" min="0" step="1" value={row.clientCount} onChange={(event) => updateRow(index, "clientCount", Number(event.target.value))} className="mt-1 h-10 w-full rounded-xl border border-[#D5D0C6] px-3 text-sm font-semibold text-[#1B242C]"/></Field>
                <Field label="Monto facturado (C$)"><input type="number" min="0" step="0.01" value={row.amount} onChange={(event) => updateRow(index, "amount", Number(event.target.value))} className="mt-1 h-10 w-full rounded-xl border border-[#D5D0C6] px-3 text-sm font-semibold text-[#1B242C]"/></Field>
                <Field label="Destino">{textInput(row.destination, (value) => updateRow(index, "destination", value))}</Field>
              </div>
            </section>
          ))}
        </div>
        {publish.error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{publish.error.message}</p>}
        <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-10 flex justify-end lg:bottom-24"><Button type="submit" disabled={publish.isPending || planQuery.isLoading} className="min-h-11 bg-[#D9920B] px-5 text-[#1B242C] hover:bg-[#C4840A]"><Send className="mr-2 h-4 w-4"/>{publish.isPending ? "Publicando…" : plan ? "Guardar y republicar plan" : "Publicar plan para Reparto"}</Button></div>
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
      <section className="rounded-2xl border border-[#D5D0C6] bg-[#F7F4EE] p-4 sm:p-5"><h2 className="text-[22px] font-bold text-[#1B242C]">Plan diario de reparto</h2><p className="mt-1 text-[14px] text-[#3E4A54]">{user.center === "ESTELI" ? "Estelí" : user.center === "MANAGUA" ? "Managua" : user.center} · {date}</p></section>
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#D5D0C6] bg-[#F7F4EE] p-4"><label className="text-xs font-bold text-[#3E4A54]"><span className="flex items-center gap-1"><CalendarDays className="h-4 w-4"/>Fecha</span><input type="date" value={date} onChange={(event) => { setDate(event.target.value); setCachedPlan(null); }} className="mt-1 h-10 rounded-xl border border-[#D5D0C6] px-3 text-sm font-semibold text-[#1B242C]"/></label><span className={`rounded-full px-3 py-2 text-xs font-bold ${online ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{online ? "En línea" : cachedPlan ? "Plan guardado sin conexión" : "Sin conexión"}</span></div>
      {!eligible && <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">Esta sección está habilitada para colaboradores cuyo perfil corresponde a Reparto.</section>}
      {eligible && !validCenter && <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">Tu perfil está asociado a la sede {user.center}. Pide a Administración que corrija tu sede a Managua o Estelí para recibir el plan correspondiente.</section>}
      {eligible && validCenter && query.isLoading && !plan && <p className="rounded-2xl border border-[#D5D0C6] bg-[#F7F4EE] p-5 text-sm text-[#3E4A54]">Cargando el plan de tu sede…</p>}
      {eligible && validCenter && !query.isLoading && !plan && <section className="rounded-2xl border border-[#D5D0C6] bg-[#F7F4EE] p-6 text-center"><ClipboardList className="mx-auto h-8 w-8 text-[#3E4A54]"/><h3 className="mt-3 font-bold text-[#1B242C]">Todavía no se publica el plan</h3><p className="mt-1 text-sm text-[#3E4A54]">Cuando la jefatura publique las rutas de {user.center === "ESTELI" ? "Estelí" : "Managua"}, aparecerán aquí.</p></section>}
      {plan && <>
        {!online && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Mostrando la última versión guardada en este dispositivo.</p>}
        {(rotators.length > 0 || vacationCoverage.length > 0) && <section className="grid gap-4 sm:grid-cols-2">{rotators.length > 0 && <div className="rounded-2xl border border-[#D5D0C6] bg-[#F7F4EE] p-4 shadow-sm"><h3 className="font-bold text-[#1B242C]">Rotadores ({rotators.length})</h3><p className="mt-2 text-sm text-[#3E4A54]">{rotators.filter(Boolean).join(" · ")}</p></div>}{vacationCoverage.length > 0 && <div className="rounded-2xl border border-[#D5D0C6] bg-[#F7F4EE] p-4 shadow-sm"><h3 className="font-bold text-[#1B242C]">A cuenta de vacaciones ({vacationCoverage.length})</h3><p className="mt-2 text-sm text-[#3E4A54]">{vacationCoverage.filter(Boolean).join(" · ")}</p></div>}</section>}
        {groups.map(({ channel, items }) => <section key={channel} className="overflow-hidden rounded-2xl border border-[#D5D0C6] bg-[#F7F4EE] shadow-sm"><h3 className="bg-[#1F7A4D] px-4 py-3 text-center text-[14px] font-bold text-[#F7F4EE]">Canal {channel}</h3><div className="divide-y divide-[#E7E1D6]">{items.map((item) => <article key={item.id} className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4"><p className="text-sm"><span className="block text-[10px] font-bold uppercase text-[#3E4A54]">Preventa / Hand Held</span><b className="text-[#1B242C]">{item.presaleCode} · {item.handheldCode}</b></p><p className="text-sm"><span className="block text-[10px] font-bold uppercase text-[#3E4A54]">Repartidor</span><b className="text-[#1B242C]">{item.driverName}</b></p><p className="text-sm"><span className="block text-[10px] font-bold uppercase text-[#3E4A54]">Auxiliares ({item.assistants.length})</span><b className="text-[#1B242C]">{item.assistants.filter(Boolean).join(" · ") || "—"}</b></p><p className="text-sm"><span className="block text-[10px] font-bold uppercase text-[#3E4A54]">Clientes / monto</span><b className="text-[#1B242C]">{item.clientCount} · {money(item.amount)}</b></p><p className="flex items-start gap-1 text-sm sm:col-span-2 xl:col-span-4"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#3E4A54]"/><span><b className="text-[#1B242C]">Destino:</b> {item.destination}</span></p></article>)}</div></section>)}
        <p className="flex items-center gap-2 text-xs text-[#3E4A54]"><UsersRound className="h-4 w-4"/>Publicado por {plan.updatedBy} · {new Date(plan.publishedAt).toLocaleString("es-NI")}</p>
      </>}
    </div>
  );
}
