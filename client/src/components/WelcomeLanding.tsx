export function WelcomeLanding({ onEnter }: { onEnter: () => void }) {
  return (
    <div className="relative flex h-dvh max-h-dvh flex-col overflow-hidden bg-[#1B242C] text-[#1B242C]">
      <div className="relative min-h-0 flex-1 lg:absolute lg:inset-0">
        <img
          src="/landing/bodega-fachada.png"
          alt="Fachada de la bodega DIANA con el letrero de la marca"
          className="h-full w-full object-cover object-[center_42%] lg:object-[center_30%]"
        />
        <div className="absolute inset-x-0 bottom-0 hidden h-2/5 bg-gradient-to-t from-[#1B242C]/55 to-transparent lg:block" />
      </div>

      <div className="relative z-10 flex w-full shrink-0 flex-col gap-3 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-6 lg:mt-auto lg:flex-row lg:items-end lg:justify-between lg:p-8">
        <section className="sigol-glass-sheet w-full max-w-lg rounded-3xl p-4 sm:p-6">
          <img
            src="/landing/bodega-aerea.png"
            alt="Vista aérea de la bodega DIANA"
            className="mb-4 h-24 w-full rounded-2xl object-cover object-center sm:h-28 lg:hidden"
          />
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-[#1B242C] sm:text-[36px]">
            Bienvenido a SIGOL - DIANA
          </h1>
          <button
            type="button"
            onClick={onEnter}
            className="mt-4 flex h-12 w-full items-center justify-center rounded-xl bg-[#D9920B] text-[16px] font-bold text-[#1B242C] hover:bg-[#C4840A] sm:w-auto sm:min-w-44 sm:px-8"
          >
            Ingresar
          </button>
        </section>

        <figure className="sigol-glass-sheet hidden w-72 overflow-hidden rounded-3xl lg:block">
          <img
            src="/landing/bodega-aerea.png"
            alt="Vista aérea de la bodega DIANA"
            className="h-52 w-full object-cover object-center"
          />
        </figure>
      </div>
    </div>
  );
}
