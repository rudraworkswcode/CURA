import React from "react";

export function CuraLeafMark({ className = "w-7 h-7", stroke = "currentColor" }) {
  return (
    <svg viewBox="0 0 120 120" className={className} fill="none" stroke={stroke} aria-hidden="true">
      <circle cx="60" cy="60" r="54" strokeWidth="6" />
      <path
        fill={stroke}
        stroke="none"
        d="M 60 68 C 36 68 26 52 28 34 C 48 34 60 46 60 68 Z"
      />
      <path
        fill={stroke}
        stroke="none"
        d="M 60 68 C 84 68 94 52 92 34 C 72 34 60 46 60 68 Z"
      />
      <path d="M 60 68 V 94" strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}

export function CuraAnimatedWordmark({ className = "cura-splash-word" }) {
  return (
    <svg
      className={className}
      viewBox="72 120 600 240"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="20"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        className="cura-word-stroke"
        pathLength="1"
        style={{ "--d": ".45s", "--t": ".42s" }}
        d="M 196 196 A 62 62 0 1 0 196 284"
      />
      <path
        className="cura-word-stroke"
        pathLength="1"
        style={{ "--d": ".88s", "--t": ".45s" }}
        d="M 270 175 V 240 A 50 60 0 0 0 370 240 V 175"
      />
      <circle className="cura-word-dot" fill="currentColor" stroke="none" style={{ "--d": "1.35s" }} cx="320" cy="222" r="15" />
      <path
        className="cura-word-stroke"
        pathLength="1"
        style={{ "--d": "1.45s", "--t": ".28s" }}
        d="M 435 300 V 180"
      />
      <path
        className="cura-word-stroke"
        pathLength="1"
        style={{ "--d": "1.68s", "--t": ".24s" }}
        d="M 435 240 Q 435 192 490 196"
      />
      <path
        className="cura-word-leaf"
        fill="currentColor"
        stroke="none"
        style={{ "--d": "1.95s" }}
        d="M 490 196 C 486 164 514 146 542 150 C 546 180 520 200 490 196 Z"
      />
      <path
        className="cura-word-stroke"
        pathLength="1"
        style={{ "--d": "2.05s", "--t": ".42s" }}
        d="M 645 240 A 55 55 0 1 0 535 240 A 55 55 0 1 0 645 240"
      />
      <path
        className="cura-word-stroke"
        pathLength="1"
        style={{ "--d": "2.42s", "--t": ".28s" }}
        d="M 645 185 V 300"
      />
    </svg>
  );
}
