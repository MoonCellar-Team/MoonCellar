import { Children, FC } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "./PlanBlock.module.scss";

interface IPlanMarkdownProps {
  value: string;
  onChange?: (value: string) => void;
  isDisabled?: boolean;
}

export const PlanMarkdown: FC<IPlanMarkdownProps> = ({
  value,
  onChange,
  isDisabled,
}) => {
  const toggleLine = (line: number) => {
    const lines = value.split("\n");
    const current = lines[line - 1];

    if (!current) return;

    const nextLine = current.replace(
      /^(\s*(?:[-*+]|\d+\.)\s+\[)([ xX])(\])/,
      (_, before: string, mark: string, after: string) =>
        `${before}${mark.toLowerCase() === "x" ? " " : "x"}${after}`
    );

    if (nextLine === current) return;

    lines[line - 1] = nextLine;
    onChange?.(lines.join("\n"));
  };

  const components: Components = {
    a: ({ ...props }) => (
      <a {...props} target="_blank" rel="noreferrer noopener" />
    ),
    input: () => null,
    li: ({ node, className, children, ...props }) => {
      const line = node?.position?.start.line;
      const isTask = className?.split(" ").includes("task-list-item");

      if (!isTask || !line) {
        return (
          <li {...props} className={className}>
            {children}
          </li>
        );
      }

      const sourceLine = value.split("\n")[line - 1] ?? "";
      const match = /^\s*(?:[-*+]|\d+\.)\s+\[([ xX])\]/.exec(sourceLine);
      const checked = match?.[1].toLowerCase() === "x";
      const isInteractive = !!onChange && !isDisabled;
      const firstChild = Children.toArray(children)[0];
      const content =
        typeof firstChild === "string"
          ? Children.map(children, (child, index) =>
              index === 0 && typeof child === "string"
                ? child.replace(/^\s+/, "")
                : child
            )
          : children;

      return (
        <li {...props} className={className}>
          <input
            type="checkbox"
            checked={!!checked}
            disabled={!isInteractive}
            onChange={() => {
              if (isInteractive) toggleLine(line);
            }}
          />
          {content}
        </li>
      );
    },
  };

  return (
    <div className={styles.markdown}>
      <Markdown remarkPlugins={[remarkGfm]} components={components}>
        {value}
      </Markdown>
    </div>
  );
};
