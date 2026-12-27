import { IPlaythrough } from "@mooncellar/schemas";
import { CategoriesFilterType, CategoriesType } from "@/src/lib/shared/types/user.type";
import { playthroughPriorityOrder } from "@/src/lib/shared/constants/user.const";

export interface INotePreview {
  text: string;
  isMuted: boolean;
  totalNotes: number;
  extraNotes: number;
}

const ENTITY_MAP: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
};

const stripHtmlToPlainText = (html: string): string =>
  html
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/blockquote)\b[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/gi, (match) => ENTITY_MAP[match.toLowerCase()] ?? match)
    .replace(/\s+/g, " ")
    .trim();

export const getPlaythroughStatus = (play: IPlaythrough): CategoriesType =>
  play.isMastered ? "mastered" : play.category;

export const matchesGameList = (
  play: IPlaythrough,
  list: CategoriesFilterType
): boolean => {
  if (list === "all") return true;
  if (list === "mastered") return !!play.isMastered;
  return play.category === list && !play.isMastered;
};

export const getPlaythroughTimestamp = (play: IPlaythrough): number => {
  const dateMs = play.date ? Date.parse(play.date) : NaN;
  if (!Number.isNaN(dateMs)) return dateMs;

  const updatedMs = play.updatedAt ? Date.parse(play.updatedAt) : NaN;
  return Number.isNaN(updatedMs) ? 0 : updatedMs;
};

export const getPrimaryPlaythrough = (
  plays: IPlaythrough[],
  list: CategoriesFilterType
): IPlaythrough | undefined => {
  if (!plays.length) return undefined;

  const scoped = plays.filter((play) => matchesGameList(play, list));
  const pool = scoped.length ? scoped : plays;

  return [...pool].sort((a, b) => {
    const priorityDiff =
      playthroughPriorityOrder.indexOf(getPlaythroughStatus(b)) -
      playthroughPriorityOrder.indexOf(getPlaythroughStatus(a));

    if (priorityDiff !== 0) return priorityDiff;

    return getPlaythroughTimestamp(b) - getPlaythroughTimestamp(a);
  })[0];
};

export const getTotalPlaythroughHours = (plays: IPlaythrough[]): number =>
  plays.reduce((sum, play) => sum + (play.time && play.time > 0 ? play.time : 0), 0);

export const getLatestNotePreview = (
  plays: IPlaythrough[],
  list: CategoriesFilterType
): INotePreview | null => {
  const allWithNotes = plays.filter((play) => !!play.comment?.trim());
  if (!allWithNotes.length) return null;

  const scopedWithNotes =
    list === "all"
      ? allWithNotes
      : allWithNotes.filter((play) => matchesGameList(play, list));

  const pool = scopedWithNotes.length ? scopedWithNotes : allWithNotes;

  const sorted = [...pool].sort(
    (a, b) => getPlaythroughTimestamp(b) - getPlaythroughTimestamp(a)
  );
  const latest = sorted[0];
  const totalNotes = allWithNotes.length;
  const extraNotes = Math.max(0, totalNotes - 1);

  if (latest.isSpoiler) {
    return {
      text: "Note marked as spoiler",
      isMuted: true,
      totalNotes,
      extraNotes,
    };
  }

  const plain = stripHtmlToPlainText(latest.comment ?? "");
  if (!plain) {
    const hasImage = /<img\b/i.test(latest.comment ?? "");
    return {
      text: hasImage ? "Note with image" : "Playthrough note",
      isMuted: true,
      totalNotes,
      extraNotes,
    };
  }

  return {
    text: plain,
    isMuted: false,
    totalNotes,
    extraNotes,
  };
};
