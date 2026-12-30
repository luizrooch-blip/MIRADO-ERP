'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Palette,
  Play,
  Sparkles,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';

export interface DemoVideoChapter {
  step: number;
  title: string;
  startSec: number;
}

const STUDIO_STEPS = [
  {
    step: '1',
    stepNum: 1,
    title: 'Acesso ao Estúdio 2D',
    desc: 'Link público sem necessidade de login, sincronizado ao estoque real do ateliê.',
    image: '/images/screenshots/studio-2d-step-1.webp',
    fallbackImage: '/images/screenshots/studio-2d-step-1.png',
  },
  {
    step: '2',
    stepNum: 2,
    title: 'Modelo estrutural',
    desc: 'Escolha entre Terço Mariano, de Noiva, Dezena, Rosário ou coroas configuradas pelo ateliê.',
    image: '/images/screenshots/studio-2d-step-1.webp',
    fallbackImage: '/images/screenshots/studio-2d-step-1.png',
  },
  {
    step: '3',
    stepNum: 3,
    title: 'Seleção dos elementos',
    desc: 'Explore contas, crucifixos, entremeios, fios, separadores e embalagens disponíveis.',
    image: '/images/screenshots/studio-2d-step-2.webp',
    fallbackImage: '/images/screenshots/studio-2d-step-2.png',
  },
  {
    step: '4',
    stepNum: 4,
    title: 'Bolinhas e componentes',
    desc: 'Defina Ave-Marias e Pai-Nossos distintos com inspeção ampliada (lupa) de cada peça.',
    image: '/images/screenshots/studio-2d-step-2.webp',
    fallbackImage: '/images/screenshots/studio-2d-step-2.png',
  },
  {
    step: '5',
    stepNum: 5,
    title: 'Personalização de cores',
    desc: 'Filtre por cor e acabamento em tempo real, com fotos reais ou cores sólidas calibradas.',
    image: '/images/screenshots/studio-2d-step-3.webp',
    fallbackImage: '/images/screenshots/studio-2d-step-3.png',
  },
  {
    step: '6',
    stepNum: 6,
    title: 'Composição visual',
    desc: 'Alterne fundo da bancada (Claro/Linho/Ardósia), dê zoom por peça e ative a régua em cm.',
    image: '/images/screenshots/studio-2d-step-4.webp',
    fallbackImage: '/images/screenshots/studio-2d-step-4.png',
  },
  {
    step: '7',
    stepNum: 7,
    title: 'Visualização do resultado',
    desc: 'Adicione gravação ou foto circular no entremeio e confira a prévia fiel em alta resolução.',
    image: '/images/screenshots/studio-2d-step-5.webp',
    fallbackImage: '/images/screenshots/studio-2d-step-5.png',
  },
  {
    step: '8',
    stepNum: 8,
    title: 'Finalização da proposta',
    desc: 'Gera protocolo SOL e envia direto à Central do Ateliê — sem exibir preços ou custos ao cliente.',
    image: '/images/screenshots/studio-2d-step-6.webp',
    fallbackImage: '/images/screenshots/studio-2d-step-6.png',
  },
];

interface LandingStudioShowcaseProps {
  onStartTrial: () => void;
  hasDemoVideo?: boolean;
  demoVideoMp4?: boolean;
  demoVideoWebm?: boolean;
  demoVideoChapters?: DemoVideoChapter[];
}

