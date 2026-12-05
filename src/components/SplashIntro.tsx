import React, { useEffect, useRef } from "react";
import { Animated, Dimensions, Easing, StyleSheet, View } from "react-native";
import Svg, { Circle, G, Path } from "react-native-svg";
import { useTheme } from "../theme/ThemeContext";
import { CuraLeafMark } from "./CuraLogoMark";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedG = Animated.createAnimatedComponent(G);

// Computed exact stroke lengths for viewBox="72 120 600 240"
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

  // Scaled cleanly for mobile portrait/tablet screens
  const circleSize = Math.round(Math.min(width * 0.34, 136));
  const leafSize = Math.round(circleSize * 0.6);
  const expandScale = Math.ceil(Math.hypot(width, height) / circleSize) + 1;
  const wordWidth = Math.round(Math.min(width * 0.68, 276));
  const wordHeight = Math.round((wordWidth * 240) / 600);

  // Native-driver animations (View opacity & scale)
  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const circleScale = useRef(new Animated.Value(1)).current;
  const leafOpacity = useRef(new Animated.Value(1)).current;
  const leafScale = useRef(new Animated.Value(1)).current;
  const wordOpacity = useRef(new Animated.Value(0)).current;
  const wordScale = useRef(new Animated.Value(0.72)).current;

  // JS-driver animations (SVG strokeDashoffset / radius / leaf grow)
  const cDash = useRef(new Animated.Value(LEN_C)).current;
  const uDash = useRef(new Animated.Value(LEN_U)).current;
  const dotRadius = useRef(new Animated.Value(0)).current;
  const rStemDash = useRef(new Animated.Value(LEN_R_STEM)).current;
  const rHookDash = useRef(new Animated.Value(LEN_R_HOOK)).current;
  const leafGrow = useRef(new Animated.Value(0)).current;
  const aLoopDash = useRef(new Animated.Value(LEN_A_LOOP)).current;
  const aStemDash = useRef(new Animated.Value(LEN_A_STEM)).current;

  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const easeOpen = Easing.bezier(0.65, 0, 0.25, 1);
    const easeDraw = Easing.bezier(0.5, 0, 0.2, 1);

    const nativeSeq = Animated.sequence([
      Animated.delay(520),
      Animated.parallel([
        Animated.timing(circleScale, {
          toValue: expandScale,
          duration: 580,
          easing: easeOpen,
          useNativeDriver: true,
        }),
        Animated.timing(leafOpacity, {
          toValue: 0,
          duration: 420,
          easing: easeOpen,
          useNativeDriver: true,
        }),
        Animated.timing(leafScale, {
          toValue: 0.58,
          duration: 520,
          easing: easeOpen,
          useNativeDriver: true,
        }),
        Animated.timing(wordOpacity, {
          toValue: 1,
          duration: 380,
          delay: 220,
          useNativeDriver: true,
        }),
        Animated.timing(wordScale, {
          toValue: 1,
          duration: 560,
          delay: 140,
          easing: easeOpen,
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(2350),
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 400,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    ]);

    // Mirror exact web CuraAnimatedWordmark stroke timing sequence
    const svgSeq = Animated.sequence([
      Animated.delay(520),
      Animated.parallel([
        Animated.sequence([
          Animated.delay(450),
          Animated.timing(cDash, {
            toValue: 0,
            duration: 420,
            easing: easeDraw,
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.delay(850),
          Animated.timing(uDash, {
            toValue: 0,
            duration: 460,
            easing: easeDraw,
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.delay(1300),
          Animated.timing(dotRadius, {
            toValue: 19,
            duration: 160,
            easing: Easing.out(Easing.ease),
            useNativeDriver: false,
          }),
          Animated.timing(dotRadius, {
            toValue: 15,
            duration: 120,
            easing: Easing.out(Easing.ease),
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.delay(1420),
          Animated.timing(rStemDash, {
            toValue: 0,
            duration: 280,
            easing: easeDraw,
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.delay(1650),
          Animated.timing(rHookDash, {
            toValue: 0,
            duration: 240,
            easing: easeDraw,
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.delay(1880),
          Animated.timing(leafGrow, {
            toValue: 1,
            duration: 360,
            easing: Easing.out(Easing.back(1.2)),
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.delay(1980),
          Animated.timing(aLoopDash, {
            toValue: 0,
            duration: 420,
            easing: easeDraw,
            useNativeDriver: false,
          }),
        ]),
        Animated.sequence([
          Animated.delay(2350),
          Animated.timing(aStemDash, {
            toValue: 0,
            duration: 280,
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
    aLoopDash,
    aStemDash,
    cDash,
    circleScale,
    dotRadius,
    expandScale,
    leafGrow,
    leafOpacity,
    leafScale,
    overlayOpacity,
    rHookDash,
    rStemDash,
    uDash,
    wordOpacity,
    wordScale,
  ]);

  const leafRotate = leafGrow.interpolate({
    inputRange: [0, 1],
    outputRange: [-25, 0],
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
      {/* Expanding Tiffany Circle */}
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

      {/* Initial Leaf Mark */}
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

      {/* Animated CURA Wordmark */}
      <Animated.View
        style={[
          styles.centeredLayer,
          {
            opacity: wordOpacity,
            transform: [{ scale: wordScale }],
          },
        ]}
      >
        <View>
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
              strokeDashoffset={cDash}
            />
            <AnimatedPath
              d="M 270 175 V 240 A 50 60 0 0 0 370 240 V 175"
              strokeDasharray={`${LEN_U} ${LEN_U}`}
              strokeDashoffset={uDash}
            />
            <AnimatedCircle
              fill="#ffffff"
              stroke="none"
              cx="320"
              cy="222"
              r={dotRadius}
            />
            <AnimatedPath
              d="M 435 300 V 180"
              strokeDasharray={`${LEN_R_STEM} ${LEN_R_STEM}`}
              strokeDashoffset={rStemDash}
            />
            <AnimatedPath
              d="M 435 240 Q 435 192 490 196"
              strokeDasharray={`${LEN_R_HOOK} ${LEN_R_HOOK}`}
              strokeDashoffset={rHookDash}
            />
            <AnimatedG
              originX={490}
              originY={196}
              scale={leafGrow}
              rotation={leafRotate}
              opacity={leafGrow}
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
              strokeDashoffset={aLoopDash}
            />
            <AnimatedPath
              d="M 645 185 V 300"
              strokeDasharray={`${LEN_A_STEM} ${LEN_A_STEM}`}
              strokeDashoffset={aStemDash}
            />
          </Svg>
        </View>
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
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 10,
  },
  centeredLayer: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
});
