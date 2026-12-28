import { Button } from "@/components/ui/button";
import { useRef } from "react";

export function TablePagination({ page, onPageChange, hasNext, loading = false }: {
  page: number;
  onPageChange: (page: number) => void;
  hasNext: boolean;
  loading?: boolean;
}) {
  const anchor = useRef<HTMLDivElement>(null);
  const changePage = (next: number) => {
    if (next < 0 || next === page) return;
    onPageChange(next);
    anchor.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return <>
    <div ref={anchor} className="scroll-mt-20" />
    <div className="sticky top-[76px] z-10 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D5D0C6] bg-[#F7F4EE] px-3 py-2 shadow-sm print:hidden">
      <span className="text-xs font-semibold text-[#3E4A54]">Página {page + 1}</span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={page === 0 || loading} onClick={() => changePage(page - 1)}>Anterior</Button>
        <Button variant="outline" size="sm" disabled={!hasNext || loading} onClick={() => changePage(page + 1)}>Siguiente</Button>
      </div>
    </div>
  </>;
}
