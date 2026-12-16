import type { TrainBoardItem } from "@/types/legacy-board";

/**
 * Station code -> accurate Hindi name (Devanagari)
 */
const STATION_CODE_HI: Record<string, string> = {
  KRBA: "कोरबा",
  BSP: "बिलासपुर",
  R: "रायपुर",
  GAD: "गेवरा रोड",
  GTW: "गतोरा",
  JRMG: "जयरामनगर",
  RIG: "रायगढ़",
  TIG: "टिटलागढ़",
  JSG: "झारसुगुड़ा",
  G: "गोंदिया",
  TATA: "टाटानगर",
  TVCN: "तिरुवनंतपुरम उत्तर",
  KCVL: "कोच्चुवेली",
  TVC: "तिरुवनंतपुरम सेंट्रल",
  VSKP: "विशाखापत्तनम",
  NITR: "इतवारी",
  NGP: "नागपुर",
  YPR: "यशवंतपुर",
  SBC: "बेंगलुरु",
  ASR: "अमृतसर",
  DURG: "दुर्ग",
  DGR: "दुर्ग",
  CPH: "चांपा",
  AKT: "अकलतरा",
  SDL: "शहडोल",
  APR: "अनूपपुर",
  USL: "उसलापुर",
  PND: "पेंड्रा रोड",
  KTE: "कटनी",
  JBP: "जबलपुर",
  BPL: "भोपाल",
  RKMP: "रानी कमलापति",
  NZM: "हज़रत निज़ामुद्दीन",
  NDLS: "नई दिल्ली",
  DLI: "दिल्ली",
  HWH: "हावड़ा",
  SHM: "शालीमार",
  SRC: "संतरागाछी",
  CSMT: "मुंबई सीएसएमटी",
  LTT: "लोकमान्य तिलक टर्मिनस",
  PUNE: "पुणे",
  SC: "सिकंदराबाद",
  HYB: "हैदराबाद",
  MAS: "चेन्नई सेंट्रल",
  PNBE: "पटना",
  RNC: "रांची",
  HTE: "हटिया",
  ROU: "राउरकेला",
  BBS: "भुवनेश्वर",
  PURI: "पुरी",
  SBP: "संबलपुर",
  BZA: "विजयवाड़ा",
  KGP: "खड़गपुर",
  CNB: "कानपुर सेंट्रल",
  LKO: "लखनऊ",
  PRYJ: "प्रयागराज",
  BSB: "वाराणसी",
  ADI: "अहमदाबाद",
  ST: "सूरत",
  INDB: "इंदौर",
  GWL: "ग्वालियर",
  AGC: "आगरा कैंट",
  JHS: "वीरांगना लक्ष्मीबाई झाँसी",
};

/**
 * English station / city words -> Hindi
 */
const STATION_WORD_HI: Record<string, string> = {
  KORBA: "कोरबा",
  BILASPUR: "बिलासपुर",
  RAIPUR: "रायपुर",
  GEVRA: "गेवरा",
  ROAD: "रोड",
  GATORA: "गतोरा",
  JAIRAMNAGAR: "जयरामनगर",
  RAIGARH: "रायगढ़",
  TITLAGARH: "टिटलागढ़",
  JHARSUGUDA: "झारसुगुड़ा",
  GONDIA: "गोंदिया",
  TATANAGAR: "टाटानगर",
  THIRUVANANTHAPURAM: "तिरुवनंतपुरम",
  TRIVANDRUM: "तिरुवनंतपुरम",
  NORTH: "उत्तर",
  SOUTH: "दक्षिण",
  EAST: "पूर्व",
  WEST: "पश्चिम",
  CENTRAL: "सेंट्रल",
  VISAKHAPATNAM: "विशाखापत्तनम",
  ITWARI: "इतवारी",
  NAGPUR: "नागपुर",
  YESVANTPUR: "यशवंतपुर",
  AMRITSAR: "अमृतसर",
  DURG: "दुर्ग",
  CHAMPA: "चांपा",
  AKALTARA: "अकलतरा",
  HOWRAH: "हावड़ा",
  SHALIMAR: "शालीमार",
  DELHI: "दिल्ली",
  NEW: "नई",
  MUMBAI: "मुंबई",
  PUNE: "पुणे",
  SECUNDERABAD: "सिकंदराबाद",
  HYDERABAD: "हैदराबाद",
  CHENNAI: "चेन्नई",
  PATNA: "पटना",
  RANCHI: "रांची",
  ROURKELA: "राउरकेला",
  BHUBANESWAR: "भुवनेश्वर",
  PURI: "पुरी",
  SAMBALPUR: "संबलपुर",
  JABALPUR: "जबलपुर",
  BHOPAL: "भोपाल",
  KATNI: "कटनी",
  ANUPPUR: "अनूपपुर",
  SHAHDOL: "शहडोल",
  USLAPUR: "उसलापुर",
  BHATAPARA: "भाटापारा",
  TILDA: "तिल्दा",
  DONGARGARH: "डोंगरगढ़",
  RAJNANDGAON: "राजनांदगाँव",
  AMRAVATI: "अमरावती",
  AKOLA: "अकोला",
  BHUSAVAL: "भुसावल",
  JN: "जंक्शन",
  JUNCTION: "जंक्शन",
  CITY: "सिटी",
  CANT: "कैंट",
  CANTT: "कैंट",
  END: "छोर",
  TERMINUS: "टर्मिनस",
  TERMINAL: "टर्मिनल",
};

