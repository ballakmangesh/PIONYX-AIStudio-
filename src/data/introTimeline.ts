import type { IntroLanguage } from '../types/pionyx';

export const INTRO_TOTAL_DURATION_SEC = 30;

export type IntroActId = 'ignition' | 'earth' | 'logo' | 'finale';

export type IntroSfxCueType = 'ignite' | 'whoosh' | 'impact' | 'finale_swell';

export interface IntroSubtitleBeat {
  id: string;
  startSec: number;
  endSec: number;
  act: IntroActId;
  en: {
    chapter: string;
    subtitle: string;
    narration: string;
  };
  hi: {
    chapter: string;
    subtitle: string;
    narration: string;
  };
}

export interface IntroSfxCue {
  id: string;
  timeSec: number;
  type: IntroSfxCueType;
}

export const INTRO_SFX_CUES: IntroSfxCue[] = [
  { id: 'sfx-ignite', timeSec: 0.45, type: 'ignite' },
  { id: 'sfx-earth-whoosh', timeSec: 5.0, type: 'whoosh' },
  { id: 'sfx-logo-whoosh', timeSec: 14.3, type: 'whoosh' },
  { id: 'sfx-logo-impact', timeSec: 15.8, type: 'impact' },
  { id: 'sfx-finale-swell', timeSec: 23.4, type: 'finale_swell' },
];

export const INTRO_TIMELINE_BEATS: IntroSubtitleBeat[] = [
  {
    id: 'beat-ignition',
    startSec: 0.4,
    endSec: 5.0,
    act: 'ignition',
    en: {
      chapter: '01 · THE GOLDEN SPARK',
      subtitle: 'In a world of endless needs, skills, and opportunities… one spark connects us all.',
      narration:
        'In a world of endless needs, skills, and opportunities, one golden spark connects us all.',
    },
    hi: {
      chapter: '01 · सुनहरी शुरुआत',
      subtitle: 'ज़रूरतों, हुनर और अवसरों से भरी इस दुनिया में… एक सुनहरी रोशनी सबको जोड़ती है।',
      narration:
        'ज़रूरतों, हुनर और अवसरों से भरी इस दुनिया में, एक सुनहरी रोशनी सबको जोड़ती है।',
    },
  },
  {
    id: 'beat-earth-1',
    startSec: 5.0,
    endSec: 9.8,
    act: 'earth',
    en: {
      chapter: '02 · GLOBAL PIONEER NETWORK',
      subtitle: 'Across cities, farms, workshops, and industries — Pioneers create real value every day.',
      narration:
        'Across cities, farms, workshops, and industries, millions of Pioneers create real value every single day.',
    },
    hi: {
      chapter: '02 · वैश्विक पायनियर नेटवर्क',
      subtitle: 'शहरों, खेतों, वर्कशॉप और उद्योगों तक — पायनियर्स हर दिन वास्तविक मूल्य बनाते हैं।',
      narration:
        'शहरों, खेतों, वर्कशॉप और उद्योगों तक, लाखों पायनियर्स हर दिन वास्तविक मूल्य बनाते हैं।',
    },
  },
  {
    id: 'beat-earth-2',
    startSec: 9.8,
    endSec: 14.6,
    act: 'earth',
    en: {
      chapter: '03 · BORDERLESS PI EXCHANGE',
      subtitle: 'Every local NEED meets the right global OFFER — directly, transparently, and in Pi.',
      narration:
        'Now every local need meets the right global offer — directly, transparently, and exclusively in Pi.',
    },
    hi: {
      chapter: '03 · वैश्विक Pi एक्सचेंज',
      subtitle: 'हर स्थानीय ज़रूरत सीधे सही वैश्विक ऑफ़र से मिलती है — पारदर्शी और केवल Pi में।',
      narration:
        'अब हर स्थानीय ज़रूरत सीधे सही वैश्विक ऑफ़र से मिलती है — पारदर्शी और केवल पाई में।',
    },
  },
  {
    id: 'beat-logo',
    startSec: 14.8,
    endSec: 23.2,
    act: 'logo',
    en: {
      chapter: '04 · PIONYX REVEAL',
      subtitle: 'Introducing PIONYX — instant matching, direct chat, and trusted Pi-powered trade.',
      narration:
        'Introducing PIONYX. Instant smart matching, direct chat, and trusted Pi-powered trade built for everyone.',
    },
    hi: {
      chapter: '04 · PIONYX प्रस्तुति',
      subtitle: 'पेश है PIONYX — तुरंत स्मार्ट मैचिंग, डायरेक्ट चैट और विश्वसनीय Pi व्यापार।',
      narration:
        'पेश है पायोनिक्स। तुरंत स्मार्ट मैचिंग, डायरेक्ट चैट और सबके लिए बना विश्वसनीय पाई व्यापार।',
    },
  },
  {
    id: 'beat-finale',
    startSec: 23.4,
    endSec: 30.0,
    act: 'finale',
    en: {
      chapter: '05 · ONE GLOBAL MARKETPLACE',
      subtitle: 'Every need. Every offer. Every opportunity. One global marketplace for everyone.',
      narration:
        'PIONYX, Smart Pioneer Exchange. Every need. Every offer. Every opportunity. One global marketplace for everyone.',
    },
    hi: {
      chapter: '05 · एक वैश्विक बाज़ार',
      subtitle: 'हर ज़रूरत। हर ऑफ़र। हर अवसर। सबके लिए एक वैश्विक बाज़ार।',
      narration:
        'पायोनिक्स, स्मार्ट पायनियर एक्सचेंज। हर ज़रूरत। हर ऑफ़र। हर अवसर। सबके लिए एक वैश्विक बाज़ार।',
    },
  },
];

export const CINEMA_FINALE_COPY: Record<
  IntroLanguage,
  {
    brandLine: string;
    headline: string;
    subheadline: string;
    localizedLine?: string;
    ctaEnter: string;
    ctaReplay: string;
    ctaConnectPi: string;
  }
> = {
  en: {
    brandLine: 'PIONYX – SMART PIONEER EXCHANGE',
    headline: 'EVERY NEED. EVERY OFFER. EVERY OPPORTUNITY.',
    subheadline: 'ONE GLOBAL MARKETPLACE FOR EVERYONE.',
    ctaEnter: 'Enter Marketplace',
    ctaReplay: 'Replay 30s Intro',
    ctaConnectPi: 'Sign in with Pi Network',
  },
  hi: {
    brandLine: 'PIONYX – SMART PIONEER EXCHANGE',
    headline: 'EVERY NEED. EVERY OFFER. EVERY OPPORTUNITY.',
    subheadline: 'ONE GLOBAL MARKETPLACE FOR EVERYONE.',
    localizedLine: 'हर ज़रूरत। हर ऑफ़र। हर अवसर। सबके लिए एक वैश्विक बाज़ार।',
    ctaEnter: 'मार्केटप्लेस में प्रवेश करें',
    ctaReplay: 'इंट्रो फिर देखें',
    ctaConnectPi: 'Pi Network से साइन इन करें',
  },
};

export function getActiveAct(timeSec: number): IntroActId {
  if (timeSec < 5.0) return 'ignition';
  if (timeSec < 14.6) return 'earth';
  if (timeSec < 23.4) return 'logo';
  return 'finale';
}

export function getActiveBeat(timeSec: number): IntroSubtitleBeat | null {
  for (const beat of INTRO_TIMELINE_BEATS) {
    if (timeSec >= beat.startSec && timeSec < beat.endSec) {
      return beat;
    }
  }
  return null;
}
