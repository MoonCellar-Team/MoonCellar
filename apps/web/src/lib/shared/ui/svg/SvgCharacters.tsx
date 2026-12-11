import { FC } from "react";
import { ISvgBaseProps, Path, Svg } from "./Svg/Svg";

export const SvgCharacters: FC<ISvgBaseProps> = (props) => {
  return (
    <Svg {...props} viewBox="0 0 24 24">
      <g
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
      >
        <Path
          defaultFillRule
          type="stroke"
          d="M9 11a4 4 0 1 0 0-8a4 4 0 0 0 0 8"
        />
        <Path
          defaultFillRule
          type="stroke"
          d="M2 21v-1a7 7 0 0 1 14 0v1"
        />
        <Path
          defaultFillRule
          type="stroke"
          d="M16 3.5a4 4 0 0 1 0 7.5M18 14a6 6 0 0 1 4 6v1"
        />
      </g>
    </Svg>
  );
};