/**
 * Named trains, abbreviations, and train categories -> proper Indian Railways Hindi
 */
const TRAIN_TOKEN_HI: Record<string, string> = {
  SF: "सुपरफास्ट",
  SUPERFAST: "सुपरफास्ट",
  EXP: "एक्सप्रेस",
  EXPRES: "एक्सप्रेस",
  EXPRESS: "एक्सप्रेस",
  PASS: "पैसेंजर",
  PASSENGER: "पैसेंजर",
  MEMU: "मेमू",
  DEMU: "डेमू",
  EMU: "ईएमयू",
  MAIL: "मेल",
  SPL: "विशेष",
  SPECIAL: "विशेष",
  FAST: "फास्ट",
  LOCAL: "लोकल",
  SHUTTLE: "शटल",
  INTERCITY: "इंटरसिटी",
  SHATABDI: "शताब्दी",
  JANSHATABDI: "जनशताब्दी",
  RAJDHANI: "राजधानी",
  VANDE: "वंदे",
  BHARAT: "भारत",
  DURONTO: "दुरंतो",
  GARIB: "गरीब",
  RATH: "रथ",
  SAMPARK: "संपर्क",
  KRANTI: "क्रांति",
  HUMSAFAR: "हमसफ़र",
  TEJAS: "तेजस",
  LINK: "लिंक",
  AC: "एसी",
  TEST: "टेस्ट",

  // Named regional & trunk express trains
  SHIVNATH: "शिवनाथ",
  HASDEO: "हसदेव",
  WAINGANGA: "वैनगंगा",
  CHATTISGARH: "छत्तीसगढ़",
  CHHATTISGARH: "छत्तीसगढ़",
  AMARKANTAK: "अमरकंटक",
  NARMADA: "नर्मदा",
  MAHANADI: "महानदी",
  UTKAL: "उत्कल",
  KALINGA: "कलिंग",
  KALINGAUTKAL: "कलिंग उत्कल",
  GITANJALI: "गीतांजलि",
  AZAD: "आज़ाद",
  HIND: "हिंद",
  GONDWANA: "गोंडवाना",
  SAMTA: "समता",
  SOUTH: "दक्षिण",
  BIHAR: "बिहार",
  COROMANDEL: "कोरोमंडल",
  KONARK: "कोणार्क",
  DAKSHIN: "दक्षिण",
  JANATA: "जनता",
  SARVODAYA: "सर्वोदय",
  SARVODYA: "सर्वोदय",
  POORVA: "पूर्वा",
  MAHARASHTRA: "महाराष्ट्र",
  VIDARBHA: "विदर्भ",
  SEVAGRAM: "सेवाग्राम",
  NAVAJIVAN: "नवजीवन",
  KARNATAKA: "कर्नाटक",
  ANDHRA: "आंध्र",
  TELANGANA: "तेलंगाना",
  KERALA: "केरल",
  SABARI: "सबरी",
  RAPTISAGAR: "राप्तीसागर",
  HIRAKUND: "हीराकुंड",
  ISPAT: "इस्पात",
  STEEL: "स्टील",
  JAN: "जन",
  SHATABADI: "शताब्दी",
  MAHAMANA: "महामना",
  ANTYODAYA: "अंत्योदय",
  UDAY: "उदय",
  FESTIVAL: "त्योहार",
  HOLIDAY: "होलीडे",
  SUMMER: "ग्रीष्मकालीन",
  WINTER: "शीतकालीन",
};

