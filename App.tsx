import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { NavigationContainer, DefaultTheme, DarkTheme } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import {
  Activity,
  Bell,
  ClipboardList,
  Clock,
  FlaskConical,
  Inbox,
  ShieldAlert,
  Stethoscope,
} from "lucide-react-native";
import { CuraAssistantModal } from "./src/components/CuraAssistantModal";
import { NurseHeader } from "./src/components/NurseHeader";
import { PatientPickerModal } from "./src/components/PatientPickerModal";
import { SettingsModal } from "./src/components/SettingsModal";
import { SplashIntro } from "./src/components/SplashIntro";
import { NurseProvider, useNurse } from "./src/context/NurseContext";
import { CaregiverTimelineScreen } from "./src/screens/CaregiverTimelineScreen";
import { CareRequestsScreen } from "./src/screens/CareRequestsScreen";
import { EmergencySOSScreen } from "./src/screens/EmergencySOSScreen";
import { ExcipientAuditScreen } from "./src/screens/ExcipientAuditScreen";
import { HandoffTimelineScreen } from "./src/screens/HandoffTimelineScreen";
import { HireNurseScreen } from "./src/screens/HireNurseScreen";
import { LoginScreen } from "./src/screens/LoginScreen";
import { PatientOnboardingScreen } from "./src/screens/PatientOnboardingScreen";
import { TelegramAlertsScreen } from "./src/screens/TelegramAlertsScreen";
import { VitalsDriftScreen } from "./src/screens/VitalsDriftScreen";
import { ThemeProvider, useTheme } from "./src/theme/ThemeContext";
import { CaregiverTabParamList, NurseTabParamList } from "./src/types/cura";

const NurseTab = createBottomTabNavigator<NurseTabParamList>();
const CaregiverTab = createBottomTabNavigator<CaregiverTabParamList>();

