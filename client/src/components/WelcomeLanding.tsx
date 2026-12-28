export function WelcomeLanding({ onEnter }: { onEnter: () => void }) {
  return (
    <div className="relative flex h-dvh max-h-dvh flex-col overflow-hidden bg-[#ED0209] text-white">
      <img
        src="/marca/fondo-vertical.jpg"
        alt="Fondo rojo de DIANA"
        className="absolute inset-0 h-full w-full object-contain lg:hidden"
      />
      <img
        src="/marca/fondo-horizontal.jpg"
        alt="Fondo rojo de DIANA"
        className="absolute inset-0 hidden h-full w-full object-contain lg:block"
      />

      <section className="sigol-glass-sheet relative z-10 mt-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-5 sm:px-8">
        <h1 className="text-[34px] font-bold leading-tight tracking-tight text-[#3B0709] sm:text-[48px]">
          Bienvenido a SIGOL - DIANA
        </h1>
        <button
          type="button"
          onClick={onEnter}
          className="mt-4 flex h-14 w-full items-center justify-center rounded-full bg-[#FFCD0E] text-[18px] font-bold text-[#3B0709] hover:bg-[#F0BE00] sm:h-16 sm:text-[20px] lg:max-w-md"
        >
          Ingresar
        </button>
      </section>
    </div>
  );
}
