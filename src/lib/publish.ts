// Runs a content post's channels. Each channel is independent: they run in parallel, each result is saved
// the moment it lands (so a timeout on one can't lose another), and a failure only marks that channel.
// TikTok goes straight out; if TikTok refuses it as an unaudited app (private accounts only), it waits in
// "held" and we remember the refusal, so later posts hold without trying until Send all held gets one through. Called only from Naufal's Publish click or a schedule he set.

import { get, del } from '@vercel/blob';
import { getPost, savePost, rollUp, trackedLink, preflight, CHANNELS, CHANNEL_LABEL, type ChannelKey, type ContentPost } from '@/lib/content';
import { publishPost as linkedinPost, commentOnPost, postUrl } from '@/lib/linkedin';
import { publishVideo as tiktokPost, uploadToInbox, publishStatus, type PublishStatus } from '@/lib/tiktok';
import { publishToInstagram, publishIgStory } from '@/lib/instagram';
import { getCampaigns, saveCampaigns } from '@/lib/campaigns';
import { mediaLink } from '@/lib/mediaLink';
import { notify, line, esc } from '@/lib/alert';
import { getJSON, putJSON } from '@/lib/store';
import { qstashReady, scheduleAt } from '@/lib/qstash';
import { logEvent } from '@/lib/events';
import { FUNNEL } from '@/config/funnel';

const TT_AUDIT = 'tiktok/audit.json';
/** TikTok's own last answer, not an env flag: false only after it refused a post as unaudited. */
export async function tiktokApproved(): Promise<boolean> {
  return !(await getJSON<{ refusedAt?: string }>(TT_AUDIT, {})).refusedAt;
}

type Outcome = { status: 'posted' | 'failed' | 'held' | 'drafted'; url?: string; error?: string; patch?: Record<string, unknown> };

async function mediaBuffer(p: ContentPost): Promise<Buffer> {
  const m = p.master.media;
  if (!m) throw new Error('No media on this post');
  const blob = await get(m.path, { access: 'private', useCache: false });
  if (!blob || blob.statusCode !== 200) throw new Error('The uploaded file has gone. Upload it again.');
  return Buffer.from(await new Response(blob.stream).arrayBuffer());
}

async function runLinkedIn(p: ContentPost, buf: () => Promise<Buffer>): Promise<Outcome> {
  const c = p.channels.linkedin;
  const m = p.master.media;
  const media = m ? { kind: m.kind, data: await buf(), title: c.text.split('\n')[0].slice(0, 100) } : undefined;
  const urn = await linkedinPost(c.text, c.visibility, media);
  let error: string | undefined;
  if (urn && c.firstComment.trim()) {
    const text = c.firstComment.replace('{link}', trackedLink(p.id, 'linkedin'));
    await commentOnPost(urn, text).catch((err) => { error = `Posted, but the first comment failed: ${err instanceof Error ? err.message : err}`; });
  }
  return { status: 'posted', url: urn ? postUrl(urn) : undefined, error, patch: { urn } };
}

async function runInstagram(p: ContentPost): Promise<Outcome> {
  const c = p.channels.instagram;
  const m = p.master.media;
  if (!m) throw new Error('Instagram needs a video or image');
  const { mediaId, permalink } = await publishToInstagram(m.kind, mediaLink(m.path), c.caption.replace('{link}', trackedLink(p.id, 'instagram')));
  // Point the chosen keyword campaign at this post so comment→DM (and its lead attribution) works here.
  if (c.campaignId) {
    const list = await getCampaigns();
    const camp = list.find((x) => x.id === c.campaignId);
    if (camp && camp.postIds.length) { camp.postIds = [...new Set([...camp.postIds, mediaId])]; await saveCampaigns(list); }
  }
  // The reel is out. The story teaser is a bonus: if it fails, the post still counts as posted and says why.
  let error: string | undefined;
  let storyId: string | undefined;
  if (c.story && !c.storyOff && !c.storyId) {
    try { storyId = await publishIgStory(mediaLink(c.story.path)); }
    catch (err) { console.error('[publish] Instagram story failed', p.id, err); error = `Posted, but the story teaser failed: ${(err instanceof Error ? err.message : String(err)).slice(0, 200)}`; }
  }
  return { status: 'posted', url: permalink, error, patch: { mediaId, ...(storyId ? { storyId } : {}) } };
}

