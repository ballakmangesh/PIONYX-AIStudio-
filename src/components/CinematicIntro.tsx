import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Headphones,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  Subtitles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  IntroLanguage,
  PiAuthenticatedUser,
  PiEnvironmentStatus,
} from '../types/pionyx';
import {
  CINEMA_FINALE_COPY,
  INTRO_SFX_CUES,
  INTRO_TOTAL_DURATION_SEC,
  getActiveAct,
  getActiveBeat,
} from '../data/introTimeline';
import { IntroAmbientAudio } from '../lib/introAudio';
import { PionyxCinemaCanvas } from './PionyxCinemaCanvas';

type SubtitleMode = 'both' | 'active' | 'off';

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

const TITLE_LETTERS = ['P', 'I', 'O', 'N', 'Y', 'X'];

function formatTimecode(sec: number): string {
  const clamped = Math.max(0, Math.min(INTRO_TOTAL_DURATION_SEC, Math.floor(sec)));
  const s = clamped < 10 ? `0${clamped}` : String(clamped);
  return `0:${s}`;
}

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
  const [timeSec, setTimeSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [musicMuted, setMusicMuted] = useState(false);
  const [musicVolume, setMusicVolume] = useState(0.75);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [subtitleMode, setSubtitleMode] = useState<SubtitleMode>('both');
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [voicesVersion, setVoicesVersion] = useState(0);

  // Shared mutable refs so the 3D WebGL canvas stays mounted with zero React teardown
  const timeSecRef = useRef(0);
  const isPlayingRef = useRef(true);
  const audioRef = useRef<IntroAmbientAudio | null>(null);
  const firedSfxIdsRef = useRef<Set<string>>(new Set());
  const spokenBeatKeyRef = useRef<string | null>(null);
  const lastTickMsRef = useRef<number>(Date.now());

  const isHi = language === 'hi';
  const activeAct = getActiveAct(timeSec);
  const activeBeat = getActiveBeat(timeSec);
  const finaleCopy = CINEMA_FINALE_COPY[language];
  const isFinale = timeSec >= 23.4;
  const isLogoTitleVisible = timeSec >= 15.8 && timeSec < 23.4;

  const getAudioEngine = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = new IntroAmbientAudio();
    }
    return audioRef.current;
  }, []);

  const unlockAudio = useCallback(async () => {
    const engine = getAudioEngine();
    engine.setVolume(musicVolume);
    engine.setMuted(musicMuted);
    const ok = await engine.start();
    if (ok) {
      setAudioUnlocked(true);
    }
    return ok;
  }, [getAudioEngine, musicMuted, musicVolume]);

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    audioRef.current?.setVoiceDucking(false);
  }, []);

  const pickVoice = useCallback((lang: IntroLanguage): SpeechSynthesisVoice | null => {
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

    // Prefer deep, authoritative cinematic English voices when available
    return (
      voices.find(
        (v) =>
          v.lang.toLowerCase().startsWith('en') &&
          /daniel|arthur|google uk english male|david|alex|natural|en-gb/i.test(v.name)
      ) ||
      voices.find((v) => v.lang.toLowerCase() === 'en-gb') ||
      voices.find((v) => v.lang.toLowerCase() === 'en-us') ||
      voices.find((v) => v.lang.toLowerCase() === 'en-in') ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
      null
    );
  }, []);

  const speakNarration = useCallback(
    (text: string, lang: IntroLanguage) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-US';
        // Slightly measured cadence & deeper pitch for movie-trailer narration feel
        utterance.rate = lang === 'hi' ? 0.93 : 0.92;
        utterance.pitch = lang === 'hi' ? 0.95 : 0.86;
        utterance.volume = 1.0;

        const chosen = pickVoice(lang);
        if (chosen) utterance.voice = chosen;

        utterance.onstart = () => audioRef.current?.setVoiceDucking(true);
        utterance.onend = () => audioRef.current?.setVoiceDucking(false);
        utterance.onerror = () => audioRef.current?.setVoiceDucking(false);
        window.speechSynthesis.speak(utterance);
      } catch {
        audioRef.current?.setVoiceDucking(false);
      }
    },
    [pickVoice]
  );

  // Sync ref mirrors
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  // Listen for browser voice pack load
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const onVoices = () => setVoicesVersion((v) => v + 1);
    window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
    };
  }, []);

  // Attempt graceful audio start on mount + auto-unlock on first user gesture
  useEffect(() => {
    void unlockAudio();
    const onFirstGesture = () => {
      void unlockAudio();
    };
    window.addEventListener('pointerdown', onFirstGesture, { once: true });
    window.addEventListener('keydown', onFirstGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
  }, [unlockAudio]);

  // Sync live volume, mute, and pause/resume into orchestral audio engine
  useEffect(() => {
    const engine = audioRef.current;
    if (!engine) return;
    engine.setVolume(musicVolume);
    engine.setMuted(musicMuted);
    if (isPlaying && !musicMuted) {
      engine.resume();
    } else if (!isPlaying) {
      engine.pause();
    }
  }, [musicVolume, musicMuted, isPlaying]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopSpeech();
      audioRef.current?.stop();
    };
  }, [stopSpeech]);

  // Master 30-second cinema clock + synchronized SFX cue dispatcher
  useEffect(() => {
    if (!isPlaying) return;
    lastTickMsRef.current = Date.now();

    const intervalId = window.setInterval(() => {
      const now = Date.now();
      const dt = Math.min(0.25, (now - lastTickMsRef.current) / 1000);
      lastTickMsRef.current = now;

      const next = Math.min(INTRO_TOTAL_DURATION_SEC, timeSecRef.current + dt);
      timeSecRef.current = next;
      setTimeSec(next);

      // Fire any crossed synchronized SFX cue exactly once
      for (const cue of INTRO_SFX_CUES) {
        if (next >= cue.timeSec && !firedSfxIdsRef.current.has(cue.id)) {
          firedSfxIdsRef.current.add(cue.id);
          audioRef.current?.playSfx(cue.type);
        }
      }

      if (next >= INTRO_TOTAL_DURATION_SEC) {
        setIsPlaying(false);
        isPlayingRef.current = false;
      }
    }, 60);

    return () => window.clearInterval(intervalId);
  }, [isPlaying]);

  // Synchronized English / Hindi voiceover per timeline beat
  useEffect(() => {
    if (!isPlaying || !voiceEnabled || !activeBeat) {
      if (!isPlaying || !voiceEnabled) stopSpeech();
      return;
    }

    const beatKey = `${activeBeat.id}:${language}`;
    if (spokenBeatKeyRef.current === beatKey) return;
    spokenBeatKeyRef.current = beatKey;
    speakNarration(activeBeat[language].narration, language);
  }, [activeBeat, isPlaying, voiceEnabled, language, voicesVersion, speakNarration, stopSpeech]);

  const handleSeek = (nextSec: number) => {
    const clamped = Math.max(0, Math.min(INTRO_TOTAL_DURATION_SEC, nextSec));
    timeSecRef.current = clamped;
    setTimeSec(clamped);
    // Mark earlier SFX cues fired so scrubbing doesn't replay old cues all at once
    const nextFired = new Set<string>();
    for (const cue of INTRO_SFX_CUES) {
      if (cue.timeSec <= clamped) nextFired.add(cue.id);
    }
    firedSfxIdsRef.current = nextFired;
    spokenBeatKeyRef.current = null;
    stopSpeech();
    void unlockAudio();
  };

  const handleReplay = () => {
    stopSpeech();
    firedSfxIdsRef.current = new Set();
    spokenBeatKeyRef.current = null;
    timeSecRef.current = 0;
    setTimeSec(0);
    setIsPlaying(true);
    isPlayingRef.current = true;
    audioRef.current?.resetProgression();
    void unlockAudio();
  };

  const handleTogglePlay = () => {
    void unlockAudio();
    if (timeSecRef.current >= INTRO_TOTAL_DURATION_SEC - 0.1) {
      handleReplay();
      return;
    }
    setIsPlaying((prev) => {
      const next = !prev;
      if (!next) stopSpeech();
      return next;
    });
  };

  const handleSkip = () => {
    stopSpeech();
    audioRef.current?.stop();
    onComplete();
  };

  const handleLanguageSwitch = (nextLang: IntroLanguage) => {
    void unlockAudio();
    spokenBeatKeyRef.current = null;
    stopSpeech();
    onChangeLanguage(nextLang);
  };

  const handleVolumeChange = (val: number) => {
    void unlockAudio();
    setMusicVolume(val);
    if (val > 0 && musicMuted) setMusicMuted(false);
    if (val === 0 && !musicMuted) setMusicMuted(true);
  };

  const handleToggleMute = () => {
    void unlockAudio();
    setMusicMuted((m) => !m);
  };

  const handleToggleVoice = () => {
    void unlockAudio();
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next) {
        stopSpeech();
      } else {
        spokenBeatKeyRef.current = null;
      }
      return next;
    });
  };

  const handleCycleSubtitles = () => {
    setSubtitleMode((prev) =>
      prev === 'both' ? 'active' : prev === 'active' ? 'off' : 'both'
    );
  };

  const progressPct = (timeSec / INTRO_TOTAL_DURATION_SEC) * 100;

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#030108] text-[#F4F1FA] select-none">
      {/* Real-Time Three.js 3D WebGL Cinema Stage (100% Unobstructed Full-Bleed) */}
      <PionyxCinemaCanvas timeSecRef={timeSecRef} isPlayingRef={isPlayingRef} />

      {/* Subtle Cinematic Vignette & Top/Bottom Readability Scrims */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_48%,rgba(3,1,8,0.72)_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#030108]/85 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-60 bg-gradient-to-t from-[#030108]/95 via-[#030108]/60 to-transparent"
      />

      {/* Minimal Top Cinema Bar (No backdrop-filter over WebGL) */}
      <header className="relative z-20 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-3.5 sm:pt-5 flex items-center justify-between gap-2">
        {/* Language Switcher: English / हिन्दी */}
        <div
          role="group"
          aria-label="Voice and subtitle language"
          className="flex items-center gap-1 p-1 rounded-xl bg-[#0D0819]/92 border border-white/12"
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
              onClick={() => handleLanguageSwitch(opt.id)}
              className={`min-h-[38px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                language === opt.id
                  ? 'bg-[#7C3AED] text-white'
                  : 'text-[#B8AFCE] hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Center subtle chapter label on sm+ screens */}
        {activeBeat && !isFinale && (
          <p className="hidden md:block text-[11px] font-mono tracking-[0.2em] text-[#F6CA65]/90 uppercase">
            {activeBeat[language].chapter}
          </p>
        )}

        {/* Top-right: Replay & Skip Intro */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReplay}
            aria-label="Replay intro from start"
            className="min-h-[44px] min-w-[44px] sm:px-3.5 rounded-xl border border-white/12 bg-[#0D0819]/92 hover:bg-[#19112B] text-xs font-medium text-[#D8D2E9] hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw className="h-4 w-4 text-[#C4B5FD]" aria-hidden="true" />
            <span className="hidden sm:inline">{isHi ? 'फिर देखें' : 'Replay'}</span>
          </button>

          <button
            type="button"
            onClick={handleSkip}
            className="min-h-[44px] px-3.5 sm:px-4 rounded-xl border border-[#E8B143]/35 bg-[#120C21]/95 hover:bg-[#1E1533] text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
          >
            <span>{isHi ? 'इंट्रो छोड़ें' : 'Skip Intro'}</span>
            <SkipForward className="h-3.5 w-3.5 text-[#F6CA65]" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Non-intrusive Tap-to-Enable-Sound trigger if mobile browser blocked initial autoplay */}
      {!audioUnlocked && !musicMuted && timeSec < 23.4 && (
        <div className="relative z-20 flex justify-center mt-2 px-4">
          <button
            type="button"
            onClick={() => void unlockAudio()}
            className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#E8B143]/45 bg-[#161026]/95 text-xs font-medium text-[#F6CA65] inline-flex items-center gap-2 cursor-pointer"
          >
            <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {isHi
                ? 'सिनेमैटिक संगीत और वॉइसओवर चालू करने के लिए टैप करें'
                : 'Tap to enable orchestral soundtrack & voiceover'}
            </span>
          </button>
        </div>
      )}

      {/* ACT III HERO METALLIC TITLE REVEAL (15.8s -> 23.4s) */}
      <AnimatePresence>
        {isLogoTitleVisible && (
          <motion.div
            key="act-logo-title"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none fixed inset-x-0 bottom-[228px] sm:bottom-[215px] z-10 flex flex-col items-center text-center px-4"
          >
            <div
              className="flex items-center justify-center gap-2 sm:gap-3.5"
              aria-label="PIONYX"
            >
              {TITLE_LETTERS.map((letter, idx) => (
                <motion.span
                  key={letter}
                  initial={{ opacity: 0, y: 20, scale: 0.88 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    duration: 0.6,
                    delay: idx * 0.08,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="font-display text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-[0.14em] bg-gradient-to-b from-[#FFF8DC] via-[#F6CA65] to-[#B77718] bg-clip-text text-transparent drop-shadow-[0_8px_28px_rgba(232,177,67,0.42)]"
                >
                  {letter}
                </motion.span>
              ))}
            </div>
            <motion.div
              initial={{ scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={{ duration: 0.7, delay: 0.45 }}
              className="h-[1px] w-44 sm:w-64 bg-gradient-to-r from-transparent via-[#F6CA65] to-transparent my-2.5"
            />
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.6 }}
              className="font-display text-xs sm:text-sm font-semibold tracking-[0.28em] text-[#DDD6FE]"
            >
              SMART PIONEER EXCHANGE
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ACT IV GRAND FINALE LOCKUP (23.4s -> 30.0s & Hold) */}
      <AnimatePresence>
        {isFinale && (
          <motion.section
            key="act-finale-lockup"
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
            className={`fixed inset-x-0 z-20 flex flex-col items-center text-center px-4 sm:px-6 transition-all ${
              controlsCollapsed ? 'bottom-16 sm:bottom-20' : 'bottom-[124px] sm:bottom-[132px]'
            }`}
          >
            <div className="w-full max-w-3xl space-y-2 sm:space-y-3">
              <p className="font-display text-xs sm:text-lg font-extrabold tracking-[0.16em] bg-gradient-to-b from-[#FFF8DC] via-[#F6CA65] to-[#C88820] bg-clip-text text-transparent">
                {finaleCopy.brandLine}
              </p>

              <div className="mx-auto h-[1px] w-36 sm:w-52 bg-gradient-to-r from-transparent via-[#E8B143]/80 to-transparent" />

              <h1 className="font-display text-xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white leading-tight drop-shadow-[0_4px_20px_rgba(0,0,0,0.85)]">
                {finaleCopy.headline}
              </h1>

              <p className="font-display text-xs sm:text-base font-semibold tracking-[0.13em] text-[#F6CA65]">
                {finaleCopy.subheadline}
              </p>

              {finaleCopy.localizedLine && (
                <p className="text-xs sm:text-sm text-[#DDD6FE] pt-0.5">
                  {finaleCopy.localizedLine}
                </p>
              )}

              {/* Thumb-Zone Primary Finale Actions */}
              <div className="pt-2.5 w-full max-w-md mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleSkip}
                  className="flex-1 min-h-[46px] px-5 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] active:scale-[0.98] text-white font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2 shadow-lg shadow-[#7C3AED]/30 transition-all whitespace-nowrap cursor-pointer"
                >
                  <span>{finaleCopy.ctaEnter}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>

                {piUser ? (
                  <button
                    type="button"
                    onClick={handleSkip}
                    className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#E8B143]/45 bg-[#161026]/95 text-[#F6CA65] font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>@{piUser.username}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onConnectPi}
                    disabled={authLoading}
                    className="min-h-[46px] px-4 py-2.5 rounded-xl border border-white/15 bg-[#110B20]/95 hover:bg-[#1B1330] text-white font-medium text-xs sm:text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60 whitespace-nowrap transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4 text-[#F6CA65]" aria-hidden="true" />
                    <span>{authLoading ? 'Connecting Pi SDK…' : finaleCopy.ctaConnectPi}</span>
                  </button>
                )}
              </div>

              {authError && (
                <div
                  role="alert"
                  className="mt-2 max-w-md mx-auto rounded-xl border border-amber-400/30 bg-[#1A1228]/95 px-3.5 py-2 text-left text-xs text-amber-200 flex items-start gap-2"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#E8B143]" aria-hidden="true" />
                  <span>{authError}</span>
                </div>
              )}

              <p className="text-[11px] text-[#9E94BA] pt-0.5">
                {piEnv.network} · Pi (π) Only · Official Pi SDK v2.0
              </p>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* SYNCHRONIZED BILINGUAL SUBTITLE OVERLAY (Acts I -> III) */}
      <AnimatePresence mode="wait">
        {activeBeat && !isFinale && subtitleMode !== 'off' && (
          <motion.div
            key={`${activeBeat.id}-${language}-${subtitleMode}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.35 }}
            className={`pointer-events-none fixed inset-x-0 z-20 flex justify-center px-4 transition-all ${
              controlsCollapsed ? 'bottom-16' : 'bottom-[124px] sm:bottom-[132px]'
            }`}
          >
            <div className="max-w-2xl rounded-xl bg-[#070410]/90 border border-white/10 px-4 py-2 text-center space-y-1">
              <p className="text-xs sm:text-base font-medium text-white leading-snug">
                {activeBeat[language].subtitle}
              </p>
              {subtitleMode === 'both' && (
                <p className="text-[11px] sm:text-xs text-[#F6CA65] leading-snug">
                  {language === 'en' ? activeBeat.hi.subtitle : activeBeat.en.subtitle}
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* UNIFIED COLLAPSIBLE BOTTOM CINEMA CONTROL DOCK (Single-Row Compact on Mobile) */}
      <div className="fixed bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 z-30 w-[94vw] max-w-[820px] flex flex-col items-center">
        {controlsCollapsed ? (
          <button
            type="button"
            onClick={() => setControlsCollapsed(false)}
            aria-expanded={false}
            aria-label="Show cinema controls"
            className="min-h-[38px] px-4 py-1.5 rounded-xl border border-white/15 bg-[#0D0819]/95 hover:bg-[#19112B] text-xs font-medium text-[#D8D2E9] hover:text-white inline-flex items-center gap-1.5 shadow-xl transition-colors cursor-pointer"
          >
            <ChevronUp className="h-4 w-4 text-[#F6CA65]" aria-hidden="true" />
            <span>{isHi ? 'कंट्रोल दिखाएँ' : 'Show Controls'}</span>
          </button>
        ) : (
          <div className="w-full rounded-2xl border border-white/12 bg-[#0D0819]/95 px-3 sm:px-4 py-2.5 shadow-2xl space-y-2">
            {/* Interactive 30-Second Scrubber + Timecode + Inline Collapse Button */}
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-[#F6CA65] tabular-nums w-8 shrink-0">
                {formatTimecode(timeSec)}
              </span>

              <div className="relative flex-1 flex items-center">
                <input
                  type="range"
                  min={0}
                  max={INTRO_TOTAL_DURATION_SEC}
                  step={0.1}
                  value={timeSec}
                  aria-label="Intro timeline scrubber"
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  className="w-full h-1.5 accent-[#E8B143] bg-white/15 rounded-full cursor-pointer"
                />
                {/* Subtle progress highlight */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 h-1.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#F6CA65]"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <span className="font-mono text-[11px] text-[#9E94BA] tabular-nums w-8 text-right shrink-0">
                0:{INTRO_TOTAL_DURATION_SEC}
              </span>

              <button
                type="button"
                onClick={() => setControlsCollapsed(true)}
                aria-expanded={true}
                aria-label="Hide cinema controls"
                title={isHi ? 'सिनेमा व्यू' : 'Hide Controls'}
                className="h-7 w-7 rounded-lg border border-white/10 bg-[#161028] hover:bg-[#23193E] text-[#C7BFE0] hover:text-white inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <ChevronDown className="h-3.5 w-3.5 text-[#F6CA65]" aria-hidden="true" />
              </button>
            </div>

            {/* Single-Row Transport, Music Volume, Voiceover & Subtitle Controls */}
            <div className="flex flex-nowrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={isPlaying ? 'Pause intro' : 'Play intro'}
                  className="min-h-[42px] px-2.5 sm:px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-4 w-4" aria-hidden="true" />
                      <span className="hidden sm:inline">{isHi ? 'रोकें' : 'Pause'}</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" aria-hidden="true" />
                      <span className="hidden sm:inline">
                        {timeSec >= INTRO_TOTAL_DURATION_SEC - 0.1
                          ? isHi
                            ? 'फिर चलाएँ'
                            : 'Replay'
                          : isHi
                            ? 'चलाएँ'
                            : 'Play'}
                      </span>
                    </>
                  )}
                </button>

                {/* Music Mute + Volume Slider */}
                <div className="flex items-center gap-1 px-1.5 sm:px-2 rounded-xl border border-white/12 bg-[#140E24] min-h-[42px]">
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    aria-label={musicMuted ? 'Unmute music' : 'Mute music'}
                    className="h-8 w-8 rounded-lg flex items-center justify-center text-[#F6CA65] hover:bg-white/[0.06] cursor-pointer"
                  >
                    {musicMuted || musicVolume === 0 ? (
                      <VolumeX className="h-4 w-4 text-[#9E94BA]" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={musicMuted ? 0 : musicVolume}
                    aria-label="Music volume"
                    onChange={(e) => handleVolumeChange(Number(e.target.value))}
                    className="w-16 sm:w-24 h-1.5 accent-[#E8B143] cursor-pointer"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* Voice-Over Toggle */}
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  aria-label={voiceEnabled ? 'Turn voiceover off' : 'Turn voiceover on'}
                  className={`min-h-[42px] px-2.5 sm:px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    voiceEnabled
                      ? 'border-[#E8B143]/45 bg-[#20182E] text-[#F6CA65]'
                      : 'border-white/12 bg-[#140E24] text-[#9E94BA] hover:text-white'
                  }`}
                >
                  {voiceEnabled ? (
                    <Mic className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <MicOff className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">
                    {voiceEnabled
                      ? isHi
                        ? 'वॉइस चालू'
                        : 'Voice On'
                      : isHi
                        ? 'वॉइस बंद'
                        : 'Voice Off'}
                  </span>
                </button>

                {/* Subtitle Toggle */}
                <button
                  type="button"
                  onClick={handleCycleSubtitles}
                  aria-label="Cycle subtitle mode"
                  className={`min-h-[42px] px-2.5 sm:px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    subtitleMode !== 'off'
                      ? 'border-[#7C3AED]/45 bg-[#1B1330] text-white'
                      : 'border-white/12 bg-[#140E24] text-[#9E94BA] hover:text-white'
                  }`}
                >
                  <Subtitles className="h-4 w-4 text-[#C4B5FD]" aria-hidden="true" />
                  <span className="whitespace-nowrap">
                    {subtitleMode === 'both'
                      ? 'EN+हिन्दी'
                      : subtitleMode === 'active'
                        ? isHi
                          ? 'हिन्दी'
                          : 'EN'
                        : 'CC Off'}
                  </span>
                </button>

                {/* Act Indicator (static, zero pulsating dots) */}
                <span className="hidden md:inline-block px-2 text-[11px] font-mono text-[#9E94BA] uppercase">
                  {activeAct}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
