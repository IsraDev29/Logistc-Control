import { describe, expect, it } from "vitest";
import {
  calculateAttendance,
  calculateDeliveryRoute,
  calculateHinoTrip,
  deriveMonthFromIsoDate,
  parseTimeToMinutes,
} from "./formulas";

describe("shared/formulas", () => {
  it("parses HH:mm strictly and rejects Excel dot-decimal typos like 16.28", () => {
    expect(parseTimeToMinutes("06:00")).toBe(360);
    expect(parseTimeToMinutes("16:28")).toBe(16 * 60 + 28);
    expect(parseTimeToMinutes("16.28")).toBeNull();
    expect(parseTimeToMinutes("25:00")).toBeNull();
  });

  it("applies <= 06:00 breakfast and >= 18:00 dinner allowances and clamps overtime >= 0", () => {
    const exactCutoff = calculateAttendance({
      entryTime: "06:00",
      exitTime: "18:00",
      shift: "DIURNO",
    });
    expect(exactCutoff.workedMinutes).toBe(12 * 60);
    expect(exactCutoff.overtimeMinutes).toBe(3 * 60);
    expect(exactCutoff.breakfastAllowance).toBe(true);
    expect(exactCutoff.dinnerAllowance).toBe(true);
    expect(exactCutoff.overtimeCost).toBe(141.24); // 3 * 47.08
    expect(exactCutoff.status).toBe("COMPLETO");

    // Estelí bug regression: worked < 9h must give 0 overtime, never negative
    const shortDay = calculateAttendance({
      entryTime: "08:00",
      exitTime: "15:00",
      shift: "DIURNO",
    });
    expect(shortDay.overtimeMinutes).toBe(0);
    expect(shortDay.overtimeCost).toBe(0);
  });

  it("marks missing exitTime as EN_CURSO with no negative hours and no dinner allowance", () => {
    const inProgress = calculateAttendance({
      entryTime: "05:30",
      exitTime: null,
      shift: "DIURNO",
    });
    expect(inProgress.status).toBe("EN_CURSO");
    expect(inProgress.workedMinutes).toBeNull();
    expect(inProgress.overtimeMinutes).toBe(0);
    expect(inProgress.breakfastAllowance).toBe(true);
    expect(inProgress.dinnerAllowance).toBe(false);
  });

  it("computes Hino-Flete row accurately and derives MES from FECHA", () => {
    const hino = calculateHinoTrip({
      date: "2026-04-01",
      unitType: "Hino",
      km: 132,
      management: "Norte Cross Docking",
      projectedLiters: 50,
      projectedFreightCost: 5000,
      executedFreightCost: 0,
    });
    expect(hino.month).toBe("ABRIL");
    expect(hino.cpk).toBeCloseTo(2088.768, 3);
    expect(hino.gallons).toBeCloseTo(8.8, 3);
    expect(hino.liters).toBeCloseTo(33.3115, 3);
    expect(hino.totalProjected).toBeCloseTo(7109.5, 2);
    expect(hino.savings).toBeCloseTo(3615.32, 2);
    expect(hino.account).toBe("61100010");
    expect(hino.cd).toBe("ESTELI");
    expect(deriveMonthFromIsoDate("2026-06-13")).toBe("JUNIO");
  });

  it("computes Efectividad de Entrega KPIs and fixes FLETE CPK fallback & zero division", () => {
    const jac = calculateDeliveryRoute({
      date: "2026-11-02",
      driverCount: 1,
      assistantCount: 2,
      truckType: "JAC",
      invoicedPresale: 114305,
      clientsCount: 6,
      routeStart: "06:36",
      routeEnd: "13:25",
      km: 70,
      returnAmount: 0,
      completeDeliveries: 6,
    });
    expect(jac.cpkFreightCost).toBeCloseTo(410.13, 2);
    expect(jac.deliveryEffectiveness).toBe(1);
    expect(jac.otif).toBe(1);
    expect(jac.profitabilityStatus).toBe("MUY EFICIENTE");

    // FLETE must not inherit HINO CPK (15.824) and km=0 must not throw NaN/Infinity
    const flete = calculateDeliveryRoute({
      date: "2026-11-02",
      driverCount: 0,
      assistantCount: 0,
      truckType: "FLETE",
      invoicedPresale: 173887,
      clientsCount: 1,
      km: 0,
      externalFreightCost: 4000,
      returnAmount: 0,
      completeDeliveries: 1,
    });
    expect(flete.cpkFreightCost).toBe(4000);
    expect(flete.costPerKm).toBeNull();
    expect(flete.profitabilityPerKm).toBeNull();
    expect(flete.profitabilityStatus).toBeNull();
  });
});
