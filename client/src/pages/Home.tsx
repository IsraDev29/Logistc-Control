import { useAuth } from "@/_core/hooks/useAuth";
import { OperationalChart } from "@/components/OperationalChart";
import { WelcomeLanding } from "@/components/WelcomeLanding";
import { AiAssistantPanel } from "@/components/AiAssistantPanel";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
const EfectividadView = lazy(() => import("@/components/DeliveryAndHinoViews").then((m) => ({ default: m.EfectividadView })));
const HinoFleteView = lazy(() => import("@/components/DeliveryAndHinoViews").then((m) => ({ default: m.HinoFleteView })));
const AdminDeliveryPlansView = lazy(() => import("@/components/DeliveryPlanViews").then((m) => ({ default: m.AdminDeliveryPlansView })));
const MyDeliveryPlanView = lazy(() => import("@/components/DeliveryPlanViews").then((m) => ({ default: m.MyDeliveryPlanView })));
const ReportsView = lazy(() => import("@/components/ReportsView").then((m) => ({ default: m.ReportsView })));
import { MetabaseAsistenciaEmbed } from "@/components/MetabaseAsistenciaEmbed";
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
  ArrowRight,
  Boxes,
  Check,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  CloudOff,
  Download,
  Eye,
  EyeOff,
  Gauge,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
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

