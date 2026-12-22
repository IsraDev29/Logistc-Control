/**
 * Motor oficial de fórmulas de Logistics Control.
 * Fiel a los 5 libros Excel operativos con correcciones de bugs críticos
 * (sin divisiones por cero, sin HE negativas, viáticos <= 06:00 y >= 18:00,
 * FLETE/FURGON con CPK=0, MES derivado de FECHA, etc.).
 */

export const LITERS_PER_GALLON = 3.7854;

export interface FormulaParams {
  baseJourneyMinutes: number; // 540 (9h)
  overtimeHourlyRate: number; // 47.08 C$/h (Asistencia)
  routeOvertimeHourlyRate: number; // 84.0 C$/h (Efectividad auxiliares)
  breakfastCutoffMinutes: number; // 360 (06:00) -> entrada <= 06:00
  dinnerCutoffMinutes: number; // 1080 (18:00) -> salida >= 18:00
  mealAllowanceAmount: number; // 90 C$ por comida
  dailyRouteSalary: number; // 378 C$/día
  fuelPricePerLiter: number; // 42.19 C$/L
  hinoYieldKmPerGallon: number; // 15 km/gal
  deliveryYieldKmPerGallon: number; // 13 km/gal
  cpkHino: number; // 15.824
  cpkIsuzu: number; // 5.859
  cpkJac: number; // 5.859
  avgBoxPrice: number; // 1600 C$/caja
}

export const DEFAULT_FORMULA_PARAMS: FormulaParams = {
  baseJourneyMinutes: 540,
  overtimeHourlyRate: 47.08,
  routeOvertimeHourlyRate: 84,
  breakfastCutoffMinutes: 6 * 60,
  dinnerCutoffMinutes: 18 * 60,
  mealAllowanceAmount: 90,
  dailyRouteSalary: 378,
  fuelPricePerLiter: 42.19,
  hinoYieldKmPerGallon: 15,
  deliveryYieldKmPerGallon: 13,
  cpkHino: 15.824,
  cpkIsuzu: 5.859,
  cpkJac: 5.859,
  avgBoxPrice: 1600,
};

export function safeDivide(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
    return null;
  }
  return numerator / denominator;
}

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function round4(val: number): number {
  return Math.round((val + Number.EPSILON) * 10000) / 10000;
}

/**
 * Parsea "HH:mm" estricto (evita errores de digitación como "16.28").
 */
export function parseTimeToMinutes(value: string | null | undefined): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(trimmed);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatMinutesToDuration(totalMinutes: number | null | undefined): string {
  if (totalMinutes === null || totalMinutes === undefined || !Number.isFinite(totalMinutes)) {
    return "—";
  }
  const safe = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}

export interface AttendanceInput {
  entryTime?: string | null;
  exitTime?: string | null;
  entryDate?: string | null;
  exitDate?: string | null;
  shift?: "DIURNO" | "NOCTURNO";
  allowOvernight?: boolean;
}

export interface AttendanceComputed {
  workedMinutes: number | null;
  baseMinutes: number;
  overtimeMinutes: number;
  breakfastAllowance: boolean;
  dinnerAllowance: boolean;
  overtimeCost: number;
  status: "COMPLETO" | "EN_CURSO" | "AUSENTE" | "REVISION";
  warning: string | null;
}

/**
 * Calcula asistencia diaria fiel a Excel pero corrigiendo:
 * - Salida vacía => EN_CURSO (no genera horas negativas ni cena)
 * - H. EXT = max(0, H.LAB - H.DIA) (sin negativos como ocurría en Estelí)
 * - Viáticos: entrada <= 06:00 (desayuno) y salida >= 18:00 (cena)
 */
