export function WelcomeLanding({ onEnter }: { onEnter: () => void }) {
  return (
    <div className="relative h-dvh max-h-dvh overflow-hidden bg-[#1B242C] text-[#1B242C]">
      <img
        src="/landing/collage-b.png"
        alt="Collage de la marca DIANA con productos y el letrero"
        className="absolute inset-0 h-full w-full object-cover object-center"
      />
      <img
        src="/landing/collage-a.png"
        alt="Franja de la marca DIANA con productos y frases"
        className="absolute inset-x-0 top-0 h-[36%] w-full object-cover object-top lg:h-[48%]"
      />

      <section className="sigol-glass-sheet absolute inset-x-0 bottom-0 z-10 rounded-t-3xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-5 sm:px-8 sm:pt-6 lg:inset-x-auto lg:bottom-8 lg:left-8 lg:right-8 lg:rounded-3xl lg:px-8">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-[#1B242C] sm:text-[36px]">
          Bienvenido a SIGOL - DIANA
        </h1>
        <button
          type="button"
          onClick={onEnter}
          className="mt-4 flex h-12 w-full items-center justify-center rounded-xl bg-[#D9920B] text-[16px] font-bold text-[#1B242C] hover:bg-[#C4840A] lg:max-w-sm"
        >
          Ingresar
        </button>
      </section>
    </div>
  );
}
