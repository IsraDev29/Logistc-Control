export function WelcomeLanding({ onEnter }: { onEnter: () => void }) {
  return (
    <div className="sigol-patio flex h-dvh max-h-dvh flex-col overflow-hidden text-[#1B242C]">
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:gap-4 sm:p-5 lg:flex-row lg:items-center lg:gap-8 lg:p-8">
        <img
          src="/landing/collage-b.png"
          alt="Collage de la marca DIANA con productos y el letrero"
          className="min-h-0 w-full flex-1 object-contain object-center lg:h-full lg:w-auto lg:max-w-[46%]"
        />

        <div className="flex w-full shrink-0 flex-col gap-3 lg:min-w-0 lg:flex-1 lg:gap-5">
          <img
            src="/landing/collage-a.png"
            alt="Franja de la marca DIANA con productos y frases"
            className="h-20 w-full object-contain object-center sm:h-24 lg:h-auto lg:max-h-52"
          />
          <section className="sigol-glass-sheet rounded-3xl p-4 sm:p-6">
            <h1 className="text-[28px] font-bold leading-tight tracking-tight text-[#1B242C] lg:text-[36px]">
              Bienvenido a SIGOL - DIANA
            </h1>
            <button
              type="button"
              onClick={onEnter}
              className="mt-4 flex h-12 w-full items-center justify-center rounded-xl bg-[#D9920B] text-[16px] font-bold text-[#1B242C] hover:bg-[#C4840A]"
            >
              Ingresar
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
