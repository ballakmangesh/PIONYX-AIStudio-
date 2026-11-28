import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  FileText,
  Music,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  Subtitles,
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
import { IntroAmbientAudio } from '../lib/introAudio';

type IntroStage = 'logo' | 'video' | 'finale';
type SubtitleMode = 'active' | 'both' | 'off';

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
const LOGO_STAGE_DURATION_MS = 4500;

const AMBIENT_SPARKS = [
  { id: 'sp-1', left: '14%', top: '26%', delay: 0.2, duration: 5.2 },
  { id: 'sp-2', left: '82%', top: '22%', delay: 1.1, duration: 6.0 },
  { id: 'sp-3', left: '24%', top: '72%', delay: 0.7, duration: 5.6 },
  { id: 'sp-4', left: '76%', top: '68%', delay: 1.8, duration: 4.9 },
  { id: 'sp-5', left: '50%', top: '16%', delay: 0.4, duration: 6.4 },
  { id: 'sp-6', left: '62%', top: '80%', delay: 1.4, duration: 5.5 },
];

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
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [musicUnlocked, setMusicUnlocked] = useState(false);
  const [subtitleMode, setSubtitleMode] = useState<SubtitleMode>('both');
  const [showScripts, setShowScripts] = useState(false);
  const [emblemError, setEmblemError] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [sceneProgress, setSceneProgress] = useState(0);
  const [voicesReady, setVoicesReady] = useState(0);

  const timerRef = useRef<number | null>(null);
  const sceneStartRef = useRef<number>(Date.now());
  const audioRef = useRef<IntroAmbientAudio | null>(null);

  const currentScene = INTRO_STORYBOARD_SCENES[sceneIndex] || INTRO_STORYBOARD_SCENES[0];
  const finalVideoUrl = OPTIONAL_FINAL_VIDEO_URLS[language];
  const finalCopy = INTRO_FINAL_COPY[language];
  const isHi = language === 'hi';

  const getAudioEngine = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = new IntroAmbientAudio();
    }
    return audioRef.current;
  }, []);

  const ensureMusicStarted = useCallback(async () => {
    if (!musicEnabled) return;
    const started = await getAudioEngine().start();
    if (started) {
      setMusicUnlocked(true);
    }
  }, [getAudioEngine, musicEnabled]);

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    audioRef.current?.setVoiceDucking(false);
  }, []);

  const pickPreferredVoice = useCallback(
    (lang: IntroLanguage): SpeechSynthesisVoice | null => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
      const voices = window.speechSynthesis.getVoices();
      if (!voices.length) return null;

      if (lang === 'hi') {
        return (
          voices.find((v) => v.lang.toLowerCase() === 'hi-in') ||
          voices.find((v) => v.lang.toLowerCase().startsWith('hi')) ||
          null
        );
      }

      return (
        voices.find(
          (v) =>
            v.lang.toLowerCase().startsWith('en') &&
            (v.name.toLowerCase().includes('natural') ||
              v.name.toLowerCase().includes('google') ||
              v.name.toLowerCase().includes('samantha'))
        ) ||
        voices.find((v) => v.lang.toLowerCase() === 'en-in') ||
        voices.find((v) => v.lang.toLowerCase() === 'en-us') ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
        null
      );
    },
    []
  );

  const speakText = useCallback(
    (text: string, lang: IntroLanguage) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-US';
        utterance.rate = lang === 'hi' ? 0.94 : 0.98;
        utterance.pitch = 1.02;
        utterance.volume = 1.0;

        const preferred = pickPreferredVoice(lang);
        if (preferred) {
          utterance.voice = preferred;
        }

        utterance.onstart = () => {
          audioRef.current?.setVoiceDucking(true);
        };
        utterance.onend = () => {
          audioRef.current?.setVoiceDucking(false);
        };
        utterance.onerror = () => {
          audioRef.current?.setVoiceDucking(false);
        };

        window.speechSynthesis.speak(utterance);
      } catch {
        audioRef.current?.setVoiceDucking(false);
      }
    },
    [pickPreferredVoice]
  );

  // Listen for browser speech synthesis voice availability
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const onVoicesChanged = () => setVoicesReady((c) => c + 1);
    window.speechSynthesis.addEventListener?.('voiceschanged', onVoicesChanged);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', onVoicesChanged);
    };
  }, []);

  // Attempt graceful music start on mount & auto-unlock on first pointer/key gesture
  useEffect(() => {
    void ensureMusicStarted();
    const unlock = () => {
      void ensureMusicStarted();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [ensureMusicStarted]);

  // Sync ambient music mute & pause state
  useEffect(() => {
    const engine = audioRef.current;
    if (!engine) return;
    engine.setMuted(!musicEnabled);
    if (musicEnabled && isPlaying && !showScripts) {
      engine.resume();
    } else if (!isPlaying || showScripts) {
      engine.pause();
    }
  }, [musicEnabled, isPlaying, showScripts]);

  // Clean up speech & ambient audio on unmount
  useEffect(() => {
    return () => {
      stopSpeech();
      audioRef.current?.stop();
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
    if (stage !== 'video' || !isPlaying || !voiceEnabled || finalVideoUrl || showScripts) {
      stopSpeech();
      return;
    }
    const narration = currentScene[language].narration;
    speakText(narration, language);
  }, [
    stage,
    sceneIndex,
    isPlaying,
    voiceEnabled,
    language,
    finalVideoUrl,
    showScripts,
    currentScene,
    voicesReady,
    speakText,
    stopSpeech,
  ]);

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
  }, [
    stage,
    isPlaying,
    sceneIndex,
    currentScene.durationSec,
    finalVideoUrl,
    showScripts,
    stopSpeech,
  ]);

  const handleJumpScene = (nextIdx: number) => {
    void ensureMusicStarted();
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
    void ensureMusicStarted();
    setShowScripts(false);
    setSceneIndex(0);
    setSceneProgress(0);
    setIsPlaying(true);
    setStage('logo');
  };

  const handleSkip = () => {
    stopSpeech();
    audioRef.current?.stop();
    onComplete();
  };

  const handleToggleVoice = () => {
    void ensureMusicStarted();
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    if (!next) {
      stopSpeech();
    } else if (stage === 'video' && isPlaying && !finalVideoUrl) {
      speakText(currentScene[language].narration, language);
    }
  };

  const handleToggleMusic = async () => {
    if (!musicEnabled) {
      setMusicEnabled(true);
      const started = await getAudioEngine().start();
      if (started) setMusicUnlocked(true);
    } else {
      setMusicEnabled(false);
      audioRef.current?.setMuted(true);
    }
  };

  const handleCycleSubtitles = () => {
    setSubtitleMode((prev) =>
      prev === 'both' ? 'active' : prev === 'active' ? 'off' : 'both'
    );
  };

  const subtitleButtonLabel =
    subtitleMode === 'both'
      ? 'EN + हिन्दी'
      : subtitleMode === 'active'
        ? isHi
          ? 'हिन्दी CC'
          : 'EN CC'
        : isHi
          ? 'CC बंद'
          : 'CC Off';

  return (
    <div className="relative min-h-[100dvh] w-full overflow-hidden bg-[#06040B] text-[#F4F1FA] flex flex-col justify-between">
      {/* Ambient Pi-Gold + Deep Violet Atmospheric Lighting & Subtle Floating Sparks */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <motion.div
          animate={{ opacity: [0.35, 0.62, 0.35], scale: [0.95, 1.07, 0.95] }}
          transition={{ duration: 7.5, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-32 left-1/2 -translate-x-1/2 w-[540px] sm:w-[820px] h-[540px] sm:h-[820px] rounded-full bg-[radial-gradient(circle,rgba(232,177,67,0.25)_0%,rgba(124,58,237,0.18)_44%,transparent_72%)] blur-2xl"
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_100%,rgba(124,58,237,0.16),transparent_55%)]" />
        {AMBIENT_SPARKS.map((sp) => (
          <motion.span
            key={sp.id}
            style={{ left: sp.left, top: sp.top }}
            animate={{ opacity: [0.08, 0.55, 0.08], y: [0, -18, 0], scale: [0.85, 1.25, 0.85] }}
            transition={{
              duration: sp.duration,
              delay: sp.delay,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="absolute h-1.5 w-1.5 rounded-full bg-[#F6CA65]"
          />
        ))}
      </div>

      {/* Top Controls: Language Switcher (EN / हिन्दी) + Music Quick Toggle + Skip */}
      <header className="relative z-20 w-full max-w-6xl mx-auto px-4 sm:px-8 pt-4 sm:pt-6 flex items-center justify-between gap-2">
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
              onClick={() => {
                void ensureMusicStarted();
                onChangeLanguage(opt.id);
              }}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                language === opt.id
                  ? 'bg-[#7C3AED] text-white'
                  : 'text-[#B8AFCE] hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleToggleMusic()}
            aria-label={musicEnabled ? 'Mute background music' : 'Play background music'}
            className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              musicEnabled && musicUnlocked
                ? 'border-[#E8B143]/45 bg-[#241C14]/90 text-[#F6CA65]'
                : 'border-white/12 bg-[#141020]/85 text-[#C7BFE0] hover:text-white'
            }`}
          >
            <Music className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">
              {musicEnabled
                ? isHi
                  ? 'संगीत चालू'
                  : 'Music On'
                : isHi
                  ? 'संगीत बंद'
                  : 'Music Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleSkip}
            className="min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl border border-white/15 bg-[#141020]/85 hover:bg-[#1E1730] text-xs sm:text-sm font-medium text-[#F4F1FA] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <span>{isHi ? 'छोड़ें' : 'Skip Intro'}</span>
            <SkipForward className="h-3.5 w-3.5 text-[#F6CA65]" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Main 3-Act Stage Area */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-5 flex flex-col items-center justify-center">
        <AnimatePresence mode="wait">
          {/* ACT 1: OPENING 3D-STYLE ANIMATED LOGO SEQUENCE */}
          {stage === 'logo' && (
            <motion.section
              key="stage-logo"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 1.04 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              className="w-full flex flex-col items-center justify-center text-center py-8"
            >
              {/* Rotating Pi-Gold & Violet Orbital Halos + Emblem */}
              <div className="relative flex items-center justify-center mb-8">
                <motion.div
                  initial={{ opacity: 0, scale: 0.65, rotate: -40 }}
                  animate={{ opacity: 1, scale: 1.04, rotate: 320 }}
                  transition={{ duration: 4.4, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute h-36 w-36 sm:h-44 sm:w-44 rounded-full border border-[#E8B143]/45"
                />
                <motion.div
                  initial={{ opacity: 0, scale: 0.75, rotate: 20 }}
                  animate={{ opacity: 0.75, scale: 1.2, rotate: -180 }}
                  transition={{ duration: 4.4, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute h-36 w-36 sm:h-44 sm:w-44 rounded-full border border-dashed border-[#7C3AED]/50"
                />

                <motion.div
                  initial={{ opacity: 0, scale: 0.52, rotateY: -55 }}
                  animate={{ opacity: 1, scale: 1, rotateY: 0 }}
                  transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
                  style={{ perspective: 900 }}
                  className="relative h-24 w-24 sm:h-28 sm:w-28 rounded-3xl overflow-hidden border border-[#E8B143]/50 bg-[#141020] shadow-[0_0_65px_rgba(232,177,67,0.34)] flex items-center justify-center"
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
                      delay: 0.3 + idx * 0.09,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="font-display text-5xl sm:text-7xl lg:text-8xl font-extrabold tracking-tight bg-gradient-to-b from-[#FFF2CC] via-[#F6CA65] to-[#C88820] bg-clip-text text-transparent drop-shadow-[0_10px_28px_rgba(232,177,67,0.34)]"
                  >
                    {letter}
                  </motion.span>
                ))}
              </div>

              {/* Golden Light Rule */}
              <motion.div
                initial={{ scaleX: 0, opacity: 0 }}
                animate={{ scaleX: 1, opacity: 1 }}
                transition={{ duration: 0.8, delay: 1.0, ease: [0.16, 1, 0.3, 1] }}
                className="h-[1px] w-48 sm:w-64 bg-gradient-to-r from-transparent via-[#E8B143] to-transparent mb-4"
              />

              {/* Bilingual Subtitle */}
              <motion.p
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 1.2, ease: [0.16, 1, 0.3, 1] }}
                className="font-display text-sm sm:text-lg font-semibold tracking-[0.22em] text-[#E5E0F5]"
              >
                SMART PIONEER EXCHANGE
              </motion.p>

              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 1.45 }}
                className="text-xs sm:text-sm text-[#F6CA65] mt-2"
              >
                {isHi
                  ? 'स्मार्ट पायनियर एक्सचेंज · संगीत, वॉइसओवर व सबटाइटल के साथ'
                  : 'Every Need · Every Offer · Official Pi (π) Exchange'}
              </motion.p>

              <motion.button
                type="button"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 1.7, duration: 0.5 }}
                onClick={() => {
                  void ensureMusicStarted();
                  setSceneIndex(0);
                  setSceneProgress(0);
                  setStage('video');
                }}
                className="mt-8 min-h-[48px] px-6 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2 shadow-lg shadow-[#7C3AED]/25 cursor-pointer"
              >
                <Play className="h-4 w-4 text-[#F6CA65]" aria-hidden="true" />
                <span>
                  {isHi ? 'साउंड के साथ परिचय वीडियो चलाएँ' : 'Play Intro Video with Sound'}
                </span>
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
              className="w-full max-w-4xl space-y-3.5"
            >
              {/* Cinematic 16:9 / 4:3 Mobile Viewport */}
              <div className="relative w-full aspect-[4/3] sm:aspect-video rounded-2xl sm:rounded-3xl overflow-hidden border border-white/15 bg-[#110D1B] shadow-2xl">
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
                        transition={{ duration: 0.65 }}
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

                        {/* Subtle cinematic golden light sweep (compositor-only transform) */}
                        <motion.div
                          initial={{ x: '-110%', opacity: 0 }}
                          animate={{ x: '130%', opacity: [0, 0.22, 0] }}
                          transition={{
                            duration: 3.2,
                            ease: 'easeInOut',
                          }}
                          className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[#F6CA65]/25 to-transparent skew-x-[-18deg]"
                        />
                      </motion.div>
                    </AnimatePresence>

                    {/* Measured cinematic contrast scrim for accessible EN/HI subtitles */}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06040B]/95 via-[#06040B]/30 to-[#06040B]/60" />

                    {/* Top scene header overlay */}
                    <div className="absolute top-3 left-4 right-4 sm:top-5 sm:left-6 sm:right-6 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 text-[#F6CA65] font-medium min-w-0">
                        <span className="font-mono tabular-nums shrink-0">
                          {currentScene.sceneNumber} / 0{INTRO_STORYBOARD_SCENES.length}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-white font-display font-semibold truncate">
                          {currentScene[language].chapter}
                        </span>
                      </div>

                      {/* Subtle live audio visualizer bars when music or voice is playing */}
                      {(musicEnabled || voiceEnabled) && isPlaying && (
                        <div
                          aria-hidden="true"
                          className="hidden sm:flex items-end gap-0.5 h-3.5 shrink-0"
                        >
                          {[0, 1, 2, 3].map((bar) => (
                            <motion.span
                              key={bar}
                              animate={{ scaleY: [0.3, 1, 0.45, 0.9, 0.3] }}
                              transition={{
                                duration: 0.9 + bar * 0.15,
                                repeat: Infinity,
                                ease: 'easeInOut',
                              }}
                              className="w-0.5 h-full origin-bottom rounded-full bg-[#F6CA65]"
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Bottom Synchronized English / Hindi Subtitle Bar */}
                    {subtitleMode !== 'off' && (
                      <div className="absolute bottom-3 left-3 right-3 sm:bottom-5 sm:left-6 sm:right-6">
                        <motion.div
                          key={`${currentScene.id}-${language}-${subtitleMode}`}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.35 }}
                          className="rounded-xl bg-[#06040B]/75 backdrop-blur-sm border border-white/10 px-3.5 py-2.5 sm:px-5 sm:py-3.5 max-w-3xl space-y-1.5"
                        >
                          <p className="text-sm sm:text-lg font-medium text-white leading-snug">
                            {currentScene[language].subtitle}
                          </p>
                          {subtitleMode === 'both' && (
                            <p className="text-xs sm:text-sm text-[#F6CA65]/95 leading-snug">
                              {language === 'en'
                                ? currentScene.hi.subtitle
                                : currentScene.en.subtitle}
                            </p>
                          )}
                        </motion.div>
                      </div>
                    )}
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

              {/* Player Transport, Voice-Over, Music & Subtitles Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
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
                    onClick={() => {
                      void ensureMusicStarted();
                      setIsPlaying((p) => !p);
                    }}
                    aria-label={isPlaying ? 'Pause intro' : 'Play intro'}
                    className="min-h-[44px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="h-4 w-4" aria-hidden="true" />
                        <span>{isHi ? 'रोकें' : 'Pause'}</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4" aria-hidden="true" />
                        <span>{isHi ? 'चलाएँ' : 'Play'}</span>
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
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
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
                        ? isHi
                          ? 'आवाज़ चालू'
                          : 'Voice'
                        : isHi
                          ? 'आवाज़ बंद'
                          : 'Voice Off'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCycleSubtitles}
                    aria-label="Switch subtitle mode"
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      subtitleMode !== 'off'
                        ? 'border-[#7C3AED]/50 bg-[#1B152B] text-[#E5E0F5]'
                        : 'border-white/12 bg-[#141020] text-[#9E94BA] hover:text-white'
                    }`}
                  >
                    <Subtitles className="h-4 w-4 text-[#C4B5FD]" aria-hidden="true" />
                    <span className="whitespace-nowrap">{subtitleButtonLabel}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setShowScripts(true)}
                    className="min-h-[44px] px-3 rounded-xl border border-white/12 bg-[#141020] hover:bg-[#1E1730] text-xs font-medium text-[#D8D2E9] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#E8B143]" aria-hidden="true" />
                    <span className="hidden sm:inline">
                      {isHi ? 'स्क्रिप्ट देखें' : 'Scripts'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      stopSpeech();
                      setStage('finale');
                    }}
                    className="min-h-[44px] px-4 rounded-xl border border-[#E8B143]/40 bg-[#1B152B] hover:bg-[#261D3D] text-xs font-semibold text-[#F6CA65] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <span>{isHi ? 'आगे बढ़ें' : 'Continue'}</span>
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
                  <span>
                    {isHi ? 'स्टोरीबोर्ड व स्क्रिप्ट देखें' : 'View Storyboard & HI/EN Scripts'}
                  </span>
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
        <span>PIONYX · Smart Pioneer Exchange · {piEnv.network} · Pi (π) Only</span>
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
                  PIONYX Intro Storyboard & Bilingual Scripts (EN / हिन्दी)
                </h2>
                <p className="text-xs text-[#A89FC2] mt-0.5">
                  Includes synthesized cinematic ambient music, English/Hindi voice-over with auto-ducking, and synchronized bilingual subtitles.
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
                      <p className="text-[11px] font-semibold text-[#C4B5FD]">
                        English Voiceover & Subtitle
                      </p>
                      <p className="text-xs text-white leading-relaxed">{scene.en.narration}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold text-[#E8B143]">
                        हिन्दी वॉइसओवर व सबटाइटल
                      </p>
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