const CENTER_META: Record<string, { label: string; pill: string; badge: string; dot: string }> = {
  MANAGUA: {
    label: "Managua",
    pill: "border-[#3B0709] bg-[#FFFFFF] text-[#3B0709]",
    badge: "border-[#F0C9CB] bg-[#FFFFFF] text-[#3B0709]",
    dot: "bg-[#3B0709]",
  },
  ESTELI: {
    label: "Estelí",
    pill: "border-[#1F7A4D] bg-[#E7F3EC] text-[#1F7A4D]",
    badge: "border-[#1F7A4D]/30 bg-[#E7F3EC] text-[#1F7A4D]",
    dot: "bg-[#1F7A4D]",
  },
  ALMACEN: {
    label: "Almacén",
    pill: "border-[#7A2A2E] bg-[#FFF1F1] text-[#3B0709]",
    badge: "border-[#F0C9CB] bg-[#FFF1F1] text-[#3B0709]",
    dot: "bg-[#7A2A2E]",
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
        meta?.badge ?? "border-[#F0C9CB] bg-[#FFF1F1] text-[#7A2A2E]"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta?.dot ?? "bg-slate-400"}`} />
      {meta?.label ?? center ?? "—"}
    </span>
  );
}

function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    COMPLETO: "border-[#1F7A4D]/30 bg-[#E7F3EC] text-[#1F7A4D]",
    Completo: "border-[#1F7A4D]/30 bg-[#E7F3EC] text-[#1F7A4D]",
    AUSENTE: "border-[#B42318]/30 bg-[#F8E8E6] text-[#B42318]",
    EN_CURSO: "border-[#F0C9CB] bg-[#FFFFFF] text-[#7A2A2E]",
    REVISION: "border-[#FFCD0E] bg-[#FFF4C2] text-[#8A0208]",
    pending: "border-[#FFCD0E] bg-[#FFF4C2] text-[#8A0208]",
    synced: "border-[#1F7A4D]/30 bg-[#E7F3EC] text-[#1F7A4D]",
    conflict: "border-[#B42318]/30 bg-[#F8E8E6] text-[#B42318]",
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
        styles[status] || "border-[#F0C9CB] bg-[#FFF1F1] text-[#7A2A2E]"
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
}: {
  label: string;
  value: string;
  note: string;
  icon: typeof Activity;
  trend?: string;
  tone?: "navy" | "amber" | "sky" | "green";
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 rounded-xl border border-[#F0C9CB] bg-[#FFFFFF] px-4 py-3">
      <Icon className="mt-1 h-4 w-4 shrink-0 text-[#7A2A2E]" />
      <div className="min-w-0">
        <p className="text-[12px] font-bold text-[#7A2A2E]">{label}</p>
        <p className="mt-1 text-[28px] font-bold leading-none tracking-tight text-[#3B0709]">{value}</p>
        <p className="mt-1 text-[12px] text-[#7A2A2E]">{note}</p>
      </div>
    </div>
  );
}

function Header({
  title,
  online,
  pendingCount,
  onSyncNow,
  syncing,
  canInstallPwa,
  onInstallPwa,
}: {
  title: string;
  online: boolean;
  pendingCount: number;
  onSyncNow: () => void;
  syncing: boolean;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}) {
  const { user, logout } = useAuth();
  return (
    <header className="sigol-glass-header sticky top-0 z-30">
      <div className="mx-auto flex min-h-[72px] max-w-[1120px] items-center justify-between gap-3 px-4 sm:px-6">
        <div className="min-w-0">
          <p className="text-[13px] font-bold tracking-tight text-white">SIGOL · DIANA</p>
          <h1 className="truncate text-[22px] font-bold leading-tight tracking-tight text-white">{title}</h1>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          {canInstallPwa && (
            <button
              onClick={onInstallPwa}
              className="hidden min-h-11 items-center gap-1.5 rounded-full border border-[#F0C9CB] bg-[#FFFFFF] px-3 text-[12px] font-bold text-[#3B0709] sm:flex"
            >
              <Download className="h-3.5 w-3.5" />
              Instalar
            </button>
          )}
          <div
            className={`flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold ${
              online
                ? "border-[#1F7A4D]/30 bg-[#E7F3EC] text-[#1F7A4D]"
                : "border-[#FFCD0E] bg-[#FFF4C2] text-[#8A0208]"
            }`}
          >
            {online ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{online ? "En línea" : "Sin conexión"}</span>
          </div>
          {pendingCount > 0 && (
            <button
              onClick={onSyncNow}
              disabled={!online || syncing}
              className="flex min-h-11 items-center gap-1.5 rounded-full border border-[#FFCD0E] bg-[#FFF4C2] px-3 text-[12px] font-bold text-[#8A0208] disabled:opacity-60"
              title="Sincronizar cola local"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              <span>{pendingCount} pendiente{pendingCount > 1 ? "s" : ""}</span>
            </button>
          )}
          <div className="flex items-center gap-2">
            <Avatar className="h-9 w-9 border border-[#F0C9CB]">
              <AvatarFallback className="bg-[#3B0709] text-xs font-bold text-[#FFFFFF]">
                {initials(user?.name)}
              </AvatarFallback>
            </Avatar>
            <div className="hidden leading-tight lg:block">
              <p className="text-[14px] font-bold text-white">{user?.name}</p>
              <p className="text-[12px] text-white/80">{roleLabel(user?.role)}{user?.center ? ` · ${centerLabel(user.center)}` : ""}</p>
            </div>
            <button
              onClick={() => logout()}
              className="ml-1 min-h-11 min-w-11 rounded-lg p-2 text-white hover:bg-white/10"
              title="Cerrar sesión"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

type DockItem = { label: string; href: string; icon: typeof LayoutDashboard };

function Taskbar({ role, jobTitle }: { role?: string; jobTitle?: string | null }) {
  const [location] = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const [wide, setWide] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const isStaff = role === "admin" || role === "auditor";

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const apply = () => setWide(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    setMoreOpen(false);
  }, [location]);

  useEffect(() => {
    if (!moreOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (!navRef.current?.contains(event.target as Node)) setMoreOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMoreOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [moreOpen]);

  const secondary: DockItem[] = isStaff
    ? [
        ...(role === "admin" && !wide ? [{ label: "Plan Reparto", href: "/planes-reparto", icon: ClipboardList }] : []),
        { label: "Catálogos", href: "/catalogos", icon: Boxes },
        { label: "Parámetros", href: "/parametros", icon: Settings2 },
        { label: "Auditoría", href: "/auditoria", icon: ShieldCheck },
        { label: "Reportes", href: "/reportes", icon: Download },
      ]
    : [];

  const primary: DockItem[] = isStaff
    ? wide
      ? [
          { label: "Resumen", href: "/", icon: LayoutDashboard },
          { label: "Asistencia", href: "/asistencia", icon: ClipboardCheck },
          { label: "Hino-Flete", href: "/hino-flete", icon: Truck },
          { label: "Efectividad", href: "/efectividad", icon: PackageCheck },
          ...(role === "admin" ? [{ label: "Plan Reparto", href: "/planes-reparto", icon: ClipboardList }] : []),
        ]
      : [
          { label: "Resumen", href: "/", icon: LayoutDashboard },
          { label: "Asistencia", href: "/asistencia", icon: ClipboardCheck },
          { label: "Hino-Flete", href: "/hino-flete", icon: Truck },
          { label: "Efectividad", href: "/efectividad", icon: PackageCheck },
        ]
    : [
        { label: "Mi perfil", href: "/", icon: UserRound },
        ...(/reparto/i.test(jobTitle ?? "") ? [{ label: "Plan diario", href: "/mi-plan", icon: ClipboardList }] : []),
        { label: "Mi asistencia", href: "/asistencia", icon: ClipboardCheck },
      ];

  const itemClass = (active: boolean) =>
    `sigol-motion flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-center text-[11px] font-semibold leading-tight transition-colors duration-150 lg:text-[12px] ${
      active ? "bg-[#FFCD0E] text-[#3B0709]" : "text-[#FFFFFF] hover:bg-white/10"
    }`;

  return (
    <nav
      ref={navRef}
      aria-label="Módulos"
      className="sigol-glass-dock fixed inset-x-0 bottom-0 z-40 lg:inset-x-auto lg:bottom-3 lg:left-1/2 lg:w-[min(1120px,calc(100%-1.5rem))] lg:-translate-x-1/2 lg:rounded-2xl"
    >
      {moreOpen && secondary.length > 0 && (
        <div role="menu" className="sigol-glass-sheet absolute bottom-[calc(100%+8px)] right-2 w-[min(280px,calc(100%-1rem))] rounded-2xl p-2 lg:right-3">
          {secondary.map((item) => {
            const Icon = item.icon;
            const active = location === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                role="menuitem"
                className={`flex min-h-11 items-center gap-2 rounded-xl px-3 text-[14px] font-semibold ${
                  active ? "bg-[#FFCD0E] text-[#3B0709]" : "text-[#3B0709] hover:bg-[#FFF1F1]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </div>
      )}
      <div className="flex w-full items-stretch gap-0.5 px-1 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))]">
        {primary.map((item) => {
          const Icon = item.icon;
          const active = location === item.href;
          return (
            <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={itemClass(active)}>
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
        {secondary.length > 0 && (
          <button
            type="button"
            aria-expanded={moreOpen}
            aria-haspopup="menu"
            onClick={() => setMoreOpen((open) => !open)}
            className={itemClass(moreOpen || secondary.some((item) => item.href === location))}
          >
            <MoreHorizontal className="h-4 w-4 shrink-0" />
            <span>Más</span>
          </button>
        )}
      </div>
    </nav>
  );
}

function DashboardView({
  user,
  online,
  pendingCount = 0,
}: {
  user: { openId: string; name?: string | null; role?: string; center?: string; jobTitle?: string | null };
  online: boolean;
  pendingCount?: number;
}) {
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Managua" }).format(new Date());
  const staff = user.role !== "user";
  const summaryQuery = trpc.dashboard.summary.useQuery(undefined, { enabled: online, refetchInterval: user.role === "user" ? false : 60_000 });
  const trendsQuery = trpc.dashboard.trends.useQuery(undefined, { enabled: online && staff, staleTime: 60_000, refetchInterval: 60_000 });
  const monthlyHistoryQuery = trpc.attendance.monthlyHistory.useQuery(undefined, { enabled: online && user.role === "user" });
  const todayAttendance = trpc.attendance.list.useQuery({ fromDate: todayKey, toDate: todayKey, take: 200 }, { enabled: online && staff });
  const todayRoutes = trpc.delivery.list.useQuery({ fromDate: todayKey, toDate: todayKey, take: 30 }, { enabled: online && staff });
  const todayTrips = trpc.hino.list.useQuery({ fromDate: todayKey, toDate: todayKey, take: 30 }, { enabled: online && staff });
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
    const formattedShift = new Intl.DateTimeFormat("es-NI", { timeZone: "America/Managua", weekday: "long", day: "numeric", month: "long" }).format(new Date());
    const shiftLabel = formattedShift.charAt(0).toUpperCase() + formattedShift.slice(1);
    return (
      <div className="space-y-5">
        <section className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 sm:p-5">
          <h2 className="text-[22px] font-bold tracking-tight text-[#3B0709]">{user.name}</h2>
          <p className="mt-1 text-[14px] text-[#7A2A2E]">{shiftLabel} · {centerLabel(user.center)} · tus registros, horas extra y viáticos de {currentMonthKey}.</p>
        </section>
        <section className="grid gap-3 sm:grid-cols-3">
          <MetricCard label="Registros" value={String(currentMonth?.records ?? 0)} note={`Mes ${currentMonthKey}`} icon={ClipboardCheck} />
          <MetricCard label="H. Extra" value={formatMinutesToDuration(currentMonth?.overtimeMinutes ?? 0)} note={fmtMoney((currentMonth?.overtimeMinutes ?? 0) / 60 * 47.08)} icon={Clock3} />
          <MetricCard label="Viáticos" value={fmtMoney(currentMonth?.allowanceTotal ?? 0)} note={`${currentMonth?.breakfastCount ?? 0} desayunos · ${currentMonth?.dinnerCount ?? 0} cenas`} icon={CircleDollarSign} />
        </section>
        <MonthlyAttendanceArchive user={user} online={online} />
        {/reparto/i.test(user.jobTitle ?? "") && <Link href="/mi-plan" className="flex min-h-11 items-center justify-between gap-4 rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4"><div className="flex items-center gap-3"><ClipboardList className="h-5 w-5 text-[#3B0709]"/><div><h3 className="text-[16px] font-bold text-[#3B0709]">Plan diario</h3><p className="mt-1 text-[13px] text-[#7A2A2E]">Rutas publicadas para {user.center === "ESTELI" ? "Estelí" : user.center === "MANAGUA" ? "Managua" : "tu sede"}.</p></div></div><ChevronRight className="h-5 w-5 shrink-0 text-[#7A2A2E]"/></Link>}
      </div>
    );
  }

  const formattedShift = new Intl.DateTimeFormat("es-NI", { timeZone: "America/Managua", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
  const shiftLabel = formattedShift.charAt(0).toUpperCase() + formattedShift.slice(1);
  const openAttendance = (todayAttendance.data ?? []).filter((row) => row.status === "EN_CURSO" || row.status === "REVISION" || !row.exitTime);
  const missingExits = openAttendance.filter((row) => row.status === "EN_CURSO" || !row.exitTime).length;
  const reviews = (todayAttendance.data ?? []).filter((row) => row.status === "REVISION").length;
  const provisions = (todayTrips.data ?? []).filter((trip) => trip.status === "PROVISION").length;
  const routes = todayRoutes.data ?? [];

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-3 rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-[16px] font-bold text-[#3B0709]">{shiftLabel}</h2>
          <p className="mt-1 text-[13px] text-[#7A2A2E]">
            Managua
            {pendingCount > 0 ? ` · ${pendingCount} pendiente${pendingCount > 1 ? "s" : ""} de sync` : " · sync al día"}
            {missingExits > 0 ? ` · ${missingExits} salida${missingExits > 1 ? "s" : ""} faltante${missingExits > 1 ? "s" : ""}` : ""}
            {reviews > 0 ? ` · ${reviews} en revisión` : ""}
            {provisions > 0 ? ` · ${provisions} viaje${provisions > 1 ? "s" : ""} en provisión` : ""}
          </p>
        </div>
        <Link href="/asistencia" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#FFCD0E] px-4 text-[13px] font-bold text-[#3B0709]">
          Capturar asistencia <ChevronRight className="h-4 w-4" />
        </Link>
      </section>

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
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

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[16px] font-bold text-[#3B0709]">Asistencia incompleta</h3>
            <Link href="/asistencia" className="text-[12px] font-bold text-[#3B0709] underline">Abrir tabla</Link>
          </div>
          {todayAttendance.isLoading ? <p className="mt-3 text-[14px] text-[#7A2A2E]">Cargando asistencia de hoy…</p> : openAttendance.length === 0 ? <p className="mt-3 text-[14px] text-[#7A2A2E]">Hoy no hay salidas faltantes ni registros en revisión.</p> : (
            <ul className="mt-3 divide-y divide-[#F0C9CB]">
              {openAttendance.slice(0, 8).map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                  <span className="min-w-0"><span className="font-bold text-[#3B0709]">{row.employeeName}</span> <span className="text-[#7A2A2E]">{row.employeeCode}</span></span>
                  <StatusPill status={row.status} />
                </li>
              ))}
            </ul>
          )}
        </article>
        <article className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[16px] font-bold text-[#3B0709]">Rutas del día</h3>
            <Link href="/efectividad" className="text-[12px] font-bold text-[#3B0709] underline">Abrir efectividad</Link>
          </div>
          {todayRoutes.isLoading ? <p className="mt-3 text-[14px] text-[#7A2A2E]">Cargando rutas de hoy…</p> : routes.length === 0 ? <p className="mt-3 text-[14px] text-[#7A2A2E]">No hay rutas registradas para hoy.</p> : (
            <ul className="mt-3 divide-y divide-[#F0C9CB]">
              {routes.slice(0, 8).map((route) => (
                <li key={route.id} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                  <span className="min-w-0 font-bold text-[#3B0709]">{route.destination}</span>
                  <span className="shrink-0 text-[#7A2A2E]">{route.cd} · {route.channel}</span>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>

      <section className="space-y-4">
        <div>
          <h3 className="text-[16px] font-bold text-white">Últimos 12 meses</h3>
          <p className="text-[13px] text-white">Los indicadores de arriba reúnen el historial. Los gráficos llegan hasta hoy en Managua.</p>
        </div>
        {trendsQuery.isLoading && online ? <p className="text-sm text-white">Cargando tendencias…</p> :
          trendsQuery.error ? <p className="text-sm text-rose-700">No se pudieron cargar las tendencias. Intenta actualizar la página.</p> :
          !trendsQuery.data ? <p className="text-sm text-white">Conéctate para consultar las tendencias actualizadas.</p> :
          <div className="grid gap-5 lg:grid-cols-2">
            <OperationalChart title="Rutas registradas y entregas completas" subtitle="Entrega · cantidad"
              rows={trendsQuery.data.months.map((m) => ({ ...m, label: m.month.slice(5) + "/" + m.month.slice(2, 4) }))}
              series={[{ key: "routes", label: "Rutas", color: "#3B0709" }, { key: "complete", label: "Entregas completas", color: "#1F7A4D" }]} />
            <OperationalChart title="Preventa y devoluciones" subtitle="Entrega · C$"
              rows={trendsQuery.data.months.map((m) => ({ ...m, label: m.month.slice(5) + "/" + m.month.slice(2, 4) }))}
              series={[{ key: "presale", label: "Preventa", color: "#7A2A2E" }, { key: "returns", label: "Devoluciones", color: "#B42318" }]} />
            <OperationalChart title="Asistencias registradas" subtitle="Personal · registros"
              rows={trendsQuery.data.months.map((m) => ({ ...m, label: m.month.slice(5) + "/" + m.month.slice(2, 4) }))}
              series={[{ key: "attendance", label: "Asistencias", color: "#3B0709" }]} />
            <OperationalChart title="Ahorro Hino-Flete" subtitle="Transporte · C$"
              rows={trendsQuery.data.months.map((m) => ({ ...m, label: m.month.slice(5) + "/" + m.month.slice(2, 4) }))}
              series={[{ key: "savings", label: "Ahorro", color: "#1F7A4D" }]} />
            <OperationalChart title="Horas extra" subtitle="Personal · horas"
              rows={trendsQuery.data.months.map((m) => ({ label: m.month.slice(5) + "/" + m.month.slice(2, 4), hours: m.overtime / 60 }))}
              series={[{ key: "hours", label: "Horas extra", color: "#3B0709" }]} />
            <OperationalChart title="Rutas por canal" subtitle="Entrega · cantidad"
              rows={trendsQuery.data.channels.map((c) => ({ label: c.name, count: c.count }))}
              series={[{ key: "count", label: "Rutas", color: "#7A2A2E" }]} />
          </div>}
      </section>
      <section className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4">
        <h3 className="text-[16px] font-bold text-[#3B0709]">Costos del día</h3>
        <div className="mt-3 grid gap-2 text-[13px] text-[#7A2A2E] sm:grid-cols-2">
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
  return <section className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-5 shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="font-bold text-[#3B0709]">Historial mensual de asistencia</h3><p className="mt-1 text-xs text-[#7A2A2E]">Cada mes queda disponible aquí como resumen; el detalle diario se consulta por mes.</p></div>
      <Link href="/asistencia" className="inline-flex min-h-11 items-center rounded-xl bg-[#FFCD0E] px-4 text-[13px] font-bold text-[#3B0709]">Ver asistencia del mes</Link>
    </div>
    {history.length ? <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{history.map((item) => <article key={item.month} className="rounded-xl border border-[#F0C9CB] bg-[#FFF1F1] p-4"><p className="font-bold capitalize text-[#3B0709]">{new Date(`${item.month}-01T12:00:00`).toLocaleDateString("es-NI", { month: "long", year: "numeric", timeZone: "America/Managua" })}</p><div className="mt-2 grid grid-cols-2 gap-2 text-xs text-[#7A2A2E]"><p>Asistencias <b className="text-[#3B0709]">{item.records}</b></p><p>Horas extra <b className="text-[#3B0709]">{formatMinutesToDuration(item.overtimeMinutes)}</b></p><p>Desayunos <b className="text-[#3B0709]">{item.breakfastCount}</b></p><p>Cenas <b className="text-[#3B0709]">{item.dinnerCount}</b></p><p className="col-span-2">Viáticos <b className="text-[#3B0709]">{fmtMoney(item.allowanceTotal)}</b></p></div><Link href={`/asistencia?mes=${item.month}`} className="mt-3 inline-block text-xs font-bold text-[#7A2A2E] hover:underline">Ver detalle diario</Link></article>)}</div> : <p className="mt-4 rounded-xl bg-[#FFF1F1] p-4 text-sm text-[#7A2A2E]">No hay meses de asistencia guardados todavía.</p>}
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
      {isStaff && <MetabaseAsistenciaEmbed rows={(filteredRows ?? []) as Array<Record<string, unknown>>} />}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 sm:flex-row sm:items-center sm:p-5">
        <div>
          <h2 className="text-[22px] font-bold text-[#3B0709]">
            {isStaff ? "Asistencia del personal" : "Mi registro de asistencia"}
          </h2>
          <p className="mt-1 text-[13px] text-[#7A2A2E]">
            Desayuno hasta las 06:00 · Cena desde las 18:00.
          </p>
        </div>
        {isStaff && (
          <Button onClick={() => { setEmployeeSearch(""); setCaptureCenter("TODAS"); setEditingCaptureId(null); setCaptureError(""); setCapture((current) => ({ ...current, employeeId: 0 })); setCaptureOpen(true); }} className="min-h-11 rounded-xl bg-[#FFCD0E] px-5 text-[13px] font-bold text-[#3B0709] hover:bg-[#F0BE00]">
            <ClipboardCheck className="mr-2 h-4 w-4" /> Nueva captura {!online && "(Offline)"}
          </Button>
        )}
      </div>

      {queueItems.length > 0 && isStaff && (
        <div className="rounded-2xl border border-[#FFCD0E] bg-[#FFF4C2] p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-[#8A0208]">
            <CloudOff className="h-4 w-4" /> Cola de sincronización local ({queueItems.length})
          </div>
          <div className="mt-3 space-y-2">
            {queueItems.map((q) => (
              <div key={q.clientSyncId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FFFFFF] px-3 py-2 text-xs">
                <div>
                  <span className="font-bold text-[#3B0709]">{q.employeeName}</span> · {q.date} ({q.entryTime || "—"} – {q.exitTime || "—"})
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

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 shadow-sm print:hidden">
        {isStaff ? <>
          <label className="text-xs font-bold text-[#7A2A2E]">Desde<input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="mt-1 block h-9 rounded-lg border border-[#F0C9CB] px-2 text-[#3B0709]" /></label>
          <label className="text-xs font-bold text-[#7A2A2E]">Hasta<input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="mt-1 block h-9 rounded-lg border border-[#F0C9CB] px-2 text-[#3B0709]" /></label>
        </> : <label className="text-xs font-bold text-[#7A2A2E]">Mes de asistencia<input type="month" value={selectedMonth} onChange={(e) => { const month = e.target.value; setSelectedMonth(month); if (month) { setFromDate(`${month}-01`); setToDate(getMonthEnd(month)); } }} className="mt-1 block h-9 rounded-lg border border-[#F0C9CB] px-3 text-[#3B0709]" /></label>}
        {isStaff && <label className="text-xs font-bold text-[#7A2A2E]">Nombre / código<input value={search} onChange={(e) => setSearch(e.target.value)} className="mt-1 block h-9 rounded-lg border border-[#F0C9CB] px-3 text-[#3B0709]" /></label>}
        {isStaff && <Button variant="outline" onClick={() => setPrintMode(true)} disabled={printMode} className="h-11 border-[#F0C9CB] bg-[#FFFFFF] text-[12px] font-bold text-[#3B0709]">Exportar PDF del rango</Button>}
        {isStaff && (search || fromDate || toDate || centerFilter !== "TODOS") && <Button type="button" variant="ghost" onClick={() => { setSearch(""); setFromDate(""); setToDate(""); setCenterFilter("TODOS"); }} className="h-11 text-[12px] font-bold text-[#3B0709]">Limpiar filtros</Button>}
      </div>

      <div className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 shadow-sm sm:p-5">
        {isStaff && (
          <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
            <span className="mr-1 text-xs font-bold text-[#7A2A2E]">Sede:</span>
            {(
              [
                ["TODOS", "Todas", "border-[#F0C9CB] bg-[#FFF1F1] text-[#3B0709]", "bg-slate-400"],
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
                  centerFilter === value ? "ring-2 ring-[#3B0709] ring-offset-1" : "opacity-70 hover:opacity-100"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                {label}
              </button>
            ))}
          </div>
        )}

        <TablePagination page={page} onPageChange={setPage} hasNext={filteredRows.length >= 200} loading={listQuery.isFetching} />
        <div className="max-h-[calc(100dvh-16rem)] overflow-auto print:max-h-none print:overflow-visible">
          <p className="mb-3 hidden text-sm font-bold print:block">Reporte de asistencia · {fromDate || "Inicio"} a {toDate || "Hoy"} · Centro: {centerFilter}</p>
          <table className="ops-table w-full min-w-[880px] text-left">
            <thead>
              <tr className="border-b border-[#F0C9CB]">
                <th className="px-3 py-3">Colaborador</th>
                <th className="px-3 py-3">Centro / Turno</th>
                <th className="px-3 py-3">Fecha</th>
                <th className="num px-3 py-3">Entrada</th>
                <th className="num px-3 py-3">Salida</th>
                <th className="num px-3 py-3">H. Lab</th>
                <th className="num px-3 py-3">H. Extra</th>
                <th className="px-3 py-3">Viáticos</th>
                <th className="px-3 py-3">Estado</th>
                {isStaff && <th className="px-3 py-3">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0C9CB]">
              {filteredRows.map((row) => (
              <tr key={row.id}>
                  <td className="px-3 py-3">
                    <p className="font-bold text-[#3B0709]">{row.employeeName}</p>
                    <p className="text-[11px] text-[#7A2A2E]">Cód: {row.employeeCode}</p>
                  </td>
                  <td className="px-3 py-3">
                    <CenterBadge center={row.center} />
                    <p className="mt-1 text-[10px] font-medium text-[#7A2A2E]">{row.shift}</p>
                  </td>
                  <td className="px-3 py-3"><p>E: {row.date}</p><p>S: {row.exitDate || row.date}</p></td>
                  <td className="num px-3 py-3 font-semibold">{row.entryTime || "—"}</td>
                  <td className="num px-3 py-3 font-semibold">{row.exitTime || "—"}</td>
                  <td className="num px-3 py-3 font-bold text-[#3B0709]">{formatMinutesToDuration(row.workedMinutes)}</td>
                  <td className="num px-3 py-3 font-bold text-[#3B0709]">{formatMinutesToDuration(row.overtimeMinutes)}</td>
                  <td className="px-3 py-3">
                    <div className="flex gap-1.5 text-[10px] font-bold">
                      <span className={`rounded px-1.5 py-0.5 ${row.breakfastAllowance ? "bg-[#FFF4C2] text-[#8A0208]" : "bg-[#FFF1F1] text-[#7A2A2E]"}`}>
                        D {row.breakfastAllowance ? "Sí" : "No"}
                      </span>
                      <span className={`rounded px-1.5 py-0.5 ${row.dinnerAllowance ? "bg-[#FFF4C2] text-[#8A0208]" : "bg-[#FFF1F1] text-[#7A2A2E]"}`}>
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
          {filteredRows.length === 0 && (
            <p className="p-4 text-[14px] text-[#7A2A2E]">
              {search || fromDate || toDate || centerFilter !== "TODOS"
                ? `No hay registros para sede ${centerFilter === "TODOS" ? "todas" : centerLabel(centerFilter)}, desde ${fromDate || "el inicio"} hasta ${toDate || "hoy"}${search ? ` y búsqueda “${search}”` : ""}.`
                : "No hay registros de asistencia en este rango."}
            </p>
          )}
        </div>
      </div>

      {captureOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#3B0709]/45 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="attendance-capture-title" className="sigol-glass-sheet my-auto max-h-[calc(100dvh-2rem)] w-full min-w-0 max-w-xl overflow-y-auto overscroll-contain rounded-2xl p-4 sm:rounded-3xl sm:p-6">
            <div className="flex items-start justify-between">
              <div>
                <h3 id="attendance-capture-title" className="text-[22px] font-bold text-[#3B0709]">{editingCaptureId ? "Corregir asistencia" : "Registrar asistencia"}</h3>
                <p className="mt-1 text-[13px] text-[#7A2A2E]">
                  {editingCaptureId ? "Corrección de un registro guardado." : online ? "Se guarda en la base." : "Se guarda en la cola de este dispositivo."}
                </p>
              </div>
              <button type="button" aria-label="Cerrar formulario" onClick={() => setCaptureOpen(false)} className="rounded-xl p-2 text-[#7A2A2E] hover:bg-[#FFF1F1]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 text-xs">
              <div className="sm:col-span-2">
                <p className="mb-2 font-bold text-[#7A2A2E]">Sede</p>
                <div className="flex flex-wrap gap-2">
                  {([
                    ["TODAS", "Todas", "bg-[#FFF1F1] text-[#3B0709] border-[#F0C9CB]", "bg-slate-400"],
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
                        captureCenter === value ? "ring-2 ring-offset-1 ring-[#3B0709]" : "opacity-75 hover:opacity-100"
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <label className="font-bold text-[#7A2A2E] sm:col-span-2">
                <span className="flex items-center justify-between gap-2">
                  <span>Buscar colaborador por nombre o código</span>
                  <span className="text-[11px] font-semibold text-[#7A2A2E]">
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
                    className="h-10 w-full rounded-xl border border-[#F0C9CB] bg-[#FFF1F1] pl-3 pr-9 text-sm text-[#3B0709]"
                  />
                  {employeeSearch && (
                    <button
                      type="button"
                      onClick={() => setEmployeeSearch("")}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#7A2A2E] hover:bg-[#F0C9CB] hover:text-[#3B0709]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </label>
              <label className="font-bold text-[#7A2A2E] sm:col-span-2">
                Colaborador
                <select
                  value={matchingEmployees.some((e) => e.id === capture.employeeId) ? capture.employeeId : ""}
                  onChange={(e) => setCapture({ ...capture, employeeId: Number(e.target.value) })}
                  className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] bg-[#FFF1F1] px-3 text-[#3B0709]"
                >
                  <option value="" disabled>Selecciona un colaborador</option>
                  {matchingEmployees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.code} · {e.name} · {centerLabel(e.center)}
                    </option>
                  ))}
                </select>
                {selectedCaptureEmployee && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F0C9CB] bg-[#FFF1F1] px-3 py-2 text-[11px] font-medium text-[#7A2A2E]">
                    <span>
                      <strong className="text-[#3B0709]">{selectedCaptureEmployee.name}</strong> · {selectedCaptureEmployee.jobTitle} ({selectedCaptureEmployee.shift})
                    </span>
                    <CenterBadge center={selectedCaptureEmployee.center} />
                  </div>
                )}
                {matchingEmployees.length === 0 && <span className="mt-1 block text-[#8A0208]">No hay colaboradores activos que coincidan.</span>}
              </label>
              <label className="font-bold text-[#7A2A2E]">
                Fecha de entrada
                <input type="date" value={capture.date} onChange={(e) => setCapture({ ...capture, date: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] bg-[#FFF1F1] px-3 text-[#3B0709]" />
              </label>
              <label className="font-bold text-[#7A2A2E]">Fecha de salida<input type="date" value={capture.exitDate} min={capture.date} max={new Date(new Date(`${capture.date}T12:00:00`).getTime() + 86400000).toISOString().slice(0, 10)} onChange={(e) => setCapture({ ...capture, exitDate: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] bg-[#FFF1F1] px-3 text-[#3B0709]" /></label>
              <div className="grid min-w-0 grid-cols-2 gap-2 sm:col-span-2">
                <label className="font-bold text-[#7A2A2E]">
                  Entrada
                  <input type="time" value={capture.entryTime} onChange={(e) => setCapture({ ...capture, entryTime: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] bg-[#FFF1F1] px-2 text-[#3B0709]" />
                </label>
                <label className="font-bold text-[#7A2A2E]">
                  Salida
                  <input type="time" value={capture.exitTime} onChange={(e) => setCapture({ ...capture, exitTime: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] bg-[#FFF1F1] px-2 text-[#3B0709]" />
                </label>
              </div>
              <label className="font-bold text-[#7A2A2E] sm:col-span-2">
                Observaciones / Motivo
                <input value={capture.observations} onChange={(e) => setCapture({ ...capture, observations: e.target.value })} placeholder="Ej. ruta completada" className="mt-1 h-10 w-full rounded-xl border border-[#F0C9CB] bg-[#FFF1F1] px-3 text-[#3B0709]" />
              </label>
            </div>
            <div className="mt-4 rounded-xl bg-[#FFFFFF] p-3 text-xs text-[#7A2A2E]">
              Vista previa fórmula: Lab <b>{formatMinutesToDuration(previewCalc.workedMinutes)}</b> · HE{" "}
              <b>{formatMinutesToDuration(previewCalc.overtimeMinutes)}</b> · Desayuno{" "}
              <b>{previewCalc.breakfastAllowance ? "Sí (<=06:00)" : "No"}</b> · Cena{" "}
              <b>{previewCalc.dinnerAllowance ? "Sí (>=18:00)" : "No"}</b>
            </div>
            {captureError && <p className="mt-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{captureError}</p>}
            <div className="sticky bottom-0 mt-5 flex flex-wrap justify-end gap-2 border-t border-[#F0C9CB] bg-[#FFFFFF] py-3">
              <Button variant="ghost" onClick={() => { setCaptureOpen(false); setEditingCaptureId(null); }}>Cancelar</Button>
              <Button onClick={saveCapture} disabled={captureMutation.isPending || updateCaptureMutation.isPending} className="bg-[#FFCD0E] text-[#3B0709] hover:bg-[#F0BE00]">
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
      {module !== "overview" && <div className="flex items-center justify-between gap-3"><Button variant="ghost" onClick={() => { setModule("overview"); reset(); }}>← Todos los catálogos</Button></div>}
      {module === "overview" && <><h2 className="text-2xl font-bold text-[#3B0709]">Catálogos maestros</h2><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{modules.map((item) => <button key={item.id} onClick={() => { setModule(item.id); reset(); }} className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-5 text-left shadow-sm transition hover:border-[#7A2A2E] hover:shadow-md"><div className="flex items-center justify-between"><item.icon className="h-5 w-5 text-[#7A2A2E]"/><span className="text-2xl font-bold text-[#3B0709]">{item.count}</span></div><h3 className="mt-4 font-bold text-[#3B0709]">{item.title}</h3><p className="mt-1 text-xs text-[#7A2A2E]">{item.desc}</p><p className="mt-4 text-xs font-bold text-[#7A2A2E]">Abrir módulo →</p></button>)}</div></>}
      {module === "personal" && <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4"><label className="text-xs font-bold text-[#7A2A2E]">Nombre o código<input value={personnelSearch} onChange={(e) => setPersonnelSearch(e.target.value)} placeholder="Buscar colaborador" className="mt-1 block h-10 rounded-lg border px-3 text-sm" /></label><label className="text-xs font-bold text-[#7A2A2E]">Área<select value={personnelArea} onChange={(e) => setPersonnelArea(e.target.value)} className="mt-1 block h-10 rounded-lg border px-3 text-sm"><option value="TODAS">Todas</option><option value="ALMACÉN">Almacén</option><option value="REPARTO">Reparto</option><option value="OTRAS">Otras</option></select></label><label className="text-xs font-bold text-[#7A2A2E]">Estado<select value={personnelStatus} onChange={(e) => setPersonnelStatus(e.target.value)} className="mt-1 block h-10 rounded-lg border px-3 text-sm"><option value="ACTIVOS">Activos</option><option value="INACTIVOS">Inactivos</option><option value="TODOS">Todos</option></select></label><span className="pb-2 text-xs text-[#7A2A2E]">{filteredEmployees.length} colaboradores</span></div>}
      {module === "personal" && <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-bold text-[#3B0709]">Catálogo de Personal</h2>
          {canManage && !employeeFormOpen && !editing && <Button type="button" className="bg-[#FFCD0E] text-[#3B0709]" onClick={() => { reset(); setEmployeeFormOpen(true); }}><UserRound className="mr-2 h-4 w-4" /> Añadir colaborador</Button>}
        </div>
        {(deleteMutation.error || reactivateMutation.error) && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{deleteMutation.error?.message ?? reactivateMutation.error?.message}</p>}
        {canManage && (employeeFormOpen || editing !== null) && <form onSubmit={saveEmployee} className="space-y-4 rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 shadow-sm">
          <h3 className="font-bold text-[#3B0709]">{editing ? "Editar colaborador" : "Nuevo colaborador"}</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-xs font-bold text-[#7A2A2E]">Código de empleado<input required placeholder="Código" value={employeeForm.code} onChange={(e) => setEmployeeForm({ ...employeeForm, code: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3 text-sm" /></label>
            <label className="text-xs font-bold text-[#7A2A2E]">Nombre completo<input required placeholder="Nombre completo" value={employeeForm.name} onChange={(e) => setEmployeeForm({ ...employeeForm, name: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3 text-sm" /></label>
            <label className="text-xs font-bold text-[#7A2A2E]">Sede<select value={employeeForm.center} onChange={(e) => setEmployeeForm({ ...employeeForm, center: e.target.value as typeof employeeForm.center })} className="mt-1 h-10 w-full rounded-lg border px-3 text-sm"><option value="MANAGUA">Managua</option><option value="ALMACEN">Almacén</option><option value="ESTELI">Estelí</option></select></label>
            <label className="text-xs font-bold text-[#7A2A2E]">Puesto<input required placeholder="Puesto" value={employeeForm.jobTitle} onChange={(e) => setEmployeeForm({ ...employeeForm, jobTitle: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3 text-sm" /></label>
            <label className="text-xs font-bold text-[#7A2A2E]">Turno<select value={employeeForm.shift} onChange={(e) => setEmployeeForm({ ...employeeForm, shift: e.target.value as typeof employeeForm.shift })} className="mt-1 h-10 w-full rounded-lg border px-3 text-sm"><option value="DIURNO">Diurno</option><option value="NOCTURNO">Nocturno</option></select></label>
          </div>
          <div className="flex gap-2"><Button type="submit" disabled={createMutation.isPending || updateMutation.isPending} className="bg-[#FFCD0E] text-[#3B0709]">{editing ? "Guardar cambios" : "Crear colaborador"}</Button><Button type="button" variant="ghost" onClick={reset}>Cancelar</Button></div>
          {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
        </form>}
        <div className="overflow-x-auto rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 shadow-sm"><table className="ops-table w-full min-w-[700px] text-left"><thead><tr className="border-b border-[#F0C9CB]"><th className="p-3">Código</th><th className="p-3">Colaborador</th><th className="p-3">Sede</th><th className="p-3">Puesto / turno</th><th className="p-3">Estado</th>{canManage && <th className="p-3">Acciones</th>}</tr></thead><tbody className="divide-y">{filteredEmployees.map((e) => <tr key={e.id}><td className="p-3 font-mono">{e.code}</td><td className="p-3 font-semibold"><button type="button" onClick={() => setSelectedEmployeeId(e.id)} className="text-left text-sky-700 underline decoration-sky-300 underline-offset-4 hover:text-sky-900" aria-label={`Ver información de ${e.name}`}>{e.name}</button></td><td className="p-3"><CenterBadge center={e.center} /></td><td className="p-3">{e.jobTitle} · {e.shift}</td><td className="p-3"><span className={`rounded-full px-2 py-1 text-xs font-bold ${e.isActive ? "bg-emerald-50 text-emerald-700" : "bg-[#FFF1F1] text-[#7A2A2E]"}`}>{e.isActive ? "Activo" : "Inactivo"}</span></td>{canManage && <td className="p-3">{e.isActive ? <><button className="mr-3 font-bold text-sky-700" onClick={() => { setError(""); setEmployeeFormOpen(false); setEditing(e.id); setEmployeeForm({ code: e.code, name: e.name, center: e.center, jobTitle: e.jobTitle, shift: e.shift }); }}>Editar</button><button className="font-bold text-rose-700" disabled={deleteMutation.isPending} onClick={() => { if (confirm(`¿Desactivar a ${e.name}? Se conservará su historial.`)) deleteMutation.mutate({ id: e.id }); }}>Desactivar</button></> : <button className="font-bold text-sky-700" disabled={reactivateMutation.isPending} onClick={() => reactivateMutation.mutate({ id: e.id })}>Reactivar</button>}</td>}</tr>)}</tbody></table></div></>}
      <Dialog open={Boolean(selectedEmployee)} onOpenChange={(open) => { if (!open) setSelectedEmployeeId(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Información del colaborador</DialogTitle>
            <DialogDescription>Datos del perfil en el catálogo de Personal.</DialogDescription>
          </DialogHeader>
          {selectedEmployee && <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl bg-[#FFF1F1] p-4">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#3B0709] font-bold text-[#FFFFFF]">{initials(selectedEmployee.name)}</span>
              <div><p className="font-bold text-[#3B0709]">{selectedEmployee.name}</p><p className="text-xs text-[#7A2A2E]">{selectedEmployee.isActive ? "Activo" : "Inactivo"}</p></div>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {[
                ["Código", selectedEmployee.code],
                ["Sede", centerLabel(selectedEmployee.center)],
                ["Puesto", selectedEmployee.jobTitle],
                ["Turno", selectedEmployee.shift],
              ].map(([label, value]) => <div key={label} className="rounded-lg border border-[#F0C9CB] p-3"><dt className="text-xs font-bold text-[#7A2A2E]">{label}</dt><dd className="mt-1 break-words font-semibold text-[#3B0709]">{value}</dd></div>)}
            </dl>
          </div>}
        </DialogContent>
      </Dialog>
      {module !== "overview" && module !== "personal" && <><div><h2 className="text-2xl font-bold text-[#3B0709]">{moduleMeta[module].title}</h2><p className="mt-1 text-xs text-[#7A2A2E]">{moduleMeta[module].hint}</p></div>{canManage && <form onSubmit={saveEntry} className="grid gap-3 rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4"><label className="text-xs font-bold text-[#7A2A2E]">Código<input required value={entryForm.code} onChange={(e) => setEntryForm({ ...entryForm, code: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3"/></label><label className="text-xs font-bold text-[#7A2A2E]">Nombre / concepto<input required value={entryForm.name} onChange={(e) => setEntryForm({ ...entryForm, name: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3"/></label>{(module === "destination" || module === "management_account") && <label className="text-xs font-bold text-[#7A2A2E]">Ciudad<input value={entryForm.city} onChange={(e) => setEntryForm({ ...entryForm, city: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3"/></label>}{module === "management_account" && <label className="text-xs font-bold text-[#7A2A2E]">Cuenta<input value={entryForm.account} onChange={(e) => setEntryForm({ ...entryForm, account: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3"/></label>}{(module === "destination" || module === "unit") && <label className="text-xs font-bold text-[#7A2A2E]">{module === "unit" ? "Capacidad de referencia (C$)" : "KM de referencia"}<input type="number" min="0" step="any" value={entryForm.numericValue} onChange={(e) => setEntryForm({ ...entryForm, numericValue: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3"/></label>}<label className="text-xs font-bold text-[#7A2A2E] sm:col-span-2">Descripción / área<input value={entryForm.description} onChange={(e) => setEntryForm({ ...entryForm, description: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3"/></label><div className="flex items-end gap-2"><Button type="submit" className="bg-[#FFCD0E] text-[#3B0709]" disabled={createEntry.isPending || updateEntry.isPending}>{editing ? "Guardar cambios" : "Crear elemento"}</Button>{editing && <Button type="button" variant="ghost" onClick={reset}>Cancelar</Button>}</div>{error && <p className="text-xs text-rose-700 sm:col-span-2 lg:col-span-4">{error}</p>}</form>}<div className="overflow-x-auto rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 shadow-sm"><table className="ops-table w-full min-w-[760px] text-left"><thead><tr className="border-b border-[#F0C9CB]"><th className="p-3">Código</th><th className="p-3">Nombre</th><th className="p-3">Ciudad / cuenta</th><th className="p-3">Valor</th><th className="p-3">Descripción</th>{canManage && <th className="p-3">Acciones</th>}</tr></thead><tbody className="divide-y">{entries.map((entry) => <tr key={entry.id}><td className="p-3 font-mono">{entry.code}</td><td className="p-3 font-semibold">{entry.name}</td><td className="p-3">{[entry.city, entry.account].filter(Boolean).join(" · ") || "—"}</td><td className="p-3">{entry.numericValue ?? "—"}</td><td className="p-3">{entry.description || "—"}</td>{canManage && <td className="p-3 whitespace-nowrap"><button className="mr-3 font-bold text-sky-700" onClick={() => openEntry(entry)}>Editar</button><button className="font-bold text-rose-700" onClick={() => { if (confirm(`¿Desactivar ${entry.name}?`)) deleteEntry.mutate({ id: entry.id }); }}>Eliminar</button></td>}</tr>)}</tbody></table>{entries.length === 0 && <p className="p-6 text-center text-sm text-[#7A2A2E]">Aún no hay elementos. Usa el formulario para crear el primero.</p>}</div></>}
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
        <h2 className="mt-1 text-2xl font-bold text-[#3B0709]">Parámetros de negocio</h2>
        <p className="mt-1 text-xs text-[#7A2A2E]">
          {canManage ? "Puedes crear, editar y eliminar parámetros; cada cambio queda en auditoría." : "Solo lectura."}
        </p>
      </div>
      {canManage && <form onSubmit={save} className="grid gap-3 rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-xs font-bold text-[#7A2A2E]">Clave<input required pattern="[a-z0-9_]+" title="Usa minúsculas, números y guion bajo" value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} placeholder="ej. precio_litro" className="mt-1 h-10 w-full rounded-lg border px-3" /></label>
        <label className="text-xs font-bold text-[#7A2A2E]">Nombre<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3" /></label>
        <label className="text-xs font-bold text-[#7A2A2E]">Valor numérico<input required type="number" step="any" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3" /></label>
        <label className="text-xs font-bold text-[#7A2A2E]">Unidad<input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="C$/L, min, km/gal..." className="mt-1 h-10 w-full rounded-lg border px-3" /></label>
        <label className="text-xs font-bold text-[#7A2A2E]">Aplicación<input required value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3" /></label>
        <label className="text-xs font-bold text-[#7A2A2E]">Descripción<input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1 h-10 w-full rounded-lg border px-3" /></label>
        {error && <p className="text-xs text-rose-700 sm:col-span-2 lg:col-span-3">{error}</p>}
        <div className="flex gap-2 sm:col-span-2 lg:col-span-3"><Button type="submit" className="bg-[#FFCD0E] text-[#3B0709]" disabled={createMutation.isPending || editMutation.isPending}>{editingId ? "Guardar cambios" : "Crear parámetro"}</Button>{editingId && <Button type="button" variant="ghost" onClick={reset}>Cancelar edición</Button>}</div>
      </form>}
      <div className="overflow-x-auto rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 shadow-sm">
        <table className="ops-table w-full min-w-[720px] text-left">
          <thead>
            <tr className="border-b border-[#F0C9CB]">
              <th className="px-3 py-3">Parámetro</th>
              <th className="px-3 py-3">Valor vigente</th>
              <th className="px-3 py-3">Aplicación</th>
              <th className="px-3 py-3">Descripción</th>
              {canManage && <th className="px-3 py-3">Acción</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0C9CB]">
            {rows.map((p) => (
              <tr key={p.key}>
                <td className="px-3 py-3">
                  <p className="font-bold text-[#3B0709]">{p.name}</p>
                  <p className="font-mono text-[10px] text-[#7A2A2E]">{p.key}</p>
                </td>
                <td className="px-3 py-3 font-bold text-[#7A2A2E]">{p.value} {p.unit}</td>
                <td className="px-3 py-3 font-semibold text-[#7A2A2E]">{p.scope}</td>
                <td className="px-3 py-3 text-[#7A2A2E]">{p.description}</td>
                {canManage && (
                  <td className="px-3 py-3">
                    <button onClick={() => edit(p)} className="text-xs font-bold text-[#7A2A2E] hover:underline">Editar</button>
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
        <h2 className="mt-1 text-2xl font-bold text-[#3B0709]">Registro de auditoría</h2>
      </div>
      <div className="divide-y divide-[#F0C9CB] rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 shadow-sm">
        {logs.map((ev) => (
          <div key={ev.id} className="flex items-center justify-between gap-3 py-3.5 text-xs">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-[#7A2A2E]">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <p className="font-bold text-[#3B0709]">
                  {ev.action} · <span className="text-[#7A2A2E]">{ev.entityType} ({ev.entityId})</span>
                </p>
                <p className="text-[#7A2A2E]">
                  Por {ev.userName} ({ev.userRole}) {ev.reason ? `· Motivo: ${ev.reason}` : ""}
                </p>
              </div>
            </div>
            <Badge className="bg-[#FFF1F1] text-[#7A2A2E]">{ev.newValue || "—"}</Badge>
          </div>
        ))}
      </div>
    </div>
  );
}

type LoggedInUser = NonNullable<ReturnType<typeof useAuth>["user"]>;

function useDesktopLayout() {
  const [desktop, setDesktop] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : false,
  );

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const sync = () => setDesktop(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  return desktop;
}

function LoginScreen({ onLoggedIn, onBack }: { onLoggedIn: (user: LoggedInUser) => void; onBack: () => void }) {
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
  const [showCode, setShowCode] = useState(false);
  const desktop = useDesktopLayout();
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
      window.google?.accounts.id.renderButton(button, { theme: "outline", size: "large", text: "continue_with", width: desktop ? "360" : "320" });
    }
  }, [googleScriptReady, signup, desktop]);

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

  const loginCard = (
          <div className={`sigol-login-card rounded-[28px] px-5 text-[#3B0709] shadow-[0_16px_36px_rgba(59,7,9,0.22)] ${desktop ? "bg-white pb-5 pt-5" : "pb-3 pt-3"}`}>
            <div className="flex flex-col items-center text-center">
              <img src="/marca/figma/cajas-marcador.png" alt="" className="h-11 w-auto" />
              <h1 className="mt-1.5 text-[24px] font-extrabold leading-none tracking-tight text-[#2A0709]">
                Bienvenido a <span className="text-[#ED0209]">SIGOL</span>
              </h1>
              <p className="mt-1 text-[13px] font-semibold text-[#7A2A2E]">Inicia sesión para continuar</p>
            </div>

            {!signup ? (
              <form onSubmit={handleSubmit} className="mt-3.5 space-y-2.5">
                <label className="relative block">
                  <span className="sr-only">Nombre del colaborador</span>
                  <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A5A5E]" />
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nombre del colaborador"
                    autoComplete="username"
                    aria-label="Nombre del colaborador"
                    className="h-11 w-full rounded-[14px] border border-[#F0C9CB] bg-white pl-10 pr-3 text-[14px] font-semibold text-[#3B0709] outline-none focus:border-[#ED0209]"
                  />
                </label>

                <label className="relative block">
                  <span className="sr-only">Código de trabajador</span>
                  <input
                    required
                    type={showCode ? "text" : "password"}
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value)}
                    placeholder="Código de trabajador"
                    autoComplete="current-password"
                    aria-label="Código de trabajador"
                    className="h-11 w-full rounded-[14px] border border-[#F0C9CB] bg-white px-3 pr-11 text-[14px] font-semibold text-[#3B0709] outline-none focus:border-[#ED0209]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCode((value) => !value)}
                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-[#9A5A5E]"
                    aria-label={showCode ? "Ocultar código" : "Mostrar código"}
                  >
                    {showCode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </label>

                {errorMsg && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loginMutation.isPending}
                  className="sigol-login-submit flex h-12 w-full items-center justify-center gap-2 rounded-[16px] text-[16px] font-bold text-white disabled:opacity-70"
                >
                  {loginMutation.isPending ? "Verificando…" : "Ingresar"}
                  {!loginMutation.isPending && <ArrowRight className="h-5 w-5" />}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSignup} className="mt-4 space-y-3">
                <h2 className="text-center text-[20px] font-bold text-[#3B0709]">Crear cuenta</h2>
                {!googleCredential ? (
                  <>
                    {googleClientId ? (
                      <>
                        <div id="google-signup-button" className="flex justify-center" />
                        <p className="text-center text-[11px] text-[#7A2A2E]">Autoriza tu cuenta de Google para continuar. No necesitas ingresar tu correo ni un código por email.</p>
                      </>
                    ) : (
                      <p className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">Google OAuth no está configurado. Configura GOOGLE_CLIENT_ID para habilitar el registro.</p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">Cuenta de Google autorizada. Completa los datos del colaborador para continuar.</p>
                    <label className="block text-xs font-bold text-[#7A2A2E]">
                      Tipo de cuenta
                      <select value={accountType} onChange={(e) => { setAccountType(e.target.value as typeof accountType); setEmployeeId(0); setEmployeeCode(""); setConfirmEmployeeCode(""); setInviteCode(""); setErrorMsg(null); }} className="mt-1.5 h-11 w-full rounded-[14px] border border-[#F0C9CB] bg-white px-3 text-sm">
                        <option value="user">Auxiliar</option>
                        <option value="auditor">Auditor</option>
                        <option value="admin">Administrador</option>
                      </select>
                    </label>
                    {accountType === "user" ? (
                      <>
                        <label className="block text-xs font-bold text-[#7A2A2E]">
                          Sede y colaborador
                          <select required value={employeeId || ""} onChange={(e) => setEmployeeId(Number(e.target.value))} className="mt-1.5 h-11 w-full rounded-[14px] border border-[#F0C9CB] bg-white px-3 text-sm">
                            <option value="">Selecciona tu perfil</option>
                            {employeesQuery.data?.map((employee) => <option key={employee.id} value={employee.id}>{employee.center} · {employee.name}</option>)}
                          </select>
                        </label>
                        <label className="block text-xs font-bold text-[#7A2A2E]">
                          Código de trabajador
                          <input required value={employeeCode} onChange={(e) => setEmployeeCode(e.target.value)} className="mt-1.5 h-11 w-full rounded-[14px] border border-[#F0C9CB] bg-white px-3" />
                        </label>
                      </>
                    ) : (
                      <>
                        <p className="rounded-lg bg-[#FFF4C2] p-3 text-xs text-[#8A0208]">Se registrará el código de empleado que ingreses para tu cuenta de {accountType === "admin" ? "Administrador" : "Auditor"}. Requiere la clave de invitación del rol.</p>
                        <label className="block text-xs font-bold text-[#7A2A2E]">Nombre completo (opcional)<input value={signupName} onChange={(e) => setSignupName(e.target.value)} placeholder="Se usará tu nombre de Google si lo dejas vacío" className="mt-1.5 h-11 w-full rounded-[14px] border border-[#F0C9CB] bg-white px-3 text-sm" /></label>
                        <label className="block text-xs font-bold text-[#7A2A2E]">Ingresar código de empleado<input required value={employeeCode} onChange={(e) => setEmployeeCode(e.target.value)} className="mt-1.5 h-11 w-full rounded-[14px] border border-[#F0C9CB] bg-white px-3 text-sm" /></label>
                        <label className="block text-xs font-bold text-[#7A2A2E]">Confirmar código de empleado<input required value={confirmEmployeeCode} onChange={(e) => setConfirmEmployeeCode(e.target.value)} className="mt-1.5 h-11 w-full rounded-[14px] border border-[#F0C9CB] bg-white px-3 text-sm" /></label>
                        <label className="block text-xs font-bold text-[#7A2A2E]">Clave de invitación de {accountType === "admin" ? "Administrador" : "Auditor"}<input required type="password" value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} className="mt-1.5 h-11 w-full rounded-[14px] border border-[#F0C9CB] bg-white px-3 text-sm" /></label>
                      </>
                    )}
                  </>
                )}
                {errorMsg && <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{errorMsg}</div>}
                {googleCredential && (
                  <button type="submit" disabled={signupWithGoogle.isPending} className="sigol-login-submit flex h-12 w-full items-center justify-center rounded-[16px] text-[15px] font-bold text-white disabled:opacity-70">
                    {signupWithGoogle.isPending ? "Creando cuenta…" : "Crear cuenta e ingresar"}
                  </button>
                )}
              </form>
            )}

            {!signup && (
              <div className="mt-3">
                {googleClientId && googleScriptReady ? (
                  <div id="google-login-button" className="flex justify-center" />
                ) : (
                  <button
                    type="button"
                    onClick={() => setErrorMsg(googleClientId ? "Cargando el inicio de sesión con Google…" : "Google OAuth no está configurado. Falta GOOGLE_CLIENT_ID.")}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-[14px] border border-[#F0C9CB] bg-white text-[14px] font-bold text-[#3B0709] hover:bg-[#FFF6F4]"
                  >
                    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5c-.3 1.5-1.2 2.8-2.5 3.6v3h4c2.4-2.2 3.5-5.4 3.5-8.7z" />
                      <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-4-3c-1.1.8-2.5 1.2-3.9 1.2-3 0-5.5-2-6.4-4.8H1.5v3.1C3.5 21.4 7.5 24 12 24z" />
                      <path fill="#FBBC05" d="M5.6 14.5c-.2-.7-.4-1.4-.4-2.5s.1-1.8.4-2.5V6.4H1.5C.5 8.3 0 10.1 0 12s.5 3.7 1.5 5.6l4.1-3.1z" />
                      <path fill="#EA4335" d="M12 4.8c1.7 0 3.3.6 4.5 1.7l3.4-3.4C17.9 1.2 15.2 0 12 0 7.5 0 3.5 2.6 1.5 6.4l4.1 3.1C6.5 6.7 9 4.8 12 4.8z" />
                    </svg>
                    Continuar con Google
                  </button>
                )}
                <p className="mt-2 text-center text-[11px] text-[#7A2A2E]">Usa el correo verificado de tu cuenta de Google.</p>
              </div>
            )}

            <p className="mt-2.5 text-center text-[15px] font-extrabold tracking-wide text-[#ED0209]">DIANA</p>
            <button type="button" onClick={() => { setSignup(!signup); setErrorMsg(null); setGoogleCredential(""); setEmployeeId(0); setEmployeeCode(""); setConfirmEmployeeCode(""); setSignupName(""); setInviteCode(""); }} className="mt-1.5 w-full text-center text-xs font-bold text-[#7A2A2E] hover:underline">
              {signup ? "Ya tengo cuenta · Iniciar sesión" : "Crear cuenta de colaborador"}
            </button>
            <button type="button" onClick={onBack} className="mt-1.5 w-full text-center text-xs font-bold text-[#7A2A2E] hover:underline">Volver al inicio</button>
          </div>
  );

  if (desktop) {
    return (
      <div className="sigol-login relative grid min-h-dvh grid-cols-[minmax(340px,0.92fr)_1.08fr] overflow-hidden bg-[#C40108] text-white">
        <aside className="relative flex flex-col overflow-hidden px-12 py-10">
          <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 640 900" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 0 C 160 70, 250 20, 380 0 L 0 0 Z" fill="#FFCD0E" />
            <path d="M0 0 C 120 48, 190 16, 280 0 L 0 0 Z" fill="#F0B429" />
            <path d="M0 760 C 180 710, 320 840, 640 760 L 640 900 L 0 900 Z" fill="#B40108" />
          </svg>
          <div className="relative z-10">
            <img src="/marca/logo-diana.png" alt="DIANA" className="h-auto w-[220px]" />
            <p className="mt-6 text-[36px] font-extrabold leading-none tracking-tight">
              SIGOL - <span className="text-[#FFCD0E]">DIANA</span>
            </p>
            <p className="mt-2 text-[12px] font-bold tracking-[0.18em]">SISTEMA DE CONTROL LOGÍSTICO</p>
            <p className="mt-8 max-w-[18rem] text-[20px] font-semibold italic leading-snug">
              Logística más eficiente,
              <br />
              para un mejor mañana.
            </p>
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-0">
            <img src="/marca/figma/pc-camion.jpg" alt="" className="h-auto w-full object-cover object-bottom" />
            <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[#C40108] to-transparent" />
          </div>
        </aside>
        <section className="relative flex items-center justify-center bg-[#FFF7F4] px-10 py-10">
          <svg className="pointer-events-none absolute bottom-0 right-0 h-28 w-48" viewBox="0 0 192 112" aria-hidden="true">
            <path d="M24 40 C 78 18, 128 12, 192 8 L 192 52 C 132 50, 78 62, 28 78 Z" fill="#E0A012" />
            <path d="M0 112 C 48 78, 108 64, 192 58 L 192 112 Z" fill="#F0B429" />
          </svg>
          <div className="relative z-10 w-full max-w-[420px]">{loginCard}</div>
        </section>
      </div>
    );
  }

  return (
    <div className="sigol-login relative flex min-h-dvh items-stretch justify-center overflow-hidden bg-[#8A0208]">
      <div className="sigol-login-canvas relative flex min-h-dvh w-full flex-col overflow-y-auto bg-[#C40108] text-white">
        <header className="sigol-login-header relative overflow-hidden px-5 pb-1 pt-[max(0.55rem,env(safe-area-inset-top))] text-center">
          <svg
            className="pointer-events-none absolute inset-x-0 top-[26px] z-0 h-[38px] w-full"
            viewBox="0 0 390 38"
            aria-hidden="true"
          >
            <path d="M-12 24 C 62 10, 128 8, 195 12 C 262 16, 328 10, 402 22" fill="none" stroke="#F0B429" strokeWidth="6" strokeLinecap="round" />
            <path d="M-12 30 C 70 18, 140 16, 195 19 C 250 22, 320 16, 402 28" fill="none" stroke="#E39A08" strokeWidth="3.5" strokeLinecap="round" />
          </svg>
          <img src="/marca/figma/logo-login-clear.png" alt="DIANA" className="relative z-10 mx-auto h-auto w-[148px] drop-shadow-[0_8px_14px_rgba(90,0,4,0.28)]" />
          <p className="relative z-10 mt-1 text-[24px] font-extrabold leading-none tracking-tight">
            SIGOL - <span className="text-[#FFCD0E]">DIANA</span>
          </p>
          <p className="relative z-10 mt-1 text-[10px] font-bold tracking-[0.18em] text-white">SISTEMA DE CONTROL LOGÍSTICO</p>
          <p className="relative z-10 mx-auto mt-1.5 max-w-[16.5rem] text-[14px] font-semibold italic leading-snug text-white">
            Juntos, hacemos
            <br />
            que la operación llegue <span className="text-[#FFCD0E]">más lejos.</span>
          </p>
        </header>

        <div className="relative shrink-0 overflow-hidden">
          <img src="/marca/figma/login-almacen-completo.jpg" alt="" className="h-auto w-full object-cover object-top" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#C40108] to-transparent" />
        </div>

        <div className="relative z-10 -mt-7 flex flex-1 flex-col px-4 pb-[max(5.2rem,calc(env(safe-area-inset-bottom)+4.4rem))]">
          {loginCard}

          <footer className="relative mt-2.5 px-4 pb-1 text-center text-[12px] font-medium leading-snug text-white/90">
            <p>Logística más eficiente,</p>
            <p>para un mejor mañana.</p>
            <p className="mt-1 text-[11px] font-semibold tracking-wide">SIGOL - DIANA | DIANA S.A.</p>
          </footer>
        </div>
        <svg
          className="pointer-events-none absolute bottom-0 right-0 z-20 h-[86px] w-[148px]"
          viewBox="0 0 148 86"
          aria-hidden="true"
        >
          <path d="M18 30 C 52 18, 96 12, 148 8 L 148 40 C 102 38, 62 46, 22 58 Z" fill="#E0A012" />
          <path d="M0 86 C 38 60, 82 50, 148 46 L 148 86 Z" fill="#F0B429" />
        </svg>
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
  const [showLogin, setShowLogin] = useState(false);
  const openLogin = useCallback(() => setShowLogin(true), []);

  const utils = trpc.useUtils();
  const syncBatchMutation = trpc.attendance.syncBatch.useMutation();

  const reloadQueue = useCallback(async () => {
    if (!user?.openId) {
      setQueueItems((current) => (current.length === 0 ? current : []));
      return;
    }
    const items = await listOfflineQueue(user.openId);
    const next = items.filter((i) => i.status !== "synced");
    setQueueItems((current) => {
      if (
        current.length === next.length &&
        current.every((item, index) => item.clientSyncId === next[index]?.clientSyncId && item.status === next[index]?.status)
      ) {
        return current;
      }
      return next;
    });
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

  const reloadQueueRef = useRef(reloadQueue);
  const syncNowRef = useRef(syncNow);
  reloadQueueRef.current = reloadQueue;
  syncNowRef.current = syncNow;

  useEffect(() => {
    void reloadQueueRef.current();
    const handleOnline = () => {
      setOnline(true);
      void syncNowRef.current();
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
  }, [user?.openId]);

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
      return { title: "Reportes", eyebrow: "Administración · Metabase", content: <ReportsView isAdmin={user.role === "admin"} /> };
    }
    return {
      title: isStaff ? "Resumen operativo" : "Mi perfil operativo",
      eyebrow: "Centro de control",
      content: <DashboardView user={user} online={online} pendingCount={queueItems.filter((item) => item.status === "pending").length} />,
    };
  }, [location, user, isStaff, online, queueItems, reloadQueue]);

  if (loading) {
    return (
      <div className="sigol-patio flex min-h-screen items-center justify-center">
        <p className="text-[14px] font-semibold text-white">Cargando SIGOL · DIANA…</p>
      </div>
    );
  }

  if (!user || !page) {
    if (!showLogin) return <WelcomeLanding onEnter={openLogin} />;
    return <LoginScreen onBack={() => setShowLogin(false)} onLoggedIn={(loggedInUser) => { void setUser(loggedInUser); }} />;
  }

  return (
    <div className="sigol-patio min-h-screen pb-[calc(5.75rem+env(safe-area-inset-bottom))] text-white lg:pb-28">
      <Header
        title={page.title}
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
      <main className="mx-auto max-w-[1120px] px-4 py-4 sm:px-6 sm:py-6">
        <Suspense fallback={<div className="rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-6 text-[14px] text-[#7A2A2E]">Cargando módulo…</div>}>{page.content}</Suspense>
      </main>
      <footer className="mx-auto flex max-w-[1120px] items-center justify-between px-4 pb-4 text-[12px] font-semibold text-white sm:px-6">
        <span>SIGOL · DIANA</span>
        <span>Nicaragua</span>
      </footer>
      <Taskbar role={user.role} jobTitle={user.jobTitle} />
      {isStaff && <AiAssistantPanel online={online} />}
    </div>
  );
}
