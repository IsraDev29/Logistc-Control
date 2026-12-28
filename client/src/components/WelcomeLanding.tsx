import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";

const STEPS = ["splash", "welcome", "control", "ready"] as const;
const ONBOARDING_DOTS = ["welcome", "control", "ready"] as const;

export function WelcomeLanding({ onEnter }: { onEnter: () => void }) {
  const [step, setStep] = useState(0);
  const current = STEPS[step];

  const goNext = useCallback(() => {
    setStep((value) => (value >= STEPS.length - 1 ? value : value + 1));
  }, []);

  return (
    <div className="sigol-intro relative flex min-h-dvh items-stretch justify-center overflow-hidden bg-[#8A0208] lg:items-center lg:bg-[#5c0206] lg:px-6 lg:py-4">
      <div
        className={`sigol-intro-canvas relative flex h-dvh w-full flex-col overflow-hidden lg:h-[min(844px,calc(100dvh-2rem))] lg:w-[390px] lg:rounded-[32px] lg:shadow-[0_24px_60px_rgba(0,0,0,0.35)] ${
          current === "splash" ? "bg-[#ED0209] text-white" : "bg-[#FFF6F4] text-[#3B0709]"
        }`}
      >
        {current === "splash" ? (
          <SplashStep onContinue={goNext} />
        ) : current === "welcome" ? (
          <WelcomeStep onContinue={goNext} onSkip={onEnter} />
        ) : current === "control" ? (
          <ControlStep onContinue={goNext} onSkip={onEnter} />
        ) : (
          <ReadyStep onStart={onEnter} />
        )}
      </div>
    </div>
  );
}

function SkipButton({ onSkip }: { onSkip: () => void }) {
  return (
    <button
      type="button"
      onClick={onSkip}
      className="absolute right-5 top-[max(0.85rem,env(safe-area-inset-top))] z-20 inline-flex min-h-11 items-center gap-0.5 text-[15px] font-semibold text-[#ED0209]"
    >
      Saltar
      <ChevronRight className="h-4 w-4" strokeWidth={2.4} />
    </button>
  );
}

function StepDots({ active }: { active: (typeof ONBOARDING_DOTS)[number] }) {
  return (
    <div className="flex items-center justify-center gap-2" aria-hidden="true">
      {ONBOARDING_DOTS.map((name) => (
        <span
          key={name}
          className={`h-2.5 w-2.5 rounded-full ${name === active ? "bg-[#FFCD0E]" : "bg-[#C9A8AA]"}`}
        />
      ))}
    </div>
  );
}

function AmberButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#FFCD0E] text-[18px] font-bold text-[#3B0709] shadow-[0_10px_22px_rgba(59,7,9,0.16)] hover:bg-[#F0BE00]"
    >
      {label}
      <ChevronRight className="h-5 w-5" strokeWidth={2.6} />
    </button>
  );
}

