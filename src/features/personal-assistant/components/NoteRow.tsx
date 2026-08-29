/**
 * One remembered fact, correctable in place.
 *
 * Notes are read into the prompt behind every reply the assistant writes, so a
 * fact its extractor misheard keeps being applied to everything. They were
 * append-only until the server started minting ids for them: the only available
 * fix was to add a contradicting note beside the wrong one and hope the model
 * preferred the newer.
 *
 * Editing happens inline rather than in a sheet because the edit is almost
 * always a small correction to text that is already on screen — moving it into
 * a modal would hide the thing being corrected.
 */
import { useState } from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View } from 'react-native';

import type { Note, NotePatch } from '../types';
import { confirmDestructive } from './common';

export default function NoteRow({
  note,
  onSave,
  onDelete,
}: {
  note: Note;
  onSave: (patch: NotePatch) => Promise<unknown>;
  onDelete: () => Promise<unknown>;
}) {
  const [editing, setEditing] = useState(false);
  const [content, setContent] = useState(note.content);
  const [category, setCategory] = useState(note.category ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  /**
   * A note the server has never given an id cannot be addressed by the edit or
   * delete endpoints. In practice `GET /notes` backfills ids on read, so this
   * only covers a note echoed from an older payload — it stays readable, just
   * not editable, which is better than a button that 404s.
   */
  const addressable = !!note.id;

  const startEditing = () => {
    setContent(note.content);
    setCategory(note.category ?? '');
    setError('');
    setEditing(true);
  };

  const save = async () => {
    const trimmed = content.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError('');
    try {
      await onSave({ content: trimmed, category: category.trim() });
      setEditing(false);
    } catch (e: any) {
      setError(e?.message ?? 'Could not save that.');
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    confirmDestructive('Forget this?', `Forget “${note.content}”?`, async () => {
      setBusy(true);
      try {
        await onDelete();
      } catch (e: any) {
        setError(e?.message ?? 'Could not delete that.');
        setBusy(false);
      }
    });

  if (editing) {
    return (
      <View className="mb-2 rounded-xl border border-violet-200 bg-white p-4">
        <TextInput
          className="mb-2 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-800"
          style={{ minHeight: 60, textAlignVertical: 'top' }}
          multiline
          autoFocus
          value={content}
          onChangeText={setContent}
          accessibilityLabel="Note content"
        />
        <TextInput
          className="mb-2 rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm text-gray-800"
          placeholder="Category (optional)"
          placeholderTextColor="#9ca3af"
          value={category}
          onChangeText={setCategory}
          accessibilityLabel="Note category"
        />

        {!!error && <Text className="mb-2 text-sm text-red-700">{error}</Text>}

        <View className="flex-row justify-end gap-2">
          <TouchableOpacity
            onPress={() => setEditing(false)}
            disabled={busy}
            className="rounded-lg px-3 py-2"
            activeOpacity={0.7}
            accessibilityRole="button">
            <Text className="text-sm text-gray-500">Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={save}
            disabled={!content.trim() || busy}
            className={`rounded-lg px-4 py-2 ${
              content.trim() && !busy ? 'bg-violet-600' : 'bg-gray-300'
            }`}
            activeOpacity={0.8}
            accessibilityRole="button">
            {busy ? (
              <ActivityIndicator size="small" color="white" />
            ) : (
              <Text className="text-sm font-semibold text-white">Save</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View className="mb-2 rounded-xl border border-gray-200 bg-white p-4">
      <Text className="text-sm text-gray-800">{note.content}</Text>

      <View className="mt-2 flex-row items-center justify-between">
        <Text className="text-xs text-gray-400">
          {note.updated_at
            ? `Edited ${new Date(note.updated_at).toLocaleDateString()}`
            : note.created_at
              ? new Date(note.created_at).toLocaleDateString()
              : ''}
        </Text>

        {addressable && (
          <View className="flex-row gap-3">
            <TouchableOpacity
              onPress={startEditing}
              disabled={busy}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${note.content}`}>
              <Text className="text-xs font-medium text-violet-600">Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={remove}
              disabled={busy}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`Forget ${note.content}`}>
              <Text className="text-xs font-medium text-red-600">Forget</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {!!error && <Text className="mt-2 text-xs text-red-700">{error}</Text>}
    </View>
  );
}
