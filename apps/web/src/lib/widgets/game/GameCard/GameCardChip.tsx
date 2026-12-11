import {
  FC,
  HTMLAttributes,
  MouseEventHandler,
  ReactNode,
  Ref,
} from "react";
import classNames from "classnames";
import styles from "./GameCardChip.module.scss";

export type GameCardChipTone = "neutral" | "accent" | "positive" | "favorite";
export type GameCardChipPadding = "tight" | "default" | "loose";

interface IGameCardChipProps
  extends Omit<HTMLAttributes<HTMLElement>, "className" | "color"> {
  children?: ReactNode;
  className?: string;
  tone?: GameCardChipTone;
  padding?: GameCardChipPadding;
  isWide?: boolean;
  as?: "div" | "button";
  ref?: Ref<HTMLElement>;
}

export const GameCardChip: FC<IGameCardChipProps> = ({
  children,
  className,
  tone = "neutral",
  padding = "default",
  isWide,
  as = "div",
  onClick,
  ref,
  ...rest
}) => {
  const chipClassName = classNames(
    styles.chip,
    styles[`chip_${tone}`],
    {
      [styles.chip_tight]: padding === "tight",
      [styles.chip_loose]: padding === "loose",
      [styles.chip_wide]: isWide,
      [styles.chip_clickable]: !!onClick,
    },
    className
  );

  const chipProps = {
    className: chipClassName,
    onClick: onClick as MouseEventHandler<HTMLElement> | undefined,
    "data-prevent-progress": onClick ? true : undefined,
    ...rest,
  };

  if (as === "button") {
    return (
      <button
        type="button"
        ref={ref as Ref<HTMLButtonElement>}
        {...chipProps}
      >
        {children}
      </button>
    );
  }

  return (
    <div ref={ref as Ref<HTMLDivElement>} {...chipProps}>
      {children}
    </div>
  );
};