export function calculateAttendance(
  input: AttendanceInput,
  params: FormulaParams = DEFAULT_FORMULA_PARAMS
): AttendanceComputed {
  const entryMin = parseTimeToMinutes(input.entryTime);
  const exitMin = parseTimeToMinutes(input.exitTime);
  const baseMinutes = params.baseJourneyMinutes;

  if (entryMin === null && exitMin === null) {
    return {
      workedMinutes: 0,
      baseMinutes,
      overtimeMinutes: 0,
      breakfastAllowance: false,
      dinnerAllowance: false,
      overtimeCost: 0,
      status: "AUSENTE",
      warning: null,
    };
  }

  if (entryMin === 0 && exitMin === 0) {
    return {
      workedMinutes: 0,
      baseMinutes,
      overtimeMinutes: 0,
      breakfastAllowance: false,
      dinnerAllowance: false,
      overtimeCost: 0,
      status: "AUSENTE",
      warning: null,
    };
  }

  // Si falta entrada o salida, la jornada está en curso y no se asigna cena ni HE
  if (entryMin === null || exitMin === null) {
    const breakfastAllowance =
      entryMin !== null && entryMin <= params.breakfastCutoffMinutes;
    return {
      workedMinutes: null,
      baseMinutes,
      overtimeMinutes: 0,
      breakfastAllowance,
      dinnerAllowance: false,
      overtimeCost: 0,
      status: "EN_CURSO",
      warning: exitMin === null ? "Salida pendiente de captura" : "Entrada pendiente",
    };
  }

  let workedMinutes = exitMin - entryMin;
  if (input.entryDate && input.exitDate && /^\d{4}-\d{2}-\d{2}$/.test(input.entryDate) && /^\d{4}-\d{2}-\d{2}$/.test(input.exitDate)) {
    const dayDelta = Math.round((Date.parse(`${input.exitDate}T00:00:00Z`) - Date.parse(`${input.entryDate}T00:00:00Z`)) / 86400000);
    if (dayDelta < 0 || dayDelta > 1) {
      return { workedMinutes: 0, baseMinutes, overtimeMinutes: 0, breakfastAllowance: entryMin <= params.breakfastCutoffMinutes, dinnerAllowance: exitMin >= params.dinnerCutoffMinutes, overtimeCost: 0, status: "REVISION", warning: "La fecha de salida debe ser igual o el día siguiente a la entrada" };
    }
    workedMinutes += dayDelta * 1440;
  }
  let warning: string | null = null;
  let status: AttendanceComputed["status"] = "COMPLETO";

  if (workedMinutes < 0) {
    if (input.allowOvernight || input.shift === "NOCTURNO") {
      workedMinutes += 24 * 60;
    } else {
      status = "REVISION";
      warning = "La salida es menor que la entrada; revisar horario";
      workedMinutes = 0;
    }
  }

  if (workedMinutes > 18 * 60) {
    status = "REVISION";
    warning = "Jornada superior a 18 horas; verificar posible error de digitación";
  }

  const overtimeMinutes = Math.max(0, workedMinutes - baseMinutes);
  const breakfastAllowance = entryMin <= params.breakfastCutoffMinutes;
  const dinnerAllowance = exitMin >= params.dinnerCutoffMinutes || Boolean(input.entryDate && input.exitDate && input.exitDate > input.entryDate);
  const overtimeCost = round2((overtimeMinutes / 60) * params.overtimeHourlyRate);

  return {
    workedMinutes,
    baseMinutes,
    overtimeMinutes,
    breakfastAllowance,
    dinnerAllowance,
    overtimeCost,
    status,
    warning,
  };
}

const MONTHS_ES = [
  "ENERO",
  "FEBRERO",
  "MARZO",
  "ABRIL",
  "MAYO",
  "JUNIO",
  "JULIO",
  "AGOSTO",
  "SEPTIEMBRE",
  "OCTUBRE",
  "NOVIEMBRE",
  "DICIEMBRE",
] as const;

export function deriveMonthFromIsoDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return "ENERO";
  const monthIdx = Number(match[2]) - 1;
  return MONTHS_ES[monthIdx] ?? "ENERO";
}

export function deriveAccountAndCd(management: string): { account: string; cd: string } {
  switch (management) {
    case "Norte Cross Docking":
      return { account: "61100010", cd: "ESTELI" };
    case "Cross Docking":
      return { account: "61100010", cd: "MANAGUA" };
    case "Operador Independiente":
      return { account: "61100011", cd: "MANAGUA" };
    case "Centralizado":
    default:
      return { account: "61100009", cd: "MANAGUA" };
  }
}

