/**
 * Note rendering shared by the per-topic section and the consolidated view, so
 * a snippet looks like a snippet in both places.
 */
import { useState } from 'react';
import { Linking, Text, TextInput, TouchableOpacity, View } from 'react-native';

import { useColors } from '@/components/ui/theme';
import type { LearningNote, NoteKind } from '../types';

export const NOTE_KINDS: { kind: NoteKind; label: string; icon: string }[] = [
  { kind: 'note', label: 'Note', icon: '📝' },
  { kind: 'snippet', label: 'Code', icon: '⌨️' },
  { kind: 'link', label: 'Link', icon: '🔖' },
  { kind: 'question', label: 'Question', icon: '❓' },
];

const ICONS: Record<NoteKind, string> = Object.fromEntries(
  NOTE_KINDS.map((k) => [k.kind, k.icon])
) as Record<NoteKind, string>;

export function NoteRow({
  note,
  showSource,
  onToggleResolved,
  onDelete,
  onEdit,
}: {
  note: LearningNote;
  /** The consolidated view needs to say which topic a note came from. */
  showSource?: boolean;
  onToggleResolved: (id: string) => void;
  onDelete: (id: string) => void;
  /** Save a change to the note's text (and link). Rejecting keeps the editor
   *  open with what was typed. Without it the row is read-only, as before. */
  onEdit?: (id: string, changes: { body: string; url?: string }) => Promise<void>;
}) {
  const colors = useColors();
  // The draft exists only while editing. Seeded from the note when the editor
  // opens, so a change made elsewhere is what gets edited, not a stale copy.
  const [draft, setDraft] = useState<{ body: string; url: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const startEditing = () => {
    setError('');
    setDraft({ body: note.body, url: note.url ?? '' });
  };

  const save = async () => {
    if (!draft || !onEdit || !draft.body.trim()) return;
    setSaving(true);
    setError('');
    try {
      await onEdit(note._id, {
        body: draft.body,
        ...(note.kind === 'link' ? { url: draft.url } : {}),
      });
      setDraft(null);
    } catch (e: any) {
      setError(e?.message ?? 'Could not save that change.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View
      className={`mb-2 rounded-lg border p-3 ${
        note.resolved ? 'border-line bg-surface-alt' : 'border-line bg-surface'
      }`}>
      <View className="mb-1 flex-row items-center justify-between">
        <Text className="text-ink-faint text-[10px]">
          {ICONS[note.kind]}{' '}
          {showSource && note.topicTitle
            ? `${note.topicTitle} · ${note.roadmapTitle ?? ''}`
            : new Date(note.createdAt).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
              })}
        </Text>
        <View className="flex-row gap-3">
          {note.kind === 'question' && (
            <TouchableOpacity onPress={() => onToggleResolved(note._id)}>
              <Text className="text-primary text-[10px] font-medium">
                {note.resolved ? 'Reopen' : 'Answered'}
              </Text>
            </TouchableOpacity>
          )}
          {!!onEdit && !draft && (
            <TouchableOpacity
              onPress={startEditing}
              accessibilityRole="button"
              accessibilityLabel="Edit note">
              <Text className="text-primary text-[10px] font-medium">Edit</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={() => onDelete(note._id)}>
            <Text className="text-ink-faint text-[10px]">Delete</Text>
          </TouchableOpacity>
        </View>
      </View>

      {draft ? (
        <View>
          <TextInput
            className={`border-line bg-surface text-ink rounded-lg border px-3 py-2 text-xs ${
              note.kind === 'snippet' ? 'font-mono' : ''
            }`}
            style={{ minHeight: note.kind === 'snippet' ? 70 : 44, maxHeight: 200 }}
            multiline
            autoFocus
            value={draft.body}
            onChangeText={(body) => setDraft((d) => (d ? { ...d, body } : d))}
            placeholderTextColor={colors.inkFaint}
            accessibilityLabel="Note text"
          />
          {note.kind === 'link' && (
            <TextInput
              className="border-line bg-surface text-ink mt-1.5 rounded-lg border px-3 py-2 text-xs"
              placeholder="https://…"
              placeholderTextColor={colors.inkFaint}
              autoCapitalize="none"
              keyboardType="url"
              value={draft.url}
              onChangeText={(url) => setDraft((d) => (d ? { ...d, url } : d))}
              accessibilityLabel="Link address"
            />
          )}
          {!!error && <Text className="text-danger mt-1.5 text-[10px]">{error}</Text>}
          <View className="mt-2 flex-row justify-end gap-4">
            <TouchableOpacity onPress={() => setDraft(null)} disabled={saving}>
              <Text className="text-ink-faint text-xs">Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={save} disabled={saving || !draft.body.trim()}>
              <Text
                className={`text-xs font-semibold ${
                  saving || !draft.body.trim() ? 'text-ink-faint' : 'text-primary'
                }`}>
                {saving ? 'Saving…' : 'Save'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : note.kind === 'snippet' ? (
        // A tinted slab rather than an inverted one: `ink` is near-white in the
        // dark direction, which would put a white block inside a dark card. Mono
        // plus one step away from the card is what reads as code.
        <View className="bg-surface-alt rounded p-2.5">
          <Text className="text-ink font-mono text-[13px] leading-relaxed">{note.body}</Text>
        </View>
      ) : note.kind === 'link' ? (
        <TouchableOpacity
          disabled={!note.url}
          onPress={() => note.url && Linking.openURL(note.url).catch(() => {})}>
          <Text className="text-primary text-xs underline" numberOfLines={2}>
            {note.body}
          </Text>
          {!!note.url && (
            <Text className="text-ink-faint text-[10px]" numberOfLines={1}>
              {note.url}
            </Text>
          )}
        </TouchableOpacity>
      ) : (
        <Text
          className={`text-xs leading-relaxed ${
            note.resolved ? 'text-ink-faint line-through' : 'text-ink-soft'
          }`}>
          {note.body}
        </Text>
      )}
    </View>
  );
}

export function NoteComposer({
  onSave,
  saving,
}: {
  onSave: (note: { kind: NoteKind; body: string; url?: string }) => void;
  saving: boolean;
}) {
  const colors = useColors();
  const [kind, setKind] = useState<NoteKind>('note');
  const [body, setBody] = useState('');
  const [url, setUrl] = useState('');

  const canSave = body.trim().length > 0 && !saving;

  const placeholder =
    kind === 'snippet'
      ? 'Paste a snippet…'
      : kind === 'link'
        ? 'What is this link?'
        : kind === 'question'
          ? 'Something you want to come back to…'
          : 'Jot something down…';

  return (
    <View>
      <View className="mb-2 flex-row gap-1.5">
        {NOTE_KINDS.map((k) => (
          <TouchableOpacity
            key={k.kind}
            onPress={() => setKind(k.kind)}
            className={`rounded-lg border px-2.5 py-1 ${
              kind === k.kind ? 'border-primary bg-primary-soft' : 'border-line bg-surface'
            }`}
            activeOpacity={0.7}>
            <Text
              className={`text-[13px] ${
                kind === k.kind ? 'text-primary font-medium' : 'text-ink-faint'
              }`}>
              {k.icon} {k.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <TextInput
        className={`border-line bg-surface text-ink rounded-lg border px-3 py-2 text-xs ${
          kind === 'snippet' ? 'font-mono' : ''
        }`}
        style={{ minHeight: kind === 'snippet' ? 70 : 44, maxHeight: 160 }}
        placeholder={placeholder}
        placeholderTextColor={colors.inkFaint}
        multiline
        value={body}
        onChangeText={setBody}
      />
      {kind === 'link' && (
        <TextInput
          className="border-line bg-surface text-ink mt-1.5 rounded-lg border px-3 py-2 text-xs"
          placeholder="https://…"
          placeholderTextColor={colors.inkFaint}
          autoCapitalize="none"
          keyboardType="url"
          value={url}
          onChangeText={setUrl}
        />
      )}

      <TouchableOpacity
        onPress={() => {
          onSave({ kind, body: body.trim(), url: url.trim() || undefined });
          setBody('');
          setUrl('');
        }}
        disabled={!canSave}
        className={`mt-2 items-center rounded-lg py-2 ${canSave ? 'bg-primary' : 'bg-surface-alt'}`}
        activeOpacity={0.8}>
        <Text className={`text-xs font-semibold ${canSave ? 'text-on-primary' : 'text-ink-faint'}`}>
          Save
        </Text>
      </TouchableOpacity>
    </View>
  );
}
