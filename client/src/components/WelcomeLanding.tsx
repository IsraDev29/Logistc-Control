export function WelcomeLanding({ onEnter }: { onEnter: () => void }) {
  return (
    <div className="flex h-dvh max-h-dvh flex-col overflow-hidden bg-[#1B242C] text-[#1B242C]">
      <div className="flex min-h-0 flex-1 items-center justify-center px-2 pt-2">
        <img
          src="/landing/collage-b.png"
          alt="Collage vertical de la marca DIANA"
          className="h-full w-full object-contain lg:hidden"
        />
        <img
          src="/landing/collage-a.png"
          alt="Collage horizontal de la marca DIANA"
          className="hidden h-full w-full object-contain lg:block"
        />
      </div>

      <section className="z-10 shrink-0 border-t border-[#D5D0C6] bg-[#F7F4EE] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-8 sm:pt-5">
        <h1 className="text-[32px] font-bold leading-tight tracking-tight text-[#1B242C] sm:text-[44px]">
          Bienvenido a SIGOL - DIANA
        </h1>
        <button
          type="button"
          onClick={onEnter}
          className="mt-4 flex h-14 w-full items-center justify-center rounded-xl bg-[#D9920B] text-[18px] font-bold text-[#1B242C] hover:bg-[#C4840A] sm:h-16 sm:text-[20px]"
        >
          Ingresar
        </button>
      </section>
    </div>
  );
}
