import React from "react";

import { Stack } from "expo-router";

export default function MainLayout() {
  return (
    <Stack>
      <Stack.Screen name="[shiftId]" options={{ headerShown: false }} />
      <Stack.Screen name="account" options={{ headerShown: false }} />
      <Stack.Screen name="interviews" options={{ headerShown: false }} />
      <Stack.Screen name="settings" options={{ headerShown: false }} />
      <Stack.Screen
        name="switch-organization"
        options={{ headerShown: false }}
      />
      <Stack.Screen name="change-password" options={{ headerShown: false }} />
      <Stack.Screen name="notifications" options={{ headerShown: false }} />
      <Stack.Screen name="notification-test" options={{ headerShown: false }} />
      <Stack.Screen name="profile" options={{ headerShown: false }} />
      <Stack.Screen name="edit-profile" options={{ headerShown: false }} />
      <Stack.Screen name="document-details" options={{ headerShown: false }} />
      <Stack.Screen name="missing-document" options={{ headerShown: false }} />
      <Stack.Screen name="agreement" options={{ headerShown: false }} />
      <Stack.Screen name="client/[clientId]" options={{ headerShown: false }} />
      <Stack.Screen name="shift-notes" options={{ headerShown: false }} />
      <Stack.Screen name="pay-details" options={{ headerShown: false }} />
      <Stack.Screen name="payslips" options={{ headerShown: false }} />
      <Stack.Screen name="chat/new" options={{ headerShown: false }} />
      <Stack.Screen name="chat/[conversationId]" options={{ headerShown: false }} />
      <Stack.Screen name="payslip" options={{ headerShown: false }} />
      <Stack.Screen name="send-feedback" options={{ headerShown: false }} />
      {/* iShappsAI's question, full screen (docs/ishapps-ai-design.md). */}
      <Stack.Screen name="question" options={{ headerShown: false, presentation: "fullScreenModal", gestureEnabled: false }} />
    </Stack>
  );
}
