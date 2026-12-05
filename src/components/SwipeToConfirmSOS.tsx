import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  LayoutChangeEvent,
  PanResponder,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import { ChevronsRight, ShieldAlert } from "lucide-react-native";
import { useTheme } from "../theme/ThemeContext";
import { RADII } from "../theme/tokens";

const TRACK_HEIGHT = 66;
const TRACK_PADDING = 5;
const THUMB_SIZE = TRACK_HEIGHT - TRACK_PADDING * 2;
const TRIGGER_THRESHOLD = 0.85;

interface SwipeToConfirmSOSProps {
  disabled?: boolean;
  busy?: boolean;
  resetSignal?: number;
  onConfirm: () => void;
}

function safeImpact(style: Haptics.ImpactFeedbackStyle) {
  Haptics.impactAsync(style).catch(() => {});
}

function safeNotify(type: Haptics.NotificationFeedbackType) {
  Haptics.notificationAsync(type).catch(() => {});
}

export function SwipeToConfirmSOS({
  disabled = false,
  busy = false,
  resetSignal = 0,
  onConfirm,
}: SwipeToConfirmSOSProps) {
  const { colors } = useTheme();

  const [trackWidth, setTrackWidth] = useState(0);
  const [thresholdReached, setThresholdReached] = useState(false);

  const dragX = useRef(new Animated.Value(0)).current;
  const maxDragRef = useRef(0);
  const disabledRef = useRef(disabled || busy);
  const onConfirmRef = useRef(onConfirm);
  const crossedThresholdRef = useRef(false);

  disabledRef.current = disabled || busy;
  onConfirmRef.current = onConfirm;

  const maxDrag = Math.max(0, trackWidth - THUMB_SIZE - TRACK_PADDING * 2);
  maxDragRef.current = maxDrag;

  useEffect(() => {
    crossedThresholdRef.current = false;
    setThresholdReached(false);
    Animated.spring(dragX, {
      toValue: 0,
      bounciness: 5,
      speed: 14,
      useNativeDriver: false,
    }).start();
  }, [resetSignal, dragX]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !disabledRef.current,
      onMoveShouldSetPanResponder: (_evt, gesture) =>
        !disabledRef.current && Math.abs(gesture.dx) > 4,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        if (disabledRef.current) return;
        crossedThresholdRef.current = false;
        setThresholdReached(false);
        safeImpact(Haptics.ImpactFeedbackStyle.Light);
      },
      onPanResponderMove: (_evt, gesture) => {
        const limit = maxDragRef.current;
        if (disabledRef.current || limit <= 0) return;

        const clamped = Math.max(0, Math.min(limit, gesture.dx));
        dragX.setValue(clamped);

        const ratio = clamped / limit;
        if (ratio >= TRIGGER_THRESHOLD && !crossedThresholdRef.current) {
          crossedThresholdRef.current = true;
          setThresholdReached(true);
          safeImpact(Haptics.ImpactFeedbackStyle.Heavy);
        } else if (ratio < TRIGGER_THRESHOLD && crossedThresholdRef.current) {
          crossedThresholdRef.current = false;
          setThresholdReached(false);
        }
      },
      onPanResponderRelease: (_evt, gesture) => {
        const limit = maxDragRef.current;
        if (disabledRef.current || limit <= 0) return;

        const clamped = Math.max(0, Math.min(limit, gesture.dx));
        const ratio = clamped / limit;

        if (ratio >= TRIGGER_THRESHOLD) {
          Animated.timing(dragX, {
            toValue: limit,
            duration: 110,
            useNativeDriver: false,
          }).start(() => {
            safeNotify(Haptics.NotificationFeedbackType.Warning);
            onConfirmRef.current();
          });
        } else {
          crossedThresholdRef.current = false;
          setThresholdReached(false);
          Animated.spring(dragX, {
            toValue: 0,
            bounciness: 6,
            speed: 14,
            useNativeDriver: false,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        crossedThresholdRef.current = false;
        setThresholdReached(false);
        Animated.spring(dragX, {
          toValue: 0,
          bounciness: 6,
          speed: 14,
          useNativeDriver: false,
        }).start();
      },
    })
  ).current;

  function handleLayout(event: LayoutChangeEvent) {
    setTrackWidth(event.nativeEvent.layout.width);
  }

  const fillWidth = Animated.add(dragX, THUMB_SIZE + TRACK_PADDING * 2);
  const promptOpacity =
    maxDrag > 0
      ? dragX.interpolate({
          inputRange: [0, maxDrag * 0.65, maxDrag],
          outputRange: [1, 0.25, 0],
          extrapolate: "clamp",
        })
      : 1;

  return (
    <View
      onLayout={handleLayout}
      accessibilityRole="adjustable"
      accessibilityLabel="Swipe right to trigger Emergency SOS"
      style={[
        styles.track,
        {
          backgroundColor: colors.dangerSoft,
          borderColor: thresholdReached ? colors.danger : colors.dangerBorder,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      {/* Dynamic Crimson Progress Fill */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.fillBar,
          {
            width: fillWidth,
            backgroundColor: thresholdReached
              ? colors.danger
              : "rgba(185, 28, 28, 0.24)",
          },
        ]}
      />

      {/* Centered Instruction Label (single clean layer, zero overlap) */}
      {busy ? (
        <View pointerEvents="none" style={styles.labelContainer}>
          <Text style={[styles.labelText, { color: colors.white }]}>
            TRIGGERING EMERGENCY SOS...
          </Text>
        </View>
      ) : thresholdReached ? (
        <View pointerEvents="none" style={styles.labelContainer}>
          <Text style={[styles.labelText, { color: colors.white }]}>
            RELEASE TO TRIGGER SOS
          </Text>
        </View>
      ) : (
        <Animated.View
          pointerEvents="none"
          style={[styles.labelContainer, { opacity: promptOpacity }]}
        >
          <Text style={[styles.labelText, { color: colors.danger }]}>
            SWIPE RIGHT FOR SOS
          </Text>
        </Animated.View>
      )}

      {/* Draggable Thumb */}
      <Animated.View
        {...panResponder.panHandlers}
        style={[
          styles.thumb,
          {
            backgroundColor: colors.danger,
            transform: [{ translateX: dragX }],
          },
        ]}
      >
        {busy ? (
          <ActivityIndicator size="small" color={colors.white} />
        ) : thresholdReached ? (
          <ShieldAlert size={24} color={colors.white} />
        ) : (
          <ChevronsRight size={26} color={colors.white} />
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: TRACK_HEIGHT,
    borderRadius: RADII.pill,
    borderWidth: 2,
    padding: TRACK_PADDING,
    justifyContent: "center",
    overflow: "hidden",
    position: "relative",
  },
  fillBar: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: RADII.pill,
  },
  labelContainer: {
    position: "absolute",
    left: THUMB_SIZE + 12,
    right: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  labelText: {
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 0.8,
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 5,
  },
});
