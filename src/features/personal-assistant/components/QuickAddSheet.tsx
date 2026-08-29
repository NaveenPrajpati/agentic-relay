/**
 * Adding a task by typing it.
 *
 * Every task used to have to go through the assistant: you described what you
 * wanted, the graph classified the intent, a second model call extracted the
 * fields, and a task came out the other end. That is the right path for "remind
 * me to call the dentist on Friday" and pure overhead for someone who already
 * knows the four fields — two model calls, a second or two of latency, and a
 * real chance of the extractor mishearing a title you had already typed
 * correctly.
 *
 * `POST /tasks` takes the model out of the loop entirely. The form is the same
 * shape as the task detail screen on purpose, so the fields are in the places
 * you already learned them.
 */
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { priorities } from '../store';
import type { Priority, Recurrence, TaskCreateInput } from '../types';
import { formatDue } from './common';
import DueDatePicker from './DueDatePicker';

const RECURRENCES: { key: Recurrence | 'none'; label: string }[] = [
  { key: 'none', label: 'Never' },
  { key: 'daily', label: 'Daily' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'monthly', label: 'Monthly' },
];

export default function QuickAddSheet({
  visible,
  onClose,
  onCreate,
}: {
  visible: boolean;
  onClose: () => void;
  /** Resolves once the task exists; rejects with a message to show in place. */
  onCreate: (input: TaskCreateInput) => Promise<unknown>;
}) {
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [dueAt, setDueAt] = useState<string | undefined>();
  const [recurrence, setRecurrence] = useState<Recurrence | 'none'>('none');
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const reset = () => {
    setTitle('');
    setDetails('');
    setPriority('medium');
    setDueAt(undefined);
    setRecurrence('none');
    setShowPicker(false);
    setError('');
  };

  const close = () => {
    reset();
    onClose();
  };

  const submit = async () => {
    const trimmed = title.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    setError('');
    try {
      await onCreate({
        title: trimmed,
        ...(details.trim() ? { details: details.trim() } : {}),
        priority,
        ...(dueAt ? { due_at: dueAt } : {}),
        ...(recurrence !== 'none' ? { recurrence } : {}),
      });
      close();
    } catch (e: any) {
      // Kept open with the fields intact — a failed save must not cost the user
      // what they typed.
      setError(e?.message ?? 'Could not add that task.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={close}
      accessibilityViewIsModal>
      <View className="flex-1 justify-end bg-black/40">
        {/* Tapping the dimmed area closes, which is the gesture people expect
            from a sheet. It is above the sheet in source order so the sheet's
            own taps are not swallowed by it. */}
        <TouchableOpacity
          className="flex-1"
          activeOpacity={1}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />

        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View className="max-h-[85%] rounded-t-3xl bg-white px-5 pt-4 pb-8">
            <View className="mb-4 flex-row items-center justify-between">
              <TouchableOpacity onPress={close} accessibilityRole="button">
                <Text className="text-sm text-gray-500">Cancel</Text>
              </TouchableOpacity>
              <Text className="text-base font-semibold text-gray-900">New task</Text>
              <TouchableOpacity
                onPress={submit}
                disabled={!title.trim() || saving}
                accessibilityRole="button">
                {saving ? (
                  <ActivityIndicator size="small" />
                ) : (
                  <Text
                    className={`text-sm font-semibold ${
                      title.trim() ? 'text-violet-600' : 'text-gray-300'
                    }`}>
                    Add
                  </Text>
                )}
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              <TextInput
                className="mb-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-base text-gray-900"
                placeholder="What needs doing?"
                placeholderTextColor="#9ca3af"
                value={title}
                onChangeText={setTitle}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={submit}
                accessibilityLabel="Task title"
              />

              <TextInput
                className="mb-4 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-800"
                style={{ minHeight: 64, textAlignVertical: 'top' }}
                placeholder="Details (optional)"
                placeholderTextColor="#9ca3af"
                multiline
                value={details}
                onChangeText={setDetails}
                accessibilityLabel="Task details"
              />

              <Text className="mb-1.5 text-xs font-semibold text-gray-500">Priority</Text>
              <View className="mb-4 flex-row gap-2">
                {priorities.map((p) => (
                  <TouchableOpacity
                    key={p}
                    onPress={() => setPriority(p)}
                    className={`rounded-full border px-3 py-1.5 ${
                      priority === p ? 'border-violet-300 bg-violet-50' : 'border-gray-200 bg-white'
                    }`}
                    activeOpacity={0.7}
                    accessibilityRole="button">
                    <Text
                      className={`text-xs font-medium capitalize ${
                        priority === p ? 'text-violet-700' : 'text-gray-500'
                      }`}>
                      {p}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View className="mb-1.5 flex-row items-center justify-between">
                <Text className="text-xs font-semibold text-gray-500">Due date</Text>
                <TouchableOpacity
                  onPress={() => setShowPicker((v) => !v)}
                  accessibilityRole="button">
                  <Text className="text-xs font-medium text-violet-600">
                    {showPicker ? 'Done' : dueAt ? 'Change' : 'Set a date'}
                  </Text>
                </TouchableOpacity>
              </View>

              {showPicker ? (
                <View className="mb-4">
                  <DueDatePicker
                    value={dueAt}
                    onChange={(iso) => {
                      setDueAt(iso);
                      setShowPicker(false);
                    }}
                    onClear={() => {
                      setDueAt(undefined);
                      setShowPicker(false);
                    }}
                  />
                </View>
              ) : (
                <Text className="mb-4 text-sm text-gray-800">
                  {dueAt ? formatDue(dueAt) : 'No due date'}
                </Text>
              )}

              <Text className="mb-1.5 text-xs font-semibold text-gray-500">Repeats</Text>
              <View className="mb-2 flex-row flex-wrap gap-2">
                {RECURRENCES.map((r) => (
                  <TouchableOpacity
                    key={r.key}
                    onPress={() => setRecurrence(r.key)}
                    className={`rounded-full border px-3 py-1.5 ${
                      recurrence === r.key
                        ? 'border-blue-300 bg-blue-50'
                        : 'border-gray-200 bg-white'
                    }`}
                    activeOpacity={0.7}
                    accessibilityRole="button">
                    <Text
                      className={`text-xs font-medium ${
                        recurrence === r.key ? 'text-blue-700' : 'text-gray-500'
                      }`}>
                      {r.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {!!error && (
                <View className="mt-2 rounded-lg border border-red-200 bg-red-50 p-3">
                  <Text className="text-sm text-red-700">{error}</Text>
                </View>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
