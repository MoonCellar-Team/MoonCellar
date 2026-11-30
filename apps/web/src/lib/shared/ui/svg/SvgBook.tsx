import { FC } from "react";
import { ISvgBaseProps, Path, Svg } from "./Svg/Svg";

export const SvgBook: FC<ISvgBaseProps> = (props) => {
  return (
    <Svg viewBox="0 0 24 24" {...props}>
      <Path
        type="stroke"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        defaultFillRule
        defaultClipRule
        d="M12 6.75C10.4 5.5 8.3 4.95 5.75 5.15v13.1c2.55-.2 4.65.35 6.25 1.6 1.6-1.25 3.7-1.8 6.25-1.6V5.15c-2.55-.2-4.65.35-6.25 1.6zM12 6.75v13.1"
      />
    </Svg>
  );
};
