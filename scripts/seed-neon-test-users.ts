import "dotenv/config";
import { PrismaClient, type Prisma } from "@prisma/client";

const testUsers = {
  admin: {
    openId: "cred:ADM-001",
    name: "Admin Sistema",
    employeeCode: "ADM-001",
    email: "admin@logistics.local",
    loginMethod: "credentials",
    teamRole: "admin",
    role: "admin",
    center: "MANAGUA",
    jobTitle: "Administrador General",
    shift: "DIURNO",
    isActive: true,
  },
  auditor: {
    openId: "cred:AUD-001",
    name: "María Torres",
    employeeCode: "AUD-001",
    email: "auditoria@logistics.local",
    loginMethod: "credentials",
    teamRole: "auditor",
    role: "auditor",
    center: "MANAGUA",
    jobTitle: "Auditor Operativo",
    shift: "DIURNO",
    isActive: true,
  },
  employee: {
    openId: "cred:1006440",
    name: "ERVIN ANTONIO PEREZ",
    employeeCode: "1006440",
    email: null,
    loginMethod: "credentials",
    teamRole: "member",
    role: "user",
    center: "ALMACEN",
    jobTitle: "Auxiliar de Reparto",
    shift: "DIURNO",
    isActive: true,
  },
} as const satisfies Record<string, Prisma.UserCreateManyInput>;

const requested = process.argv.slice(2).filter((arg) => arg !== "--");
const selected = requested.filter((key): key is keyof typeof testUsers => key in testUsers);
if (selected.length === 0 || selected.length !== requested.length) {
  console.error("Uso: pnpm db:seed:test-users -- admin auditor employee (elige una o más cuentas)");
  process.exitCode = 2;
} else {
  const prisma = new PrismaClient();
  try {
    const result = await prisma.user.createMany({
      data: selected.map((key) => testUsers[key]),
      skipDuplicates: true,
    });
    console.log(`Cuentas solicitadas: ${selected.length}; nuevas insertadas: ${result.count}.`);
    console.log("Los registros que ya existían se conservaron sin cambios.");
  } finally {
    await prisma.$disconnect();
  }
}
