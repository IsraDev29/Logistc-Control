import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";

function downloadAttendanceCsv(rows: Array<Record<string, unknown>>) {
  const headers = ["Colaborador", "Centro / Turno", "Fecha", "Entrada", "Salida", "H. Lab", "H. Extra", "Viáticos", "Estado"];
  const lines = [
    headers.join(","),
    ...rows.map((row) =>
      [
        row.employeeName,
        `${row.center ?? ""} ${row.shift ?? ""}`.trim(),
        row.date,
        row.entryTime,
        row.exitTime,
        row.workedMinutes,
        row.overtimeMinutes,
        row.breakfastAllowance || row.dinnerAllowance ? "Sí" : "No",
        row.status,
      ]
        .map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`)
        .join(",")
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "asistencia-sigol.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export function MetabaseAsistenciaEmbed({
  rows,
}: {
  rows: Array<Record<string, unknown>>;
}) {
  const embedQuery = trpc.metabase.asistencia.useQuery(undefined, { refetchInterval: 8 * 60_000 });
  const embed = embedQuery.data;
  const metabaseHome = embed?.siteUrl || "";

  return (
    <section className="space-y-3 rounded-2xl border border-[#F0C9CB] bg-[#FFFFFF] p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-[18px] font-bold text-[#3B0709]">Asistencia</h3>
          <p className="mt-1 text-[13px] text-[#7A2A2E]">Tablero de Metabase para el reporte de asistencia.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="border-[#F0C9CB] bg-white text-[#3B0709] hover:bg-[#FFF1F1]" onClick={() => downloadAttendanceCsv(rows)}>Exportar Excel</Button>
          {metabaseHome ? (
            <Button asChild className="bg-[#FFCD0E] text-[#3B0709] hover:bg-[#F0BE00]">
              <a href={metabaseHome} target="_blank" rel="noreferrer">Abrir en Metabase</a>
            </Button>
          ) : (
            <Button disabled>Abrir en Metabase</Button>
          )}
        </div>
      </div>

      {embedQuery.isLoading && <p className="text-sm text-[#7A2A2E]">Cargando el tablero de Metabase…</p>}
      {embed && !embed.configured && (
        <p className="rounded-xl bg-[#FFF1F1] p-3 text-sm text-[#7A2A2E]">
          No se ha configurado la clave secreta de incrustación.
        </p>
      )}
      {embed?.configured && embed.embedUrl && (
        <iframe
          title="Tablero de asistencia en Metabase"
          src={embed.embedUrl}
          className="h-[640px] w-full rounded-xl border border-[#F0C9CB] bg-white"
        />
      )}
    </section>
  );
}
