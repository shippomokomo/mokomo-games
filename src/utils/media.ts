import { scheduleFilenamePattern, illustrationFilenamePattern, comicFilenamePattern } from './mediaFilenames';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { artists } from '../data/artists';
import { withBase } from './paths';

export interface ScheduleImage {
  filename: string;
  url: string;
  year: number;
  month: number;
  day: number;
  dateValue: number;
  dateLabel: string;
}

export interface IllustrationMedia {
  filename: string;
  url: string;
  artistId: string;
  artist: (typeof artists)[keyof typeof artists] | undefined;
  year: number;
  month: number;
  day: number;
  number: number;
  type: 'fanart' | 'commission';
  character: 'mokomo' | 'mokoko' | 'both';
  isVideo: boolean;
  dateValue: number;
}

export interface ComicPage {
  filename: string;
  url: string;
  number: number;
}

export interface ComicWork {
  id: string;
  artistId: string;
  artist: IllustrationMedia['artist'];
  title: string;
  dateLabel: string;
  dateValue: number;
  pages: ComicPage[];
}

export function getScheduleImages(): ScheduleImage[] {
  return readdirSync('public/images/schedule')
    .map((filename) => {
      const match = filename.match(scheduleFilenamePattern);
      if (!match) return null;

      const [, year, month, day] = match;
      const cacheVersion = createHash('sha256')
        .update(readFileSync(`public/images/schedule/${filename}`))
        .digest('hex')
        .slice(0, 12);

      return {
        filename,
        url: withBase(`/images/schedule/${encodeURIComponent(filename)}?v=${cacheVersion}`),
        year: Number(year),
        month: Number(month),
        day: Number(day),
        dateValue: Number(`${year}${month}${day}`),
        dateLabel: `${year}-${month}-${day}`,
      };
    })
    .filter((item): item is ScheduleImage => item !== null)
    .sort((a, b) => b.dateValue - a.dateValue);
}

export function getIllustrationMedia(options: { webpOnly?: boolean } = {}): IllustrationMedia[] {
  return readdirSync('public/images/illustrations')
    .map((filename) => {
      const match = filename.match(illustrationFilenamePattern);
      if (!match) return null;

      const [
        ,
        rawArtistId,
        year,
        month,
        day,
        number,
        rawType,
        rawCharacter,
        rawExtension,
      ] = match;

      const artistId = rawArtistId.toLowerCase();
      const extension = rawExtension.toLowerCase();

      if (options.webpOnly && extension !== 'webp') return null;

      return {
        filename,
        url: withBase(`/images/illustrations/${encodeURIComponent(filename)}`),
        artistId,
        artist: artists[artistId as keyof typeof artists],
        year: Number(year),
        month: Number(month),
        day: Number(day),
        number: Number(number),
        type: rawType.toLowerCase() as IllustrationMedia['type'],
        character: rawCharacter.toLowerCase() as IllustrationMedia['character'],
        isVideo: extension === 'mp4',
        dateValue: Number(`${year}${month}${day}${number}`),
      };
    })
    .filter((item): item is IllustrationMedia => item !== null)
    .sort((a, b) => b.dateValue - a.dateValue);
}

export function getComicWorks(): ComicWork[] {
  const works = new Map<string, ComicWork>();

  for (const filename of readdirSync('public/images/illustrations')) {
    const match = filename.match(comicFilenamePattern);
    if (!match) continue;
    const [, rawArtistId, year, month, day, number, title] = match;
    const artistId = rawArtistId.toLowerCase();
    const date = `${year}${month}${day}`;
    const id = `${artistId}_${date}_${title}`;
    let work = works.get(id);
    if (!work) {
      work = {
        id,
        artistId,
        artist: artists[artistId as keyof typeof artists],
        title,
        dateLabel: `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`,
        dateValue: Number(date),
        pages: [],
      };
      works.set(id, work);
    }
    work.pages.push({
      filename,
      url: withBase(`/images/illustrations/${encodeURIComponent(filename)}`),
      number: Number(number),
    });
  }

  return Array.from(works.values())
    .map((work) => ({ ...work, pages: work.pages.sort((a, b) => a.number - b.number) }))
    .sort((a, b) => b.dateValue - a.dateValue || a.artistId.localeCompare(b.artistId) || a.title.localeCompare(b.title));
}