export interface HinoDestinationPreset {
  destination: string;
  km: number;
  projectedFreightCost: number;
  projectedLiters: number;
}

/**
 * Tabla maestra de destinos tomada exactamente de DATOS!$C$2:$F$39
 * del archivo Hino_-_Fletes_-_2026_2.0.xlsx:
 * - KM = VLOOKUP(DESTINO, DATOS!$C$1:$F$40, 2, FALSE)
 * - FLETE PROY (Tarifa Nueva) = VLOOKUP(DESTINO, DATOS!$C$1:$F$40, 3, FALSE)
 * - LTS PROY (Combustible) = VLOOKUP(DESTINO, DATOS!$C$1:$F$40, 4, FALSE)
 */
export const HINO_DESTINATION_PRESETS: readonly HinoDestinationPreset[] = [
  { destination: "Traslados", km: 5, projectedFreightCost: 2800, projectedLiters: 0 },
  { destination: "Traslados Furgon", km: 5, projectedFreightCost: 2800, projectedLiters: 25 },
  { destination: "Managua", km: 8, projectedFreightCost: 2800, projectedLiters: 0 },
  { destination: "Managua Furgon", km: 20, projectedFreightCost: 4000, projectedLiters: 0 },
  { destination: "Masaya / Granada", km: 54, projectedFreightCost: 3200, projectedLiters: 25 },
  { destination: "Operador / Masaya", km: 54, projectedFreightCost: 3000, projectedLiters: 25 },
  { destination: "San Francisco Libre", km: 160, projectedFreightCost: 4000, projectedLiters: 55 },
  { destination: "León", km: 168, projectedFreightCost: 4500, projectedLiters: 60 },
  { destination: "Rivas / Diriamba", km: 204, projectedFreightCost: 4500, projectedLiters: 90 },
  { destination: "Zona Centro", km: 256, projectedFreightCost: 7000, projectedLiters: 90 },
  { destination: "Matagalpa", km: 260, projectedFreightCost: 7000, projectedLiters: 90 },
  { destination: "Matagalpa Furgon", km: 260, projectedFreightCost: 10000, projectedLiters: 120 },
  { destination: "Chinandega", km: 276, projectedFreightCost: 5500, projectedLiters: 90 },
  { destination: "Jinotega", km: 284, projectedFreightCost: 6500, projectedLiters: 100 },
  { destination: "Jinotega Furgon", km: 284, projectedFreightCost: 10000, projectedLiters: 160 },
  { destination: "Esteli", km: 296, projectedFreightCost: 6500, projectedLiters: 90 },
  { destination: "Esteli Furgon", km: 296, projectedFreightCost: 10000, projectedLiters: 132 },
  { destination: "Santo Tomas", km: 332, projectedFreightCost: 7000, projectedLiters: 120 },
  { destination: "Santo Tomas Furgon", km: 332, projectedFreightCost: 15000, projectedLiters: 300 },
  { destination: "Dismana - La Dalia", km: 346, projectedFreightCost: 8000, projectedLiters: 120 },
  { destination: "Dismana - Wiwili", km: 484, projectedFreightCost: 8000, projectedLiters: 120 },
  { destination: "Nueva Guinea", km: 540, projectedFreightCost: 9000, projectedLiters: 180 },
  { destination: "San Carlos", km: 546, projectedFreightCost: 9000, projectedLiters: 180 },
  { destination: "El Rama", km: 560, projectedFreightCost: 9000, projectedLiters: 180 },
  { destination: "El Rama Furgon", km: 560, projectedFreightCost: 15000, projectedLiters: 300 },
  { destination: "Puerto Cabezas Furgon", km: 1048, projectedFreightCost: 30000, projectedLiters: 450 },
  { destination: "Puerto Cabezas", km: 1048, projectedFreightCost: 17000, projectedLiters: 340 },
  { destination: "Cross Jinotega", km: 132, projectedFreightCost: 5000, projectedLiters: 50 },
  { destination: "Cross Matagalpa", km: 144, projectedFreightCost: 5000, projectedLiters: 50 },
  { destination: "Cross Somoto", km: 144, projectedFreightCost: 5000, projectedLiters: 50 },
  { destination: "La Dalia - CD Esteli", km: 228, projectedFreightCost: 6000, projectedLiters: 90 },
  { destination: "Wiwili - CD Esteli", km: 268, projectedFreightCost: 7000, projectedLiters: 105 },
  { destination: "Jalapa - CD Esteli", km: 284, projectedFreightCost: 7000, projectedLiters: 120 },
  { destination: "El Ayote", km: 438, projectedFreightCost: 8000, projectedLiters: 140 },
  { destination: "Mueye de los Bueyes", km: 476, projectedFreightCost: 8000, projectedLiters: 150 },
  { destination: "Bluefields", km: 740, projectedFreightCost: 13000, projectedLiters: 250 },
  { destination: "Siuna Furgon", km: 630, projectedFreightCost: 18000, projectedLiters: 270 },
  { destination: "Siuna", km: 630, projectedFreightCost: 11000, projectedLiters: 205 },
];