function SplashStep({ onContinue }: { onContinue: () => void }) {
  const onContinueRef = useRef(onContinue);
  onContinueRef.current = onContinue;

  useEffect(() => {
    const timer = window.setTimeout(() => onContinueRef.current(), 2400);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <section className="relative flex h-full flex-col overflow-hidden bg-[#ED0209] text-white">
      <img
        src="/marca/figma/splash-fondo.jpg"
        alt=""
        className="absolute inset-0 h-full w-full object-cover object-center"
      />
      <div className="pointer-events-none absolute inset-x-0 top-[47%] z-10 px-6 text-center">
        <h1 className="text-[28px] font-extrabold italic leading-none tracking-tight text-white">
          SIGOL - <span className="text-[#FFCD0E]">DIANA</span>
        </h1>
        <p className="mt-1.5 text-[10px] font-bold tracking-[0.18em] text-white">SISTEMA DE CONTROL LOGÍSTICO</p>
      </div>
      <button
        type="button"
        onClick={onContinue}
        className="absolute inset-0 z-20"
        aria-label="Continuar"
      />
    </section>
  );
}

function WelcomeStep({ onContinue, onSkip }: { onContinue: () => void; onSkip: () => void }) {
  return (
    <section className="relative flex h-full flex-col overflow-hidden bg-[#FBF0EE]">
      <SkipButton onSkip={onSkip} />
      <div className="absolute inset-x-0 bottom-0 h-[24%] bg-[#C40108]" />
      <img
        src="/marca/figma/bienvenida-fondo.jpg"
        alt="Camión DIANA frente al almacén"
        className="absolute left-0 top-[18%] w-full object-contain object-top"
      />
      <div className="pointer-events-none absolute inset-x-0 top-[18%] z-[1] h-16 bg-gradient-to-b from-[#FBF0EE] to-transparent" />
      <div className="relative z-10 px-6 pt-[max(3.4rem,calc(env(safe-area-inset-top)+2.2rem))]">
        <h1 className="text-[40px] font-extrabold leading-none tracking-tight text-[#2A0709]">¡Bienvenido!</h1>
        <p className="mt-3 max-w-[16rem] text-[18px] font-semibold leading-snug text-[#3B0709]">
          Gracias por ser parte
          <br />
          de SIGOL - DIANA
        </p>
      </div>
      <div className="relative z-10 mt-auto px-8 pb-[max(1.35rem,env(safe-area-inset-bottom))] pt-6">
        <StepDots active="welcome" />
        <div className="mt-4">
          <AmberButton label="Continuar" onClick={onContinue} />
        </div>
      </div>
    </section>
  );
}

function ControlStep({ onContinue, onSkip }: { onContinue: () => void; onSkip: () => void }) {
  return (
    <section className="relative flex h-full flex-col overflow-hidden bg-[#FFF4F2] px-6 pb-[max(1.35rem,env(safe-area-inset-bottom))] pt-[max(3.4rem,calc(env(safe-area-inset-top)+2.1rem))]">
      <SkipButton onSkip={onSkip} />
      <div className="flex min-h-0 flex-1 flex-col items-center">
        <img
          src="/marca/figma/control-ilustracion.jpg"
          alt=""
          className="mt-1 h-auto w-[min(88vw,328px)] object-contain"
        />
        <h1 className="mt-2 text-[32px] font-extrabold leading-none tracking-tight text-[#2A0709]">Control Total</h1>
        <p className="mt-3 max-w-[18rem] text-center text-[16px] font-semibold leading-snug text-[#3B0709]">
          Monitorea rutas, almacén
          <br />
          y distribución en un solo lugar.
        </p>
        <div className="mt-6 grid w-full max-w-[320px] grid-cols-3 gap-3">
          {[
            { src: "/marca/figma/icono-distribucion.png", label: "Distribución" },
            { src: "/marca/figma/icono-bodega.png", label: "Bodega" },
            { src: "/marca/figma/icono-reportes.png", label: "Reportes" },
          ].map((item) => (
            <div key={item.label} className="flex flex-col items-center">
              <div className="flex h-[72px] w-[72px] items-center justify-center overflow-hidden rounded-[18px] bg-[#F8D5D4] shadow-[0_8px_18px_rgba(59,7,9,0.08)]">
                <img src={item.src} alt="" className="h-[72px] w-[72px] object-cover" />
              </div>
              <p className="mt-2 text-[12px] font-semibold text-[#3B0709]">{item.label}</p>
            </div>
          ))}
        </div>
        <div className="mt-auto w-full pt-5">
          <StepDots active="control" />
          <div className="mt-4">
            <AmberButton label="Siguiente" onClick={onContinue} />
          </div>
        </div>
      </div>
    </section>
  );
}

function ReadyStep({ onStart }: { onStart: () => void }) {
  return (
    <section className="relative flex h-full flex-col overflow-hidden bg-[#FFF6F3]">
      <div className="relative z-10 flex flex-col items-center px-6 pt-[max(3.2rem,calc(env(safe-area-inset-top)+2rem))] text-center">
        <img src="/marca/figma/listo-check.png" alt="" className="h-auto w-[148px]" />
        <h1 className="mt-2 text-[40px] font-extrabold leading-none tracking-tight text-[#2A0709]">¡Listo!</h1>
        <p className="mt-3 max-w-[16rem] text-[18px] font-semibold leading-snug text-[#3B0709]">
          Ahora estás listo para
          <br />
          usar SIGOL - DIANA
        </p>
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <img
          src="/marca/figma/listo-dispositivos.jpg"
          alt=""
          className="absolute inset-x-0 bottom-[4.6rem] w-full object-contain object-bottom"
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[#FFF6F3] to-transparent" />
      </div>
      <div className="absolute inset-x-0 bottom-0 z-10 bg-[#C40108] px-8 pb-[max(1.35rem,env(safe-area-inset-bottom))] pt-4">
        <AmberButton label="Comenzar" onClick={onStart} />
      </div>
    </section>
  );
}
