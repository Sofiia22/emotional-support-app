import { OfflineReader } from "@/features/reader/OfflineReader";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";

import { AppProvider } from "@/shared/state/AppProvider";

export default function RootLayout() {
  return (
    <AppProvider>
      <OfflineReader />
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "fade",
          contentStyle: { backgroundColor: "#FFF8EF" },
        }}
      />
    </AppProvider>
  );
}
