export function WelcomeLanding({ onEnter }: { onEnter: () => void }) {
  return (
    <div className="sigol-patio flex h-dvh max-h-dvh flex-col overflow-hidden text-[#1B242C]">
      <header className="sigol-glass-header relative z-10 flex shrink-0 items-center justify-between px-4 py-3 sm:px-6">
        <p className="text-[13px] font-bold tracking-tight">SIGOL · DIANA</p>
        <p className="text-[12px] font-semibold text-[#3E4A54]">Nicaragua</p>
      </header>

      <div className="relative min-h-0 flex-1">
        <img
          src="/landing/bodegas-diana-esteli.jpg"
          alt="Mapa de las bodegas de distribución DIANA en Estelí, sobre la carretera a Miraflor"
          className="absolute inset-0 h-full w-full object-cover"
        />

        <div className="relative z-10 flex h-full flex-col justify-end gap-3 p-3 sm:p-6 lg:flex-row lg:items-end lg:justify-between lg:p-8">
          <section className="sigol-glass-sheet w-full max-w-md rounded-3xl p-4 sm:p-6">
            <h1 className="text-[28px] font-bold leading-none tracking-tight sm:text-[36px]">SIGOL · DIANA</h1>
            <p className="mt-3 text-[14px] leading-snug text-[#3E4A54] sm:text-[16px]">
              Asistencia, Hino-Flete, efectividad de entrega y plan de reparto.
            </p>
            <p className="mt-2 text-[13px] font-semibold text-[#1B242C]">Sedes en Managua y Estelí</p>
            <button
              type="button"
              onClick={onEnter}
              className="mt-4 flex h-12 w-full items-center justify-center rounded-xl bg-[#D9920B] text-[14px] font-bold text-[#1B242C] hover:bg-[#C4840A]"
            >
              Ingresar
            </button>
          </section>

          <figure className="sigol-glass-sheet hidden w-64 overflow-hidden rounded-2xl lg:block">
            <img
              src="/landing/industrias-diana-managua.jpg"
              alt="Mapa de Industrias Diana en Managua, operada por Productos Diana"
              className="h-40 w-full object-cover"
            />
            <figcaption className="px-3 py-2 text-[12px] font-semibold text-[#1B242C]">
              Industrias Diana, Managua
            </figcaption>
          </figure>
        </div>

        <p className="absolute right-3 top-3 z-10 rounded-md bg-[#F7F4EE] px-2 py-1 text-[11px] font-semibold text-[#1B242C]">
          Bodegas DIANA, Estelí · © OpenStreetMap contributors
        </p>
      </div>
    </div>
  );
}