const ZONE_CODE_HI: Record<string, string> = {
  SECR: "दक्षिण पूर्व मध्य रेलवे",
  SER: "दक्षिण पूर्व रेलवे",
  SCR: "दक्षिण मध्य रेलवे",
  SR: "दक्षिण रेलवे",
  SWR: "दक्षिण पश्चिम रेलवे",
  CR: "मध्य रेलवे",
  WR: "पश्चिम रेलवे",
  WCR: "पश्चिम मध्य रेलवे",
  NR: "उत्तर रेलवे",
  NCR: "उत्तर मध्य रेलवे",
  NER: "पूर्वोत्तर रेलवे",
  NWR: "उत्तर पश्चिम रेलवे",
  NFR: "पूर्वोत्तर सीमांत रेलवे",
  ER: "पूर्व रेलवे",
  ECR: "पूर्व मध्य रेलवे",
  ECOR: "पूर्व तटीय रेलवे",
  KR: "कोंकण रेलवे",
};

/**
 * Syllable-aware fallback transliteration for unknown English words into readable Devanagari,
 * avoiding raw consonant+halant clusters.
 */
function transliterateWordToHindi(word: string): string {
  const w = word.toLowerCase();
  if (!/^[a-z]+$/.test(w)) return word;

  const digraphs: Array<[string, string, boolean]> = [
    ["chh", "छ", true],
    ["sh", "श", true],
    ["ch", "च", true],
    ["th", "थ", true],
    ["dh", "ध", true],
    ["bh", "भ", true],
    ["ph", "फ", true],
    ["gh", "घ", true],
    ["kh", "ख", true],
    ["jh", "झ", true],
    ["ng", "ंग", false],
    ["oo", "ू", false],
    ["ee", "ी", false],
    ["ai", "ै", false],
    ["au", "ौ", false],
    ["ou", "ौ", false],
  ];

  const consonants: Record<string, string> = {
    b: "ब",
    c: "क",
    d: "द",
    f: "फ",
    g: "ग",
    h: "ह",
    j: "ज",
    k: "क",
    l: "ल",
    m: "म",
    n: "न",
    p: "प",
    q: "क",
    r: "र",
    s: "स",
    t: "त",
    v: "व",
    w: "व",
    x: "क्स",
    y: "य",
    z: "ज़",
  };

  const independentVowels: Record<string, string> = {
    a: "अ",
    e: "ए",
    i: "इ",
    o: "ओ",
    u: "उ",
  };

  const vowelMatras: Record<string, string> = {
    a: "ा",
    e: "े",
    i: "ि",
    o: "ो",
    u: "ु",
  };

  let out = "";
  let i = 0;
  let lastWasConsonant = false;

  while (i < w.length) {
    let matched = false;
    for (const [pat, dev, isCons] of digraphs) {
      if (w.startsWith(pat, i)) {
        if (!isCons && (pat === "oo" || pat === "ee" || pat === "ai" || pat === "au" || pat === "ou")) {
          if (lastWasConsonant) {
            out += dev;
          } else {
            const indep: Record<string, string> = {
              "ू": "ऊ",
              "ी": "ई",
              "ै": "ऐ",
              "ौ": "औ",
            };
            out += indep[dev] ?? dev;
          }
          lastWasConsonant = false;
        } else {
          out += dev;
          lastWasConsonant = isCons;
        }
        i += pat.length;
        matched = true;
        break;
      }
    }
    if (matched) continue;

    const ch = w[i];
    if (ch in independentVowels) {
      if (lastWasConsonant) {
        // Short 'a' is inherent in Hindi consonants unless final or explicit long 'aa'
        if (ch === "a") {
          if (i === w.length - 1) out += "ा";
        } else {
          out += vowelMatras[ch];
        }
      } else {
        out += independentVowels[ch];
      }
      lastWasConsonant = false;
      i += 1;
      continue;
    }

    if (ch in consonants) {
      out += consonants[ch];
      lastWasConsonant = true;
      i += 1;
      continue;
    }

    out += ch;
    lastWasConsonant = false;
    i += 1;
  }

  return out;
}