/**
 * TikTok won't take a public post from an unaudited app: put the video in his TikTok inbox instead, so it waits in
 * the app as a draft he captions and posts by hand. That counts as done here ('drafted'), so nothing can post it a
 * second time once the audit passes. Only if the inbox upload fails does it stay 'held'.
 */
async function holdInInbox(p: ContentPost, buf: () => Promise<Buffer>): Promise<Outcome> {
  if (p.channels.tiktok.inboxId) return { status: 'drafted', error: IN_INBOX };
  try {
    const inboxId = await uploadToInbox(await buf());
    // Sending the bytes is not proof it arrived: ask TikTok what it did with the upload before calling it drafted.
    const landed = await inboxOutcome(inboxId);
    console.log('[publish] TikTok inbox upload', p.id, inboxId, landed.status, landed.fail_reason ?? '');
    if (landed.status === 'FAILED') {
      return { status: 'held', error: `Held. TikTok took the upload but rejected it for your drafts: ${landed.fail_reason ?? 'no reason given'}` };
    }
    // The inbox upload carries no caption, so send it to his phone to copy (tap the block in Telegram) and paste.
    const caption = p.channels.tiktok.caption.trim();
    await notify({
      level: 'ok', title: 'Video is in your TikTok drafts',
      lines: [line('🎬', 'Post', p.master.idea.slice(0, 80) || p.id), caption ? `📋 <b>Caption</b> (tap to copy)\n<pre>${esc(caption.slice(0, 2200))}</pre>` : line('📋', 'Caption', 'none written')],
      next: 'Open TikTok, tap the notification, paste the caption and post.',
      buttons: [{ text: 'Open the post', url: `${FUNNEL.site}/dashboard/content/${p.id}` }],
    }).catch((err) => console.error('[publish] TikTok drafts ping failed', err));
    return { status: 'drafted', error: IN_INBOX, patch: { inboxId } };
  } catch (err) {
    console.error('[publish] TikTok inbox upload failed', p.id, err);
    return { status: 'held', error: `Held, and it could not be sent to your TikTok drafts: ${(err instanceof Error ? err.message : String(err)).slice(0, 240)}` };
  }
}
/** TikTok processes an inbox upload after the bytes land: wait up to ~40s for 'sent to inbox' or a failure. */
async function inboxOutcome(publishId: string): Promise<PublishStatus> {
  let last: PublishStatus = { status: 'UNKNOWN' };
  for (let i = 0; i < 8; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    last = await publishStatus(publishId).catch((err) => ({ status: 'UNKNOWN', fail_reason: String(err).slice(0, 160) }));
    if (last.status !== 'PROCESSING_UPLOAD' && last.status !== 'UNKNOWN') break;
  }
  return last;
}
const IN_INBOX = 'In your TikTok inbox as a draft. Open the TikTok app, tap the notification, paste the caption and post it there.';

async function runTikTok(p: ContentPost, buf: () => Promise<Buffer>, retryHeld = false): Promise<Outcome> {
  if (!retryHeld && !(await tiktokApproved())) return holdInInbox(p, buf);
  const c = p.channels.tiktok;
  try {
    const publishId = await tiktokPost(await buf(), {
      caption: c.caption, privacy: c.privacy, allowComment: c.allowComment, allowDuet: c.allowDuet, allowStitch: c.allowStitch,
      yourBrand: c.yourBrand, brandedContent: c.brandedContent,
    });
    if (retryHeld || !(await tiktokApproved())) await putJSON(TT_AUDIT, {});
    return { status: 'posted', patch: { publishId } };
  } catch (err) {
    if (String(err).includes('unaudited_client')) { await putJSON(TT_AUDIT, { refusedAt: new Date().toISOString() }); return holdInInbox(p, buf); }
    throw err;
  }
}

