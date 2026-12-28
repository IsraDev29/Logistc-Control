import { useState } from "react";
import { Boxes, Check, ChevronRight, PackageCheck, Truck } from "lucide-react";

const STEPS = ["splash", "welcome", "ready"] as const;

export function WelcomeLanding({ onEnter }: { onEnter: () => void }) {
  const [step, setStep] = useState(0);
  const current = STEPS[step];

  const goNext = () => {
    if (step >= STEPS.length - 1) onEnter();
    else setStep((value) => value + 1);
  };

  return (
    <div className="relative flex h-dvh max-h-dvh flex-col overflow-hidden bg-[#ED0209] text-[#3B0709]">
      {current === "splash" ? (
        <SplashStep onContinue={goNext} onSkip={onEnter} />
      ) : current === "welcome" ? (
        <WelcomeStep onContinue={goNext} onSkip={onEnter} step={step} />
      ) : (
        <ReadyStep onStart={onEnter} onSkip={onEnter} step={step} />
      )}
    </div>
  );
}

function BrandBackdrop() {
  return (
    <>
      <img
        src="/marca/fondo-vertical.jpg"
        alt=""
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15 lg:hidden"
      />
      <img
        src="/marca/fondo-horizontal.jpg"
        alt=""
        className="pointer-events-none absolute inset-0 hidden h-full w-full object-cover opacity-15 lg:block"
      />
    </>
  );
}

function SkipButton({ onSkip }: { onSkip: () => void }) {
  return (
    <button
      type="button"
      onClick={onSkip}
      className="absolute right-4 top-[max(0.85rem,env(safe-area-inset-top))] z-20 inline-flex min-h-11 items-center gap-1 text-[15px] font-bold text-[#8A0208] lg:right-8"
    >
      Saltar
      <ChevronRight className="h-4 w-4" />
    </button>
  );
}

function StepDots({ step }: { step: number }) {
  return (
    <div className="flex items-center justify-center gap-2" aria-hidden="true">
      {STEPS.map((name, index) => (
        <span
          key={name}
          className={`h-2.5 w-2.5 rounded-full ${index === step ? "bg-[#FFCD0E]" : "bg-[#E3B4B6]"}`}
        />
      ))}
    </div>
  );
}

function PrimaryButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[#FFCD0E] text-[18px] font-bold text-[#3B0709] hover:bg-[#F0BE00] lg:h-16 lg:max-w-md lg:text-[20px]"
    >
      {label}
      <ChevronRight className="h-5 w-5" />
    </button>
  );
}

function SplashStep({ onContinue, onSkip }: { onContinue: () => void; onSkip: () => void }) {
  return (
    <section className="relative flex h-full flex-col items-center justify-center px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] text-white">
      <BrandBackdrop />
      <div className="absolute inset-0 bg-[#ED0209]/88" />
      <button
        type="button"
        onClick={onSkip}
        className="absolute right-4 top-[max(0.85rem,env(safe-area-inset-top))] z-20 inline-flex min-h-11 items-center gap-1 text-[15px] font-bold text-white lg:right-8"
      >
        Saltar
        <ChevronRight className="h-4 w-4" />
      </button>
      <div className="relative z-10 flex w-full max-w-xl flex-col items-center text-center">
        <img src="/marca/logo-diana.png" alt="DIANA" className="h-auto w-[min(78vw,340px)] lg:w-[420px]" />
        <h1 className="mt-6 text-[34px] font-bold leading-none tracking-tight lg:text-[52px]">
          SIGOL - <span className="text-[#FFCD0E]">DIANA</span>
        </h1>
        <p className="mt-3 text-[13px] font-bold tracking-[0.18em] text-white lg:text-[15px]">
          SISTEMA DE CONTROL LOGÍSTICO
        </p>
      </div>
      <div className="relative z-10 mt-10 w-full max-w-md">
        <PrimaryButton label="Continuar" onClick={onContinue} />
      </div>
    </section>
  );
}