export function normalizeDestinationKey(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

const HINO_DESTINATION_PRESET_MAP = new Map<string, HinoDestinationPreset>(
  HINO_DESTINATION_PRESETS.map((preset) => [normalizeDestinationKey(preset.destination), preset])
);

export function lookupHinoDestinationPreset(destination: string): HinoDestinationPreset | undefined {
  if (!destination.trim()) return undefined;
  return HINO_DESTINATION_PRESET_MAP.get(normalizeDestinationKey(destination));
}

export interface HinoTripInput {
  date: string;
  unitType: "Hino" | "Flete";
  km: number;
  management: string;
  projectedLiters: number;
  executedLiters?: number | null;
  projectedFreightCost: number;
  executedFreightCost: number;
}

export interface HinoTripComputed {
  month: string;
  cpk: number;
  gallons: number;
  liters: number;
  executedLiters: number;
  projectedFuelCost: number;
  executedFuelCost: number;
  totalProjected: number;
  totalExecuted: number;
  savings: number;
  account: string;
  cd: string;
}

/**
 * Calcula fila de Hino-Flete fiel a Excel:
 * - CPK = km * 15.824 (Hino) o 0 (Flete)
 * - Galones = km / 15
 * - Lts = Galones * 3.7854
 * - COMB_PROY = LTS_PROY * 42.19, COMB_EJEC = LTS_EJEC * 42.19
 * - TOTAL_PROY = COMB_PROY + FLETE_PROY
 * - TOTAL_EJEC = FLETE_EJEC + COMB_EJEC
 * - AHORRO = TOTAL_PROY - CPK - TOTAL_EJEC
 * - MES siempre derivado de FECHA
 */
export function calculateHinoTrip(
  input: HinoTripInput,
  params: FormulaParams = DEFAULT_FORMULA_PARAMS
): HinoTripComputed {
  const km = Math.max(0, input.km);
  const cpk = input.unitType === "Hino" ? round4(km * params.cpkHino) : 0;
  const gallons = round4(km / params.hinoYieldKmPerGallon);
  const liters = round4(gallons * LITERS_PER_GALLON);
  const executedLiters =
    input.unitType === "Hino"
      ? liters
      : round4(Math.max(0, input.executedLiters ?? input.projectedLiters));

  const projectedFuelCost = round2(Math.max(0, input.projectedLiters) * params.fuelPricePerLiter);
  const executedFuelCost = round2(executedLiters * params.fuelPricePerLiter);
  const totalProjected = round2(projectedFuelCost + Math.max(0, input.projectedFreightCost));
  const totalExecuted = round2(Math.max(0, input.executedFreightCost) + executedFuelCost);
  const savings = round2(totalProjected - cpk - totalExecuted);
  const { account, cd } = deriveAccountAndCd(input.management);

  return {
    month: deriveMonthFromIsoDate(input.date),
    cpk,
    gallons,
    liters,
    executedLiters,
    projectedFuelCost,
    executedFuelCost,
    totalProjected,
    totalExecuted,
    savings,
    account,
    cd,
  };
}

export function getIsoWeekNumber(isoDate: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return 1;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export const TRUCK_CAPACITIES: Record<string, number> = {
  HINO: 350000,
  ISUZU: 90000,
  JAC: 100000,
  FLETE: 500000,
  FURGON: 1500000,
};

export interface DeliveryGroupPreset {
  cd: "DISMANA" | "ESTELI";
  deliveryGroup: string;
  hhRoute: string;
  channel: "MAYOREO" | "MODERNO" | "OPERADORES";
  truckType: "HINO" | "ISUZU" | "JAC" | "FLETE" | "FURGON";
  driverCount: number;
  assistantCount: number;
  capacity: number;
  presaleCode: string;
}

/**
 * Perfiles canónicos de grupos de reparto tomados de NeonDB (delivery_routes)
 * para mantener exactamente los mismos nombres de transportistas y autocompletar
 * CD, HH, canal, unidad, capacidad, tripulación y código de preventa.
 */
export const DELIVERY_GROUP_PRESETS: readonly DeliveryGroupPreset[] = [
  // DISMANA
  { cd: "DISMANA", deliveryGroup: "Anner", hhRoute: "MANSR02", channel: "MODERNO", truckType: "ISUZU", driverCount: 1, assistantCount: 1, capacity: 90000, presaleCode: "MANR02" },
  { cd: "DISMANA", deliveryGroup: "Carlos", hhRoute: "MANMR10", channel: "MAYOREO", truckType: "HINO", driverCount: 1, assistantCount: 2, capacity: 350000, presaleCode: "MANMP03" },
  { cd: "DISMANA", deliveryGroup: "Elder", hhRoute: "MANMR02", channel: "MAYOREO", truckType: "HINO", driverCount: 1, assistantCount: 2, capacity: 350000, presaleCode: "MANMP01" },
  { cd: "DISMANA", deliveryGroup: "Helmut", hhRoute: "MANMR08", channel: "MAYOREO", truckType: "HINO", driverCount: 1, assistantCount: 2, capacity: 350000, presaleCode: "MANMP05" },
  { cd: "DISMANA", deliveryGroup: "Jimy", hhRoute: "MANMR12", channel: "MAYOREO", truckType: "HINO", driverCount: 1, assistantCount: 2, capacity: 350000, presaleCode: "MANMP02" },
  { cd: "DISMANA", deliveryGroup: "Josue", hhRoute: "MANMR11", channel: "MAYOREO", truckType: "HINO", driverCount: 1, assistantCount: 2, capacity: 350000, presaleCode: "MANMP01" },
  { cd: "DISMANA", deliveryGroup: "Tercero", hhRoute: "N/C", channel: "MODERNO", truckType: "FLETE", driverCount: 0, assistantCount: 0, capacity: 500000, presaleCode: "CENTRALIZADO" },
  { cd: "DISMANA", deliveryGroup: "Tercero Furgon", hhRoute: "N/C", channel: "OPERADORES", truckType: "FURGON", driverCount: 0, assistantCount: 0, capacity: 1500000, presaleCode: "OI" },
  { cd: "DISMANA", deliveryGroup: "Walter G", hhRoute: "MANMR09", channel: "MAYOREO", truckType: "HINO", driverCount: 1, assistantCount: 2, capacity: 350000, presaleCode: "MANMP03" },
  { cd: "DISMANA", deliveryGroup: "Wilber", hhRoute: "MANSR01", channel: "MODERNO", truckType: "JAC", driverCount: 1, assistantCount: 1, capacity: 100000, presaleCode: "MANR01" },
  { cd: "DISMANA", deliveryGroup: "William", hhRoute: "MANMR05", channel: "MAYOREO", truckType: "HINO", driverCount: 1, assistantCount: 2, capacity: 350000, presaleCode: "ORIENTAL" },
  // ESTELI
  { cd: "ESTELI", deliveryGroup: "Deyvin", hhRoute: "ESTMR03", channel: "MAYOREO", truckType: "HINO", driverCount: 1, assistantCount: 1, capacity: 350000, presaleCode: "ESTMP01" },
  { cd: "ESTELI", deliveryGroup: "Edwin", hhRoute: "ESTMR04", channel: "MAYOREO", truckType: "HINO", driverCount: 1, assistantCount: 1, capacity: 350000, presaleCode: "ESTMP02" },
  { cd: "ESTELI", deliveryGroup: "Geovany", hhRoute: "ESTMR01", channel: "MAYOREO", truckType: "HINO", driverCount: 1, assistantCount: 1, capacity: 350000, presaleCode: "ESTMP02" },
  { cd: "ESTELI", deliveryGroup: "Luis L", hhRoute: "ESTSR01", channel: "MAYOREO", truckType: "HINO", driverCount: 1, assistantCount: 1, capacity: 350000, presaleCode: "ESTMP01" },
  { cd: "ESTELI", deliveryGroup: "Ramon", hhRoute: "ESTMR02", channel: "MAYOREO", truckType: "HINO", driverCount: 1, assistantCount: 1, capacity: 350000, presaleCode: "ESTMP02" },
  { cd: "ESTELI", deliveryGroup: "Tercero", hhRoute: "N/C", channel: "OPERADORES", truckType: "FLETE", driverCount: 0, assistantCount: 0, capacity: 500000, presaleCode: "OI" },
];

export function lookupDeliveryGroupPreset(deliveryGroup: string, cd?: string): DeliveryGroupPreset | undefined {
  const key = normalizeDestinationKey(deliveryGroup);
  if (!key) return undefined;
  const cdKey = cd ? normalizeDestinationKey(cd) : "";
  if (cdKey) {
    const exact = DELIVERY_GROUP_PRESETS.find(
      (preset) => normalizeDestinationKey(preset.deliveryGroup) === key && normalizeDestinationKey(preset.cd) === cdKey
    );
    if (exact) return exact;
  }
  return DELIVERY_GROUP_PRESETS.find((preset) => normalizeDestinationKey(preset.deliveryGroup) === key);
}

export interface DeliveryRouteInput {
  date: string;
  driverCount: number;
  assistantCount: number;
  truckType: string;
  capacity?: number;
  invoicedPresale: number;
  clientsCount: number;
  routeStart?: string | null;
  routeEnd?: string | null;
  km: number;
  externalFreightCost?: number;
  returnAmount: number;
  completeDeliveries: number;
}

export interface DeliveryRouteComputed {
  week: number;
  capacity: number;
  totalMinutes: number | null;
  cpkFreightCost: number;
  litersPerKm: number;
  fuelCostPerKm: number;
  deliveryEffectiveness: number | null;
  capacityPct: number | null;
  otif: number | null;
  baseSalary: number;
  breakfastAllowance: number;
  dinnerAllowance: number;
  overtimeCost: number;
  overtimeMinutes: number;
  totalRouteCost: number;
  costPerDelivery: number | null;
  costPerKm: number | null;
  revenuePerKm: number | null;
  profitabilityPerKm: number | null;
  profitabilityStatus: string | null;
  timePerDeliveryMinutes: number | null;
  boxesDispatched: number;
  costPerBoxSent: number | null;
}

/**
 * Calcula todos los KPIs de Efectividad de Entrega (hoja INFO),
 * corrigiendo FLETE/FURGON (no caen en CPK HINO) y divisiones por cero.
 */
export function calculateDeliveryRoute(
  input: DeliveryRouteInput,
  params: FormulaParams = DEFAULT_FORMULA_PARAMS
): DeliveryRouteComputed {
  const week = getIsoWeekNumber(input.date);
  const capacity = input.capacity ?? TRUCK_CAPACITIES[input.truckType] ?? 350000;
  const km = Math.max(0, input.km);
  const startMin = parseTimeToMinutes(input.routeStart);
  const endMin = parseTimeToMinutes(input.routeEnd);

  let totalMinutes: number | null = null;
  if (startMin !== null && endMin !== null) {
    totalMinutes = endMin >= startMin ? endMin - startMin : endMin + 24 * 60 - startMin;
  }

  let cpkFreightCost = 0;
  if (input.truckType === "HINO") cpkFreightCost = round2(km * params.cpkHino);
  else if (input.truckType === "ISUZU") cpkFreightCost = round2(km * params.cpkIsuzu);
  else if (input.truckType === "JAC") cpkFreightCost = round2(km * params.cpkJac);
  else cpkFreightCost = round2(Math.max(0, input.externalFreightCost ?? 0));

  const litersPerKm = round4((km / params.deliveryYieldKmPerGallon) * LITERS_PER_GALLON);
  const fuelCostPerKm = round2(litersPerKm * params.fuelPricePerLiter);

  const crew = Math.max(0, input.driverCount) + Math.max(0, input.assistantCount);
  const baseSalary = round2(crew * params.dailyRouteSalary);

  // Viáticos unificados con <= 06:00 y >= 18:00 según confirmación del usuario
  const breakfastAllowance =
    startMin !== null && startMin > 0 && startMin <= params.breakfastCutoffMinutes
      ? round2(crew * params.mealAllowanceAmount)
      : 0;
  const dinnerAllowance =
    endMin !== null && endMin >= params.dinnerCutoffMinutes
      ? round2(crew * params.mealAllowanceAmount)
      : 0;

  const overtimeCost =
    totalMinutes !== null &&
    totalMinutes > params.baseJourneyMinutes &&
    input.assistantCount > 0
      ? round2(
          ((totalMinutes - params.baseJourneyMinutes) / 60) *
            params.routeOvertimeHourlyRate *
            input.assistantCount
        )
      : 0;
  const overtimeMinutes =
    totalMinutes !== null && totalMinutes > params.baseJourneyMinutes && input.assistantCount > 0
      ? Math.round(totalMinutes - params.baseJourneyMinutes)
      : 0;

  const totalRouteCost = round2(
    cpkFreightCost +
      fuelCostPerKm +
      baseSalary +
      breakfastAllowance +
      dinnerAllowance +
      overtimeCost
  );

  const deliveryEffectiveness = safeDivide(
    input.invoicedPresale - input.returnAmount,
    input.invoicedPresale
  );
  const capacityPct = safeDivide(input.invoicedPresale, capacity);
  const otif = safeDivide(input.completeDeliveries, input.clientsCount);
  const costPerDelivery = safeDivide(totalRouteCost, input.clientsCount);
  const costPerKm = safeDivide(totalRouteCost, km);
  const revenuePerKm = safeDivide(input.invoicedPresale, km);

  const profitabilityPerKm =
    revenuePerKm !== null && costPerKm !== null ? round2(revenuePerKm - costPerKm) : null;

  let profitabilityStatus: string | null = null;
  if (profitabilityPerKm !== null && km > 0) {
    if (profitabilityPerKm > 1000) profitabilityStatus = "MUY EFICIENTE";
    else if (profitabilityPerKm > 500) profitabilityStatus = "ACEPTABLE";
    else if (profitabilityPerKm > 200) profitabilityStatus = "RIESGO OPERATIVO";
    else profitabilityStatus = "OPERACION POCO RENTABLE";
  }

  const timePerDeliveryMinutes =
    totalMinutes !== null ? safeDivide(totalMinutes, input.clientsCount) : null;
  const boxesDispatched = round2(input.invoicedPresale / params.avgBoxPrice);
  const costPerBoxSent =
    boxesDispatched > 0 ? round2((input.invoicedPresale + totalRouteCost) / boxesDispatched) : null;

  return {
    week,
    capacity,
    totalMinutes,
    cpkFreightCost,
    litersPerKm,
    fuelCostPerKm,
    deliveryEffectiveness,
    capacityPct,
    otif,
    baseSalary,
    breakfastAllowance,
    dinnerAllowance,
    overtimeCost,
    overtimeMinutes,
    totalRouteCost,
    costPerDelivery: costPerDelivery !== null ? round2(costPerDelivery) : null,
    costPerKm: costPerKm !== null ? round2(costPerKm) : null,
    revenuePerKm: revenuePerKm !== null ? round2(revenuePerKm) : null,
    profitabilityPerKm,
    profitabilityStatus,
    timePerDeliveryMinutes:
      timePerDeliveryMinutes !== null ? round2(timePerDeliveryMinutes) : null,
    boxesDispatched,
    costPerBoxSent,
  };
}