/** Pre-flight with live context (LinkedIn token age, TikTok approval, Instagram keywords). */
export async function checkPost(p: ContentPost) {
  const { linkedinAccount } = await import('@/lib/linkedin');
  const [li, campaigns] = await Promise.all([linkedinAccount().catch(() => null), getCampaigns()]);
  const camp = campaigns.find((c) => c.id === p.channels.instagram.campaignId);
  const keywords = camp ? camp.keywords : [...FUNNEL.instagram.keywords];
  return preflight(p, { linkedinDaysLeft: li && !li.expired ? li.daysLeft : null, tiktokApproved: await tiktokApproved(), keywords });
}

/**
 * Publish the given channels of a post (default: every enabled one that isn't already posted).
 * `expectScheduled`: only run if the post is still scheduled (the QStash fire route), so a cancelled or
 * already-published schedule does nothing.
 */
export async function runPost(id: string, opts: { only?: ChannelKey[]; expectScheduled?: boolean; retryHeld?: boolean } = {}) {
  const p = await getPost(id);
  if (!p) throw new Error('Post not found');
  if (opts.expectScheduled && p.status !== 'scheduled') return { skipped: true as const, post: p };

  const targets = (opts.only ?? CHANNELS).filter((c) => p.channels[c].enabled && p.channels[c].status !== 'posted' && p.channels[c].status !== 'drafted');
  if (!targets.length) return { skipped: true as const, post: p };
  for (const c of targets) Object.assign(p.channels[c], { status: 'publishing', error: undefined });
  p.status = 'publishing';
  if (!opts.only) { p.scheduledFor = undefined; p.qstashMessageId = undefined; }
  await savePost(p);

  // One download shared by the channels that need the bytes.
  let cached: Promise<Buffer> | undefined;
  const buf = () => (cached ??= mediaBuffer(p));

  // Saves are chained so parallel channels never overwrite each other's results.
  let saving = Promise.resolve();
  const record = (c: ChannelKey, o: Outcome) => {
    const ch = p.channels[c];
    Object.assign(ch, o.patch ?? {}, { status: o.status, url: o.url ?? ch.url, error: o.error, attempts: ch.attempts + 1 });
    if (o.status === 'posted') ch.postedAt = new Date().toISOString();
    p.status = rollUp(p);
    saving = saving.then(() => savePost(p)).catch((err) => console.error('[publish] save failed', err));
    return saving;
  };

  const runners: Record<ChannelKey, () => Promise<Outcome>> = {
    linkedin: () => runLinkedIn(p, buf),
    instagram: () => runInstagram(p),
    tiktok: () => runTikTok(p, buf, opts.retryHeld),
  };
  await Promise.all(targets.map(async (c) => {
    try { await record(c, await runners[c]()); } catch (err) {
      await record(c, { status: 'failed', error: (err instanceof Error ? err.message : String(err)).slice(0, 400) });
    }
  }));
  await saving;

  // Our copy of the media is only needed while something may still be sent (failed → Retry, held → later).
  const pending = CHANNELS.some((c) => p.channels[c].enabled && ['failed', 'held', 'ready', 'scheduled'].includes(p.channels[c].status));
  if (!pending && p.master.media) await del(p.master.media.path).catch(() => {});
  if (!pending && p.channels.instagram.story) await del(p.channels.instagram.story.path).catch(() => {});

  const results = targets.map((c) => ({ c, ...p.channels[c] }));
  const posted = results.filter((r) => r.status === 'posted').length;
  const icon = { posted: '✅', failed: '❌', held: '⏳', drafted: '📥' } as Record<string, string>;
  await logEvent('content', `Posted ${posted}/${results.length}: ${p.master.idea.slice(0, 60) || p.id}`, `/dashboard/content/${p.id}`);
  // Failures alert through alertError in runPost's callers; a clean post is visible on Content and Overview, no Telegram.
  return { skipped: false as const, post: p };
}
