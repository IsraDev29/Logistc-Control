import { useAuth } from "@/_core/hooks/useAuth";
import { OperationalChart } from "@/components/OperationalChart";
import { AiAssistantPanel } from "@/components/AiAssistantPanel";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
const EfectividadView = lazy(() => import("@/components/DeliveryAndHinoViews").then((m) => ({ default: m.EfectividadView })));
const HinoFleteView = lazy(() => import("@/components/DeliveryAndHinoViews").then((m) => ({ default: m.HinoFleteView })));
const AdminDeliveryPlansView = lazy(() => import("@/components/DeliveryPlanViews").then((m) => ({ default: m.AdminDeliveryPlansView })));
const MyDeliveryPlanView = lazy(() => import("@/components/DeliveryPlanViews").then((m) => ({ default: m.MyDeliveryPlanView })));
const ReportsView = lazy(() => import("@/components/ReportsView").then((m) => ({ default: m.ReportsView })));
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { TablePagination } from "@/components/TablePagination";
import {
  enqueueAttendanceOffline,
  discardOfflineAttendance,
  listOfflineQueue,
  loadUserScopedCache,
  saveUserScopedCache,
  updateOfflineQueueStatus,
  type OfflineAttendanceQueueItem,
} from "@/lib/offlineDb";
import { trpc } from "@/lib/trpc";
import { calculateAttendance, formatMinutesToDuration } from "@shared/formulas";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  Check,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  CloudOff,
  Download,
  Gauge,
  LayoutDashboard,
  LogOut,
  PackageCheck,
  Pencil,
  RefreshCw,
  Route,
  Settings2,
  ShieldCheck,
  TrendingUp,
  Truck,
  Trash2,
  UserRound,
  UsersRound,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { Link, useLocation } from "wouter";

function initials(name?: string | null) {
  return (name || "Usuario")
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function roleLabel(role?: string) {
  if (role === "admin") return "Administrador";
  if (role === "auditor") return "Auditor";
  return "Auxiliar";
}

function fmtMoney(n: number | null | undefined) {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return `C$ ${n.toLocaleString("es-NI", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtPct(n: number | null | undefined) {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return `${(n * 100).toFixed(1)}%`;
}

const CENTER_META: Record<
  string,
  { label: string; pill: string; badge: string; rowBorder: string; dot: string }
> = {
  MANAGUA: {
    label: "Managua",
    pill: "border-sky-400 bg-sky-100 text-sky-800",
    badge: "border-sky-200 bg-sky-50 text-sky-800",
    rowBorder: "border-l-4 border-l-sky-500",
    dot: "bg-sky-500",
  },
  ESTELI: {
    label: "Estelí",
    pill: "border-emerald-400 bg-emerald-100 text-emerald-800",
    badge: "border-emerald-200 bg-emerald-50 text-emerald-800",
    rowBorder: "border-l-4 border-l-emerald-500",
    dot: "bg-emerald-500",
  },
  ALMACEN: {
    label: "Almacén",
    pill: "border-amber-400 bg-amber-100 text-amber-800",
    badge: "border-amber-200 bg-amber-50 text-amber-800",
    rowBorder: "border-l-4 border-l-amber-500",
    dot: "bg-amber-500",
  },
};

function centerLabel(center?: string | null) {
  if (!center) return "—";
  return CENTER_META[center]?.label ?? center;
}

function CenterBadge({ center }: { center?: string | null }) {
  const meta = center ? CENTER_META[center] : undefined;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
        meta?.badge ?? "border-slate-200 bg-slate-50 text-slate-600"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta?.dot ?? "bg-slate-400"}`} />
      {meta?.label ?? center ?? "—"}
    </span>
  );
}

function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    COMPLETO: "border-emerald-200 bg-emerald-50 text-emerald-700",
    Completo: "border-emerald-200 bg-emerald-50 text-emerald-700",
    AUSENTE: "border-rose-200 bg-rose-50 text-rose-700",
    EN_CURSO: "border-sky-200 bg-sky-50 text-sky-700",
    REVISION: "border-amber-200 bg-amber-50 text-amber-700",
    pending: "border-amber-200 bg-amber-50 text-amber-700",
    synced: "border-emerald-200 bg-emerald-50 text-emerald-700",
    conflict: "border-rose-200 bg-rose-50 text-rose-700",
  };
  const labels: Record<string, string> = {
    COMPLETO: "Completo",
    AUSENTE: "Ausente",
    EN_CURSO: "En curso",
    REVISION: "Revisión",
    pending: "Pendiente sync",
    synced: "Sincronizado",
    conflict: "Conflicto",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
        styles[status] || "border-slate-200 bg-slate-50 text-slate-600"
      }`}
    >
      {labels[status] || status}
    </span>
  );
}

function MetricCard({
  label,
  value,
  note,
  icon: Icon,
  trend,
  tone = "navy",
}: {
  label: string;
  value: string;
  note: string;
  icon: typeof Activity;
  trend?: string;
  tone?: "navy" | "amber" | "sky" | "green";
}) {
  const toneStyles = {
    navy: "bg-[#102A43] text-white",
    amber: "bg-[#F2B134] text-[#102A43]",
    sky: "bg-[#E7F2F7] text-[#102A43]",
    green: "bg-[#E7F5EE] text-[#17603D]",
  };
  return (
    <div className={`relative overflow-hidden rounded-2xl p-5 shadow-[0_12px_30px_rgba(16,42,67,0.08)] ${toneStyles[tone]}`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] opacity-70">{label}</p>
          <p className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">{value}</p>
        </div>
        <div className="rounded-xl bg-white/15 p-2.5">
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <div className="mt-5 flex items-center justify-between text-xs opacity-80">
        <span>{note}</span>
        {trend && (
          <span className="flex items-center gap-1 font-bold">
            <ArrowUpRight className="h-3.5 w-3.5" />
            {trend}
          </span>
        )}
      </div>
      <div className="absolute -bottom-10 -right-8 h-28 w-28 rounded-full border border-white/10" />
    </div>
  );
}

function Header({
  title,
  eyebrow,
  online,
  pendingCount,
  onSyncNow,
  syncing,
  canInstallPwa,
  onInstallPwa,
}: {
  title: string;
  eyebrow: string;
  online: boolean;
  pendingCount: number;
  onSyncNow: () => void;
  syncing: boolean;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}) {
  const { user, logout } = useAuth();
  return (
    <header className="sticky top-0 z-20 flex min-h-[76px] items-center justify-between border-b border-slate-200/80 bg-[#F6F8FA]/90 px-4 backdrop-blur-xl sm:px-7 lg:px-10">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#2C7A9B]">{eyebrow}</p>
        <h1 className="mt-0.5 text-xl font-bold tracking-tight text-[#102A43] sm:text-2xl">{title}</h1>
      </div>
      <div className="flex items-center gap-2 sm:gap-3">
        {canInstallPwa && (
          <button
            onClick={onInstallPwa}
            className="hidden items-center gap-1.5 rounded-full border border-[#2C7A9B]/30 bg-[#E7F2F7] px-3 py-1.5 text-xs font-bold text-[#102A43] hover:bg-[#d8eaf2] sm:flex"
          >
            <Download className="h-3.5 w-3.5 text-[#2C7A9B]" />
            Instalar PWA
          </button>
        )}

        <div
          className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
            online
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-amber-200 bg-amber-50 text-amber-800"
          }`}
        >
          {online ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{online ? "En línea" : "Modo offline"}</span>
        </div>

        {pendingCount > 0 && (
          <button
            onClick={onSyncNow}
            disabled={!online || syncing}
            className="flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900 disabled:opacity-60"
            title="Sincronizar cola local con NeonDB"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            <span>{pendingCount} pendiente{pendingCount > 1 ? "s" : ""}</span>
          </button>
        )}

        <div className="hidden h-8 w-px bg-slate-200 sm:block" />
        <div className="flex items-center gap-2">
          <Avatar className="h-9 w-9 border-2 border-white shadow-sm">
            <AvatarFallback className="bg-[#102A43] text-xs font-bold text-white">
              {initials(user?.name)}
            </AvatarFallback>
          </Avatar>
          <div className="hidden leading-tight lg:block">
            <p className="text-sm font-bold text-[#102A43]">{user?.name}</p>
            <p className="text-[11px] text-slate-500">{roleLabel(user?.role)}</p>
          </div>
          <button
            onClick={() => logout()}
            className="ml-1 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-[#102A43]"
            title="Cerrar sesión"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}

