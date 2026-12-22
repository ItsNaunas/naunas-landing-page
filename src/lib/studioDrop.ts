// Studio drop (2026-10-28): a finished edit from naunas-studio (scripts/drop.mjs) becomes a draft post here,
// with every channel's text already written and a suggested time (the next day with nothing on it). Telegram
// says it's ready; Naufal watches it and presses "Schedule at suggested time". Nothing is scheduled or posted
// without that click. Auth: env STUDIO_DROP_TOKEN, sent by the studio as a Bearer token.

import { timingSafeEqual } from 'node:crypto';
import { newPost, savePost, getIndex, applyTikTokDefaults, CHANNELS, type Media } from '@/lib/content';
import { nextFreeSlot } from '@/lib/slots';
import { FUNNEL } from '@/config/funnel';
import { notify, line } from '@/lib/alert';

export function studioAuthed(header: string | null): boolean {
  const want = process.env.STUDIO_DROP_TOKEN;
  if (!want || !header?.startsWith('Bearer ')) return false;
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Next empty day at the first quick-pick time (US East), skipping days that already have a post on. */
export async function suggestSlot(): Promise<Date> {
  const taken = (await getIndex())
    .filter((r) => r.status !== 'draft' && CHANNELS.some((c) => r.channels[c] && r.channels[c] !== 'off'))
    .map((r) => new Date(r.when));
  return nextFreeSlot(taken, FUNNEL.content.defaultTimes[0], FUNNEL.content.usTz);
}

/** Captions written in the studio (edits/<name>/caption.md). When given, they are used as-is and the AI doesn't write any. */
export type StudioCaptions = { linkedin?: { text: string; firstComment?: string }; instagram?: string; tiktok?: string };
export type Drop = { media: Media; story?: Media; idea?: string; transcript?: string; layer?: string; industry?: string; captions?: StudioCaptions };

/**
 * Replace the written captions on a studio draft that is still a draft (the studio rewrote edits/<name>/caption.md).
 * Only the channels sent are changed; the video, the day and everything else stay as they are.
 */
export async function recaptionFromStudio(id: string, cap: StudioCaptions): Promise<{ ok: true; changed: string[] } | { error: string }> {
  const { getPost } = await import('@/lib/content');
  const p = await getPost(id);
  if (!p) return { error: 'Post not found' };
  if (p.source !== 'studio' || p.status !== 'draft') return { error: 'Only a studio draft that has not been scheduled can be re-captioned.' };
  const changed: string[] = [];
  if (cap.linkedin?.text) { p.channels.linkedin.text = cap.linkedin.text.slice(0, 3000); p.channels.linkedin.firstComment = (cap.linkedin.firstComment ?? p.channels.linkedin.firstComment ?? '').slice(0, 500); changed.push('linkedin'); }
  if (cap.instagram) { p.channels.instagram.caption = cap.instagram.slice(0, 2200); changed.push('instagram'); }
  if (cap.tiktok) { p.channels.tiktok.caption = cap.tiktok.slice(0, 2200); changed.push('tiktok'); }
  if (!changed.length) return { error: 'No captions sent.' };
  await savePost(p);
  return { ok: true, changed };
}

/** Send a post's TikTok caption to his Telegram as a tap-to-copy block (for pasting into the TikTok app). */
export async function pingCaption(id: string): Promise<{ ok: true; changed: string[] } | { error: string }> {
  const { getPost } = await import('@/lib/content');
  const p = await getPost(id);
  if (!p) return { error: 'Post not found' };
  const caption = p.channels.tiktok.caption.trim();
  if (!caption) return { error: 'This post has no TikTok caption.' };
  const { notify, line, esc } = await import('@/lib/alert');
  await notify({
    level: 'ok', title: 'TikTok caption',
    lines: [line('🎬', 'Post', p.master.idea.slice(0, 80) || p.master.media?.name || p.id), `📋 <b>Caption</b> (tap to copy)\n<pre>${esc(caption.slice(0, 2200))}</pre>`],
    next: 'Paste it into TikTok when you post the video.',
  });
  return { ok: true, changed: ['telegram'] };
}

/** Attach (or replace) the story teaser clip on a studio post that Instagram has not posted yet. */
export async function attachStory(id: string, story: Media): Promise<{ ok: true; changed: string[] } | { error: string }> {
  const { getPost } = await import('@/lib/content');
  const p = await getPost(id);
  if (!p) return { error: 'Post not found' };
  if (p.source !== 'studio' || p.channels.instagram.status === 'posted') return { error: 'Only a studio post Instagram has not posted yet can take a story clip.' };
  const old = p.channels.instagram.story?.path;
  p.channels.instagram.story = story;
  await savePost(p);
  if (old && old !== story.path) { const { del } = await import('@vercel/blob'); await del(old).catch(() => {}); }
  return { ok: true, changed: ['story'] };
}

export async function createFromStudio(d: Drop) {
  const p = newPost((d.idea ?? '').slice(0, 5000));
  p.master.media = d.media;
  if (d.story) p.channels.instagram.story = d.story;
  if (d.transcript) p.master.transcript = d.transcript.slice(0, 50_000);
  p.source = 'studio';
  const { LAYERS, INDUSTRIES } = await import('@/config/contentStrategy');
  p.tags = { layer: LAYERS.some((l) => l.key === d.layer) ? d.layer : undefined, industry: INDUSTRIES.some((i) => i.key === d.industry) ? d.industry : undefined };
  const video = d.media.kind === 'video';
  p.channels.linkedin.enabled = true;
  p.channels.instagram.enabled = !!process.env.IG_ACCESS_TOKEN;
  p.channels.tiktok.enabled = video && !!process.env.TIKTOK_CLIENT_KEY;

  let drafted = false;
  const cap = d.captions;
  if (cap && (cap.linkedin?.text || cap.instagram || cap.tiktok)) {
    const { getCampaigns, DEFAULT_CAMPAIGN } = await import('@/lib/campaigns');
    const camp = (await getCampaigns()).find((c) => c.active) ?? DEFAULT_CAMPAIGN;
    if (cap.linkedin?.text) { p.channels.linkedin.text = cap.linkedin.text.slice(0, 3000); p.channels.linkedin.firstComment = (cap.linkedin.firstComment ?? '').slice(0, 500); }
    if (cap.instagram) { p.channels.instagram.caption = cap.instagram.slice(0, 2200); p.channels.instagram.campaignId = camp.id; }
    if (cap.tiktok) p.channels.tiktok.caption = cap.tiktok.slice(0, 2200);
    if (!p.master.idea) p.master.idea = (cap.instagram ?? cap.linkedin?.text ?? cap.tiktok ?? '').split('\n')[0].slice(0, 200);
    drafted = true;
  }
  const { aiReady } = await import('@/lib/ai');
  if (!drafted && aiReady() && (p.master.idea.trim().length >= 20 || p.master.transcript?.trim())) {
    try {
      const [{ adapt }, { getCampaigns, DEFAULT_CAMPAIGN }] = await Promise.all([import('@/lib/adapt'), import('@/lib/campaigns')]);
      const camp = (await getCampaigns()).find((c) => c.active) ?? DEFAULT_CAMPAIGN;
      const a = await adapt({ idea: p.master.idea, transcript: p.master.transcript, keyword: camp.keywords[0] ?? 'LEAK', offer: camp.name, layer: p.tags?.layer, industry: p.tags?.industry });
      p.channels.linkedin.text = a.linkedin.text;
      p.channels.linkedin.firstComment = a.linkedin.firstComment;
      p.channels.instagram.caption = a.instagram.caption;
      p.channels.instagram.campaignId = camp.id;
      p.channels.tiktok.caption = a.tiktok.caption;
      p.newsletterBlurb = a.newsletterBlurb;
      p.aiDraft = { linkedin: a.linkedin.text, instagram: a.instagram.caption, tiktok: a.tiktok.caption };
      if (!p.master.idea) p.master.idea = a.linkedin.hooks[0] ?? '';
      drafted = true;
    } catch { /* the draft still lands; Adapt can be pressed on the page */ }
  }
  applyTikTokDefaults(p);
  for (const c of CHANNELS) p.channels[c].status = p.channels[c].enabled ? 'ready' : 'off';
  p.suggestedFor = (await suggestSlot()).toISOString();
  await savePost(p);

  const when = new Date(p.suggestedFor);
  await notify({
    level: 'ok', title: 'New video ready to schedule',
    lines: [
      line('🎬', 'Post', p.master.idea.slice(0, 80) || d.media.name || p.id),
      line('🗓', 'Suggested', `${when.toLocaleString('en-GB', { timeZone: FUNNEL.ownerTz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} (${when.toLocaleString('en-GB', { timeZone: FUNNEL.content.usTz, hour: '2-digit', minute: '2-digit' })} US East)`),
      drafted ? '' : line('✍️', 'Captions', 'not written yet: press Adapt on the page'),
    ],
    next: 'Watch it, check the captions, then Schedule at suggested time.',
    buttons: [{ text: 'Open the post', url: `${FUNNEL.site}/dashboard/content/${p.id}` }],
  });
  return { id: p.id, suggestedFor: p.suggestedFor, drafted };
}
