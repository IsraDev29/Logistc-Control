import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";

const STEPS = ["splash", "welcome", "control", "ready"] as const;
const ONBOARDING_DOTS = ["welcome", "control", "ready"] as const;
const DESKTOP_DOTS = ["welcome", "control", "ready", "login"] as const;

function useDesktopLayout() {
  const [desktop, setDesktop] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : false,
  );

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const sync = () => setDesktop(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  return desktop;
}

export function WelcomeLanding({ onEnter }: { onEnter: () => void }) {
  const desktop = useDesktopLayout();
  const [step, setStep] = useState(0);
  const current = STEPS[step];

  const goNext = useCallback(() => {
    setStep((value) => (value >= STEPS.length - 1 ? value : value + 1));
  }, []);

  useEffect(() => {
    if (desktop && current === "ready") onEnter();
  }, [desktop, current, onEnter]);

  if (desktop) {
    return (
      <div className="sigol-intro min-h-dvh overflow-hidden bg-[#C40108] text-[#3B0709]">
        {current === "splash" ? (
          <DesktopSplash onContinue={goNext} />
        ) : current === "welcome" ? (
          <DesktopWelcome onContinue={goNext} />
        ) : (
          <DesktopModules onContinue={onEnter} />
        )}
      </div>
    );
  }

  return (
    <div className="sigol-intro relative flex min-h-dvh items-stretch justify-center overflow-hidden bg-[#8A0208]">
      <div
        className={`sigol-intro-canvas relative flex h-dvh w-full flex-col overflow-hidden ${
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

function DesktopDots({ active }: { active: (typeof DESKTOP_DOTS)[number] }) {
  return (
    <div className="flex items-center gap-2" aria-hidden="true">
      {DESKTOP_DOTS.map((name) => (
        <span
          key={name}
          className={`h-2.5 w-2.5 rounded-full ${name === active ? "bg-[#ED0209]" : "bg-[#E4C8C6]"}`}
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

function DesktopAmberButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-12 min-w-[168px] items-center justify-center gap-2 rounded-full bg-[#FFCD0E] px-7 text-[16px] font-bold text-[#3B0709] shadow-[0_10px_22px_rgba(59,7,9,0.16)] hover:bg-[#F0BE00]"
    >
      {label}
      <ChevronRight className="h-5 w-5" strokeWidth={2.6} />
    </button>
  );
}

function DesktopBrandHeader() {
  return (
    <header className="relative z-20 flex items-center gap-3 px-10 pt-8">
      <img src="/marca/logo-diana.png" alt="DIANA" className="h-12 w-auto" />
      <div>
        <p className="text-[22px] font-extrabold leading-none tracking-tight text-[#2A0709]">
          SIGOL - <span className="text-[#ED0209]">DIANA</span>
        </p>
        <p className="mt-1 text-[10px] font-bold tracking-[0.16em] text-[#7A2A2E]">SISTEMA DE CONTROL LOGÍSTICO</p>
      </div>
    </header>
  );
}

function DesktopGoldCorner() {
  return (
    <svg className="pointer-events-none absolute left-0 top-0 z-10 h-28 w-44" viewBox="0 0 176 112" aria-hidden="true">
      <path d="M0 0 H118 C 78 18, 42 46, 0 92 Z" fill="#FFCD0E" />
      <path d="M0 0 H86 C 54 16, 28 40, 0 74 Z" fill="#F0B429" />
    </svg>
  );
}

function DesktopGoldWave() {
  return (
    <svg className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-28 w-full" viewBox="0 0 1440 112" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 58 C 220 18, 420 92, 720 54 C 980 22, 1180 78, 1440 36 L 1440 112 L 0 112 Z" fill="#FFCD0E" />
      <path d="M0 78 C 260 42, 500 104, 780 70 C 1040 40, 1220 92, 1440 58 L 1440 112 L 0 112 Z" fill="#F0B429" />
    </svg>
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

function DesktopSplash({ onContinue }: { onContinue: () => void }) {
  const onContinueRef = useRef(onContinue);
  onContinueRef.current = onContinue;

  useEffect(() => {
    const timer = window.setTimeout(() => onContinueRef.current(), 2400);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <section className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-[#D40108] text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(255,255,255,0.08),transparent_42%),linear-gradient(180deg,#e1060d_0%,#c40108_100%)]" />
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 0 C 180 70, 310 20, 470 0 L 0 0 Z" fill="#FFCD0E" />
        <path d="M0 0 C 140 48, 250 18, 360 0 L 0 0 Z" fill="#F0B429" />
        <path d="M0 760 C 240 700, 420 860, 720 790 C 980 730, 1180 840, 1440 760 L 1440 900 L 0 900 Z" fill="#B40108" />
        <path d="M0 820 C 260 760, 480 900, 760 840 C 1020 786, 1220 880, 1440 820 L 1440 900 L 0 900 Z" fill="#FFCD0E" />
        <path d="M0 860 C 280 820, 520 910, 820 870 C 1080 836, 1260 900, 1440 860 L 1440 900 L 0 900 Z" fill="#F0B429" />
      </svg>
      <div className="relative z-10 flex flex-col items-center px-8 text-center">
        <img src="/marca/logo-diana.png" alt="DIANA" className="h-auto w-[280px] drop-shadow-[0_12px_24px_rgba(90,0,4,0.28)]" />
        <h1 className="mt-6 text-[42px] font-extrabold leading-none tracking-tight">
          SIGOL - <span className="text-[#FFCD0E]">DIANA</span>
        </h1>
        <p className="mt-3 text-[13px] font-bold tracking-[0.22em]">SISTEMA DE CONTROL LOGÍSTICO</p>
        <div className="sigol-splash-spinner mt-10" aria-hidden="true" />
        <p className="mt-4 text-[15px] font-semibold text-white/90">Cargando sistema...</p>
      </div>
      <button type="button" onClick={onContinue} className="absolute inset-0 z-20" aria-label="Continuar" />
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

function DesktopWelcome({ onContinue }: { onContinue: () => void }) {
  return (
    <section className="relative flex min-h-dvh flex-col overflow-hidden bg-[#FFF7F4]">
      <DesktopGoldCorner />
      <DesktopBrandHeader />
      <div className="relative z-10 grid min-h-0 flex-1 grid-cols-[minmax(320px,0.92fr)_1.08fr] items-center gap-8 px-12 pb-28 pt-6">
        <div className="max-w-[34rem]">
          <h1 className="text-[56px] font-extrabold leading-none tracking-tight text-[#2A0709]">¡Bienvenido!</h1>
          <p className="mt-5 max-w-[28rem] text-[20px] font-semibold leading-snug text-[#3B0709]">
            Un sistema diseñado para optimizar la gestión de nuestra distribución y bodega.
          </p>
          <div className="mt-8 border-l-4 border-[#FFCD0E] pl-4">
            <p className="text-[18px] font-semibold leading-snug text-[#3B0709]">
              Juntos, hacemos
              <br />
              que la operación llegue <span className="text-[#ED0209]">más lejos.</span>
            </p>
          </div>
        </div>
        <div className="relative overflow-hidden rounded-[28px] shadow-[0_18px_40px_rgba(59,7,9,0.16)]">
          <img
            src="/marca/figma/pc-camion.jpg"
            alt="Camión DIANA frente al almacén"
            className="h-auto w-full object-cover object-center"
          />
        </div>
      </div>
      <DesktopGoldWave />
      <div className="absolute inset-x-0 bottom-8 z-20 flex items-center justify-between px-12">
        <DesktopDots active="welcome" />
        <DesktopAmberButton label="Siguiente" onClick={onContinue} />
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

function DesktopModules({ onContinue }: { onContinue: () => void }) {
  const cards = [
    { src: "/marca/figma/icono-distribucion.png", title: "Distribución", copy: "Monitorea rutas y seguimiento de entregas." },
    { src: "/marca/figma/icono-bodega.png", title: "Bodega", copy: "Controla inventario y movimientos." },
    { src: "/marca/figma/icono-reportes.png", title: "Reportes", copy: "Accede a estadísticas y reportes actualizados." },
  ];

  return (
    <section className="relative flex min-h-dvh flex-col overflow-hidden bg-[#FFF7F4]">
      <DesktopBrandHeader />
      <div className="relative z-10 grid min-h-0 flex-1 grid-cols-[1.15fr_0.85fr] items-center gap-8 px-12 pb-28 pt-4">
        <div>
          <h1 className="text-[40px] font-extrabold leading-tight tracking-tight text-[#2A0709]">
            ¿Qué puedes hacer en <span className="text-[#ED0209]">SIGOL</span>?
          </h1>
          <p className="mt-3 max-w-[34rem] text-[18px] font-semibold text-[#3B0709]">
            Gestiona, controla y toma decisiones con información en tiempo real.
          </p>
          <div className="mt-8 grid max-w-[40rem] grid-cols-3 gap-4">
            {cards.map((card) => (
              <article key={card.title} className="rounded-[22px] bg-white px-4 py-5 text-center shadow-[0_12px_28px_rgba(59,7,9,0.08)]">
                <div className="mx-auto flex h-[72px] w-[72px] items-center justify-center overflow-hidden rounded-[18px] bg-[#F8D5D4]">
                  <img src={card.src} alt="" className="h-[72px] w-[72px] object-cover" />
                </div>
                <h2 className="mt-3 text-[16px] font-extrabold text-[#2A0709]">{card.title}</h2>
                <p className="mt-2 text-[13px] font-semibold leading-snug text-[#7A2A2E]">{card.copy}</p>
              </article>
            ))}
          </div>
        </div>
        <div className="relative h-[min(58vh,480px)] overflow-hidden rounded-[28px] shadow-[0_18px_40px_rgba(59,7,9,0.16)]">
          <img src="/marca/figma/pc-cajas.jpg" alt="Cajas DIANA en el patio" className="h-full w-full object-cover object-center" />
        </div>
      </div>
      <DesktopGoldWave />
      <div className="absolute inset-x-0 bottom-8 z-20 flex items-center justify-between px-12">
        <DesktopDots active="control" />
        <DesktopAmberButton label="Continuar" onClick={onContinue} />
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
