import { mergeAttributes, Node } from "@tiptap/core";
import { getYoutubeVideoId } from "@/src/lib/shared/utils/youtube.utils";

export const YOUTUBE_EMBED_PREFIX = "https://www.youtube.com/embed/";

const VIDEO_ID_PATTERN = /^[\w-]{11}$/;

export const toYoutubeEmbedSrc = (value: string): string | undefined => {
  const videoId = getYoutubeVideoId(value.trim());

  return VIDEO_ID_PATTERN.test(videoId)
    ? `${YOUTUBE_EMBED_PREFIX}${videoId}`
    : undefined;
};

export const isYoutubeEmbedSrc = (src?: string | null): boolean =>
  !!src?.startsWith(YOUTUBE_EMBED_PREFIX);

export const VideoEmbed = Node.create({
  name: "videoEmbed",
  group: "block",
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      src: { default: null },
    };
  },

  parseHTML() {
    return [{ tag: "iframe[src]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "iframe",
      mergeAttributes(HTMLAttributes, {
        loading: "lazy",
        allow:
          "accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture",
        allowfullscreen: "true",
        frameborder: "0",
        title: "Video",
      }),
    ];
  },
});
