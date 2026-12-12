# RichText

Renders user-written HTML (reviews, playthrough comments, discussion comments, news posts)
through `Interweave`, which turns the markup into React elements and drops `script`, and styles it
with the shared `richText` mixin. Renders nothing when `content` is empty.

## When to use

- Every place that shows user-written rich text. Never use `dangerouslySetInnerHTML` for it.
- Editing rich text is `RichEditor`; its content area uses the same mixin, so the editor shows
  exactly what `RichText` will render.

## API

| Prop        | Type                       | Default       | Purpose                                                                                                                                                                      |
| ----------- | -------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content`   | `string`                   | –             | HTML string; empty or missing renders `null`                                                                                                                                 |
| `className` | `string`                   | –             | Extra class on the wrapper, for layout only                                                                                                                                  |
| `tone`      | `"primary" \| "secondary"` | `"secondary"` | Text colour: `--color-text-secondary` for body copy, `--color-text-primary` where the text is the main content (a playthrough comment)                                       |
| `size`      | `"default" \| "article"`   | `"default"`   | `article`: 17/28px text, `--article-text-gap` between blocks and images as wide as the column — for a news post, where 14px reviews styling is too small to read for minutes |

## Usage

```tsx
import { RichText } from "@/src/lib/shared/ui/RichText";

<RichText content={review.text} />;
<RichText content={play.comment} tone="primary" />;
```

## Rules and gotchas

- `Interweave` is a second line of defence; the API's `sanitizeRichText` is the first. Do not
  loosen either on the assumption that the other covers it. The `allowList` here names every tag
  the API lets through, `iframe` included, and `allowAttributes` keeps a video's attributes;
  narrowing the list back to the API's sanitizer is what makes an embed render.
- **A post's `<iframe>` is a YouTube embed and nothing else.** The API resolves it to
  `https://www.youtube.com/embed/<id>`; `size="article"` gives it a 16:9 box the width of the
  column, so the video reads as a block like a screenshot rather than an inline frame.
- The look lives once in the `richText` mixin (`_mixins.scss`). Do not restyle paragraphs,
  images or spacing from a consumer; block spacing is `--rich-text-gap`, and images are capped
  at `min(100%, var(--rich-editor-image-width))`.
- The text colour is `tone`; never set `color` through `className`.
- **`size="article"` is the one place images are not capped at `--rich-editor-image-width`.** A
  post's screenshots are part of the story and run the width of the reading column; every other
  rich text (reviews, comments) keeps the cap, which is why it is a size and not a `className`.
- A `font-size` on `className` reaches paragraphs only because the mixin sets
  `p { font-size: inherit }`; `root.scss` has a bare `p { font-size: 14px }` that would win
  otherwise. Keep that line if the mixin is edited.
- Never collapse line breaks with `br + br`: the combinator ignores text nodes and hides every
  `br` but the first.

## Storybook

`Shared/RichText`: Paragraphs, Formatting, WithImage, Empty, PrimaryTone, Article.