function translateStationNameToHindi(name?: string | null): string | null {
  if (!name) return null;
  const cleaned = name
    .trim()
    .toUpperCase()
    .replace(/\b(JN|JUNCTION)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;

  const words = cleaned.split(" ").map((w) => {
    if (STATION_WORD_HI[w]) return STATION_WORD_HI[w];
    if (STATION_CODE_HI[w]) return STATION_CODE_HI[w];
    return transliterateWordToHindi(w);
  });

  return words.join(" ").trim();
}

function translateTokenToHindi(
  token: string,
  train: Pick<TrainBoardItem, "source" | "sourceName" | "dest" | "destName">
): string {
  const upper = token.toUpperCase();

  if (TRAIN_TOKEN_HI[upper]) return TRAIN_TOKEN_HI[upper];
  if (STATION_CODE_HI[upper]) return STATION_CODE_HI[upper];

  if (train.source && upper === train.source.toUpperCase()) {
    const srcHi = translateStationNameToHindi(train.sourceName);
    if (srcHi) return srcHi;
  }
  if (train.dest && upper === train.dest.toUpperCase()) {
    const dstHi = translateStationNameToHindi(train.destName);
    if (dstHi) return dstHi;
  }

  if (STATION_WORD_HI[upper]) return STATION_WORD_HI[upper];

  return transliterateWordToHindi(upper);
}

/**
 * Checks whether a backend-provided Hindi string looks like broken consonant+halant
 * transliteration (e.g. "त्व्स्न् क्र्ब स्फ् इएक्सप्").
 */
function isBrokenTransliteration(text: string): boolean {
  // Normal Hindi words rarely contain multiple consecutive halants or word-ending halants
  return /्[^\s]{1,3}्/.test(text) || /्(\s|$)/.test(text);
}

/**
 * Converts a train's name into accurate, readable Indian Railways Hindi.
 */
export function getHindiTrainName(
  train: Pick<
    TrainBoardItem,
    "trainNo" | "trainName" | "trainNameHindi" | "source" | "sourceName" | "dest" | "destName"
  >
): string {
  const rawName = (train.trainName || "").trim();
  const backendHindi = (train.trainNameHindi || "").trim();

  // Handle route-pair shorthand like "GAD-R MEMU", "KRBA-R PASS", "JSG-G"
  const pairMatch = rawName.match(
    /^([A-Za-z]{1,6})\s*[-–/]\s*([A-Za-z]{1,6})(?:\s+(.*))?$/
  );
  if (pairMatch) {
    const [, leftCode, rightCode, rest] = pairMatch;
    const leftHi = translateTokenToHindi(leftCode, train);
    const rightHi = translateTokenToHindi(rightCode, train);
    const restTokens = rest
      ? rest
          .split(/\s+/)
          .filter(Boolean)
          .map((t) => translateTokenToHindi(t, train))
      : [];

    // For bare code pairs like "JSG-G" without type word, keep clean route format
    return `${leftHi} - ${rightHi}${restTokens.length > 0 ? ` ${restTokens.join(" ")}` : ""}`;
  }

  // Handle space-separated station code prefixes like "TVCN KRBA SF EXP" or "TATA BSP EXPRESS"
  const words = rawName.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const firstIsCode =
      words[0].toUpperCase() in STATION_CODE_HI ||
      (Boolean(train.source) && words[0].toUpperCase() === train.source.toUpperCase());
    const secondIsCode =
      words[1].toUpperCase() in STATION_CODE_HI ||
      (Boolean(train.dest) && words[1].toUpperCase() === train.dest.toUpperCase());

    if (firstIsCode && secondIsCode) {
      const fromHi = translateTokenToHindi(words[0], train);
      const toHi = translateTokenToHindi(words[1], train);
      const tail = words
        .slice(2)
        .map((w) => translateTokenToHindi(w, train))
        .join(" ");
      return `${fromHi} - ${toHi}${tail ? ` ${tail}` : ""}`;
    }
  }

  // Keep clean backend Hindi only when it is genuine Devanagari and not broken transliteration
  if (
    backendHindi &&
    /[\u0900-\u097F]/.test(backendHindi) &&
    !isBrokenTransliteration(backendHindi)
  ) {
    return backendHindi;
  }

  // Token-by-token translation for named trains ("SHIVNATH EXPRES", "HASDEO EXPRESS", etc.)
  const translated = words.map((w) => {
    if (w.includes("-") || w.includes("/")) {
      const sep = w.includes("-") ? "-" : "/";
      return w
        .split(sep)
        .map((part) => translateTokenToHindi(part, train))
        .join(` ${sep} `);
    }
    return translateTokenToHindi(w, train);
  });

  return translated.join(" ").trim() || rawName;
}

export function getHindiZoneLabel(zoneCode?: string | null): string {
  if (!zoneCode) return "दक्षिण पूर्व मध्य रेलवे";
  const upper = zoneCode.trim().toUpperCase();
  return ZONE_CODE_HI[upper] ?? zoneCode;
}

export function getHindiStationName(station?: {
  code?: string;
  name?: string;
  nameHindi?: string;
} | null): string {
  if (!station) return "—";
  const hi = (station.nameHindi || "").trim();
  if (hi && /[\u0900-\u097F]/.test(hi) && !isBrokenTransliteration(hi)) {
    return hi;
  }
  const code = (station.code || "").trim().toUpperCase();
  if (code && STATION_CODE_HI[code]) {
    return STATION_CODE_HI[code];
  }
  return translateStationNameToHindi(station.name) || station.name || code || "—";
}
