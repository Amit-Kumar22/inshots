// Mood detection from caption words (Hindi, Hinglish + English keyword lists).
// Simple rules first (as per plan); every caption can be overridden by hand in the UI.
import type { Mood } from '../state/types';

const WORDS: Record<Exclude<Mood, 'neutral'>, string[]> = {
  angry: [
    'gussa', 'gusse', 'krodh', 'pagal', 'bakwas', 'chup', 'nikal', 'maar', 'maarunga', 'bewakoof', 'kamina', 'ghatiya', 'hatt', 'bas karo',
    'गुस्सा', 'पागल', 'बकवास', 'चुप', 'निकल', 'मार', 'बेवकूफ', 'घटिया',
    'angry', 'hate', 'stupid', 'idiot', 'shut up', 'mad', 'annoying', 'worst', 'kill', 'rage', 'furious',
  ],
  sweet: [
    'pyaar', 'pyar', 'mohabbat', 'ishq', 'jaan', 'jaanu', 'meri jaan', 'cute', 'pyaara', 'pyari', 'dil', 'shona', 'babu', 'miss you',
    'प्यार', 'मोहब्बत', 'इश्क', 'जान', 'दिल', 'प्यारी', 'प्यारा',
    'love', 'sweet', 'baby', 'darling', 'heart', 'beautiful', 'adorable', 'kiss', 'hug',
  ],
  shock: [
    'kya', 'kyaa', 'sach me', 'sachme', 'arre', 'arey', 'baap re', 'hain', 'kaise', 'unbelievable', 'omg',
    'क्या', 'सच में', 'अरे', 'बाप रे', 'कैसे',
    'what', 'wow', 'really', 'seriously', 'no way', 'shocking', 'crazy', 'insane', 'wtf',
  ],
  happy: [
    'maza', 'mazaa', 'khush', 'khushi', 'badhiya', 'mast', 'zabardast', 'shandaar', 'haha', 'hehe',
    'मज़ा', 'मजा', 'खुश', 'खुशी', 'बढ़िया', 'मस्त', 'ज़बरदस्त', 'शानदार',
    'happy', 'yay', 'awesome', 'amazing', 'great', 'lol', 'fun', 'best', 'party',
  ],
  sad: [
    'dukh', 'udaas', 'rona', 'ro', 'tanha', 'akela', 'dard', 'maaf', 'sorry', 'kash',
    'दुख', 'उदास', 'रोना', 'तन्हा', 'अकेला', 'दर्द', 'काश',
    'sad', 'cry', 'alone', 'miss', 'pain', 'broken', 'hurt', 'lonely',
  ],
};

export type MoodLook = {
  box: string;
  text: string;
  glow: string;
  emoji: string;
  sfx: 'whoosh' | 'swish' | 'pop' | 'ding' | 'boom';
};

// Colours from the user's style: red/yellow = angry, pink/white = sweet.
export const MOOD_LOOKS: Record<Mood, MoodLook> = {
  angry: { box: '#E53935', text: '#FFEB3B', glow: '#FF3D00', emoji: '😡', sfx: 'boom' },
  sweet: { box: '#FF6FB5', text: '#FFFFFF', glow: '#FF8AD8', emoji: '🥰', sfx: 'ding' },
  shock: { box: '#FFD400', text: '#111111', glow: '#FFE45C', emoji: '😱', sfx: 'whoosh' },
  happy: { box: '#00C853', text: '#FFFFFF', glow: '#69F0AE', emoji: '😂', sfx: 'pop' },
  sad: { box: '#3D5AFE', text: '#FFFFFF', glow: '#8C9EFF', emoji: '🥺', sfx: 'swish' },
  neutral: { box: '#111111', text: '#FFFFFF', glow: '#FFFFFF', emoji: '👀', sfx: 'swish' },
};

export const MOODS: Mood[] = ['angry', 'sweet', 'shock', 'happy', 'sad', 'neutral'];

export function detectMood(text: string): Mood {
  const t = ` ${text.toLowerCase()} `;
  let best: Mood = 'neutral';
  let bestScore = 0;
  for (const mood of Object.keys(WORDS) as Exclude<Mood, 'neutral'>[]) {
    let score = 0;
    for (const w of WORDS[mood]) {
      // Latin words must match whole words; Devanagari is matched as a substring.
      const isLatin = /^[a-z\s]+$/.test(w);
      if (isLatin ? new RegExp(`[^a-z]${w}[^a-z]`).test(t) : t.includes(w)) score += w.includes(' ') ? 2 : 1;
    }
    if (mood === 'shock' && /[?!]{2,}|\?!/.test(text)) score += 1;
    if (mood === 'angry' && /!{2,}/.test(text) && score > 0) score += 1;
    if (score > bestScore) {
      best = mood;
      bestScore = score;
    }
  }
  return best;
}

/** A "key moment" gets camera shake / zoom: exclamation or strong emotion. */
export const isKeyMoment = (text: string, mood: Mood) => /!/.test(text) || mood === 'angry' || mood === 'shock';
