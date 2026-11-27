import type { IntroLanguage } from '../types/pionyx';

const PROHIBITED_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: 'Weapons, Firearms & Explosives',
    regex: /\b(ak-?47|ar-?15|handgun|pistol|revolver|firearm|ammunition|explosive|bomb|grenade|detonator|illegal\s+weapon)\b/i,
  },
  {
    label: 'Illegal Drugs & Narcotics',
    regex: /\b(cocaine|heroin|methamphetamine|crystal\s+meth|fentanyl|lsd|mdma|ecstasy|opium|narcotics|weed\s+for\s+sale|ganja\s+for\s+sale|charas|smack\s+drug)\b/i,
  },
  {
    label: 'Counterfeit Currency & Forged Documents',
    regex: /\b(fake\s+currency|counterfeit\s+notes|forged\s+passport|fake\s+aadhaar|fake\s+pan\s+card|fake\s+license|forged\s+id|cloned\s+card|cvv\s+dumps)\b/i,
  },
  {
    label: 'Stolen Goods, Malware & Cybercrime',
    regex: /\b(stolen\s+phone|stolen\s+bike|stolen\s+car|ransomware|ddos\s+for\s+hire|hack\s+account|phishing\s+kit|keylogger\s+service)\b/i,
  },
  {
    label: 'Human, Organ & Protected Wildlife Trafficking',
    regex: /\b(kidney\s+for\s+sale|organ\s+sale|human\s+trafficking|ivory\s+tusk|tiger\s+skin|pangolin\s+scales)\b/i,
  },
  {
    label: 'Ponzi, Pyramid & Illegal Gambling',
    regex: /\b(guaranteed\s+double\s+money|ponzi\s+scheme|illegal\s+betting|satta\s+matka|carding\s+service)\b/i,
  },
];

// Detects Stellar/Pi raw secret keys (S + 55 base32 chars) or 24-word mnemonic passphrases
const PI_SECRET_KEY_REGEX = /\bS[A-Z2-7]{55}\b/;
const SEED_PHRASE_HINT_REGEX = /\b(passphrase|seed\s*phrase|secret\s*seed|recovery\s*phrase|private\s*key)\b/i;

export interface SafetyCheckResult {
  allowed: boolean;
  reason?: string;
  category?: string;
}

export function detectSecretSeedOrKey(text: string, lang: IntroLanguage = 'en'): SafetyCheckResult {
  const trimmed = text.trim();
  if (!trimmed) return { allowed: true };

  if (PI_SECRET_KEY_REGEX.test(trimmed)) {
    return {
      allowed: false,
      category: 'Private Key Protection',
      reason:
        lang === 'hi'
          ? 'सुरक्षा अलर्ट: प्राइवेट की जैसा टेक्स्ट पाया गया। PIONYX कभी भी प्राइवेट की या सीक्रेट सीड नहीं माँगता—इसे पोस्ट या चैट में न डालें।'
          : 'Security Block: A private key format was detected. PIONYX never collects private keys or secret seeds—never paste them in listings or chat.',
    };
  }

  // Check if message looks like a pasted 24-word lowercase alphabetic mnemonic passphrase
  const words = trimmed.split(/\s+/);
  const alphaWords = words.filter((w) => /^[a-z]{3,10}$/.test(w));
  if (words.length === 24 && alphaWords.length >= 22) {
    return {
      allowed: false,
      category: 'Secret Seed Protection',
      reason:
        lang === 'hi'
          ? 'सुरक्षा अलर्ट: 24-शब्दों का सीक्रेट पासफ़्रेज़ पाया गया! अपने वॉलेट की सुरक्षा के लिए इसे यहाँ साझा करना ब्लॉक कर दिया गया है।'
          : 'Security Block: This looks like a 24-word Pi Wallet passphrase. Submission was blocked to protect your wallet—never share your secret seed anywhere.',
    };
  }

  if (SEED_PHRASE_HINT_REGEX.test(trimmed) && words.length >= 12 && alphaWords.length >= 12) {
    return {
      allowed: false,
      category: 'Secret Seed Protection',
      reason:
        lang === 'hi'
          ? 'सुरक्षा अलर्ट: कृपया पासफ़्रेज़, सीक्रेट सीड या प्राइवेट की कभी साझा न करें।'
          : 'Security Block: Never request or share any wallet passphrase, secret seed, or private key on PIONYX.',
    };
  }

  return { allowed: true };
}

export function checkProhibitedContent(text: string, lang: IntroLanguage = 'en'): SafetyCheckResult {
  const seedCheck = detectSecretSeedOrKey(text, lang);
  if (!seedCheck.allowed) {
    return seedCheck;
  }

  for (const rule of PROHIBITED_PATTERNS) {
    if (rule.regex.test(text)) {
      return {
        allowed: false,
        category: rule.label,
        reason:
          lang === 'hi'
            ? `अवैध सामग्री ब्लॉक की गई (${rule.label}): PIONYX केवल वैध उत्पादों और सेवाओं की अनुमति देता है।`
            : `Prohibited Content Blocked (${rule.label}): PIONYX strictly prohibits illegal products, weapons, narcotics, forged documents, and unlawful services.`,
      };
    }
  }

  return { allowed: true };
}