function Taskbar({ role, jobTitle }: { role?: string; jobTitle?: string | null }) {
  const [location] = useLocation();
  const isStaff = role === "admin" || role === "auditor";
  const items = isStaff
    ? [
        { label: "Resumen", href: "/", icon: LayoutDashboard },
        { label: "Asistencia", href: "/asistencia", icon: ClipboardCheck },
        ...(role === "admin" ? [{ label: "Plan Reparto", href: "/planes-reparto", icon: ClipboardList }] : []),
        { label: "Hino-Flete", href: "/hino-flete", icon: Truck },
        { label: "Efectividad", href: "/efectividad", icon: PackageCheck },
        { label: "Catálogos", href: "/catalogos", icon: Boxes },
        { label: "Parámetros", href: "/parametros", icon: Settings2 },
        { label: "Auditoría", href: "/auditoria", icon: ShieldCheck },
        { label: "Reportes", href: "/reportes", icon: Download },
      ]
    : [
        { label: "Mi perfil", href: "/", icon: UserRound },
        ...(/reparto/i.test(jobTitle ?? "") ? [{ label: "Plan diario", href: "/mi-plan", icon: ClipboardList }] : []),
        { label: "Mi asistencia", href: "/asistencia", icon: ClipboardCheck },
      ];

  return (
    <nav className="fixed bottom-4 left-1/2 z-40 flex w-[calc(100%-1.5rem)] max-w-[940px] -translate-x-1/2 items-end gap-1 overflow-x-auto rounded-[27px] border border-white/15 bg-[linear-gradient(180deg,rgba(37,39,49,0.86),rgba(13,14,21,0.92))] px-2.5 py-2.5 shadow-[0_22px_60px_rgba(10,16,28,0.25),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-2xl sm:bottom-6 sm:gap-2 sm:px-3.5">
      {items.map((item) => {
        const active = location === item.href;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`group flex min-w-[62px] flex-1 flex-col items-center justify-end gap-1 rounded-2xl px-1.5 py-1.5 text-center transition duration-200 sm:min-w-[82px] ${
              active ? "text-white" : "text-slate-400 hover:text-slate-100"
            }`}
          >
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-full border transition duration-200 sm:h-11 sm:w-11 ${
                active
                  ? "border-white/35 bg-gradient-to-br from-[#F8D477] via-[#F2B134] to-[#D89016] shadow-[0_0_25px_rgba(242,177,52,0.42)]"
                  : "border-transparent bg-white/[0.025] group-hover:border-[#2C7A9B]/45 group-hover:bg-[#2C7A9B]/15"
              }`}
            >
              <Icon className={`h-[18px] w-[18px] ${active ? "text-[#102A43]" : "text-slate-300"}`} />
            </span>
            <span className="max-w-[84px] truncate text-[9px] font-medium sm:text-[10px]">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function DashboardView({
  user,
  online,
}: {
  user: { openId: string; name?: string | null; role?: string; center?: string; jobTitle?: string | null };
  online: boolean;
}) {
  const summaryQuery = trpc.dashboard.summary.useQuery(undefined, { enabled: online, refetchInterval: user.role === "user" ? false : 60_000 });
  const trendsQuery = trpc.dashboard.trends.useQuery(undefined, { enabled: online && user.role !== "user", staleTime: 60_000, refetchInterval: 60_000 });
  const monthlyHistoryQuery = trpc.attendance.monthlyHistory.useQuery(undefined, { enabled: online && user.role === "user" });
  const [cachedSummary, setCachedSummary] = useState<typeof summaryQuery.data | null>(null);

  useEffect(() => {
    setCachedSummary(null);
  }, [user.openId]);

  useEffect(() => {
    const key = `summary:${user.openId}`;
    if (summaryQuery.data) {
      saveUserScopedCache(key, summaryQuery.data);
    } else if (!online) {
      loadUserScopedCache<typeof summaryQuery.data>(key).then((c) => {
        if (c?.data) setCachedSummary(c.data);
      });
    }
  }, [summaryQuery.data, online, user.openId]);

  const data = summaryQuery.data ?? cachedSummary;
  const currentMonthKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Managua" }).format(new Date()).slice(0, 7);
  const currentMonth = monthlyHistoryQuery.data?.find((month) => month.month === currentMonthKey);

  if (user.role === "user") {
    return (
      <div className="space-y-6">
        <section className="rounded-3xl bg-[#E8F0F4] p-6 sm:p-8">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#2C7A9B]">
            Perfil Operativo Personal
          </p>
          <h2 className="mt-2 text-2xl font-extrabold text-[#102A43]">Hola, {user.name}</h2>
          <p className="mt-2 text-sm text-slate-600">
            Aquí ves únicamente tus horas trabajadas, horas extra y viáticos calculados automáticamente (desayuno &lt;= 06:00, cena &gt;= 18:00).
          </p>
        </section>
        <section className="grid gap-4 sm:grid-cols-3">
          <MetricCard
            label="Registros propios"
            value={String(currentMonth?.records ?? 0)}
            note={`Registros de ${currentMonthKey}`}
            icon={ClipboardCheck}
            tone="navy"
          />
          <MetricCard
            label="Horas extra acumuladas"
            value={formatMinutesToDuration(currentMonth?.overtimeMinutes ?? 0)}
            note={fmtMoney((currentMonth?.overtimeMinutes ?? 0) / 60 * 47.08)}
            icon={Clock3}
            tone="amber"
          />
          <MetricCard
            label="Viáticos asignados"
            value={fmtMoney(currentMonth?.allowanceTotal ?? 0)}
            note={`${currentMonth?.breakfastCount ?? 0} desayunos · ${currentMonth?.dinnerCount ?? 0} cenas este mes`}
            icon={CircleDollarSign}
            tone="sky"
          />
        </section>
        <MonthlyAttendanceArchive user={user} online={online} />
        {/reparto/i.test(user.jobTitle ?? "") && <Link href="/mi-plan" className="flex items-center justify-between gap-4 rounded-2xl border border-[#2C7A9B]/20 bg-white p-5 shadow-sm transition hover:border-[#2C7A9B] hover:shadow-md"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F0F4] text-[#2C7A9B]"><ClipboardList className="h-5 w-5"/></span><div><h3 className="font-extrabold text-[#102A43]">Plan diario de reparto</h3><p className="mt-1 text-xs text-slate-500">Consulta las rutas e instrucciones publicadas para {user.center === "ESTELI" ? "Estelí" : user.center === "MANAGUA" ? "Managua" : "tu sede"}.</p></div></div><ChevronRight className="h-5 w-5 shrink-0 text-[#2C7A9B]"/></Link>}
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <section className="relative overflow-hidden rounded-3xl bg-[#E8F0F4] p-6 sm:p-8">
        <div className="relative z-10 max-w-2xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#2C7A9B]/20 bg-white/70 px-3 py-1.5 text-[11px] font-bold text-[#2C7A9B]">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> CENTRO DE CONTROL OPERATIVO
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#102A43] sm:text-3xl">
            La operación de hoy,
            <br />
            <span className="text-[#2C7A9B]">bajo control y sin errores de fórmula.</span>
          </h2>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-600">
            Cálculos de asistencia, Hino-Flete y KPIs de efectividad de entrega ejecutados en backend con sincronización offline.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/asistencia"
              className="inline-flex items-center gap-2 rounded-xl bg-[#102A43] px-4 py-3 text-xs font-bold text-white shadow-lg shadow-[#102A43]/15"
            >
              Capturar asistencia <ChevronRight className="h-4 w-4" />
            </Link>
            <Link
              href="/efectividad"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white/80 px-4 py-3 text-xs font-bold text-[#102A43]"
            >
              Ver KPIs de Efectividad <PackageCheck className="h-4 w-4 text-[#2C7A9B]" />
            </Link>
          </div>
        </div>
        <div className="absolute -right-16 -top-20 h-72 w-72 rounded-full border-[38px] border-white/40" />
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Efectividad de entrega"
          value={fmtPct(data?.delivery.effectiveness)}
          note={`${data?.delivery.routesCount ?? 0} rutas · Dev ${fmtMoney(data?.delivery.totalReturns)}`}
          icon={PackageCheck}
          tone="green"
        />
        <MetricCard
          label="% Capacidad (TruckFill)"
          value={fmtPct(data?.delivery.truckFill)}
          note={`OTIF ${fmtPct(data?.delivery.otif)} · ${(data?.delivery.totalBoxes ?? 0).toFixed(0)} cajas`}
          icon={Gauge}
          tone="navy"
        />
        <MetricCard
          label="Rentabilidad / KM"
          value={fmtMoney(data?.delivery.profitabilityPerKm)}
          note={`Costo/Envío ${fmtMoney(data?.delivery.costPerDelivery)}`}
          icon={TrendingUp}
          tone="sky"
        />
        <MetricCard
          label="Ahorro Hino-Flete"
          value={fmtMoney(data?.hino.totalSavings)}
          note={`HE Asistencia: ${formatMinutesToDuration(data?.attendance.totalOvertimeMinutes ?? 0)}`}
          icon={CircleDollarSign}
          tone="amber"
        />
      </section>

      <section className="space-y-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#2C7A9B]">Tendencias operativas</p>
          <h3 className="text-xl font-extrabold text-[#102A43]">Últimos 12 meses</h3>
          <p className="text-xs text-slate-500">Los indicadores superiores reúnen todo el historial. Los gráficos muestran registros hasta hoy en Managua.</p>
        </div>
        {trendsQuery.isLoading && online ? <p className="text-sm text-slate-500">Cargando tendencias…</p> :
          trendsQuery.error ? <p className="text-sm text-rose-700">No se pudieron cargar las tendencias. Intenta actualizar la página.</p> :
          !trendsQuery.data ? <p className="text-sm text-slate-500">Conéctate para consultar las tendencias actualizadas.</p> :
          <div className="grid gap-5 lg:grid-cols-2">
            <OperationalChart title="Rutas registradas y entregas completas" subtitle="Entrega · cantidad"
              rows={trendsQuery.data.months.map((m) => ({ ...m, label: m.month.slice(5) + "/" + m.month.slice(2, 4) }))}
              series={[{ key: "routes", label: "Rutas", color: "#102A43" }, { key: "complete", label: "Entregas completas", color: "#F2B134" }]} />
            <OperationalChart title="Preventa y devoluciones" subtitle="Entrega · C$"
              rows={trendsQuery.data.months.map((m) => ({ ...m, label: m.month.slice(5) + "/" + m.month.slice(2, 4) }))}
              series={[{ key: "presale", label: "Preventa", color: "#2C7A9B" }, { key: "returns", label: "Devoluciones", color: "#E28B38" }]} />
            <OperationalChart title="Asistencias registradas" subtitle="Personal · registros"
              rows={trendsQuery.data.months.map((m) => ({ ...m, label: m.month.slice(5) + "/" + m.month.slice(2, 4) }))}
              series={[{ key: "attendance", label: "Asistencias", color: "#2C7A9B" }]} />
            <OperationalChart title="Ahorro Hino-Flete" subtitle="Transporte · C$"
              rows={trendsQuery.data.months.map((m) => ({ ...m, label: m.month.slice(5) + "/" + m.month.slice(2, 4) }))}
              series={[{ key: "savings", label: "Ahorro", color: "#F2B134" }]} />
            <OperationalChart title="Horas extra" subtitle="Personal · horas"
              rows={trendsQuery.data.months.map((m) => ({ label: m.month.slice(5) + "/" + m.month.slice(2, 4), hours: m.overtime / 60 }))}
              series={[{ key: "hours", label: "Horas extra", color: "#102A43" }]} />
            <OperationalChart title="Rutas por canal" subtitle="Entrega · cantidad"
              rows={trendsQuery.data.channels.map((c) => ({ label: c.name, count: c.count }))}
              series={[{ key: "count", label: "Rutas", color: "#2C7A9B" }]} />
          </div>}
      </section>
      <section className="rounded-2xl bg-[#102A43] p-6 text-white shadow-md">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#F2B134]">Estado del sistema</p>
        <h3 className="mt-1 text-lg font-bold">Infraestructura y costos</h3>
        <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
          <p>PostgreSQL / NeonDB · <strong>{data?.dbOnline ? "Conectada" : "Modo local"}</strong></p>
          <p>Analista IA · <strong>{data?.aiConfigured ? "Configurada" : "Pendiente"}</strong></p>
          <p>Costo / KM · <strong>{fmtMoney(data?.delivery.costPerKm)}</strong></p>
          <p>Ingreso / KM · <strong>{fmtMoney(data?.delivery.revenuePerKm)}</strong></p>
          <p>Costo por caja · <strong>{fmtMoney(data?.delivery.costPerBox)}</strong></p>
        </div>
      </section>
    </div>
  );
}

function MonthlyAttendanceArchive({ user, online }: { user: { role?: string }; online: boolean }) {
  const historyQuery = trpc.attendance.monthlyHistory.useQuery(undefined, { enabled: online && user.role === "user" });
  const history = historyQuery.data ?? [];
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="font-extrabold text-[#102A43]">Historial mensual de asistencia</h3><p className="mt-1 text-xs text-slate-500">Cada mes queda disponible aquí como resumen; el detalle diario se consulta por mes.</p></div>
      <Link href="/asistencia" className="rounded-xl bg-[#102A43] px-4 py-2 text-xs font-bold text-white">Ver asistencia del mes</Link>
    </div>
    {history.length ? <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{history.map((item) => <article key={item.month} className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="font-extrabold capitalize text-[#102A43]">{new Date(`${item.month}-01T12:00:00`).toLocaleDateString("es-NI", { month: "long", year: "numeric", timeZone: "America/Managua" })}</p><div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-600"><p>Asistencias <b className="text-[#102A43]">{item.records}</b></p><p>Horas extra <b className="text-[#102A43]">{formatMinutesToDuration(item.overtimeMinutes)}</b></p><p>Desayunos <b className="text-[#102A43]">{item.breakfastCount}</b></p><p>Cenas <b className="text-[#102A43]">{item.dinnerCount}</b></p><p className="col-span-2">Viáticos <b className="text-[#102A43]">{fmtMoney(item.allowanceTotal)}</b></p></div><Link href={`/asistencia?mes=${item.month}`} className="mt-3 inline-block text-xs font-bold text-[#2C7A9B] hover:underline">Ver detalle diario</Link></article>)}</div> : <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No hay meses de asistencia guardados todavía.</p>}
  </section>;
}

function AttendanceView({
  user,
  online,
  queueItems,
  onQueueChanged,
  syncing,
}: {
  user: { openId: string; role?: string };
  online: boolean;
  queueItems: OfflineAttendanceQueueItem[];
  onQueueChanged: () => void;
  syncing: boolean;
}) {
  const isStaff = user.role === "admin" || user.role === "auditor";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Managua" }).format(new Date());
  const requestedMonth = new URLSearchParams(window.location.search).get("mes");
  const currentMonthKey = requestedMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth) ? requestedMonth : today.slice(0, 7);
  const getMonthEnd = (month: string) => {
    const [year, monthNumber] = month.split("-").map(Number);
    return new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
  };
  const utils = trpc.useUtils();
  const [search, setSearch] = useState("");
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);
  const [fromDate, setFromDate] = useState(isStaff ? "" : `${currentMonthKey}-01`);
  const [toDate, setToDate] = useState(isStaff ? "" : getMonthEnd(currentMonthKey));
  const [printMode, setPrintMode] = useState(false);
  const [centerFilter, setCenterFilter] = useState("TODOS");
  const [page, setPage] = useState(0);
  const [queueError, setQueueError] = useState("");
  const discardQueuedCapture = async (item: OfflineAttendanceQueueItem) => {
    if (syncing || !window.confirm(`¿Eliminar de la cola local la asistencia de ${item.employeeName} del ${item.date}? Esta acción no elimina registros guardados en la base de datos.`)) return;
    try {
      setQueueError("");
      await discardOfflineAttendance(item.clientSyncId, user.openId);
      await onQueueChanged();
    } catch {
      setQueueError("No se pudo eliminar el pendiente local. Actualiza la página e inténtalo de nuevo.");
    }
  };
  useEffect(() => { setPage(0); }, [search, fromDate, toDate, centerFilter]);
  const listQuery = trpc.attendance.list.useQuery({ center: isStaff ? centerFilter : undefined, search: isStaff ? search : undefined, fromDate: fromDate || undefined, toDate: toDate || undefined, take: printMode ? 10000 : 200, skip: printMode ? 0 : page * 200 }, { enabled: online });
  const employeesQuery = trpc.attendance.employees.useQuery(undefined, { enabled: online && isStaff });
  const captureMutation = trpc.attendance.capture.useMutation({
    onSuccess: () => { utils.attendance.list.invalidate(); utils.dashboard.summary.invalidate(); utils.dashboard.trends.invalidate(); },
  });
  const updateCaptureMutation = trpc.attendance.updateCapture.useMutation({ onSuccess: () => { utils.attendance.list.invalidate(); utils.dashboard.summary.invalidate(); utils.dashboard.trends.invalidate(); } });
  const deleteCaptureMutation = trpc.attendance.deleteCapture.useMutation({ onSuccess: () => { utils.attendance.list.invalidate(); utils.dashboard.summary.invalidate(); utils.dashboard.trends.invalidate(); } });

  const [cachedRows, setCachedRows] = useState<typeof listQuery.data>([]);
  const [cachedEmployees, setCachedEmployees] = useState<typeof employeesQuery.data>([]);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [captureCenter, setCaptureCenter] = useState("TODAS");
  const [editingCaptureId, setEditingCaptureId] = useState<number | null>(null);
  const [captureError, setCaptureError] = useState("");
  const [capture, setCapture] = useState({
    employeeId: 0,
    date: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Managua" }).format(new Date()),
    exitDate: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Managua" }).format(new Date()),
    entryTime: "06:00",
    exitTime: "18:00",
    observations: "",
  });

  useEffect(() => {
    setCachedRows([]);
  }, [user.openId]);

  useEffect(() => {
    const key = `attendance:${user.openId}`;
    if (listQuery.data) {
      saveUserScopedCache(key, listQuery.data);
    } else if (!online) {
      loadUserScopedCache<typeof listQuery.data>(key).then((c) => {
        if (c?.data) setCachedRows(c.data);
      });
    }
  }, [listQuery.data, online, user.openId]);

  useEffect(() => {
    if (employeesQuery.data) {
      saveUserScopedCache("employees:staff", employeesQuery.data);
    } else if (!online && isStaff) {
      loadUserScopedCache<typeof employeesQuery.data>("employees:staff").then((c) => {
        if (c?.data) setCachedEmployees(c.data);
      });
    }
  }, [employeesQuery.data, online, isStaff]);

  const rows = listQuery.data ?? cachedRows ?? [];
  const employees = employeesQuery.data ?? cachedEmployees ?? [];
  const normalizeEmployeeSearch = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const availableEmployees = employees.filter(
    (employee) => employee.isActive || (editingCaptureId !== null && employee.id === capture.employeeId)
  );
  const matchingEmployees = availableEmployees.filter((employee) =>
    (captureCenter === "TODAS" || employee.center === captureCenter) &&
    normalizeEmployeeSearch(`${employee.name} ${employee.code}`).includes(normalizeEmployeeSearch(employeeSearch.trim()))
  );
  const selectedCaptureEmployee = availableEmployees.find((employee) => employee.id === capture.employeeId) ?? null;
  const filteredRows = rows;

  useEffect(() => {
    if (!printMode || !listQuery.data) return;
    const timer = window.setTimeout(() => window.print(), 150);
    const finish = () => setPrintMode(false);
    window.addEventListener("afterprint", finish, { once: true });
    return () => { window.clearTimeout(timer); window.removeEventListener("afterprint", finish); };
  }, [printMode, listQuery.data]);

  const previewCalc = calculateAttendance({
    entryTime: capture.entryTime || null,
    exitTime: capture.exitTime || null,
    entryDate: capture.date,
    exitDate: capture.exitDate,
    shift: "DIURNO",
  });

  const saveCapture = async () => {
    setCaptureError("");
    if (!employees.some((employee) => employee.id === capture.employeeId)) {
      setCaptureError("Selecciona un colaborador antes de guardar.");
      return;
    }
    const clientSyncId = `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const emp = employees.find((e) => e.id === capture.employeeId) || employees[0];
    if (editingCaptureId) {
      try {
        await updateCaptureMutation.mutateAsync({ id: editingCaptureId, employeeId: capture.employeeId, date: capture.date, exitDate: capture.exitDate, entryTime: capture.entryTime || null, exitTime: capture.exitTime || null, observations: capture.observations });
        setCaptureOpen(false); setEditingCaptureId(null); return;
      } catch (err) { setCaptureError(err instanceof Error ? err.message : "No se pudo actualizar"); return; }
    }
    if (online) {
      try {
        await captureMutation.mutateAsync({
          employeeId: capture.employeeId,
          date: capture.date,
          exitDate: capture.exitDate,
          entryTime: capture.entryTime || null,
          exitTime: capture.exitTime || null,
          observations: capture.observations,
          clientSyncId,
        });
        setCaptureOpen(false);
        return;
      } catch {
        // Si falla la red, encola localmente
      }
    }

    await enqueueAttendanceOffline({
      clientSyncId,
      ownerOpenId: user.openId,
      employeeId: capture.employeeId,
      employeeName: emp?.name || `Empleado #${capture.employeeId}`,
      employeeCode: emp?.code || "—",
      date: capture.date,
      exitDate: capture.exitDate,
      entryTime: capture.entryTime || null,
      exitTime: capture.exitTime || null,
      observations: capture.observations,
      status: "pending",
      createdAt: new Date().toISOString(),
    });
    onQueueChanged();
    setCaptureOpen(false);
  };

  const totalExtraMinutes = filteredRows.reduce((s, r) => s + (r.overtimeMinutes || 0), 0);
  const totalWorkedMinutes = filteredRows.reduce((sum, row) => sum + (row.workedMinutes || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:flex-row sm:items-center sm:p-6">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#2C7A9B]">
            Asistencia · Reglas oficiales (Desayuno &lt;= 06:00 · Cena &gt;= 18:00)
          </p>
          <h2 className="mt-1 text-xl font-bold text-[#102A43]">
            {isStaff ? "Asistencia del personal" : "Mi registro de asistencia"}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Cálculo automático en backend sin horas extra negativas ni errores de punto decimal.
          </p>
        </div>
        {isStaff && (
          <Button onClick={() => { setEmployeeSearch(""); setCaptureCenter("TODAS"); setEditingCaptureId(null); setCaptureError(""); setCapture((current) => ({ ...current, employeeId: 0 })); setCaptureOpen(true); }} className="rounded-xl bg-[#102A43] px-5 py-5 text-xs font-bold hover:bg-[#183B5A]">
            <ClipboardCheck className="mr-2 h-4 w-4" /> Nueva captura {!online && "(Offline)"}
          </Button>
        )}
      </div>

      {queueItems.length > 0 && isStaff && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
            <CloudOff className="h-4 w-4" /> Cola de sincronización local ({queueItems.length})
          </div>
          <div className="mt-3 space-y-2">
            {queueItems.map((q) => (
              <div key={q.clientSyncId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs">
                <div>
                  <span className="font-bold text-[#102A43]">{q.employeeName}</span> · {q.date} ({q.entryTime || "—"} – {q.exitTime || "—"})
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill status={q.status} />
                  <Button type="button" variant="outline" size="sm" disabled={syncing} onClick={() => void discardQueuedCapture(q)} className="border-rose-200 text-rose-700 hover:bg-rose-50">
                    <Trash2 className="mr-1 h-3.5 w-3.5" /> Eliminar de la cola
                  </Button>
                </div>
              </div>
            ))}
            {queueError && <p role="alert" className="text-xs text-rose-700">{queueError}</p>}
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard label="Registros" value={String(filteredRows.length)} note="Mostrados en vista" icon={UsersRound} tone="navy" />
        <MetricCard label="Horas extra" value={formatMinutesToDuration(totalExtraMinutes)} note={fmtMoney((totalExtraMinutes / 60) * 47.08)} icon={Clock3} tone="amber" />
        <MetricCard label="Horas laboradas" value={formatMinutesToDuration(totalWorkedMinutes)} note="Total de registros mostrados" icon={Clock3} tone="sky" />
      </div>

      {listQuery.isError && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">No se pudieron consultar los registros de asistencia en la base de datos. La aplicación no mostrará datos de demostración como si fueran registros reales. Revisa la conexión de NeonDB.</div>}

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm print:hidden">
        {isStaff ? <>
          <label className="text-xs font-bold text-slate-500">Desde<input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="mt-1 block h-9 rounded-lg border border-slate-200 px-2 text-[#102A43]" /></label>
          <label className="text-xs font-bold text-slate-500">Hasta<input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="mt-1 block h-9 rounded-lg border border-slate-200 px-2 text-[#102A43]" /></label>
        </> : <label className="text-xs font-bold text-slate-500">Mes de asistencia<input type="month" value={selectedMonth} onChange={(e) => { const month = e.target.value; setSelectedMonth(month); if (month) { setFromDate(`${month}-01`); setToDate(getMonthEnd(month)); } }} className="mt-1 block h-9 rounded-lg border border-slate-200 px-3 text-[#102A43]" /></label>}
        {isStaff && <label className="text-xs font-bold text-slate-500">Nombre / código<input value={search} onChange={(e) => setSearch(e.target.value)} className="mt-1 block h-9 rounded-lg border border-slate-200 px-3 text-[#102A43]" /></label>}
        {isStaff && <Button onClick={() => setPrintMode(true)} disabled={printMode} className="h-9 bg-[#102A43] text-xs">Exportar PDF del rango</Button>}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        {isStaff && (
          <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
            <span className="mr-1 text-xs font-bold text-slate-500">Sede:</span>
            {(
              [
                ["TODOS", "Todas", "border-slate-300 bg-slate-100 text-slate-700", "bg-slate-400"],
                ["MANAGUA", "Managua", CENTER_META.MANAGUA.pill, CENTER_META.MANAGUA.dot],
                ["ESTELI", "Estelí", CENTER_META.ESTELI.pill, CENTER_META.ESTELI.dot],
                ["ALMACEN", "Almacén", CENTER_META.ALMACEN.pill, CENTER_META.ALMACEN.dot],
              ] as const
            ).map(([value, label, pillClass, dotClass]) => (
              <button
                key={value}
                type="button"
                aria-pressed={centerFilter === value}
                onClick={() => setCenterFilter(value)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${pillClass} ${
                  centerFilter === value ? "ring-2 ring-slate-500 ring-offset-1" : "opacity-70 hover:opacity-100"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                {label}
              </button>
            ))}
          </div>
        )}

        <TablePagination page={page} onPageChange={setPage} hasNext={filteredRows.length >= 200} loading={listQuery.isFetching} />
        <div className="overflow-x-auto print:overflow-visible">
          <p className="mb-3 hidden text-sm font-bold print:block">Reporte de asistencia · {fromDate || "Inicio"} a {toDate || "Hoy"} · Centro: {centerFilter}</p>
          <table className="w-full min-w-[880px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <th className="px-3 py-3">Colaborador</th>
                <th className="px-3 py-3">Centro / Turno</th>
                <th className="px-3 py-3">Fecha</th>
                <th className="px-3 py-3">Entrada</th>
                <th className="px-3 py-3">Salida</th>
                <th className="px-3 py-3">H. Lab</th>
                <th className="px-3 py-3">H. Extra</th>
                <th className="px-3 py-3">Viáticos</th>
                <th className="px-3 py-3">Estado</th>
                {isStaff && <th className="px-3 py-3">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.map((row) => (
              <tr key={row.id} className={`hover:bg-slate-50 ${CENTER_META[row.center]?.rowBorder ?? ""}`}>
                  <td className="px-3 py-3">
                    <p className="font-bold text-[#102A43]">{row.employeeName}</p>
                    <p className="text-[11px] text-slate-400">Cód: {row.employeeCode}</p>
                  </td>
                  <td className="px-3 py-3">
                    <CenterBadge center={row.center} />
                    <p className="mt-1 text-[10px] font-medium text-slate-400">{row.shift}</p>
                  </td>
                  <td className="px-3 py-3"><p>E: {row.date}</p><p>S: {row.exitDate || row.date}</p></td>
                  <td className="px-3 py-3 font-semibold">{row.entryTime || "—"}</td>
                  <td className="px-3 py-3 font-semibold">{row.exitTime || "—"}</td>
                  <td className="px-3 py-3 font-bold text-[#102A43]">{formatMinutesToDuration(row.workedMinutes)}</td>
                  <td className="px-3 py-3 font-bold text-[#2C7A9B]">{formatMinutesToDuration(row.overtimeMinutes)}</td>
                  <td className="px-3 py-3">
                    <div className="flex gap-1.5 text-[10px] font-bold">
                      <span className={`rounded px-1.5 py-0.5 ${row.breakfastAllowance ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-400"}`}>
                        D {row.breakfastAllowance ? "Sí" : "No"}
                      </span>
                      <span className={`rounded px-1.5 py-0.5 ${row.dinnerAllowance ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-400"}`}>
                        C {row.dinnerAllowance ? "Sí" : "No"}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <StatusPill status={row.status} />
                  </td>
                  {isStaff && <td className="whitespace-nowrap px-3 py-3">
                    <button title="Corregir captura" className="mr-2 rounded p-1 text-sky-700 hover:bg-sky-50" onClick={() => { setEmployeeSearch(""); setCaptureCenter("TODAS"); setEditingCaptureId(row.id); setCaptureError(""); setCapture({ employeeId: row.employeeId, date: row.date, exitDate: row.exitDate || row.date, entryTime: row.entryTime ?? "", exitTime: row.exitTime ?? "", observations: row.observations ?? "" }); setCaptureOpen(true); }}><Pencil className="h-4 w-4" /></button>
                    <button title="Eliminar captura" className="rounded p-1 text-rose-700 hover:bg-rose-50" onClick={() => { if (confirm(`¿Eliminar la asistencia de ${row.employeeName} del ${row.date}?`)) deleteCaptureMutation.mutate({ id: row.id }); }}><Trash2 className="h-4 w-4" /></button>
                  </td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {captureOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#102A43]/55 p-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="attendance-capture-title" className="my-auto max-h-[calc(100dvh-2rem)] w-full min-w-0 max-w-xl overflow-y-auto overscroll-contain rounded-2xl bg-white p-4 shadow-2xl sm:rounded-3xl sm:p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#2C7A9B]">
                  {editingCaptureId ? "Corrección de registro guardado" : online ? "Guardado directo en BD" : "Guardado offline en cola local"}
                </p>
                <h3 id="attendance-capture-title" className="mt-1 text-xl font-extrabold text-[#102A43]">{editingCaptureId ? "Corregir asistencia" : "Registrar asistencia"}</h3>
              </div>
              <button type="button" aria-label="Cerrar formulario" onClick={() => setCaptureOpen(false)} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 text-xs">
              <div className="sm:col-span-2">
                <p className="mb-2 font-bold text-slate-500">Sede</p>
                <div className="flex flex-wrap gap-2">
                  {([
                    ["TODAS", "Todas", "bg-slate-100 text-slate-700 border-slate-300", "bg-slate-400"],
                    ["MANAGUA", "Managua", CENTER_META.MANAGUA.pill, CENTER_META.MANAGUA.dot],
                    ["ESTELI", "Estelí", CENTER_META.ESTELI.pill, CENTER_META.ESTELI.dot],
                    ["ALMACEN", "Almacén", CENTER_META.ALMACEN.pill, CENTER_META.ALMACEN.dot],
                  ] as const).map(([value, label, color, dotClass]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={captureCenter === value}
                      onClick={() => {
                        setCaptureCenter(value);
                        setCapture((current) => {
                          const currentEmp = availableEmployees.find((employee) => employee.id === current.employeeId);
                          const stillMatches = value === "TODAS" || currentEmp?.center === value;
                          return stillMatches ? current : { ...current, employeeId: 0 };
                        });
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-bold transition ${color} ${
                        captureCenter === value ? "ring-2 ring-offset-1 ring-slate-500" : "opacity-75 hover:opacity-100"
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <label className="font-bold text-slate-500 sm:col-span-2">
                <span className="flex items-center justify-between gap-2">
                  <span>Buscar colaborador por nombre o código</span>
                  <span className="text-[11px] font-semibold text-slate-400">
                    {matchingEmployees.length} coincidencia{matchingEmployees.length === 1 ? "" : "s"}
                  </span>
                </span>
                <div className="relative mt-1">
                  <input
                    value={employeeSearch}
                    onChange={(e) => {
                      const nextSearch = e.target.value;
                      setEmployeeSearch(nextSearch);
                      const needle = normalizeEmployeeSearch(nextSearch.trim());
                      setCapture((current) => {
                        const currentEmp = availableEmployees.find((employee) => employee.id === current.employeeId);
                        const stillMatches =
                          currentEmp &&
                          (captureCenter === "TODAS" || currentEmp.center === captureCenter) &&
                          normalizeEmployeeSearch(`${currentEmp.name} ${currentEmp.code}`).includes(needle);
                        return stillMatches ? current : { ...current, employeeId: 0 };
                      });
                    }}
                    placeholder="Escribe un nombre o código"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-3 pr-9 text-sm text-[#102A43]"
                  />
                  {employeeSearch && (
                    <button
                      type="button"
                      onClick={() => setEmployeeSearch("")}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </label>
              <label className="font-bold text-slate-500 sm:col-span-2">
                Colaborador
                <select
                  value={matchingEmployees.some((e) => e.id === capture.employeeId) ? capture.employeeId : ""}
                  onChange={(e) => setCapture({ ...capture, employeeId: Number(e.target.value) })}
                  className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[#102A43]"
                >
                  <option value="" disabled>Selecciona un colaborador</option>
                  {matchingEmployees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.code} · {e.name} · {centerLabel(e.center)}
                    </option>
                  ))}
                </select>
                {selectedCaptureEmployee && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-600">
                    <span>
                      <strong className="text-[#102A43]">{selectedCaptureEmployee.name}</strong> · {selectedCaptureEmployee.jobTitle} ({selectedCaptureEmployee.shift})
                    </span>
                    <CenterBadge center={selectedCaptureEmployee.center} />
                  </div>
                )}
                {matchingEmployees.length === 0 && <span className="mt-1 block text-amber-700">No hay colaboradores activos que coincidan.</span>}
              </label>
              <label className="font-bold text-slate-500">
                Fecha de entrada
                <input type="date" value={capture.date} onChange={(e) => setCapture({ ...capture, date: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[#102A43]" />
              </label>
              <label className="font-bold text-slate-500">Fecha de salida<input type="date" value={capture.exitDate} min={capture.date} max={new Date(new Date(`${capture.date}T12:00:00`).getTime() + 86400000).toISOString().slice(0, 10)} onChange={(e) => setCapture({ ...capture, exitDate: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[#102A43]" /></label>
              <div className="grid min-w-0 grid-cols-2 gap-2 sm:col-span-2">
                <label className="font-bold text-slate-500">
                  Entrada
                  <input type="time" value={capture.entryTime} onChange={(e) => setCapture({ ...capture, entryTime: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-2 text-[#102A43]" />
                </label>
                <label className="font-bold text-slate-500">
                  Salida
                  <input type="time" value={capture.exitTime} onChange={(e) => setCapture({ ...capture, exitTime: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-2 text-[#102A43]" />
                </label>
              </div>
              <label className="font-bold text-slate-500 sm:col-span-2">
                Observaciones / Motivo
                <input value={capture.observations} onChange={(e) => setCapture({ ...capture, observations: e.target.value })} placeholder="Ej. ruta completada" className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[#102A43]" />
              </label>
            </div>
            <div className="mt-4 rounded-xl bg-[#F6F8FA] p-3 text-xs text-slate-600">
              Vista previa fórmula: Lab <b>{formatMinutesToDuration(previewCalc.workedMinutes)}</b> · HE{" "}
              <b>{formatMinutesToDuration(previewCalc.overtimeMinutes)}</b> · Desayuno{" "}
              <b>{previewCalc.breakfastAllowance ? "Sí (<=06:00)" : "No"}</b> · Cena{" "}
              <b>{previewCalc.dinnerAllowance ? "Sí (>=18:00)" : "No"}</b>
            </div>
            {captureError && <p className="mt-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{captureError}</p>}
            <div className="sticky bottom-0 mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-white py-3">
              <Button variant="ghost" onClick={() => { setCaptureOpen(false); setEditingCaptureId(null); }}>Cancelar</Button>
              <Button onClick={saveCapture} disabled={captureMutation.isPending || updateCaptureMutation.isPending} className="bg-[#102A43] hover:bg-[#183B5A]">
                <Check className="mr-1.5 h-4 w-4" /> {editingCaptureId ? "Guardar corrección" : "Guardar captura"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CatalogsView({ canManage }: { canManage: boolean }) {
  const employeesQuery = trpc.attendance.employees.useQuery();
  const entriesQuery = trpc.catalogs.list.useQuery();
  const utils = trpc.useUtils();
  const createMutation = trpc.attendance.createEmployee.useMutation({ onSuccess: () => utils.attendance.employees.invalidate() });
  const updateMutation = trpc.attendance.updateEmployee.useMutation({ onSuccess: () => utils.attendance.employees.invalidate() });
  const deleteMutation = trpc.attendance.deleteEmployee.useMutation({ onSuccess: () => utils.attendance.employees.invalidate() });
  const reactivateMutation = trpc.attendance.reactivateEmployee.useMutation({ onSuccess: () => utils.attendance.employees.invalidate() });
  const createEntry = trpc.catalogs.create.useMutation({ onSuccess: () => utils.catalogs.list.invalidate() });
  const updateEntry = trpc.catalogs.update.useMutation({ onSuccess: () => utils.catalogs.list.invalidate() });
  const deleteEntry = trpc.catalogs.delete.useMutation({ onSuccess: () => utils.catalogs.list.invalidate() });
  const [module, setModule] = useState<"overview" | "personal" | "unit" | "destination" | "return_reason" | "management_account">("overview");
  const [editing, setEditing] = useState<number | null>(null);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<number | null>(null);
  const selectedEmployee = (employeesQuery.data ?? []).find((employee) => employee.id === selectedEmployeeId);
  const [employeeFormOpen, setEmployeeFormOpen] = useState(false);
  const [employeeForm, setEmployeeForm] = useState({ code: "", name: "", center: "MANAGUA" as "ALMACEN" | "MANAGUA" | "ESTELI", jobTitle: "Auxiliar de Reparto", shift: "DIURNO" as "DIURNO" | "NOCTURNO" });
  const [entryForm, setEntryForm] = useState({ code: "", name: "", city: "", account: "", numericValue: "", description: "" });
  const [error, setError] = useState("");
  const [personnelSearch, setPersonnelSearch] = useState("");
  const [personnelArea, setPersonnelArea] = useState("TODAS");
  const [personnelStatus, setPersonnelStatus] = useState("ACTIVOS");
  const employees = (employeesQuery.data ?? []).filter((e) => e.isActive);
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const employeeArea = (employee: (typeof employees)[number]) => /almacen/i.test(normalize(employee.jobTitle)) || employee.center === "ALMACEN" ? "ALMACÉN" : /reparto|conductor/i.test(normalize(employee.jobTitle)) ? "REPARTO" : "OTRAS";
  const filteredEmployees = (employeesQuery.data ?? []).filter((employee) => (personnelStatus === "TODOS" || (personnelStatus === "ACTIVOS" ? employee.isActive : !employee.isActive)) && (personnelArea === "TODAS" || employeeArea(employee) === personnelArea) && normalize(`${employee.name} ${employee.code}`).includes(normalize(personnelSearch.trim())));
  const entries = (entriesQuery.data ?? []).filter((entry) => entry.category === module);
  const moduleMeta = {
    unit: { title: "Unidades", hint: "Código de unidad y nombre visible en Efectividad de entrega." },
    destination: { title: "Destinos", hint: "Destino y código de ruta; el valor numérico puede guardar KM de referencia." },
    return_reason: { title: "Motivos de devolución", hint: "Código, concepto y área de devolución." },
    management_account: { title: "Gestiones y cuentas", hint: "Gestión enlazada con ciudad y cuenta contable para Hino-Flete." },
  } as const;
  const reset = () => { setEmployeeFormOpen(false); setEditing(null); setEmployeeForm({ code: "", name: "", center: "MANAGUA", jobTitle: "Auxiliar de Reparto", shift: "DIURNO" }); setEntryForm({ code: "", name: "", city: "", account: "", numericValue: "", description: "" }); setError(""); };
  const saveEmployee = async (event: React.FormEvent) => {
    event.preventDefault(); setError("");
    try { if (editing) await updateMutation.mutateAsync({ id: editing, ...employeeForm }); else await createMutation.mutateAsync(employeeForm); reset(); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo guardar"); }
  };
  const saveEntry = async (event: React.FormEvent) => {
    event.preventDefault(); setError("");
    if (module === "overview" || module === "personal") return;
    const data = { category: module, code: entryForm.code.trim(), name: entryForm.name.trim(), city: entryForm.city || undefined, account: entryForm.account || undefined, numericValue: entryForm.numericValue === "" ? undefined : Number(entryForm.numericValue), description: entryForm.description || undefined };
    try { if (editing) await updateEntry.mutateAsync({ id: editing, ...data }); else await createEntry.mutateAsync(data); reset(); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo guardar el elemento"); }
  };
  const openEntry = (entry?: NonNullable<typeof entriesQuery.data>[number]) => {
    setError(""); setEditing(entry?.id ?? null);
    setEntryForm(entry ? { code: entry.code, name: entry.name, city: entry.city ?? "", account: entry.account ?? "", numericValue: entry.numericValue === null ? "" : String(entry.numericValue), description: entry.description ?? "" } : { code: "", name: "", city: "", account: "", numericValue: "", description: "" });
  };
  const modules = [
    { id: "personal" as const, icon: UserRound, title: "Personal", desc: "Perfiles, sedes, códigos y turnos", count: employees.length },
    { id: "unit" as const, icon: Truck, title: "Unidades", desc: "Tipos de camión y unidad", count: (entriesQuery.data ?? []).filter((e) => e.category === "unit").length },
    { id: "destination" as const, icon: Route, title: "Destinos", desc: "Destinos, rutas y referencias", count: (entriesQuery.data ?? []).filter((e) => e.category === "destination").length },
    { id: "return_reason" as const, icon: AlertTriangle, title: "Motivos de devolución", desc: "Códigos, conceptos y áreas", count: (entriesQuery.data ?? []).filter((e) => e.category === "return_reason").length },
    { id: "management_account" as const, icon: CircleDollarSign, title: "Gestiones y cuentas", desc: "Gestión, ciudad y cuenta contable", count: (entriesQuery.data ?? []).filter((e) => e.category === "management_account").length },
  ];
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#2C7A9B]">Administración</p>
        {module !== "overview" && <Button variant="ghost" onClick={() => { setModule("overview"); reset(); }}>← Todos los catálogos</Button>}
      </div>
      {module === "overview" && <><h2 className="text-2xl font-extrabold text-[#102A43]">Catálogos maestros</h2><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{modules.map((item) => <button key={item.id} onClick={() => { setModule(item.id); reset(); }} className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-[#2C7A9B] hover:shadow-md"><div className="flex items-center justify-between"><item.icon className="h-5 w-5 text-[#2C7A9B]"/><span className="text-2xl font-extrabold text-[#102A43]">{item.count}</span></div><h3 className="mt-4 font-bold text-[#102A43]">{item.title}</h3><p className="mt-1 text-xs text-slate-500">{item.desc}</p><p className="mt-4 text-xs font-bold text-[#2C7A9B]">Abrir módulo →</p></button>)}</div></>}
      {module === "personal" && <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4"><label className="text-xs font-bold text-slate-600">Nombre o código<input value={personnelSearch} onChange={(e) => setPersonnelSearch(e.target.value)} placeholder="Buscar colaborador" className="mt-1 block h-10 rounded-lg border px-3 text-sm" /></label><label className="text-xs font-bold text-slate-600">Área<select value={personnelArea} onChange={(e) => setPersonnelArea(e.target.value)} className="mt-1 block h-10 rounded-lg border px-3 text-sm"><option value="TODAS">Todas</option><option value="ALMACÉN">Almacén</option><option value="REPARTO">Reparto</option><option value="OTRAS">Otras</option></select></label><label className="text-xs font-bold text-slate-600">Estado<select value={personnelStatus} onChange={(e) => setPersonnelStatus(e.target.value)} className="mt-1 block h-10 rounded-lg border px-3 text-sm"><option value="ACTIVOS">Activos</option><option value="INACTIVOS">Inactivos</option><option value="TODOS">Todos</option></select></label><span className="pb-2 text-xs text-slate-500">{filteredEmployees.length} colaboradores</span></div>}
      {module === "personal" && <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-extrabold text-[#102A43]">Catálogo de Personal</h2>
          {canManage && !employeeFormOpen && !editing && <Button type="button" className="bg-[#102A43]" onClick={() => { reset(); setEmployeeFormOpen(true); }}><UserRound className="mr-2 h-4 w-4" /> Añadir colaborador</Button>}
        </div>
        {(deleteMutation.error || reactivateMutation.error) && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{deleteMutation.error?.message ?? reactivateMutation.error?.message}</p>}
        {canManage && (employeeFormOpen || editing !== null) && <form onSubmit={saveEmployee} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="font-bold text-[#102A43]">{editing ? "Editar colaborador" : "Nuevo colaborador"}</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-xs font-bold text-slate-600">Código de empleado<input required placeholder="Código" value={employeeForm.code} onChange={(e) => setEmployeeForm({ ...employeeForm, code: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3 text-sm" /></label>
            <label className="text-xs font-bold text-slate-600">Nombre completo<input required placeholder="Nombre completo" value={employeeForm.name} onChange={(e) => setEmployeeForm({ ...employeeForm, name: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3 text-sm" /></label>
            <label className="text-xs font-bold text-slate-600">Sede<select value={employeeForm.center} onChange={(e) => setEmployeeForm({ ...employeeForm, center: e.target.value as typeof employeeForm.center })} className="mt-1 h-10 w-full rounded-lg border px-3 text-sm"><option value="MANAGUA">Managua</option><option value="ALMACEN">Almacén</option><option value="ESTELI">Estelí</option></select></label>
            <label className="text-xs font-bold text-slate-600">Puesto<input required placeholder="Puesto" value={employeeForm.jobTitle} onChange={(e) => setEmployeeForm({ ...employeeForm, jobTitle: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3 text-sm" /></label>
            <label className="text-xs font-bold text-slate-600">Turno<select value={employeeForm.shift} onChange={(e) => setEmployeeForm({ ...employeeForm, shift: e.target.value as typeof employeeForm.shift })} className="mt-1 h-10 w-full rounded-lg border px-3 text-sm"><option value="DIURNO">Diurno</option><option value="NOCTURNO">Nocturno</option></select></label>
          </div>
          <div className="flex gap-2"><Button type="submit" disabled={createMutation.isPending || updateMutation.isPending} className="bg-[#102A43]">{editing ? "Guardar cambios" : "Crear colaborador"}</Button><Button type="button" variant="ghost" onClick={reset}>Cancelar</Button></div>
          {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
        </form>}
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><table className="w-full min-w-[700px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-400"><th className="p-3">Código</th><th className="p-3">Colaborador</th><th className="p-3">Sede</th><th className="p-3">Puesto / turno</th><th className="p-3">Estado</th>{canManage && <th className="p-3">Acciones</th>}</tr></thead><tbody className="divide-y">{filteredEmployees.map((e) => <tr key={e.id} className={CENTER_META[e.center]?.rowBorder ?? ""}><td className="p-3 font-mono">{e.code}</td><td className="p-3 font-semibold"><button type="button" onClick={() => setSelectedEmployeeId(e.id)} className="text-left text-sky-700 underline decoration-sky-300 underline-offset-4 hover:text-sky-900" aria-label={`Ver información de ${e.name}`}>{e.name}</button></td><td className="p-3"><CenterBadge center={e.center} /></td><td className="p-3">{e.jobTitle} · {e.shift}</td><td className="p-3"><span className={`rounded-full px-2 py-1 text-xs font-bold ${e.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{e.isActive ? "Activo" : "Inactivo"}</span></td>{canManage && <td className="p-3">{e.isActive ? <><button className="mr-3 font-bold text-sky-700" onClick={() => { setError(""); setEmployeeFormOpen(false); setEditing(e.id); setEmployeeForm({ code: e.code, name: e.name, center: e.center, jobTitle: e.jobTitle, shift: e.shift }); }}>Editar</button><button className="font-bold text-rose-700" disabled={deleteMutation.isPending} onClick={() => { if (confirm(`¿Desactivar a ${e.name}? Se conservará su historial.`)) deleteMutation.mutate({ id: e.id }); }}>Desactivar</button></> : <button className="font-bold text-sky-700" disabled={reactivateMutation.isPending} onClick={() => reactivateMutation.mutate({ id: e.id })}>Reactivar</button>}</td>}</tr>)}</tbody></table></div></>}
      <Dialog open={Boolean(selectedEmployee)} onOpenChange={(open) => { if (!open) setSelectedEmployeeId(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Información del colaborador</DialogTitle>
            <DialogDescription>Datos del perfil en el catálogo de Personal.</DialogDescription>
          </DialogHeader>
          {selectedEmployee && <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl bg-[#E8F0F4] p-4">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#102A43] font-bold text-white">{initials(selectedEmployee.name)}</span>
              <div><p className="font-extrabold text-[#102A43]">{selectedEmployee.name}</p><p className="text-xs text-slate-600">{selectedEmployee.isActive ? "Activo" : "Inactivo"}</p></div>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {[
                ["Código", selectedEmployee.code],
                ["Sede", centerLabel(selectedEmployee.center)],
                ["Puesto", selectedEmployee.jobTitle],
                ["Turno", selectedEmployee.shift],
              ].map(([label, value]) => <div key={label} className="rounded-lg border border-slate-200 p-3"><dt className="text-xs font-bold text-slate-500">{label}</dt><dd className="mt-1 break-words font-semibold text-[#102A43]">{value}</dd></div>)}
            </dl>
          </div>}
        </DialogContent>
      </Dialog>
      {module !== "overview" && module !== "personal" && <><div><h2 className="text-2xl font-extrabold text-[#102A43]">{moduleMeta[module].title}</h2><p className="mt-1 text-xs text-slate-500">{moduleMeta[module].hint}</p></div>{canManage && <form onSubmit={saveEntry} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4"><label className="text-xs font-bold text-slate-600">Código<input required value={entryForm.code} onChange={(e) => setEntryForm({ ...entryForm, code: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3"/></label><label className="text-xs font-bold text-slate-600">Nombre / concepto<input required value={entryForm.name} onChange={(e) => setEntryForm({ ...entryForm, name: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3"/></label>{(module === "destination" || module === "management_account") && <label className="text-xs font-bold text-slate-600">Ciudad<input value={entryForm.city} onChange={(e) => setEntryForm({ ...entryForm, city: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3"/></label>}{module === "management_account" && <label className="text-xs font-bold text-slate-600">Cuenta<input value={entryForm.account} onChange={(e) => setEntryForm({ ...entryForm, account: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3"/></label>}{(module === "destination" || module === "unit") && <label className="text-xs font-bold text-slate-600">{module === "unit" ? "Capacidad de referencia (C$)" : "KM de referencia"}<input type="number" min="0" step="any" value={entryForm.numericValue} onChange={(e) => setEntryForm({ ...entryForm, numericValue: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3"/></label>}<label className="text-xs font-bold text-slate-600 sm:col-span-2">Descripción / área<input value={entryForm.description} onChange={(e) => setEntryForm({ ...entryForm, description: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3"/></label><div className="flex items-end gap-2"><Button type="submit" className="bg-[#102A43]" disabled={createEntry.isPending || updateEntry.isPending}>{editing ? "Guardar cambios" : "Crear elemento"}</Button>{editing && <Button type="button" variant="ghost" onClick={reset}>Cancelar</Button>}</div>{error && <p className="text-xs text-rose-700 sm:col-span-2 lg:col-span-4">{error}</p>}</form>}<div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-400"><th className="p-3">Código</th><th className="p-3">Nombre</th><th className="p-3">Ciudad / cuenta</th><th className="p-3">Valor</th><th className="p-3">Descripción</th>{canManage && <th className="p-3">Acciones</th>}</tr></thead><tbody className="divide-y">{entries.map((entry) => <tr key={entry.id}><td className="p-3 font-mono">{entry.code}</td><td className="p-3 font-semibold">{entry.name}</td><td className="p-3">{[entry.city, entry.account].filter(Boolean).join(" · ") || "—"}</td><td className="p-3">{entry.numericValue ?? "—"}</td><td className="p-3">{entry.description || "—"}</td>{canManage && <td className="p-3 whitespace-nowrap"><button className="mr-3 font-bold text-sky-700" onClick={() => openEntry(entry)}>Editar</button><button className="font-bold text-rose-700" onClick={() => { if (confirm(`¿Desactivar ${entry.name}?`)) deleteEntry.mutate({ id: entry.id }); }}>Eliminar</button></td>}</tr>)}</tbody></table>{entries.length === 0 && <p className="p-6 text-center text-sm text-slate-500">Aún no hay elementos. Usa el formulario para crear el primero.</p>}</div></>}
    </div>
  );
}

function ParametersView({ canManage }: { canManage: boolean }) {
  const utils = trpc.useUtils();
  const paramsQuery = trpc.parameters.list.useQuery();
  const createMutation = trpc.parameters.create.useMutation({ onSuccess: () => utils.parameters.list.invalidate() });
  const editMutation = trpc.parameters.edit.useMutation({ onSuccess: () => utils.parameters.list.invalidate() });
  const deleteMutation = trpc.parameters.delete.useMutation({ onSuccess: () => utils.parameters.list.invalidate() });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ key: "", name: "", value: "", unit: "", scope: "General", description: "" });
  const [error, setError] = useState("");

  const rows = paramsQuery.data ?? [];
  const reset = () => { setEditingId(null); setForm({ key: "", name: "", value: "", unit: "", scope: "General", description: "" }); setError(""); };
  const edit = (p: NonNullable<typeof paramsQuery.data>[number]) => { setEditingId(p.id); setForm({ key: p.key, name: p.name, value: String(p.value), unit: p.unit, scope: p.scope, description: p.description ?? "" }); setError(""); };
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setError("");
    const data = { ...form, key: form.key.trim(), name: form.name.trim(), value: Number(form.value), unit: form.unit.trim(), scope: form.scope.trim(), description: form.description.trim() || undefined };
    try { if (editingId) await editMutation.mutateAsync({ id: editingId, ...data }); else await createMutation.mutateAsync(data); reset(); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo guardar el parámetro."); }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#2C7A9B]">Administración</p>
        <h2 className="mt-1 text-2xl font-extrabold text-[#102A43]">Parámetros de negocio</h2>
        <p className="mt-1 text-xs text-slate-500">
          {canManage ? "Puedes crear, editar y eliminar parámetros; cada cambio queda en auditoría." : "Solo lectura."}
        </p>
      </div>
      {canManage && <form onSubmit={save} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-xs font-bold text-slate-600">Clave<input required pattern="[a-z0-9_]+" title="Usa minúsculas, números y guion bajo" value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} placeholder="ej. precio_litro" className="mt-1 h-10 w-full rounded-lg border px-3" /></label>
        <label className="text-xs font-bold text-slate-600">Nombre<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3" /></label>
        <label className="text-xs font-bold text-slate-600">Valor numérico<input required type="number" step="any" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3" /></label>
        <label className="text-xs font-bold text-slate-600">Unidad<input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="C$/L, min, km/gal..." className="mt-1 h-10 w-full rounded-lg border px-3" /></label>
        <label className="text-xs font-bold text-slate-600">Aplicación<input required value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3" /></label>
        <label className="text-xs font-bold text-slate-600">Descripción<input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3" /></label>
        {error && <p className="text-xs text-rose-700 sm:col-span-2 lg:col-span-3">{error}</p>}
        <div className="flex gap-2 sm:col-span-2 lg:col-span-3"><Button type="submit" className="bg-[#102A43]" disabled={createMutation.isPending || editMutation.isPending}>{editingId ? "Guardar cambios" : "Crear parámetro"}</Button>{editingId && <Button type="button" variant="ghost" onClick={reset}>Cancelar edición</Button>}</div>
      </form>}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <th className="px-3 py-3">Parámetro</th>
              <th className="px-3 py-3">Valor vigente</th>
              <th className="px-3 py-3">Aplicación</th>
              <th className="px-3 py-3">Descripción</th>
              {canManage && <th className="px-3 py-3">Acción</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((p) => (
              <tr key={p.key}>
                <td className="px-3 py-3">
                  <p className="font-bold text-[#102A43]">{p.name}</p>
                  <p className="font-mono text-[10px] text-slate-400">{p.key}</p>
                </td>
                <td className="px-3 py-3 font-bold text-[#2C7A9B]">{p.value} {p.unit}</td>
                <td className="px-3 py-3 font-semibold text-slate-600">{p.scope}</td>
                <td className="px-3 py-3 text-slate-500">{p.description}</td>
                {canManage && (
                  <td className="px-3 py-3">
                    <button onClick={() => edit(p)} className="text-xs font-bold text-[#2C7A9B] hover:underline">Editar</button>
                    <button className="ml-3 font-bold text-rose-700" onClick={() => { if (confirm(`Eliminar el parámetro ${p.name}?`)) deleteMutation.mutate({ id: p.id }); }}>Eliminar</button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AuditView() {
  const logsQuery = trpc.audit.list.useQuery();
  const logs = logsQuery.data ?? [];
  return (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#2C7A9B]">Gobierno de datos</p>
        <h2 className="mt-1 text-2xl font-extrabold text-[#102A43]">Registro de auditoría</h2>
      </div>
      <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        {logs.map((ev) => (
          <div key={ev.id} className="flex items-center justify-between gap-3 py-3.5 text-xs">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-[#2C7A9B]">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <p className="font-bold text-[#102A43]">
                  {ev.action} · <span className="text-[#2C7A9B]">{ev.entityType} ({ev.entityId})</span>
                </p>
                <p className="text-slate-500">
                  Por {ev.userName} ({ev.userRole}) {ev.reason ? `· Motivo: ${ev.reason}` : ""}
                </p>
              </div>
            </div>
            <Badge className="bg-slate-100 text-slate-600">{ev.newValue || "—"}</Badge>
          </div>
        ))}
      </div>
    </div>
  );
}

type LoggedInUser = NonNullable<ReturnType<typeof useAuth>["user"]>;

function LoginScreen({ onLoggedIn }: { onLoggedIn: (user: LoggedInUser) => void }) {
  const loginMutation = trpc.auth.login.useMutation();
  const googleLoginMutation = trpc.auth.googleLogin.useMutation();
  const [accountType, setAccountType] = useState<"user" | "auditor" | "admin">("user");
  const [signup, setSignup] = useState(false);
  const employeesQuery = trpc.auth.signupEmployees.useQuery(undefined, { enabled: signup && accountType === "user" });
  const signupWithGoogle = trpc.auth.signupWithGoogle.useMutation();
  const [name, setName] = useState("");
  const [signupName, setSignupName] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [confirmEmployeeCode, setConfirmEmployeeCode] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [employeeId, setEmployeeId] = useState(0);
  const [googleCredential, setGoogleCredential] = useState("");
  const [googleScriptReady, setGoogleScriptReady] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const googleClientId = window.__LOGISTICS_CONFIG__?.googleClientId ?? "";
  const googleActions = useRef({ signup, login: googleLoginMutation.mutateAsync, onLoggedIn });
  googleActions.current = { signup, login: googleLoginMutation.mutateAsync, onLoggedIn };

  useEffect(() => {
    if (!googleClientId) return;
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
    const script = existing ?? document.createElement("script");
    const initialize = () => {
      window.google?.accounts.id.initialize({ client_id: googleClientId, callback: async ({ credential }) => {
        if (googleActions.current.signup) { setGoogleCredential(credential); setErrorMsg(null); return; }
        setErrorMsg(null);
        try { const result = await googleActions.current.login({ credential }); googleActions.current.onLoggedIn(result.user); }
        catch (err) { setErrorMsg(err instanceof Error ? err.message : "No se pudo iniciar sesión con Google"); }
      } });
      setGoogleScriptReady(true);
    };
    if (window.google) initialize();
    else {
      script.src = "https://accounts.google.com/gsi/client"; script.async = true;
      script.addEventListener("load", initialize, { once: true });
      if (!existing) document.head.appendChild(script);
    }
  }, [googleClientId]);

  useEffect(() => {
    if (!googleScriptReady) return;
    const button = document.getElementById(signup ? "google-signup-button" : "google-login-button");
    if (button) {
      button.replaceChildren();
      window.google?.accounts.id.renderButton(button, { theme: "outline", size: "large", text: "continue_with", width: "320" });
    }
  }, [googleScriptReady, signup]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const result = await loginMutation.mutateAsync({ name, employeeCode });
      onLoggedIn(result.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error al iniciar sesión");
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault(); setErrorMsg(null);
    try {
      if (!googleCredential) throw new Error("Primero autoriza tu cuenta de Google.");
      if (accountType === "user") {
        if (!employeeId) throw new Error("Selecciona la sede y el colaborador.");
        const result = await signupWithGoogle.mutateAsync({
          role: "user",
          employeeId,
          employeeCode: employeeCode.trim(),
          credential: googleCredential,
        });
        onLoggedIn(result.user);
      } else {
        const trimmedCode = employeeCode.trim();
        const trimmedConfirm = confirmEmployeeCode.trim();
        if (!trimmedCode || !trimmedConfirm) throw new Error("Ingresa y confirma el código de empleado.");
        if (trimmedCode !== trimmedConfirm) throw new Error("Los códigos de empleado no coinciden.");
        if (!inviteCode.trim()) throw new Error("Ingresa la clave de invitación del rol seleccionado.");
        const result = await signupWithGoogle.mutateAsync({
          role: accountType,
          employeeCode: trimmedCode,
          confirmEmployeeCode: trimmedConfirm,
          name: signupName.trim() || undefined,
          inviteCode: inviteCode.trim(),
          credential: googleCredential,
        });
        onLoggedIn(result.user);
      }
    } catch (err) { setErrorMsg(err instanceof Error ? err.message : "No se pudo completar el registro"); }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#102A43] px-4 py-10">
      <div className="relative w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl sm:p-10">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F2B134] text-[#102A43]">
            <Route className="h-5 w-5" />
          </div>
          <div>
            <p className="font-extrabold tracking-tight text-[#102A43]">Logistics</p>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#2C7A9B]">Control</p>
          </div>
        </div>

        {!signup ? <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#2C7A9B]">Acceso por roles</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#102A43]">
              Inicia sesión con tu nombre y código
            </h1>
          </div>

          <label className="block text-xs font-bold text-slate-600">
            Nombre del colaborador (Usuario)
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Nombre Apellido"
              className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-[#102A43] outline-none focus:border-[#2C7A9B]"
            />
          </label>

          <label className="block text-xs font-bold text-slate-600">
            Código de trabajador (Contraseña)
            <input
              required
              type="password"
              value={employeeCode}
              onChange={(e) => setEmployeeCode(e.target.value)}
              placeholder="Ej. 123456"
              className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-[#102A43] outline-none focus:border-[#2C7A9B]"
            />
          </label>

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              {errorMsg}
            </div>
          )}

          <Button
            type="submit"
            disabled={loginMutation.isPending}
            className="h-11 w-full rounded-xl bg-[#102A43] text-sm font-bold hover:bg-[#183B5A]"
          >
            {loginMutation.isPending ? "Verificando…" : "Ingresar al sistema"}
          </Button>
        </form> : <form onSubmit={handleSignup} className="mt-8 space-y-4">
          <div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#2C7A9B]">Registro de colaborador</p><h1 className="mt-1 text-2xl font-extrabold text-[#102A43]">Crear cuenta</h1></div>
          {!googleCredential ? <>
            {googleClientId ? <><div id="google-signup-button" className="flex justify-center"/><p className="text-center text-[11px] text-slate-500">Autoriza tu cuenta de Google para continuar. No necesitas ingresar tu correo ni un código por email.</p></> : <p className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">Google OAuth no está configurado. Configura GOOGLE_CLIENT_ID para habilitar el registro.</p>}
          </> : <>
            <p className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">Cuenta de Google autorizada. Completa los datos del colaborador para continuar.</p>
            <label className="block text-xs font-bold text-slate-600">Tipo de cuenta<select value={accountType} onChange={(e) => { setAccountType(e.target.value as typeof accountType); setEmployeeId(0); setEmployeeCode(""); setConfirmEmployeeCode(""); setInviteCode(""); setErrorMsg(null); }} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"><option value="user">Auxiliar</option><option value="auditor">Auditor</option><option value="admin">Administrador</option></select></label>
            {accountType === "user" ? (
              <>
                <label className="block text-xs font-bold text-slate-600">Sede y colaborador<select required value={employeeId || ""} onChange={(e) => setEmployeeId(Number(e.target.value))} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm"><option value="">Selecciona tu perfil</option>{employeesQuery.data?.map((employee) => <option key={employee.id} value={employee.id}>{employee.center} · {employee.name}</option>)}</select></label>
                <label className="block text-xs font-bold text-slate-600">Código de empleado<input required value={employeeCode} onChange={(e) => setEmployeeCode(e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3" /></label>
              </>
            ) : (
              <>
                <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Se registrará el código de empleado que ingreses para tu cuenta de {accountType === "admin" ? "Administrador" : "Auditor"}. Requiere la clave de invitación del rol.</p>
                <label className="block text-xs font-bold text-slate-600">Nombre completo (opcional)<input value={signupName} onChange={(e) => setSignupName(e.target.value)} placeholder="Se usará tu nombre de Google si lo dejas vacío" className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm" /></label>
                <label className="block text-xs font-bold text-slate-600">Ingresar código de empleado<input required value={employeeCode} onChange={(e) => setEmployeeCode(e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm" /></label>
                <label className="block text-xs font-bold text-slate-600">Confirmar código de empleado<input required value={confirmEmployeeCode} onChange={(e) => setConfirmEmployeeCode(e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm" /></label>
                <label className="block text-xs font-bold text-slate-600">Clave de invitación de {accountType === "admin" ? "Administrador" : "Auditor"}<input required type="password" value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm" /></label>
              </>
            )}
          </>}
          {errorMsg && <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{errorMsg}</div>}
          {googleCredential && <Button type="submit" disabled={signupWithGoogle.isPending} className="h-11 w-full rounded-xl bg-[#102A43]">{signupWithGoogle.isPending ? "Creando cuenta…" : "Crear cuenta e ingresar"}</Button>}
        </form>}

        {!signup && googleClientId && <div className="mt-4"><div id="google-login-button" className="flex justify-center"/><p className="mt-2 text-center text-[11px] text-slate-500">Inicia sesión con Google usando el correo verificado de tu cuenta.</p></div>}

        <button type="button" onClick={() => { setSignup(!signup); setErrorMsg(null); setGoogleCredential(""); setEmployeeId(0); setEmployeeCode(""); setConfirmEmployeeCode(""); setSignupName(""); setInviteCode(""); }} className="mt-4 w-full text-center text-xs font-bold text-[#2C7A9B] hover:underline">{signup ? "Ya tengo cuenta · Iniciar sesión" : "Crear cuenta de colaborador"}</button>

      </div>
    </div>
  );
}

export default function Home() {
  const { loading, user, setUser } = useAuth();
  const [location] = useLocation();
  const [online, setOnline] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const [queueItems, setQueueItems] = useState<OfflineAttendanceQueueItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<{ prompt: () => Promise<void> } | null>(null);

  const utils = trpc.useUtils();
  const syncBatchMutation = trpc.attendance.syncBatch.useMutation();

  const reloadQueue = useCallback(async () => {
    if (!user?.openId) {
      setQueueItems([]);
      return;
    }
    const items = await listOfflineQueue(user.openId);
    setQueueItems(items.filter((i) => i.status !== "synced"));
  }, [user?.openId]);

  const syncNow = useCallback(async () => {
    if (!navigator.onLine || syncing || !user?.openId) return;
    const all = await listOfflineQueue(user.openId);
    const pending = all.filter((i) => i.status === "pending");
    if (pending.length === 0) return;

    setSyncing(true);
    try {
      const results = await syncBatchMutation.mutateAsync(
        pending.map((p) => ({
          clientSyncId: p.clientSyncId,
          employeeId: p.employeeId,
          date: p.date,
          exitDate: p.exitDate ?? p.date,
          entryTime: p.entryTime,
          exitTime: p.exitTime,
          observations: p.observations,
        }))
      );
      for (const r of results) {
        await updateOfflineQueueStatus(r.clientSyncId, r.status, r.message);
      }
      await utils.attendance.list.invalidate();
      await utils.dashboard.summary.invalidate();
      await utils.dashboard.trends.invalidate();
    } finally {
      setSyncing(false);
      await reloadQueue();
    }
  }, [syncing, syncBatchMutation, utils, reloadQueue, user?.openId]);

  useEffect(() => {
    reloadQueue();
    const handleOnline = () => {
      setOnline(true);
      syncNow();
    };
    const handleOffline = () => setOnline(false);
    const handleInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as unknown as { prompt: () => Promise<void> });
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
    };
  }, [reloadQueue, syncNow]);

  const isStaff = user?.role === "admin" || user?.role === "auditor";

  const page = useMemo(() => {
    if (!user) return null;
    if (location === "/asistencia") {
      return {
        title: "Asistencia",
        eyebrow: "Operación · Captura diaria",
        content: (
          <AttendanceView
            user={user}
            online={online}
            queueItems={queueItems}
            onQueueChanged={reloadQueue}
            syncing={syncing}
          />
        ),
      };
    }
    if (user.role === "admin" && location === "/planes-reparto") {
      return { title: "Planes de reparto", eyebrow: "Operación · Plan diario", content: <AdminDeliveryPlansView /> };
    }
    if (user.role === "user" && location === "/mi-plan") {
      return { title: "Mi plan diario", eyebrow: "Reparto · Instrucciones", content: <MyDeliveryPlanView user={{ openId: user.openId, center: user.center, jobTitle: user.jobTitle }} online={online} /> };
    }
    if (isStaff && location === "/hino-flete") {
      return { title: "Hino-Flete", eyebrow: "Operación · Distribución", content: <HinoFleteView /> };
    }
    if (isStaff && location === "/efectividad") {
      return { title: "Efectividad de entrega", eyebrow: "Operación · KPIs", content: <EfectividadView /> };
    }
    if (isStaff && location === "/catalogos") {
      return { title: "Catálogos", eyebrow: "Administración · Datos maestros", content: <CatalogsView canManage={isStaff} /> };
    }
    if (isStaff && location === "/parametros") {
      return { title: "Parámetros", eyebrow: "Administración · Reglas", content: <ParametersView canManage={user.role === "admin"} /> };
    }
    if (isStaff && location === "/auditoria") {
      return { title: "Auditoría", eyebrow: "Administración · Trazabilidad", content: <AuditView /> };
    }
    if (isStaff && location === "/reportes") {
      return { title: "Reportes", eyebrow: "Administración · Exportación", content: <ReportsView isAdmin={user.role === "admin"} /> };
    }
    return {
      title: isStaff ? "Resumen operativo" : "Mi perfil operativo",
      eyebrow: "Centro de control",
      content: <DashboardView user={user} online={online} />,
    };
  }, [location, user, isStaff, online, queueItems, reloadQueue]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F8FA]">
        <div className="flex items-center gap-3 text-sm font-semibold text-[#102A43]">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#F2B134]" />
          Cargando centro de control…
        </div>
      </div>
    );
  }

  if (!user || !page) {
    return <LoginScreen onLoggedIn={(loggedInUser) => { void setUser(loggedInUser); }} />;
  }

  return (
    <div className="min-h-screen bg-[#F6F8FA] text-[#102A43]">
      <Header
        title={page.title}
        eyebrow={page.eyebrow}
        online={online}
        pendingCount={queueItems.filter((q) => q.status === "pending").length}
        onSyncNow={syncNow}
        syncing={syncing}
        canInstallPwa={Boolean(installPrompt)}
        onInstallPwa={() => {
          installPrompt?.prompt();
          setInstallPrompt(null);
        }}
      />
      <main className="mx-auto max-w-[1500px] p-4 pb-32 sm:p-6 sm:pb-32 lg:p-10 lg:pb-36">
        <Suspense fallback={<div className="rounded-2xl bg-white p-6 text-sm text-slate-500">Cargando módulo…</div>}>{page.content}</Suspense>
      </main>
      <footer className="mx-auto flex max-w-[1500px] items-center justify-between px-4 pb-28 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 sm:px-6 lg:px-10">
        <span>Logistics Control · PWA Offline</span>
        <span>DIANA | Nicaragua</span>
      </footer>
      <Taskbar role={user.role} jobTitle={user.jobTitle} />
      {isStaff && <AiAssistantPanel online={online} />}
    </div>
  );
}
