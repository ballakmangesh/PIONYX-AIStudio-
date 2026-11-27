import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  FileText,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  Volume2,
  VolumeX,
  X,
  AlertCircle,
} from 'lucide-react';
import type {
  IntroLanguage,
  PiAuthenticatedUser,
  PiEnvironmentStatus,
} from '../types/pionyx';
import {
  INTRO_FINAL_COPY,
  INTRO_STORYBOARD_SCENES,
  OPTIONAL_FINAL_VIDEO_URLS,
} from '../data/introStoryboard';

type IntroStage = 'logo' | 'video' | 'finale';

interface CinematicIntroProps {
  language: IntroLanguage;
  onChangeLanguage: (lang: IntroLanguage) => void;
  onComplete: () => void;
  onConnectPi: () => Promise<void>;
  piUser: PiAuthenticatedUser | null;
  piEnv: PiEnvironmentStatus;
  authLoading: boolean;
  authError: string | null;
}

const EMBLEM_IMAGE = '/src/assets/images/pionyx_emblem_1795710788844.jpg';
const LETTERS = ['P', 'I', 'O', 'N', 'Y', 'X'];
const LOGO_STAGE_DURATION_MS = 4400;

export function CinematicIntro({
  language,
  onChangeLanguage,
  onComplete,
  onConnectPi,
  piUser,
  piEnv,
  authLoading,
  authError,
}: CinematicIntroProps) {
  const [stage, setStage] = useState<IntroStage>('logo');
  const [sceneIndex, setSceneIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [showScripts, setShowScripts] = useState(false);
  const [emblemError, setEmblemError] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [sceneProgress, setSceneProgress] = useState(0);

  const timerRef = useRef<number | null>(null);
  const sceneStartRef = useRef<number>(Date.now());

  const currentScene = INTRO_STORYBOARD_SCENES[sceneIndex] || INTRO_STORYBOARD_SCENES[0];
  const finalVideoUrl = OPTIONAL_FINAL_VIDEO_URLS[language];
  const finalCopy = INTRO_FINAL_COPY[language];

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const speakText = useCallback(
    (text: string, lang: IntroLanguage) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-US';
      utterance.rate = lang === 'hi' ? 0.96 : 1.0;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => v.lang.toLowerCase().startsWith(lang === 'hi' ? 'hi' : 'en')) || null;
      if (preferred) {
        utterance.voice = preferred;
      }
      window.speechSynthesis.speak(utterance);
    },
    []
  );

  // Clean up speech on unmount
  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, [stopSpeech]);

  // Stage 1: Opening 3D Logo auto-transition into Video Storyboard
  useEffect(() => {
    if (stage !== 'logo') return;
    const id = window.setTimeout(() => {
      setSceneIndex(0);
      setSceneProgress(0);
      setStage('video');
    }, LOGO_STAGE_DURATION_MS);
    return () => window.clearTimeout(id);
  }, [stage]);

  // Stage 2: Voice narration synced to current scene & language
  useEffect(() => {
    if (stage !== 'video' || !isPlaying || !voiceEnabled || finalVideoUrl) {
      stopSpeech();
      return;
    }
    const narration = currentScene[language].narration;
    speakText(narration, language);
  }, [stage, sceneIndex, isPlaying, voiceEnabled, language, finalVideoUrl, currentScene, speakText, stopSpeech]);

  // Stage 2: Smooth progress timer & automatic scene advance
  useEffect(() => {
    if (stage !== 'video' || !isPlaying || finalVideoUrl || showScripts) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      return;
    }

    const durationMs = currentScene.durationSec * 1000;
    sceneStartRef.current = Date.now() - (sceneProgress / 100) * durationMs;

    timerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - sceneStartRef.current;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      setSceneProgress(pct);

      if (elapsed >= durationMs) {
        if (timerRef.current) window.clearInterval(timerRef.current);
        if (sceneIndex < INTRO_STORYBOARD_SCENES.length - 1) {
          setSceneIndex((prev) => prev + 1);
          setSceneProgress(0);
        } else {
          stopSpeech();
          setStage('finale');
        }
      }
    }, 80);

    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [stage, isPlaying, sceneIndex, currentScene.durationSec, finalVideoUrl, showScripts, stopSpeech]);

  const handleJumpScene = (nextIdx: number) => {
    if (nextIdx < 0) return;
    if (nextIdx >= INTRO_STORYBOARD_SCENES.length) {
      stopSpeech();
      setStage('finale');
      return;
    }
    setSceneIndex(nextIdx);
    setSceneProgress(0);
  };

  const handleReplay = () => {
    stopSpeech();
    setShowScripts(false);
    setSceneIndex(0);
    setSceneProgress(0);
    setIsPlaying(true);
    setStage('logo');
  };

  const handleSkip = () => {
    stopSpeech();
    onComplete();
  };

  const handleToggleVoice = () => {
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    if (!next) {
      stopSpeech();
    } else if (stage === 'video' && isPlaying && !finalVideoUrl) {
      speakText(currentScene[language].narration, language);
    }
  };

  return (
    <div className="relative min-h-[100dvh] w-full overflow-hidden bg-[#06040B] text-[#F4F1FA] flex flex-col justify-between">
      {/* Ambient Pi-Gold + Deep Violet Atmospheric Lighting */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <motion.div
          animate={{ opacity: [0.35, 0.58, 0.35], scale: [0.96, 1.05, 0.96] }}
          transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-32 left-1/2 -translate-x-1/2 w-[540px] sm:w-[760px] h-[540px] sm:h-[760px] rounded-full bg-[radial-gradient(circle,rgba(232,177,67,0.24)_0%,rgba(124,58,237,0.16)_42%,transparent_72%)] blur-2xl"
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_100%,rgba(124,58,237,0.14),transparent_55%)]" />
      </div>

      {/* Top Controls: Language Switcher (Hindi / English) + Skip Intro */}
      <header className="relative z-20 w-full max-w-6xl mx-auto px-4 sm:px-8 pt-4 sm:pt-6 flex items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Intro language selection"
          className="flex items-center gap-1 p-1 rounded-xl bg-[#141020]/90 border border-white/12 backdrop-blur-md"
        >
          {(
            [
              { id: 'en', label: 'English' },
              { id: 'hi', label: 'हिन्दी' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeLanguage(opt.id)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                language === opt.id
                  ? 'bg-[#7C3AED] text-white'
                  : 'text-[#B8AFCE] hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleSkip}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-white/15 bg-[#141020]/85 hover:bg-[#1E1730] text-xs sm:text-sm font-medium text-[#F4F1FA] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <span>{language === 'hi' ? 'इंट्रो छोड़ें' : 'Skip Intro'}</span>
          <SkipForward className="h-3.5 w-3.5 text-[#F6CA65]" aria-hidden="true" />
        </button>
      </header>

      {/* Main 3-Act Stage Area */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-6 flex flex-col items-center justify-center">
        <AnimatePresence mode="wait">
          {/* ACT 1: OPENING 3D-STYLE ANIMATED LOGO SEQUENCE */}
          {stage === 'logo' && (
            <motion.section
              key="stage-logo"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 1.04 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              className="w-full flex flex-col items-center justify-center text-center py-10"
            >
              {/* Rotating Pi-Gold Light Halo + Emblem */}
              <div className="relative flex items-center justify-center mb-8">
                <motion.div
                  initial={{ opacity: 0, scale: 0.65, rotate: -40 }}
                  animate={{ opacity: 1, scale: 1, rotate: 320 }}
                  transition={{ duration: 4.2, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute h-36 w-36 sm:h-44 sm:w-44 rounded-full border border-[#E8B143]/40"
                />
                <motion.div
                  initial={{ opacity: 0, scale: 0.75, rotate: 20 }}
                  animate={{ opacity: 0.7, scale: 1.16, rotate: -160 }}
                  transition={{ duration: 4.2, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute h-36 w-36 sm:h-44 sm:w-44 rounded-full border border-[#7C3AED]/45"
                />

                <motion.div
                  initial={{ opacity: 0, scale: 0.55, rotateY: -55 }}
                  animate={{ opacity: 1, scale: 1, rotateY: 0 }}
                  transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
                  style={{ perspective: 900 }}
                  className="relative h-24 w-24 sm:h-28 sm:w-28 rounded-3xl overflow-hidden border border-[#E8B143]/45 bg-[#141020] shadow-[0_0_60px_rgba(232,177,67,0.32)] flex items-center justify-center"
                >
                  {!emblemError ? (
                    <img
                      src={EMBLEM_IMAGE}
                      alt="PIONYX 3D emblem"
                      referrerPolicy="no-referrer"
                      onError={() => setEmblemError(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="font-mono text-4xl font-bold text-[#F6CA65]">π</span>
                  )}
                </motion.div>
              </div>

              {/* 3D-Style Metallic Pi-Gold Letter Reveal */}
              <div
                style={{ perspective: 1000 }}
                className="flex items-center justify-center gap-1.5 sm:gap-3 mb-4"
                aria-label="PIONYX"
              >
                {LETTERS.map((letter, idx) => (
                  <motion.span
                    key={letter}
                    initial={{ opacity: 0, y: 28, rotateX: -72, scale: 0.85 }}
                    animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
                    transition={{
                      duration: 0.7,
                      delay: 0.35 + idx * 0.1,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="font-display text-5xl sm:text-7xl lg:text-8xl font-extrabold tracking-tight bg-gradient-to-b from-[#FFF2CC] via-[#F6CA65] to-[#C88820] bg-clip-text text-transparent drop-shadow-[0_10px_28px_rgba(232,177,67,0.32)]"
                  >
                    {letter}
                  </motion.span>
                ))}
              </div>

              {/* Golden Light Rule */}
              <motion.div
                initial={{ scaleX: 0, opacity: 0 }}
                animate={{ scaleX: 1, opacity: 1 }}
                transition={{ duration: 0.8, delay: 1.05, ease: [0.16, 1, 0.3, 1] }}
                className="h-[1px] w-48 sm:w-64 bg-gradient-to-r from-transparent via-[#E8B143] to-transparent mb-4"
              />

              {/* Subtitle */}
              <motion.p
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 1.25, ease: [0.16, 1, 0.3, 1] }}
                className="font-display text-sm sm:text-lg font-semibold tracking-[0.22em] text-[#E5E0F5]"
              >
                SMART PIONEER EXCHANGE
              </motion.p>

              {language === 'hi' && (
                <motion.p
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 1.5 }}
                  className="text-sm sm:text-base text-[#F6CA65] mt-2"
                >
                  स्मार्ट पायनियर एक्सचेंज
                </motion.p>
              )}

              <motion.button
                type="button"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 1.9, duration: 0.5 }}
                onClick={() => {
                  setSceneIndex(0);
                  setSceneProgress(0);
                  setStage('video');
                }}
                className="mt-8 min-h-[44px] px-5 py-2 rounded-xl border border-white/15 bg-[#141020]/70 hover:bg-[#1E1730] text-xs font-medium text-[#D8D2E9] inline-flex items-center gap-2 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 text-[#F6CA65]" aria-hidden="true" />
                <span>{language === 'hi' ? 'परिचय वीडियो देखें' : 'Play Platform Introduction'}</span>
              </motion.button>
            </motion.section>
          )}

          {/* ACT 2: FULL INTRODUCTION VIDEO / CINEMATIC STORYBOARD PLAYER */}
          {stage === 'video' && (
            <motion.section
              key="stage-video"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-4xl space-y-4"
            >
              {/* Cinematic 16:9 Viewport */}
              <div className="relative w-full aspect-[4/3] sm:aspect-video rounded-2xl sm:rounded-3xl overflow-hidden border border-white/12 bg-[#110D1B] shadow-2xl">
                {finalVideoUrl ? (
                  <video
                    key={finalVideoUrl}
                    src={finalVideoUrl}
                    autoPlay
                    playsInline
                    controls
                    muted={!voiceEnabled}
                    onEnded={() => setStage('finale')}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <>
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={currentScene.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.6 }}
                        className="absolute inset-0"
                      >
                        {!failedImages[currentScene.id] ? (
                          <motion.img
                            src={currentScene.image}
                            alt={currentScene.alt}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedImages((prev) => ({ ...prev, [currentScene.id]: true }))
                            }
                            initial={{
                              scale: currentScene.cameraMotion.fromScale,
                              x: currentScene.cameraMotion.fromX,
                            }}
                            animate={{
                              scale: isPlaying
                                ? currentScene.cameraMotion.toScale
                                : currentScene.cameraMotion.fromScale,
                              x: isPlaying
                                ? currentScene.cameraMotion.toX
                                : currentScene.cameraMotion.fromX,
                            }}
                            transition={{
                              duration: currentScene.durationSec,
                              ease: 'linear',
                            }}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="h-full w-full bg-[radial-gradient(circle_at_50%_40%,rgba(232,177,67,0.22),rgba(17,13,27,1))]" />
                        )}
                      </motion.div>
                    </AnimatePresence>

                    {/* Measured cinematic contrast scrim for accessible subtitles */}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06040B]/95 via-[#06040B]/35 to-[#06040B]/55" />

                    {/* Top scene header overlay */}
                    <div className="absolute top-3 left-4 right-4 sm:top-5 sm:left-6 sm:right-6 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 text-[#F6CA65] font-medium">
                        <span className="font-mono tabular-nums">
                          {currentScene.sceneNumber} / 0{INTRO_STORYBOARD_SCENES.length}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-white font-display font-semibold">
                          {currentScene[language].chapter}
                        </span>
                      </div>

                      <span className="hidden sm:inline text-[#C7BFE0] font-medium">
                        PIONYX · {language === 'hi' ? 'हिन्दी' : 'English'}
                      </span>
                    </div>

                    {/* Bottom Synchronized Subtitle Caption */}
                    <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6 space-y-2">
                      <motion.p
                        key={`${currentScene.id}-${language}-sub`}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35 }}
                        className="text-sm sm:text-lg font-medium text-white leading-snug max-w-3xl drop-shadow"
                      >
                        {currentScene[language].subtitle}
                      </motion.p>
                      <p className="text-xs text-[#C7BFE0] leading-relaxed max-w-3xl hidden sm:block">
                        {currentScene[language].narration}
                      </p>
                    </div>
                  </>
                )}
              </div>

              {/* Segmented Scene Progress Scrubber */}
              {!finalVideoUrl && (
                <div className="grid grid-cols-6 gap-1.5" role="tablist" aria-label="Intro scenes">
                  {INTRO_STORYBOARD_SCENES.map((scene, idx) => {
                    const fillPct =
                      idx < sceneIndex ? 100 : idx === sceneIndex ? sceneProgress : 0;
                    return (
                      <button
                        key={scene.id}
                        type="button"
                        role="tab"
                        aria-selected={idx === sceneIndex}
                        aria-label={`Scene ${scene.sceneNumber}: ${scene[language].chapter}`}
                        onClick={() => handleJumpScene(idx)}
                        className="group py-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#A78BFA]"
                      >
                        <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                          <div
                            className="h-full bg-[#E8B143] transition-[width] duration-75"
                            style={{ width: `${fillPct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Player Transport & Narration Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleJumpScene(sceneIndex - 1)}
                    disabled={sceneIndex === 0}
                    aria-label="Previous scene"
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-white/12 bg-[#141020] hover:bg-[#1E1730] disabled:opacity-40 flex items-center justify-center text-white transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsPlaying((p) => !p)}
                    aria-label={isPlaying ? 'Pause intro' : 'Play intro'}
                    className="min-h-[44px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="h-4 w-4" aria-hidden="true" />
                        <span>{language === 'hi' ? 'रोकें' : 'Pause'}</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4" aria-hidden="true" />
                        <span>{language === 'hi' ? 'चलाएँ' : 'Play'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleJumpScene(sceneIndex + 1)}
                    aria-label="Next scene"
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-white/12 bg-[#141020] hover:bg-[#1E1730] flex items-center justify-center text-white transition-colors cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleVoice}
                    className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      voiceEnabled
                        ? 'border-[#E8B143]/50 bg-[#261D3D] text-[#F6CA65]'
                        : 'border-white/12 bg-[#141020] text-[#C7BFE0] hover:text-white'
                    }`}
                  >
                    {voiceEnabled ? (
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <VolumeX className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span className="whitespace-nowrap">
                      {voiceEnabled
                        ? language === 'hi'
                          ? 'आवाज़ चालू'
                          : 'Voice On'
                        : language === 'hi'
                          ? 'आवाज़ सुनें'
                          : 'Enable Voice'}
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowScripts(true)}
                    className="min-h-[44px] px-3.5 rounded-xl border border-white/12 bg-[#141020] hover:bg-[#1E1730] text-xs font-medium text-[#D8D2E9] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#E8B143]" aria-hidden="true" />
                    <span>{language === 'hi' ? 'स्टोरीबोर्ड व स्क्रिप्ट' : 'Storyboard & Scripts'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      stopSpeech();
                      setStage('finale');
                    }}
                    className="min-h-[44px] px-4 rounded-xl border border-[#E8B143]/40 bg-[#1B152B] hover:bg-[#261D3D] text-xs font-semibold text-[#F6CA65] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <span>{language === 'hi' ? 'आगे बढ़ें' : 'Continue'}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </motion.section>
          )}

          {/* ACT 3: CINEMATIC FINAL SCREEN */}
          {stage === 'finale' && (
            <motion.section
              key="stage-finale"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-3xl text-center flex flex-col items-center py-6 sm:py-10"
            >
              <div className="h-20 w-20 rounded-2xl overflow-hidden border border-[#E8B143]/40 bg-[#141020] shadow-[0_0_50px_rgba(232,177,67,0.25)] mb-6 flex items-center justify-center">
                {!emblemError ? (
                  <img
                    src={EMBLEM_IMAGE}
                    alt="PIONYX emblem"
                    referrerPolicy="no-referrer"
                    onError={() => setEmblemError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="font-mono text-3xl font-bold text-[#F6CA65]">π</span>
                )}
              </div>

              <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight bg-gradient-to-b from-[#FFF2CC] via-[#F6CA65] to-[#CE8E24] bg-clip-text text-transparent">
                {finalCopy.brand}
              </h1>

              <p className="font-display text-sm sm:text-base font-semibold tracking-[0.22em] text-[#C4B5FD] mt-2">
                {finalCopy.subtitle}
              </p>

              <div className="h-[1px] w-40 bg-gradient-to-r from-transparent via-[#E8B143]/70 to-transparent my-6" />

              <p className="font-display text-xl sm:text-3xl font-bold text-white leading-tight max-w-2xl">
                {finalCopy.headline}
              </p>

              <p className="font-display text-sm sm:text-lg font-medium text-[#E8B143] tracking-wide mt-3">
                {finalCopy.subheadline}
              </p>

              {finalCopy.localizedTagline && (
                <p className="text-sm sm:text-base text-[#D8D2E9] mt-3">
                  {finalCopy.localizedTagline}
                </p>
              )}

              {/* Primary Actions */}
              <div className="mt-8 w-full max-w-md flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleSkip}
                  className="flex-1 min-h-[48px] px-7 py-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] active:scale-[0.98] text-white font-semibold text-base transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <span>{finalCopy.ctaStart}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>

                {piUser ? (
                  <button
                    type="button"
                    onClick={handleSkip}
                    className="min-h-[48px] px-5 py-3.5 rounded-xl border border-[#E8B143]/40 bg-[#1B152B] text-[#F6CA65] font-medium text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>@{piUser.username}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onConnectPi}
                    disabled={authLoading}
                    className="min-h-[48px] px-5 py-3.5 rounded-xl border border-white/15 bg-[#141020] hover:bg-[#1E1730] text-white font-medium text-sm transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4 text-[#F6CA65]" aria-hidden="true" />
                    <span>{authLoading ? 'Connecting Pi SDK…' : finalCopy.ctaConnectPi}</span>
                  </button>
                )}
              </div>

              {authError && (
                <div
                  role="alert"
                  className="mt-4 max-w-md rounded-xl border border-amber-400/25 bg-[#1B152B] px-4 py-3 text-left text-xs text-amber-200 flex items-start gap-2.5"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#E8B143]" aria-hidden="true" />
                  <span>{authError}</span>
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-center gap-5 text-xs text-[#A89FC2]">
                <button
                  type="button"
                  onClick={handleReplay}
                  className="min-h-[40px] inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{finalCopy.ctaReplay}</span>
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setShowScripts(true)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{language === 'hi' ? 'स्टोरीबोर्ड व स्क्रिप्ट देखें' : 'View Storyboard & HI/EN Scripts'}</span>
                </button>
                <span aria-hidden="true">·</span>
                <span>{piEnv.network}</span>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* Quiet bottom stage note */}
      <footer className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-8 pb-5 text-center text-xs text-[#8E84A9]">
        <span>PIONYX · Smart Pioneer Exchange · {piEnv.network} Ready · Official Pi SDK v2.0</span>
      </footer>

      {/* Storyboard & Bilingual Scripts Production Modal */}
      {showScripts && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="storyboard-modal-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm sm:p-4"
        >
          <div className="absolute inset-0" onClick={() => setShowScripts(false)} aria-hidden="true" />
          <div className="relative z-10 w-full sm:max-w-3xl max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-white/12 bg-[#141020] text-[#F4F1FA]">
            <div className="sticky top-0 z-10 px-5 sm:px-6 py-4 bg-[#141020]/95 backdrop-blur-md border-b border-white/[0.08] flex items-center justify-between gap-4">
              <div>
                <h2 id="storyboard-modal-title" className="font-display text-lg font-bold text-white">
                  PIONYX Intro Storyboard & Bilingual Scripts (HI / EN)
                </h2>
                <p className="text-xs text-[#A89FC2] mt-0.5">
                  Video player supports drop-in final MP4 files in <code className="font-mono text-[#E5E0F5]">introStoryboard.ts</code> alongside live storyboard playback.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowScripts(false)}
                aria-label="Close storyboard viewer"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#A89FC2] hover:text-white hover:bg-white/[0.06] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 divide-y divide-white/[0.08]">
              {INTRO_STORYBOARD_SCENES.map((scene) => (
                <div key={scene.id} className="py-5 first:pt-0 last:pb-0 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-display text-sm font-bold text-[#F6CA65]">
                      Scene {scene.sceneNumber} · {scene.en.chapter}
                    </span>
                    <span className="font-mono text-[#9E94BA] tabular-nums">
                      {scene.durationSec}s
                    </span>
                  </div>
                  <p className="text-xs text-[#A89FC2]">
                    <strong className="text-[#E5E0F5]">Visual Direction:</strong> {scene.visualDirection}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold text-[#C4B5FD]">English Voiceover & Subtitle</p>
                      <p className="text-xs text-white leading-relaxed">{scene.en.narration}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold text-[#E8B143]">हिन्दी वॉइसओवर व सबटाइटल</p>
                      <p className="text-xs text-white leading-relaxed">{scene.hi.narration}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
