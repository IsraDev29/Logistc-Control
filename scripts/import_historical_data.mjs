import { readFileSync } from "node:fs";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../generated/prisma/index.js";

const preparedPath = process.argv[2] ?? "/tmp/logistics-historical-import.json";
const prepared = JSON.parse(readFileSync(preparedPath, "utf8"));
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL no está configurada.");

const prisma = new PrismaClient({
  adapter: new PrismaNeon({ connectionString }),
  log: ["error"],
});

async function insertBatches(model, rows, batchSize = 300) {
  let count = 0;
  for (let index = 0; index < rows.length; index += batchSize) {
    const result = await model.createMany({
      data: rows.slice(index, index + batchSize),
      skipDuplicates: true,
    });
    count += result.count;
  }
  return count;
}

try {
  const before = {
    employees: await prisma.employee.count(),
    attendance: await prisma.attendanceRecord.count(),
    hinoTrips: await prisma.hinoTrip.count(),
  };

  const employeesCreated = await insertBatches(prisma.employee, prepared.employees, 250);
  const employees = await prisma.employee.findMany({
    select: { id: true, code: true, center: true },
  });
  const employeeIds = new Map(employees.map((employee) => [`${employee.center}:${employee.code}`, employee.id]));

  const rateParam = await prisma.parameter.findUnique({
    where: { key: "tarifa_hora_extra" },
    select: { value: true },
  });
  const overtimeHourlyRate = rateParam?.value ?? 47.08;
  const attendanceRows = prepared.attendance.map((row) => {
    const employeeId = row.employeeId ?? employeeIds.get(`${row.center}:${row.employeeCode}`);
    if (!Number.isInteger(employeeId)) {
      throw new Error(`No se pudo resolver empleado ${row.center}:${row.employeeCode}`);
    }
    return {
      employeeId,
      employeeCode: row.employeeCode,
      employeeName: row.employeeName,
      jobTitle: row.jobTitle,
      center: row.center,
      shift: row.shift,
      date: row.date,
      entryTime: row.entryTime,
      exitTime: row.exitTime,
      workedMinutes: row.workedMinutes,
      baseMinutes: row.baseMinutes,
      overtimeMinutes: row.overtimeMinutes,
      breakfastAllowance: row.breakfastAllowance,
      dinnerAllowance: row.dinnerAllowance,
      overtimeCost: Math.round(((row.overtimeMinutes / 60) * overtimeHourlyRate + Number.EPSILON) * 100) / 100,
      status: row.status,
      observations: row.observations,
      clientSyncId: row.clientSyncId,
      createdBy: "Importación histórica desde Excel",
      updatedBy: "Importación histórica desde Excel",
    };
  });

  const attendanceCreated = await insertBatches(prisma.attendanceRecord, attendanceRows, 300);
  const hinoRows = prepared.hinoTrips.map(({ sourceFile, sourceSheet, sourceRow, ...row }) => row);
  const hinoCreated = await insertBatches(prisma.hinoTrip, hinoRows, 250);

  const [after, attendanceByCenter, attendanceByStatus, hinoByCenter, attendanceRange, hinoRange, unresolvedEmployeeLinks] = await Promise.all([
    Promise.all([
      prisma.employee.count(),
      prisma.attendanceRecord.count(),
      prisma.hinoTrip.count(),
    ]),
    prisma.attendanceRecord.groupBy({ by: ["center"], _count: { _all: true } }),
    prisma.attendanceRecord.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.hinoTrip.groupBy({ by: ["cd"], _count: { _all: true } }),
    prisma.attendanceRecord.aggregate({ _min: { date: true }, _max: { date: true } }),
    prisma.hinoTrip.aggregate({ _min: { date: true }, _max: { date: true } }),
    prisma.attendanceRecord.count({ where: { employeeId: { lt: 0 } } }),
  ]);

  console.log(JSON.stringify({
    source: prepared.summary,
    before,
    inserted: {
      employees: employeesCreated,
      attendance: attendanceCreated,
      hinoTrips: hinoCreated,
    },
    databaseTotals: {
      employees: after[0],
      attendance: after[1],
      hinoTrips: after[2],
      attendanceByCenter: attendanceByCenter.map((row) => ({ center: row.center, count: row._count._all })),
      attendanceByStatus: attendanceByStatus.map((row) => ({ status: row.status, count: row._count._all })),
      hinoByCenter: hinoByCenter.map((row) => ({ center: row.cd, count: row._count._all })),
      attendanceRange: attendanceRange._min.date && attendanceRange._max.date ? [attendanceRange._min.date, attendanceRange._max.date] : null,
      hinoRange: hinoRange._min.date && hinoRange._max.date ? [hinoRange._min.date, hinoRange._max.date] : null,
      attendanceRowsWithUnresolvedEmployeeIdentity: unresolvedEmployeeLinks,
    },
    overtimeHourlyRateUsed: overtimeHourlyRate,
  }, null, 2));
} finally {
  await prisma.$disconnect();
}