function AppShell() {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const {
    hydrated,
    activeRole,
    activeNurse,
    activeCaregiver,
    requiresPatientIntake,
    pendingNurseRequests,
    isEmergencyLocked,
  } = useNurse();
  const [splashDone, setSplashDone] = useState(false);

  const navTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
      primary: colors.primary,
      background: colors.surface,
      card: colors.card,
      text: colors.ink,
      border: colors.border,
      notification: colors.burnt,
    },
  };

  const tabBarCommon = {
    headerShown: false,
    tabBarActiveTintColor: colors.primary,
    tabBarInactiveTintColor: colors.muted,
    tabBarStyle: {
      backgroundColor: colors.card,
      borderTopColor: colors.border,
      borderTopWidth: 1,
      height: 56 + Math.max(insets.bottom, 6),
      paddingBottom: Math.max(insets.bottom, 6),
      paddingTop: 5,
    },
    tabBarLabelStyle: {
      fontSize: 10,
      fontWeight: "700" as const,
    },
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      <StatusBar style={!splashDone ? "light" : isDark ? "light" : "dark"} />

      {hydrated && !activeRole && <LoginScreen />}

      {hydrated && activeRole === "caregiver" && activeCaregiver && requiresPatientIntake && (
        <PatientOnboardingScreen />
      )}

      {hydrated && activeRole === "caregiver" && activeCaregiver && !requiresPatientIntake && (
        <>
          <NurseHeader />
          <View style={styles.navContainer}>
            <NavigationContainer key="caregiver-nav" theme={navTheme}>
              <CaregiverTab.Navigator
                initialRouteName="HireNurse"
                screenOptions={tabBarCommon}
              >
                <CaregiverTab.Screen
                  name="HireNurse"
                  component={HireNurseScreen}
                  options={{
                    tabBarLabel: "Hire Nurse",
                    tabBarIcon: ({ color, size }) => (
                      <Stethoscope size={size - 3} color={color} />
                    ),
                  }}
                />

                <CaregiverTab.Screen
                  name="Excipients"
                  component={ExcipientAuditScreen}
                  options={{
                    tabBarLabel: "Excipients",
                    tabBarIcon: ({ color, size }) => (
                      <FlaskConical size={size - 3} color={color} />
                    ),
                  }}
                />

                <CaregiverTab.Screen
                  name="Vitals"
                  component={VitalsDriftScreen}
                  options={{
                    tabBarLabel: "Vitals",
                    tabBarIcon: ({ color, size }) => (
                      <Activity size={size - 3} color={color} />
                    ),
                  }}
                />

                <CaregiverTab.Screen
                  name="Timeline"
                  component={CaregiverTimelineScreen}
                  options={{
                    tabBarLabel: "Timeline",
                    tabBarIcon: ({ color, size }) => (
                      <Clock size={size - 3} color={color} />
                    ),
                  }}
                />

                <CaregiverTab.Screen
                  name="Alerts"
                  component={TelegramAlertsScreen}
                  options={{
                    tabBarLabel: "Alerts",
                    tabBarIcon: ({ color, size }) => (
                      <Bell size={size - 3} color={color} />
                    ),
                  }}
                />
              </CaregiverTab.Navigator>
            </NavigationContainer>
          </View>
          <PatientPickerModal />
          <CuraAssistantModal />
        </>
      )}

      {hydrated && activeRole === "nurse" && activeNurse && (
        <>
          <NurseHeader />
          <View style={styles.navContainer}>
            <NavigationContainer key="nurse-nav" theme={navTheme}>
              <NurseTab.Navigator
                initialRouteName="Requests"
                screenOptions={tabBarCommon}
              >
                <NurseTab.Screen
                  name="Requests"
                  component={CareRequestsScreen}
                  options={{
                    tabBarLabel: "Requests",
                    tabBarBadge:
                      pendingNurseRequests > 0 ? pendingNurseRequests : undefined,
                    tabBarBadgeStyle: {
                      backgroundColor: colors.burnt,
                      color: colors.white,
                      fontSize: 10,
                      fontWeight: "700",
                    },
                    tabBarIcon: ({ color, size }) => (
                      <Inbox size={size - 3} color={color} />
                    ),
                  }}
                />

                <NurseTab.Screen
                  name="Vitals"
                  component={VitalsDriftScreen}
                  options={{
                    tabBarLabel: "Vitals",
                    tabBarIcon: ({ color, size }) => (
                      <Activity size={size - 3} color={color} />
                    ),
                  }}
                />

                <NurseTab.Screen
                  name="Excipients"
                  component={ExcipientAuditScreen}
                  options={{
                    tabBarLabel: "Excipients",
                    tabBarIcon: ({ color, size }) => (
                      <FlaskConical size={size - 3} color={color} />
                    ),
                  }}
                />

                <NurseTab.Screen
                  name="Handoff"
                  component={HandoffTimelineScreen}
                  options={{
                    tabBarLabel: "Handoff",
                    tabBarIcon: ({ color, size }) => (
                      <ClipboardList size={size - 3} color={color} />
                    ),
                  }}
                />

                <NurseTab.Screen
                  name="SOS"
                  component={EmergencySOSScreen}
                  options={{
                    tabBarLabel: "SOS",
                    tabBarActiveTintColor: colors.danger,
                    tabBarBadge: isEmergencyLocked ? "!" : undefined,
                    tabBarBadgeStyle: {
                      backgroundColor: colors.danger,
                      color: colors.white,
                      fontSize: 10,
                      fontWeight: "900",
                    },
                    tabBarIcon: ({ focused, size }) => (
                      <ShieldAlert
                        size={size - 2}
                        color={focused ? colors.danger : colors.burnt}
                      />
                    ),
                  }}
                />
              </NurseTab.Navigator>
            </NavigationContainer>
          </View>
          <PatientPickerModal />
        </>
      )}

      <SettingsModal />

      {!splashDone && <SplashIntro onFinish={() => setSplashDone(true)} />}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <NurseProvider>
          <AppShell />
        </NurseProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  navContainer: {
    flex: 1,
  },
});