export const LandingStudioShowcase: React.FC<LandingStudioShowcaseProps> = ({
  onStartTrial,
  hasDemoVideo = false,
  demoVideoMp4 = false,
  demoVideoWebm = false,
  demoVideoChapters = [],
}) => {
  const hasAnyVideo = hasDemoVideo || demoVideoMp4 || demoVideoWebm;
  const [videoFailed, setVideoFailed] = useState(!hasAnyVideo);
  const [inViewport, setInViewport] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [failedStepSrcs, setFailedStepSrcs] = useState<Record<string, boolean>>({});
  const [stepIdx, setStepIdx] = useState(0);

  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Lazy-load video and start gentle muted autoplay when visible in viewport
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInViewport(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setInViewport(true);
            if (entry.intersectionRatio >= 0.35 && videoRef.current && videoRef.current.paused) {
              const prefersReduced =
                typeof window !== 'undefined' &&
                window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
              if (!prefersReduced) {
                videoRef.current.play().catch(() => {});
              }
            }
          }
        });
      },
      { rootMargin: '220px 0px', threshold: [0.05, 0.35] }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const activeStep = STUDIO_STEPS[stepIdx];
  const primaryImg = failedStepSrcs[activeStep.image]
    ? activeStep.fallbackImage
    : activeStep.image;
  const stepImageFallback = '/images/screenshots/studio-2d.png';
  const activeStepImgSrc = failedStepSrcs[primaryImg] ? stepImageFallback : primaryImg;
  const bothImagesFailed = Boolean(
    failedStepSrcs[activeStep.image] &&
      failedStepSrcs[activeStep.fallbackImage] &&
      failedStepSrcs[stepImageFallback]
  );

  const showVideoPlayer = hasAnyVideo && !videoFailed;

  const handleSelectStep = (idx: number) => {
    setStepIdx(idx);
    if (showVideoPlayer && videoRef.current) {
      const targetStepNum = STUDIO_STEPS[idx].stepNum;
      const chapter = demoVideoChapters.find((c) => c.step === targetStepNum);
      if (chapter) {
        videoRef.current.currentTime = chapter.startSec;
        videoRef.current.play().catch(() => {});
      }
    }
  };

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || demoVideoChapters.length === 0) return;
    const t = video.currentTime;
    let activeChapter = demoVideoChapters[0];
    for (const ch of demoVideoChapters) {
      if (t >= ch.startSec) activeChapter = ch;
    }
    const nextIdx = STUDIO_STEPS.findIndex((s) => s.stepNum === activeChapter.step);
    if (nextIdx >= 0 && nextIdx !== stepIdx) {
      setStepIdx(nextIdx);
    }
  };

  const handleStartPlayback = () => {
    if (!videoRef.current) return;
    videoRef.current.play().catch(() => {});
  };

  const handleToggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    const nextMuted = !v.muted;
    v.muted = nextMuted;
    setIsMuted(nextMuted);
    if (v.paused) {
      v.play().catch(() => {});
    }
  };

  return (
    <section
      ref={sectionRef}
      id="estudio-2d"
      className="relative overflow-hidden py-18 sm:py-24 bg-[#17130E] text-[#FAF5EC]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 right-0 w-[560px] h-[380px] rounded-full bg-[#C69E58]/16 blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 w-[440px] h-[320px] rounded-full bg-[#8A6427]/16 blur-[110px]"
      />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Heading */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#C69E58]/15 border border-[#C69E58]/35 text-[#E8C98E] text-[11px] font-bold uppercase tracking-[0.12em]">
              <Wand2 size={12} />
              Diferencial competitivo · Estúdio 2D Integrado
            </span>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.08]">
              Crie terços personalizados direto no navegador, usando seu estoque real.
            </h2>
            <p className="text-sm sm:text-[15.5px] text-[#D8CBB8] leading-relaxed">
              O Estúdio 2D transforma a experiência de personalização do seu ateliê: o cliente visualiza cada conta, cor, entremeio e crucifixo em tempo real e envia a proposta pronta para a Central do Ateliê — sem você precisar refazer configurações no WhatsApp.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <a
              href="/studio"
              className="h-11 px-6 rounded-full bg-gradient-to-r from-[#C69E58] to-[#9E7531] hover:brightness-105 text-white text-[13.5px] font-semibold inline-flex items-center gap-2 shadow-[0_12px_28px_-10px_rgba(198,158,88,0.6)] transition-all"
            >
              <Sparkles size={15} />
              <span>Testar o Estúdio 2D</span>
              <ArrowUpRight size={15} />
            </a>
          </div>
        </div>

        {/* Dedicated Video / Real Screen Demonstration Area */}
        <div className="rounded-[28px] bg-white/[0.04] border border-white/12 p-4 sm:p-6 space-y-5 backdrop-blur-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
                <Play size={16} className="text-[#E8C98E]" />
                Demonstração real: criando um terço no Estúdio 2D
              </h3>
              <p className="text-xs text-[#CBBBA3] mt-0.5">
                {showVideoPlayer
                  ? 'Clique nos passos ao lado para navegar pelos capítulos do vídeo real capturado no Estúdio 2D.'
                  : 'Navegue abaixo pelas capturas reais de cada etapa do processo dentro do Estúdio 2D.'}
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-white/[0.08] border border-white/15 text-[11px] font-mono text-[#E8C98E]">
              {showVideoPlayer
                ? `Passo ${activeStep.step}/8 · Vídeo real`
                : `Etapa ${activeStep.step} de 8 · Captura real`}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* 16:9 Media Frame */}
            <div className="lg:col-span-8">
              <div className="relative rounded-2xl overflow-hidden border border-white/15 bg-[#0F0C09] aspect-video flex items-center justify-center shadow-2xl">
                {showVideoPlayer ? (
                  <>
                    <video
                      ref={videoRef}
                      controls
                      playsInline
                      loop
                      muted={isMuted}
                      preload={inViewport ? 'auto' : 'metadata'}
                      onPlay={() => setIsPlaying(true)}
                      onPause={() => setIsPlaying(false)}
                      onVolumeChange={(e) => setIsMuted(e.currentTarget.muted)}
                      onTimeUpdate={handleTimeUpdate}
                      onError={() => setVideoFailed(true)}
                      className="w-full h-full object-cover bg-[#0F0C09]"
                    >
                      {demoVideoMp4 && (
                        <source src="/videos/mirado-estudio-2d-demo.mp4" type="video/mp4" />
                      )}
                      {demoVideoWebm && (
                        <source src="/videos/mirado-estudio-2d-demo.webm" type="video/webm" />
                      )}
                      {!demoVideoMp4 && !demoVideoWebm && (
                        <source src="/videos/mirado-estudio-2d-demo.mp4" type="video/mp4" />
                      )}
                      Seu navegador não suporta reprodução de vídeo HTML5.
                    </video>
                    <button
                      type="button"
                      onClick={handleToggleMute}
                      aria-label={isMuted ? 'Ativar som do vídeo' : 'Silenciar vídeo'}
                      className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#17130E]/80 hover:bg-[#17130E] border border-white/20 text-white text-[11px] font-semibold backdrop-blur-sm cursor-pointer transition-colors"
                    >
                      {isMuted ? <VolumeX size={13} className="text-[#E8C98E]" /> : <Volume2 size={13} className="text-[#E8C98E]" />}
                      <span>{isMuted ? 'Ativar som' : 'Som ativo'}</span>
                    </button>
                    {!isPlaying && (
                      <button
                        type="button"
                        onClick={handleStartPlayback}
                        aria-label="Reproduzir demonstração real do Estúdio 2D"
                        className="absolute inset-0 z-10 flex items-center justify-center bg-black/22 hover:bg-black/14 transition-colors cursor-pointer group"
                      >
                        <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#C69E58] text-[#17130E] flex items-center justify-center shadow-[0_14px_40px_rgba(0,0,0,0.55)] group-hover:scale-105 transition-transform">
                          <Play size={28} fill="currentColor" className="ml-1" />
                        </span>
                      </button>
                    )}
                  </>
                ) : !bothImagesFailed ? (
                  <>
                    <AnimatePresence mode="wait">
                      <motion.img
                        key={activeStepImgSrc}
                        src={activeStepImgSrc}
                        initial={{ opacity: 0, scale: 1.015 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                        loading="lazy"
                        decoding="async"
                        onError={() =>
                          setFailedStepSrcs((prev) => ({ ...prev, [activeStepImgSrc]: true }))
                        }
                        alt={`Etapa ${activeStep.step} no Estúdio 2D: ${activeStep.title}`}
                        className="w-full h-full object-cover object-top"
                      />
                    </AnimatePresence>
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0D0A07]/95 via-[#0D0A07]/82 to-transparent pt-16 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                      <div className="space-y-1.5">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#C69E58] text-[#17130E] text-[10.5px] font-bold shadow-xs">
                          Passo {activeStep.step}/8 · {activeStep.title}
                        </span>
                        <p className="text-xs sm:text-sm font-medium text-white max-w-lg drop-shadow-xs">
                          {activeStep.desc}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setStepIdx((p) => (p - 1 + STUDIO_STEPS.length) % STUDIO_STEPS.length)
                          }
                          aria-label="Etapa anterior"
                          className="w-9 h-9 rounded-full bg-[#1F1A14]/90 hover:bg-[#C69E58] hover:text-[#17130E] border border-white/30 text-white flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <ChevronLeft size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setStepIdx((p) => (p + 1) % STUDIO_STEPS.length)}
                          aria-label="Próxima etapa"
                          className="w-9 h-9 rounded-full bg-[#1F1A14]/90 hover:bg-[#C69E58] hover:text-[#17130E] border border-white/30 text-white flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <ChevronRight size={16} />
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="p-8 text-center space-y-2 max-w-md text-[#D8CBB8]">
                    <Palette size={28} className="mx-auto text-[#E8C98E]" />
                    <p className="text-sm font-bold text-white">
                      Mídia pronta para inserção em public/videos/mirado-estudio-2d-demo.mp4
                    </p>
                    <p className="text-xs leading-relaxed">
                      Consulte o roteiro completo das 8 cenas em{' '}
                      <code className="text-[#E8C98E]">docs/ROTEIRO_GRAVACAO_ESTUDIO_2D.md</code>.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* 8-Step Interactive Guide / Video Chapter List */}
            <div className="lg:col-span-4 flex flex-col justify-between space-y-3">
              <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1">
                {STUDIO_STEPS.map((st, idx) => {
                  const active = idx === stepIdx;
                  const chapter = demoVideoChapters.find((c) => c.step === st.stepNum);
                  return (
                    <button
                      key={st.step}
                      type="button"
                      onClick={() => handleSelectStep(idx)}
                      className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                        active
                          ? 'bg-[#C69E58]/20 border-[#C69E58] text-white'
                          : 'bg-white/[0.03] border-white/10 text-[#D8CBB8] hover:bg-white/[0.07]'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full text-[10.5px] font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                          active ? 'bg-[#C69E58] text-[#17130E]' : 'bg-white/12 text-[#E8C98E]'
                        }`}
                      >
                        {st.step}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="block text-xs font-bold leading-snug">{st.title}</span>
                          {showVideoPlayer && chapter && (
                            <span className="font-mono text-[10px] text-[#E8C98E]/90 shrink-0 tabular-nums">
                              0:{String(Math.round(chapter.startSec)).padStart(2, '0')}
                            </span>
                          )}
                        </div>
                        <span className="block text-[11px] opacity-80 leading-snug mt-0.5">
                          {st.desc}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-[#D8CBB8]">
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {[
                'Fotos reais ou cores sólidas',
                'Recorte circular no entremeio',
                'Link compartilhável da composição',
                'Integrado à Central, Precificação e Orçamentos',
              ].map((benefit) => (
                <span key={benefit} className="inline-flex items-center gap-1.5">
                  <Check size={13} className="text-[#E8C98E]" />
                  <span>{benefit}</span>
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={onStartTrial}
              className="h-10 px-5 rounded-full bg-white text-[#17130E] hover:bg-[#F3E8D4] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap transition-colors"
            >
              <span>Conhecer o MIRADO</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
