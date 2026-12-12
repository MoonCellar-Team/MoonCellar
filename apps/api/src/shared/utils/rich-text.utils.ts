import sanitizeHtml from "sanitize-html";

const EMBED_HOSTNAMES = [
  "www.youtube.com",
  "youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
];

const YOUTUBE_VIDEO_ID = /^[\w-]{11}$/;

const getYoutubeEmbedSrc = (src: string): string | undefined => {
  try {
    const url = new URL(src);
    const isYoutube =
      url.hostname.endsWith("youtube.com") || url.hostname.endsWith("youtu.be");

    if (!isYoutube) return undefined;

    const videoId = url.hostname.endsWith("youtu.be")
      ? url.pathname.replace("/", "")
      : (url.searchParams.get("v") ??
        url.pathname.split("/").filter(Boolean).pop());

    return videoId && YOUTUBE_VIDEO_ID.test(videoId)
      ? `https://www.youtube.com/embed/${videoId}`
      : undefined;
  } catch {
    return undefined;
  }
};

interface ISanitizeRichTextOptions {
  embeds?: boolean;
}

const getOptions = ({
  embeds,
}: ISanitizeRichTextOptions): sanitizeHtml.IOptions => ({
  allowedTags: [
    "p",
    "br",
    "strong",
    "em",
    "s",
    "code",
    "pre",
    "h3",
    "ul",
    "ol",
    "li",
    "blockquote",
    "a",
    "img",
    ...(embeds ? ["iframe"] : []),
  ],
  allowedAttributes: {
    a: ["href", "target", "rel"],
    img: ["src", "alt"],
    ...(embeds
      ? {
          iframe: [
            "src",
            "title",
            "width",
            "height",
            "allow",
            "allowfullscreen",
            "frameborder",
            "loading",
            "referrerpolicy",
          ],
        }
      : {}),
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesByTag: { img: ["https"], iframe: ["https"] },
  allowedIframeHostnames: embeds ? EMBED_HOSTNAMES : [],
  transformTags: {
    a: sanitizeHtml.simpleTransform("a", {
      target: "_blank",
      rel: "nofollow noopener noreferrer",
    }),
    ...(embeds
      ? {
          iframe: (tagName: string, attribs: Record<string, string>) => {
            const embedSrc = attribs.src
              ? getYoutubeEmbedSrc(attribs.src)
              : undefined;

            return {
              tagName,
              attribs: embedSrc ? { ...attribs, src: embedSrc } : {},
            };
          },
        }
      : {}),
  },
  exclusiveFilter: (frame) => frame.tag === "iframe" && !frame.attribs.src,
});

const hasContent = (html: string) => {
  if (html.includes("<img")) return true;
  if (html.includes("<iframe")) return true;

  return !!sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).trim()
    .length;
};

export const sanitizeRichText = (
  html?: string | null,
  options: ISanitizeRichTextOptions = {}
): string | undefined => {
  if (html === undefined || html === null) return undefined;

  const clean = sanitizeHtml(html, getOptions(options));

  return hasContent(clean) ? clean : "";
};