function WelcomeStep({ onContinue, onSkip, step }: { onContinue: () => void; onSkip: () => void; step: number }) {
  return (
    <section className="relative flex h-full flex-col bg-[#FFF7F7] px-5 pb-[max(1.1rem,env(safe-area-inset-bottom))] pt-[max(3.4rem,env(safe-area-inset-top))] lg:px-10">
      <SkipButton onSkip={onSkip} />
      <div className="mx-auto flex h-full w-full max-w-3xl flex-col">
        <h1 className="text-[40px] font-bold leading-none tracking-tight text-[#3B0709] lg:text-[64px]">¡Bienvenido!</h1>
        <p className="mt-3 max-w-md text-[18px] font-semibold leading-snug text-[#3B0709] lg:text-[24px]">
          Gracias por ser parte de SIGOL - DIANA
        </p>
        <div className="relative mt-5 flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-[28px] bg-[#ED0209] shadow-[0_16px_40px_rgba(59,7,9,0.18)]">
          <img src="/marca/fondo-vertical.jpg" alt="" className="absolute inset-0 h-full w-full object-cover opacity-30 lg:hidden" />
          <img src="/marca/fondo-horizontal.jpg" alt="" className="absolute inset-0 hidden h-full w-full object-cover opacity-30 lg:block" />
          <div className="absolute inset-0 bg-[#ED0209]/55" />
          <img src="/marca/logo-diana.png" alt="DIANA" className="relative z-10 h-auto w-[min(68vw,280px)] lg:w-[340px]" />
        </div>
        <div className="mt-4">
          <StepDots step={step} />
        </div>
        <div className="mt-4 flex justify-center">
          <PrimaryButton label="Continuar" onClick={onContinue} />
        </div>
      </div>
    </section>
  );
}

function ReadyStep({ onStart, onSkip, step }: { onStart: () => void; onSkip: () => void; step: number }) {
  return (
    <section className="relative flex h-full flex-col bg-[#FFF7F7] px-5 pb-[max(1.1rem,env(safe-area-inset-bottom))] pt-[max(3.4rem,env(safe-area-inset-top))] lg:px-10">
      <SkipButton onSkip={onSkip} />
      <div className="mx-auto flex h-full w-full max-w-3xl flex-col items-center text-center">
        <div className="relative mt-2 flex h-24 w-24 items-center justify-center rounded-full bg-[#FFCD0E] shadow-[0_12px_28px_rgba(59,7,9,0.16)] lg:h-28 lg:w-28">
          <Check className="h-12 w-12 text-white lg:h-14 lg:w-14" strokeWidth={3} />
        </div>
        <h1 className="mt-5 text-[40px] font-bold leading-none tracking-tight text-[#3B0709] lg:text-[64px]">¡Listo!</h1>
        <p className="mt-3 max-w-md text-[18px] font-semibold leading-snug text-[#3B0709] lg:text-[22px]">
          Ahora estás listo para usar SIGOL - DIANA
        </p>
        <div className="mt-6 grid w-full max-w-lg grid-cols-3 gap-3">
          {[
            { icon: Truck, label: "Distribución" },
            { icon: Boxes, label: "Bodega" },
            { icon: PackageCheck, label: "Reportes" },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-[#F0C9CB] bg-white px-2 py-4 shadow-[0_10px_24px_rgba(59,7,9,0.08)]">
              <item.icon className="mx-auto h-7 w-7 text-[#ED0209]" />
              <p className="mt-2 text-[12px] font-bold text-[#3B0709] lg:text-[14px]">{item.label}</p>
            </div>
          ))}
        </div>
        <div className="mt-auto w-full pt-5">
          <StepDots step={step} />
          <div className="mt-4 flex justify-center">
            <PrimaryButton label="Comenzar" onClick={onStart} />
          </div>
        </div>
      </div>
    </section>
  );
}
