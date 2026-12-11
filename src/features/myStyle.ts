// "My Style" one-tap preset. It only ADDS / restyles items in the Project JSON, so every
// result stays editable afterwards. Running it again replaces the previous auto items.
//
// The style: big bold pop-in caption boxes with emoji in the lower part of the screen,
// colour by mood, matching edge glow, shake/zoom on key moments, white flash + zoom +
// whoosh at mood switches, soft flash/zoom/swish at scene cuts, "LIKE • SHARE • FOLLOW"
// pill on top in the last 3 seconds, original audio kept, no floating hearts.
import { withTracks } from '../state/editorStore';
import { audios, effects, makeEffect, makeTextItem, projectDuration, stickers, texts, uid, videos } from '../state/project';
import type { AudioItem, EffectItem, Mood, Project, TextItem } from '../state/types';
import { detectMood, isKeyMoment, MOOD_LOOKS } from './mood';

const AUTO_SFX_NAME = 'My Style sfx';
const SFX_LEN: Record<string, number> = { whoosh: 700, swish: 420, pop: 180, ding: 1200, boom: 1100 };

const hasEmoji = (s: string) => /\p{Extended_Pictographic}/u.test(s);

export type MyStyleOptions = {
  ctaText: string;
  glow: boolean;
  shake: boolean;
  sceneCutFx: boolean;
  ctaPill: boolean;
};

export const DEFAULT_MY_STYLE: MyStyleOptions = { ctaText: 'LIKE • SHARE • FOLLOW', glow: true, shake: true, sceneCutFx: true, ctaPill: true };

function sfxItem(name: string, at: number, volume = 0.85): AudioItem {
  const len = SFX_LEN[name] ?? 500;
  return {
    id: uid('a'), type: 'audio', kind: 'sfx', src: `sfx:${name}`, name: AUTO_SFX_NAME,
    srcDuration: len, timelineStart: Math.max(0, at), trimIn: 0, trimOut: len, volume, fadeIn: 0, fadeOut: 0,
  };
}

export function styleCaption(t: TextItem, mood: Mood): TextItem {
  const look = MOOD_LOOKS[mood];
  const text = hasEmoji(t.text) ? t.text : `${t.text} ${look.emoji}`;
  return {
    ...t,
    text,
    mood,
    x: 0.5,
    y: 0.74,
    scale: 1,
    rotation: 0,
    animIn: 'pop',
    animOut: 'fade',
    style: {
      ...t.style,
      font: 'Poppins-ExtraBold',
      size: 66,
      color: look.text,
      box: look.box,
      boxRadius: 28,
      boxPadding: 30,
      strokeWidth: 0,
      strokeColor: null,
      shadow: true,
      align: 'center',
    },
  };
}

export function applyMyStyle(p: Project, opts: MyStyleOptions = DEFAULT_MY_STYLE): Project {
  const total = projectDuration(p);
  if (total <= 0) return p;

  // 1) Captions: restyle by mood (keep a mood the user chose by hand).
  // Old CTA pills are dropped (a fresh one is added below).
  const captionLike = texts(p).filter((t) => t.role !== 'cta');
  const captions = captionLike
    .sort((a, b) => a.timelineStart - b.timelineStart)
    .map((t) => styleCaption(t, t.mood ?? detectMood(t.text)));

  const fx: EffectItem[] = effects(p).filter((e) => !e.auto);
  const sfx: AudioItem[] = audios(p).filter((a) => a.name !== AUTO_SFX_NAME);

  // 2) Edge glow: one glow per run of same-mood captions.
  if (opts.glow && captions.length) {
    let runStart = 0;
    for (let i = 1; i <= captions.length; i++) {
      if (i === captions.length || captions[i].mood !== captions[runStart].mood) {
        const a = captions[runStart];
        const b = captions[i - 1];
        const mood = a.mood ?? 'neutral';
        if (mood !== 'neutral') {
          fx.push(makeEffect('edge_glow', a.timelineStart, b.timelineStart + b.duration - a.timelineStart, {
            color: MOOD_LOOKS[mood].glow, intensity: 0.6, auto: true,
          }));
        }
        runStart = i;
      }
    }
  }

  // 3) Key moments + mood switches.
  captions.forEach((c, i) => {
    const mood = c.mood ?? 'neutral';
    const prev = captions[i - 1];
    const switched = prev && (prev.mood ?? 'neutral') !== mood;
    if (switched) {
      fx.push(makeEffect('flash', c.timelineStart - 60, 380, { intensity: 0.95, auto: true }));
      fx.push(makeEffect('zoom_punch', c.timelineStart - 60, 520, { intensity: 0.9, auto: true }));
      sfx.push(sfxItem('whoosh', c.timelineStart - 260));
    } else if (opts.shake && isKeyMoment(c.text, mood)) {
      fx.push(makeEffect('shake', c.timelineStart, 520, { intensity: mood === 'angry' ? 0.9 : 0.6, auto: true }));
      fx.push(makeEffect('zoom_punch', c.timelineStart, 480, { intensity: 0.6, auto: true }));
    }
  });

  // 4) Scene cuts: soft flash + zoom + swish (keep transitions the user already chose).
  const vids = opts.sceneCutFx
    ? videos(p).map((v, i, all) =>
        i < all.length - 1 && !v.transitionOut ? { ...v, transitionOut: { type: 'soft' as const, duration: 420, sfx: 'swish' as const } } : v)
    : videos(p);

  // 5) CTA pill at the top for the last 3 seconds.
  const ctaStart = Math.max(0, total - 3000);
  const ctas = opts.ctaPill
    ? [makeTextItem(ctaStart, opts.ctaText, {
        role: 'cta', x: 0.5, y: 0.1, duration: total - ctaStart, animIn: 'pop', animOut: 'none',
        style: {
          font: 'Poppins-Bold', size: 44, color: '#111111', strokeColor: null, strokeWidth: 0, shadow: true,
          box: '#FFFFFF', boxRadius: 80, boxPadding: 26, align: 'center', uppercase: true,
        },
      })]
    : [];

  return withTracks(p, {
    v: vids,
    t: [...captions, ...ctas].sort((a, b) => a.timelineStart - b.timelineStart),
    s: stickers(p),
    e: fx.filter((e) => e.timelineStart < total).map((e) => ({ ...e, timelineStart: Math.max(0, e.timelineStart) })),
    a: sfx.filter((a) => a.timelineStart < total),
  });
}
