import type { KarachiArea } from '../types';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

interface SpeechWindow {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
}

export function isVoiceSearchSupported(): boolean {
  const w = window as unknown as SpeechWindow;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function startVoiceCapture(options: {
  lang?: string;
  onResult: (transcript: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): (() => void) | null {
  const w = window as unknown as SpeechWindow;
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) {
    options.onError('Voice input is not supported in this browser. Try Chrome or Edge.');
    options.onEnd();
    return null;
  }

  const rec = new Ctor();
  rec.lang = options.lang ?? 'ur-PK';
  rec.interimResults = false;
  rec.maxAlternatives = 1;

  rec.onresult = (event) => {
    const text = event.results?.[0]?.[0]?.transcript?.trim() ?? '';
    if (text) {
      options.onResult(text);
    } else {
      options.onError('Could not catch that. Please try speaking again.');
    }
  };

  rec.onerror = (event) => {
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      options.onError('Microphone permission denied.');
    } else if (event.error === 'no-speech') {
      options.onError('No speech detected. Please try again.');
    } else {
      options.onError('Voice capture stopped. Try typing instead.');
    }
  };

  rec.onend = () => {
    options.onEnd();
  };

  try {
    rec.start();
    return () => {
      try {
        rec.stop();
      } catch {
        // ignore stop race
      }
    };
  } catch {
    options.onError('Could not start microphone right now.');
    options.onEnd();
    return null;
  }
}

const AREA_ALIASES: Array<{ keywords: string[]; name: string }> = [
  { keywords: ['gulshan', 'گلشن'], name: 'Gulshan-e-Iqbal' },
  { keywords: ['jauhar', 'johar', 'جوہر'], name: 'Gulistan-e-Jauhar' },
  { keywords: ['clifton', 'کلفٹن', 'sea view', 'seaview'], name: 'Clifton' },
  { keywords: ['saddar', 'sadar', 'صدر'], name: 'Saddar' },
  { keywords: ['tower', 'ٹاور'], name: 'Tower' },
  { keywords: ['dha', 'defence', 'defense', 'ڈی ایچ اے'], name: 'DHA Phase 2' },
  { keywords: ['boat basin', 'بوٹ بیسن'], name: 'Boat Basin' },
  { keywords: ['chundrigar', 'چندریگر', 'iic'], name: 'I.I. Chundrigar Rd' },
  { keywords: ['numaish', 'نمائش'], name: 'Numaish' },
  { keywords: ['nursery', 'pechs', 'نرسری'], name: 'PECHS / Nursery' },
  { keywords: ['tariq', 'طارق'], name: 'Tariq Road' },
  { keywords: ['bahadurabad', 'بہادرآباد'], name: 'Bahadurabad' },
  { keywords: ['karsaz', 'کارساز'], name: 'Karsaz' },
  { keywords: ['university', 'ku', 'جامعہ'], name: 'Karachi University' },
  { keywords: ['expo', 'ایکسپو'], name: 'Expo Centre' },
  { keywords: ['north nazimabad', 'نارتھ ناظم'], name: 'North Nazimabad' },
  { keywords: ['nazimabad', 'ناظم آباد'], name: 'Nazimabad' },
  { keywords: ['ayesha manzil', 'عائشہ منزل'], name: 'Ayesha Manzil' },
  { keywords: ['sohrab goth', 'سہراب گوٹھ'], name: 'Sohrab Goth' },
  { keywords: ['surjani', 'سرجانی'], name: 'Surjani Town' },
  { keywords: ['orangi', 'اورنگی'], name: 'Orangi Town' },
  { keywords: ['korangi', 'کورنگی'], name: 'Korangi Crossing' },
  { keywords: ['malir', 'ملیر'], name: 'Malir Halt' },
  { keywords: ['airport', 'ایئرپورٹ', 'jinnah'], name: 'Jinnah Airport' },
];

function matchAreaFromPhrase(phrase: string, areas: KarachiArea[]): KarachiArea | null {
  const lower = phrase.toLowerCase();
  for (const area of areas) {
    if (lower.includes(area.name.toLowerCase()) || (area.urdu && phrase.includes(area.urdu))) {
      return area;
    }
  }
  for (const entry of AREA_ALIASES) {
    if (entry.keywords.some((k) => lower.includes(k))) {
      const hit = areas.find((a) => a.name === entry.name);
      if (hit) return hit;
    }
  }
  return null;
}

export function parseKarachiVoiceTrip(
  transcript: string,
  areas: KarachiArea[]
): { from: KarachiArea; to: KarachiArea } | null {
  const parts = transcript.split(/\s+(?:se|sey|to|say)\s+|\s*سے\s*/i);
  if (parts.length >= 2) {
    const from = matchAreaFromPhrase(parts[0], areas);
    const to = matchAreaFromPhrase(parts.slice(1).join(' '), areas);
    if (from && to && from.id !== to.id) {
      return { from, to };
    }
  }

  // Fallback: scan entire sentence for two distinct area mentions in spoken order
  const hits: Array<{ idx: number; area: KarachiArea }> = [];
  const lower = transcript.toLowerCase();
  for (const entry of AREA_ALIASES) {
    let bestIdx = -1;
    for (const k of entry.keywords) {
      const i = lower.indexOf(k);
      if (i !== -1 && (bestIdx === -1 || i < bestIdx)) bestIdx = i;
    }
    if (bestIdx !== -1) {
      const area = areas.find((a) => a.name === entry.name);
      if (area && !hits.some((h) => h.area.id === area.id)) {
        hits.push({ idx: bestIdx, area });
      }
    }
  }
  hits.sort((a, b) => a.idx - b.idx);
  if (hits.length >= 2) {
    return { from: hits[0].area, to: hits[1].area };
  }
  return null;
}
