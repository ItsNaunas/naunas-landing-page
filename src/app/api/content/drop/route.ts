import { NextResponse, type NextRequest } from 'next/server';
import { createFromStudio, recaptionFromStudio, attachStory, pingCaption, studioAuthed, type StudioCaptions } from '@/lib/studioDrop';
import type { Media } from '@/lib/content';

// Studio drop, step 2: the uploaded video becomes a draft post with captions and a suggested time
// (lib/studioDrop). Never schedules or posts.
export const maxDuration = 120;

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);
/** The story teaser: a stored video of 60 seconds or less (Instagram's limit for a story clip). */
function storyMedia(m?: Partial<Media>): Media | undefined {
  if (!m?.path?.startsWith('content/media/') || m.kind !== 'video' || !m.sizeBytes) return undefined;
  const sec = num(m.durationSec);
  if (!sec || sec > 60) return undefined;
  return { path: m.path, kind: 'video', sizeBytes: m.sizeBytes, name: m.name?.slice(0, 120), durationSec: sec, width: num(m.width), height: num(m.height) };
}

export async function POST(req: NextRequest) {
  if (!studioAuthed(req.headers.get('authorization'))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const b = (await req.json().catch(() => null)) as { media?: Partial<Media>; story?: Partial<Media>; idea?: string; transcript?: string; layer?: string; industry?: string; captions?: StudioCaptions } | null;
  const m = b?.media;
  if (!m?.path?.startsWith('content/media/') || (m.kind !== 'video' && m.kind !== 'image') || !m.sizeBytes) {
    return NextResponse.json({ error: 'media.path (content/media/…), media.kind and media.sizeBytes are required' }, { status: 400 });
  }
  const media: Media = { path: m.path, kind: m.kind, sizeBytes: m.sizeBytes, name: m.name?.slice(0, 120), durationSec: num(m.durationSec), width: num(m.width), height: num(m.height) };
  const out = await createFromStudio({ media, story: storyMedia(b?.story), idea: b?.idea, transcript: b?.transcript, layer: b?.layer, industry: b?.industry, captions: b?.captions });
  return NextResponse.json({ ok: true, ...out });
}

// Studio re-caption: new wording for a draft that is already here, without uploading the video again.
export async function PATCH(req: NextRequest) {
  if (!studioAuthed(req.headers.get('authorization'))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const b = (await req.json().catch(() => null)) as { id?: string; captions?: StudioCaptions; story?: Partial<Media>; ping?: boolean } | null;
  if (!b?.id || !/^p\d{8}-[a-z0-9]{4}$/.test(b.id) || (!b.captions && !b.story && !b.ping)) return NextResponse.json({ error: 'id and captions (or story) are required' }, { status: 400 });
  if (b.ping) { const o = await pingCaption(b.id); return 'error' in o ? NextResponse.json(o, { status: 400 }) : NextResponse.json(o); }
  // Story clip for a post that is already here (60s or less).
  if (b.story) {
    const story = storyMedia(b.story);
    if (!story) return NextResponse.json({ error: 'story must be a stored video of 60 seconds or less' }, { status: 400 });
    const o = await attachStory(b.id, story);
    return 'error' in o ? NextResponse.json(o, { status: 400 }) : NextResponse.json(o);
  }
  const out = await recaptionFromStudio(b.id, b.captions!);
  return 'error' in out ? NextResponse.json(out, { status: 400 }) : NextResponse.json(out);
}
