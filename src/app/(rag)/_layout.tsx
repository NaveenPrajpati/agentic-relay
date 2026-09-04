import { Stack } from 'expo-router';

export default function RagLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: '#f9fafb' },
      }}>
      <Stack.Screen name="rag-chatbot" />
    </Stack>
  );
}
