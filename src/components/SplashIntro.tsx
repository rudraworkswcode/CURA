import React, { useEffect, useRef } from "react";
import { Animated, Dimensions, Easing, StyleSheet } from "react-native";
import Svg, { Circle, G, Path } from "react-native-svg";
import { useTheme } from "../theme/ThemeContext";
import { CuraLeafMark } from "./CuraLogoMark";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedG = Animated.createAnimatedComponent(G);

// Exact geometric path lengths in viewBox="72 120 600 240"
const LEN_C = 300;
const LEN_U = 315;
const LEN_R_STEM = 120;
const LEN_R_HOOK = 85;
const LEN_A_LOOP = 355;
const LEN_A_STEM = 115;

interface SplashIntroProps {
  onFinish: () => void;
}

export function SplashIntro({ onFinish }: SplashIntroProps) {
  const { colors } = useTheme();
  const { width, height } = Dimensions.get("window");

  const circleSize = Math.round(Math.min(width * 0.3, 116));
  const leafSize = Math.round(circleSize * 0.58);
  const expandScale = Math.ceil(Math.hypot(width, height) / circleSize) + 1;
  const wordWidth = Math.round(Math.min(width * 0.62, 240));
  const wordHeight = Math.round((wordWidth * 240) / 600);

  // View-level native driver animations
  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const circleScale = useRef(new Animated.Value(0.92)).current;
  const leafOpacity = useRef(new Animated.Value(1)).current;
  const leafScale = useRef(new Animated.Value(0.92)).current;
  const wordScale = useRef(new Animated.Value(0.86)).current;
  const wordOpacity = useRef(new Animated.Value(0)).current;

  // Per-stroke progress values (0 = hidden, 1 = fully drawn)
  const cProg = useRef(new Animated.Value(0)).current;
  const uProg = useRef(new Animated.Value(0)).current;
  const dotProg = useRef(new Animated.Value(0)).current;
  const rStemProg = useRef(new Animated.Value(0)).current;
  const rHookProg = useRef(new Animated.Value(0)).current;
  const leafProg = useRef(new Animated.Value(0)).current;
  const aLoopProg = useRef(new Animated.Value(0)).current;
  const aStemProg = useRef(new Animated.Value(0)).current;

  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const easeOpen = Easing.bezier(0.65, 0, 0.25, 1);
    const easeDraw = Easing.bezier(0.45, 0, 0.2, 1);

    // Phase 1: Gentle circle settle -> Phase 2: Leaf exits before wordmark appears -> Phase 3: Draw -> Phase 4: Fade out
    const nativeSeq = Animated.sequence([
      Animated.parallel([
        Animated.timing(circleScale, {
          toValue: 1,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(leafScale, {
          toValue: 1,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(140),
      // Leaf disappears completely BEFORE wordmark fades in (zero overlap)
      Animated.parallel([
        Animated.timing(leafOpacity, {
          toValue: 0,
          duration: 200,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(leafScale, {
          toValue: 0.5,
          duration: 240,
          easing: easeOpen,
          useNativeDriver: true,
        }),
        Animated.timing(circleScale, {
          toValue: expandScale,
          duration: 500,
          easing: easeOpen,
          useNativeDriver: true,
        }),
        Animated.timing(wordOpacity, {
          toValue: 1,
          duration: 180,
          delay: 260,
          useNativeDriver: true,
        }),
        Animated.timing(wordScale, {
          toValue: 1,
          duration: 420,
          delay: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(1950),
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 340,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    ]);

    const svgSeq = Animated.sequence([
      Animated.delay(760),
      Animated.parallel([
        Animated.timing(cProg, {
          toValue: 1,
          duration: 380,
          easing: easeDraw,
          useNativeDriver: false,
        }),
        Animated.sequence([
          Animated.delay(300),
          Animated.timing(uProg, {
            toValue: 1,
            duration: 400,
            easing: easeDraw,
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.delay(650),
          Animated.timing(dotProg, {
            toValue: 1,
            duration: 260,
            easing: Easing.out(Easing.back(1.8)),
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.delay(760),
          Animated.timing(rStemProg, {
            toValue: 1,
            duration: 240,
            easing: easeDraw,
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.delay(950),
          Animated.timing(rHookProg, {
            toValue: 1,
            duration: 200,
            easing: easeDraw,
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.delay(1110),
          Animated.timing(leafProg, {
            toValue: 1,
            duration: 320,
            easing: Easing.out(Easing.back(1.2)),
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.delay(1220),
          Animated.timing(aLoopProg, {
            toValue: 1,
            duration: 380,
            easing: easeDraw,
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.delay(1540),
          Animated.timing(aStemProg, {
            toValue: 1,
            duration: 240,
            easing: easeDraw,
            useNativeDriver: false,
          }),
        ]),
      ]),
    ]);

    svgSeq.start();
    nativeSeq.start(({ finished }) => {
      if (finished) {
        onFinishRef.current();
      }
    });

    return () => {
      nativeSeq.stop();
      svgSeq.stop();
    };
  }, [
    aLoopProg,
    aStemProg,
    cProg,
    circleScale,
    dotProg,
    expandScale,
    leafOpacity,
    leafProg,
    leafScale,
    overlayOpacity,
    rHookProg,
    rStemProg,
    uProg,
    wordOpacity,
    wordScale,
  ]);

  // Helper: hides stroke completely at progress=0 so round linecaps never render stray dots
  const makeDash = (prog: Animated.Value, len: number) =>
    prog.interpolate({ inputRange: [0, 1], outputRange: [len, 0], extrapolate: "clamp" });
  const makeStrokeOpacity = (prog: Animated.Value) =>
    prog.interpolate({ inputRange: [0, 0.015, 1], outputRange: [0, 1, 1], extrapolate: "clamp" });

  const dotRadius = dotProg.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [0, 18, 15],
    extrapolate: "clamp",
  });
  const dotOpacity = dotProg.interpolate({
    inputRange: [0, 0.05, 1],
    outputRange: [0, 1, 1],
    extrapolate: "clamp",
  });

  const orangeLeafScale = leafProg.interpolate({
    inputRange: [0, 1],
    outputRange: [0.01, 1],
  });
  const orangeLeafRotate = leafProg.interpolate({
    inputRange: [0, 1],
    outputRange: [-24, 0],
  });
  const orangeLeafOpacity = leafProg.interpolate({
    inputRange: [0, 0.05, 1],
    outputRange: [0, 1, 1],
    extrapolate: "clamp",
  });

  return (
    <Animated.View
      style={[
        styles.overlay,
        {
          backgroundColor: colors.surface,
          opacity: overlayOpacity,
        },
      ]}
      pointerEvents="auto"
    >
      {/* Expanding CURA Tiffany Circle */}
      <Animated.View
        style={[
          styles.circle,
          {
            width: circleSize,
            height: circleSize,
            borderRadius: circleSize / 2,
            transform: [{ scale: circleScale }],
          },
        ]}
      />

      {/* Initial Leaf Mark (fades out fully before wordmark draws) */}
      <Animated.View
        style={[
          styles.centeredLayer,
          {
            opacity: leafOpacity,
            transform: [{ scale: leafScale }],
          },
        ]}
      >
        <CuraLeafMark size={leafSize} stroke="#ffffff" />
      </Animated.View>

      {/* Clean Stroke-Drawn CURA Wordmark (zero stray round-cap dots) */}
      <Animated.View
        style={[
          styles.centeredLayer,
          {
            opacity: wordOpacity,
            transform: [{ scale: wordScale }],
          },
        ]}
      >
        <Svg
          width={wordWidth}
          height={wordHeight}
          viewBox="72 120 600 240"
          fill="none"
          stroke="#ffffff"
          strokeWidth={20}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <AnimatedPath
            d="M 196 196 A 62 62 0 1 0 196 284"
            strokeDasharray={`${LEN_C} ${LEN_C}`}
            strokeDashoffset={makeDash(cProg, LEN_C)}
            strokeOpacity={makeStrokeOpacity(cProg)}
          />
          <AnimatedPath
            d="M 270 175 V 240 A 50 60 0 0 0 370 240 V 175"
            strokeDasharray={`${LEN_U} ${LEN_U}`}
            strokeDashoffset={makeDash(uProg, LEN_U)}
            strokeOpacity={makeStrokeOpacity(uProg)}
          />
          <AnimatedCircle
            fill="#ffffff"
            stroke="none"
            cx="320"
            cy="222"
            r={dotRadius}
            fillOpacity={dotOpacity}
          />
          <AnimatedPath
            d="M 435 300 V 180"
            strokeDasharray={`${LEN_R_STEM} ${LEN_R_STEM}`}
            strokeDashoffset={makeDash(rStemProg, LEN_R_STEM)}
            strokeOpacity={makeStrokeOpacity(rStemProg)}
          />
          <AnimatedPath
            d="M 435 240 Q 435 192 490 196"
            strokeDasharray={`${LEN_R_HOOK} ${LEN_R_HOOK}`}
            strokeDashoffset={makeDash(rHookProg, LEN_R_HOOK)}
            strokeOpacity={makeStrokeOpacity(rHookProg)}
          />
          <AnimatedG
            originX={490}
            originY={196}
            scale={orangeLeafScale}
            rotation={orangeLeafRotate}
            opacity={orangeLeafOpacity}
          >
            <Path
              fill="#CC5500"
              stroke="none"
              d="M 490 196 C 486 164 514 146 542 150 C 546 180 520 200 490 196 Z"
            />
          </AnimatedG>
          <AnimatedPath
            d="M 645 240 A 55 55 0 1 0 535 240 A 55 55 0 1 0 645 240"
            strokeDasharray={`${LEN_A_LOOP} ${LEN_A_LOOP}`}
            strokeDashoffset={makeDash(aLoopProg, LEN_A_LOOP)}
            strokeOpacity={makeStrokeOpacity(aLoopProg)}
          />
          <AnimatedPath
            d="M 645 185 V 300"
            strokeDasharray={`${LEN_A_STEM} ${LEN_A_STEM}`}
            strokeDashoffset={makeDash(aStemProg, LEN_A_STEM)}
            strokeOpacity={makeStrokeOpacity(aStemProg)}
          />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 100,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  circle: {
    backgroundColor: "#0ABAB5",
    shadowColor: "#0ABAB5",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 8,
  },
  centeredLayer: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
});
