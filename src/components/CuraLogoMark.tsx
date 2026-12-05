import React from "react";
import Svg, { Circle, Path } from "react-native-svg";

interface CuraLeafMarkProps {
  size?: number;
  stroke?: string;
}

export function CuraLeafMark({ size = 24, stroke = "#ffffff" }: CuraLeafMarkProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      stroke={stroke}
    >
      <Circle cx="60" cy="60" r="54" strokeWidth={5.5} />
      <Path
        fill={stroke}
        stroke="none"
        d="M 60 68 C 36 68 26 52 28 34 C 48 34 60 46 60 68 Z"
      />
      <Path
        fill={stroke}
        stroke="none"
        d="M 60 68 C 84 68 94 52 92 34 C 72 34 60 46 60 68 Z"
      />
      <Path d="M 60 68 V 94" strokeWidth={6.5} strokeLinecap="round" />
    </Svg>
  );
}

interface CuraWordmarkProps {
  height?: number;
  color?: string;
  leafColor?: string;
}

export function CuraWordmark({
  height = 20,
  color = "#072622",
  leafColor = "#CC5500",
}: CuraWordmarkProps) {
  const width = Math.round((height * 592) / 184);
  return (
    <Svg
      width={width}
      height={height}
      viewBox="72 136 592 184"
      fill="none"
      stroke={color}
      strokeWidth={22}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M 196 196 A 62 62 0 1 0 196 284" />
      <Path d="M 270 175 V 240 A 50 60 0 0 0 370 240 V 175" />
      <Circle fill={color} stroke="none" cx="320" cy="222" r="15" />
      <Path d="M 435 300 V 180" />
      <Path d="M 435 240 Q 435 192 490 196" />
      <Path
        fill={leafColor}
        stroke="none"
        d="M 490 196 C 486 164 514 146 542 150 C 546 180 520 200 490 196 Z"
      />
      <Path d="M 645 240 A 55 55 0 1 0 535 240 A 55 55 0 1 0 645 240" />
      <Path d="M 645 185 V 300" />
    </Svg>
  );
}
