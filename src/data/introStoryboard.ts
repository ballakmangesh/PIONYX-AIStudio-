import type { IntroLanguage } from '../types/pionyx';

/**
 * Ready-for-production video slots:
 * Drop final rendered MP4 files into /public/media/ and set these paths
 * (e.g. '/media/pionyx-intro-en.mp4' and '/media/pionyx-intro-hi.mp4')
 * to switch the intro player seamlessly to native <video> playback with subtitles.
 */
export const OPTIONAL_FINAL_VIDEO_URLS: Record<IntroLanguage, string | null> = {
  en: null,
  hi: null,
};

export interface StoryboardScene {
  id: string;
  sceneNumber: string;
  durationSec: number;
  image: string;
  alt: string;
  cameraMotion: {
    fromScale: number;
    toScale: number;
    fromX: number;
    toX: number;
  };
  visualDirection: string;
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

export const INTRO_STORYBOARD_SCENES: StoryboardScene[] = [
  {
    id: 'agriculture-farmers',
    sceneNumber: '01',
    durationSec: 6.5,
    image: '/src/assets/images/intro_agriculture_trade_1795714584418.jpg',
    alt: 'Farmers inspecting freshly harvested grain, vegetables, and orchard fruits at golden hour',
    cameraMotion: { fromScale: 1.0, toScale: 1.09, fromX: -12, toX: 12 },
    visualDirection:
      'Golden-hour crane sweep over lush farmland as farmers inspect harvested grain, seeds, fresh vegetables, and orchard produce ready for direct trade.',
    en: {
      chapter: 'Agriculture & Farm Produce',
      subtitle: 'From seeds and fertilizers to fresh harvests — farmers connect directly with buyers in Pi.',
      narration:
        'Every morning begins with people who feed the world. On PIONYX, farmers post crops, grains, fruits, vegetables, and farm needs directly — connecting with local and global buyers in Pi.',
    },
    hi: {
      chapter: 'कृषि और किसान उत्पाद',
      subtitle: 'बीज और खाद से लेकर ताज़ी फसल तक — किसान सीधे खरीदारों से पाई में जुड़ते हैं।',
      narration:
        'हर सुबह उन किसानों से शुरू होती है जो दुनिया का पेट भरते हैं। पायोनिक्स पर किसान अपनी फसल, अनाज, सब्ज़ियाँ, फल और खेती की ज़रूरतें सीधे साझा कर सकते हैं और पाई में सुरक्षित व्यापार कर सकते हैं।',
    },
  },
  {
    id: 'fabrication-welding',
    sceneNumber: '02',
    durationSec: 6.5,
    image: '/src/assets/images/intro_fabrication_industry_1795714585831.jpg',
    alt: 'Skilled welder TIG welding stainless steel alongside CNC laser cutting equipment',
    cameraMotion: { fromScale: 1.06, toScale: 1.0, fromX: 10, toX: -10 },
    visualDirection:
      'Slow-motion golden welding sparks inside a precision MS/SS fabrication bay, cutting smoothly to CNC turning, VMC milling, and fiber laser cutting.',
    en: {
      chapter: 'Fabrication, Welding & CNC Engineering',
      subtitle: 'MS, SS, aluminium, welding, CNC, VMC, and laser cutting workshops ready for your exact specs.',
      narration:
        'From stainless steel welding and aluminium fabrication to CNC, VMC, lathe, and laser cutting — workshops and engineers meet exact project specifications without middlemen.',
    },
    hi: {
      chapter: 'फैब्रिकेशन, वेल्डिंग और सीएनसी इंजीनियरिंग',
      subtitle: 'एमएस, एसएस, एल्युमिनियम, वेल्डिंग, सीएनसी, वीएमसी और लेज़र कटिंग वर्कशॉप सीधे आपकी ज़रूरत के लिए।',
      narration:
        'स्टेनलेस स्टील वेल्डिंग और एल्युमिनियम फैब्रिकेशन से लेकर सीएनसी, वीएमसी, लेथ और लेज़र कटिंग तक — हर इंजीनियरिंग वर्कशॉप और उद्योग को सीधे सही काम और सही ग्राहक मिलते हैं।',
    },
  },
  {
    id: 'workers-construction',
    sceneNumber: '03',
    durationSec: 6.5,
    image: '/src/assets/images/intro_workers_construction_1795714587055.jpg',
    alt: 'Engineers, technicians, and construction workers reviewing blueprints at a bridge project at sunrise',
    cameraMotion: { fromScale: 1.0, toScale: 1.08, fromX: 8, toX: -12 },
    visualDirection:
      'Sunrise panorama across a major civil construction site where engineers, certified welders, fitters, operators, contractors, and site workers review plans together.',
    en: {
      chapter: 'Jobs, Skilled Manpower & Construction',
      subtitle: 'Employers find skilled workers, engineers, and contractors — workers discover real jobs.',
      narration:
        'Need certified welders, fitters, machine operators, helpers, or civil contractors? Or looking for your next skilled job? PIONYX bridges employers, builders, and talent everywhere.',
    },
    hi: {
      chapter: 'रोज़गार, कुशल कारीगर और निर्माण कार्य',
      subtitle: 'नियोक्ताओं को मिलते हैं कुशल कारीगर और इंजीनियर — और कामगारों को मिलता है सही रोज़गार।',
      narration:
        'चाहे आपको वेल्डर, फिटर, मशीन ऑपरेटर, हेल्पर, इंजीनियर या ठेकेदार चाहिए, या आप अपने हुनर के लिए काम तलाश रहे हों — पायोनिक्स रोज़गार और निर्माण क्षेत्र के हर अवसर को जोड़ता है।',
    },
  },
  {
    id: 'manufacturing-machinery',
    sceneNumber: '04',
    durationSec: 6.5,
    image: '/src/assets/images/intro_manufacturing_machinery_1795714587014.jpg',
    alt: 'Modern industrial factory floor with heavy machinery, electric motors, and steel raw materials',
    cameraMotion: { fromScale: 1.08, toScale: 1.0, fromX: -10, toX: 10 },
    visualDirection:
      'Wide architectural glide down a gleaming industrial manufacturing floor lined with electric motors, pumps, steel coils, raw materials, and precision spare parts.',
    en: {
      chapter: 'Manufacturing, Machinery & Raw Materials',
      subtitle: 'Factories, metals, chemicals, electric motors, pumps, and spare parts at any industrial scale.',
      narration:
        'Powering factories and heavy industry — source raw materials, metals, chemicals, electric motors, pumps, tools, and production capacity from individual lots to full industrial scale.',
    },
    hi: {
      chapter: 'मैन्युफैक्चरिंग, मशीनरी और कच्चा माल',
      subtitle: 'फैक्ट्रियाँ, धातु, केमिकल, इलेक्ट्रिक मोटर, पंप और स्पेयर पार्ट्स — हर औद्योगिक स्तर पर उपलब्ध।',
      narration:
        'फैक्ट्रियों और बड़े उद्योगों की ताक़त — कच्चा माल, धातु, केमिकल, मोटर, पंप, औज़ार और भारी मशीनरी अब छोटे व्यवसाय से लेकर बड़े उद्योग तक एक ही मंच पर उपलब्ध हैं।',
    },
  },
  {
    id: 'global-trade-shops',
    sceneNumber: '05',
    durationSec: 6.5,
    image: '/src/assets/images/intro_global_logistics_shops_1795714588691.jpg',
    alt: 'Twilight view of an international container shipping port alongside illuminated retail shops and commercial streets',
    cameraMotion: { fromScale: 1.0, toScale: 1.09, fromX: 12, toX: -8 },
    visualDirection:
      'Twilight aerial transition linking neighborhood retail shops and wholesalers directly to international container shipping ports, freight cranes, and global logistics routes.',
    en: {
      chapter: 'Shops, Wholesale & Global Logistics',
      subtitle: 'Local retail shops, national distributors, and international import-export trade in one place.',
      narration:
        'From neighborhood shops, real estate, solar energy, and electronics to wholesale distribution and international shipping — PIONYX turns local supply into worldwide trade.',
    },
    hi: {
      chapter: 'व्यापार, दुकानें और वैश्विक लॉजिस्टिक्स',
      subtitle: 'स्थानीय दुकानों और थोक विक्रेताओं से लेकर अंतर्राष्ट्रीय आयात-निर्यात और शिपिंग तक।',
      narration:
        'स्थानीय दुकानों, होलसेल व्यापार, इलेक्ट्रॉनिक्स, सोलर ऊर्जा और प्रॉपर्टी से लेकर अंतर्राष्ट्रीय आयात-निर्यात और शिपिंग तक — पायोनिक्स हर व्यवसाय को वैश्विक बाज़ार से जोड़ता है।',
    },
  },
  {
    id: 'smart-matching',
    sceneNumber: '06',
    durationSec: 6.5,
    image: '/src/assets/images/welcome_hero_pionyx_1795710789500.jpg',
    alt: 'Interlocking obsidian-violet and brushed Pi-gold rings representing instant two-way NEED and OFFER matching',
    cameraMotion: { fromScale: 1.07, toScale: 1.0, fromX: -6, toX: 6 },
    visualDirection:
      'Signature PIONYX interlocking obsidian and Pi-gold rings rotate into alignment as NEED cards and OFFER cards snap together, illuminating mutual agreement and official Pi settlement.',
    en: {
      chapter: 'Instant Two-Way Smart Matching',
      subtitle: 'Post any legal NEED or OFFER in your own words. Both Pioneers match, agree, and settle in Pi.',
      narration:
        'Post any legal need or offer in your own words. PIONYX instantly matches compatible Pioneers, lets both sides review and agree, and settles securely with official Pi payments.',
    },
    hi: {
      chapter: 'त्वरित टू-वे स्मार्ट मैचिंग',
      subtitle: 'अपनी किसी भी वैध ज़रूरत या ऑफ़र को अपने शब्दों में पोस्ट करें। दोनों पक्ष सहमत हों और पाई में भुगतान करें।',
      narration:
        'अपनी किसी भी वैध ज़रूरत या ऑफ़र को अपने शब्दों में पोस्ट करें। पायोनिक्स तुरंत सही ज़रूरत को सही ऑफ़र से जोड़ता है, दोनों पक्षों की सहमति लेता है, और आधिकारिक पाई भुगतान से लेन-देन पूरा करता है।',
    },
  },
];

export const INTRO_FINAL_COPY: Record<
  IntroLanguage,
  {
    brand: string;
    subtitle: string;
    headline: string;
    subheadline: string;
    localizedTagline?: string;
    ctaStart: string;
    ctaReplay: string;
    ctaConnectPi: string;
  }
> = {
  en: {
    brand: 'PIONYX',
    subtitle: 'SMART PIONEER EXCHANGE',
    headline: 'EVERY NEED. EVERY OFFER. EVERY OPPORTUNITY.',
    subheadline: 'ONE GLOBAL MARKETPLACE FOR EVERYONE.',
    ctaStart: 'Get Started',
    ctaReplay: 'Replay Intro',
    ctaConnectPi: 'Sign in with Pi Network',
  },
  hi: {
    brand: 'PIONYX',
    subtitle: 'SMART PIONEER EXCHANGE',
    headline: 'EVERY NEED. EVERY OFFER. EVERY OPPORTUNITY.',
    subheadline: 'ONE GLOBAL MARKETPLACE FOR EVERYONE.',
    localizedTagline: 'हर ज़रूरत। हर ऑफ़र। हर अवसर। सबके लिए एक वैश्विक बाज़ार।',
    ctaStart: 'शुरू करें · Get Started',
    ctaReplay: 'इंट्रो फिर देखें',
    ctaConnectPi: 'Pi Network से साइन इन करें',
  },
};
