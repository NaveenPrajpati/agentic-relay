import { relativeDate } from '@/features/job-helper/components/common';
import { canDownload, openResume } from '@/features/job-helper/download';
import { useJobHelperStore } from '@/features/job-helper/store';
import type { Resume, ResumeContent } from '@/features/job-helper/types';
import { emptyResumeContent } from '@/features/job-helper/types';
import * as DocumentPicker from 'expo-document-picker';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Toast from 'react-native-toast-message';

/**
 * The resume screen.
 *
 * Its whole shape follows one rule from the backend: the file the user uploaded
 * is theirs and is never modified. So this screen offers to *keep* a file, not
 * to replace one — and the structured details sitting beside it are a second,
 * equal way in for anyone who has no file yet.
 */

const ACCEPTED = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
];

/** A comma-separated field bound to a string[] — skills, links, certifications. */
function ListField({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  value: string[];
  placeholder: string;
  onChange: (next: string[]) => void;
}) {
  // Held as raw text while editing so a trailing comma doesn't vanish mid-type.
  const [text, setText] = useState(value.join(', '));
  return (
    <View className="mb-3">
      <Text className="mb-1 text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
        {label}
      </Text>
      <TextInput
        className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-800"
        placeholder={placeholder}
        placeholderTextColor="#9ca3af"
        value={text}
        onChangeText={(t) => {
          setText(t);
          onChange(
            t
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          );
        }}
        accessibilityLabel={label}
      />
    </View>
  );
}

function Field({
  label,
  value,
  placeholder,
  multiline,
  onChange,
}: {
  label: string;
  value: string;
  placeholder: string;
  multiline?: boolean;
  onChange: (next: string) => void;
}) {
  return (
    <View className="mb-3">
      <Text className="mb-1 text-[11px] font-semibold tracking-wide text-gray-500 uppercase">
        {label}
      </Text>
      <TextInput
        className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-800"
        style={multiline ? { minHeight: 90, textAlignVertical: 'top' } : undefined}
        placeholder={placeholder}
        placeholderTextColor="#9ca3af"
        multiline={multiline}
        value={value}
        onChangeText={onChange}
        accessibilityLabel={label}
      />
    </View>
  );
}

function ResumeRow({ resume, onDownload }: { resume: Resume; onDownload: (fmt: any) => void }) {
  const isBase = resume.kind === 'base';
  return (
    <View className="mb-2 rounded-xl border border-gray-200 bg-white p-4">
      <View className="mb-1 flex-row items-start gap-2">
        <Text className="flex-1 text-sm font-semibold text-gray-900">{resume.label}</Text>
        <View className={`rounded-md px-2 py-0.5 ${isBase ? 'bg-gray-100' : 'bg-indigo-50'}`}>
          <Text
            className={`text-[10px] font-semibold ${isBase ? 'text-gray-600' : 'text-indigo-700'}`}>
            {isBase ? (resume.source === 'manual' ? 'Typed in' : 'Yours') : 'Tailored'}
          </Text>
        </View>
      </View>

      <Text className="mb-2.5 text-xs text-gray-500">
        {[resume.file?.filename, relativeDate(resume.created_at)].filter(Boolean).join(' · ')}
      </Text>

      {/* What actually changed, for a tailored version — the thing worth reading
          before deciding whether to use it. */}
      {!!resume.changes?.length && (
        <View className="mb-2.5 gap-1">
          {resume.changes.slice(0, 4).map((change, i) => (
            <View key={i} className="flex-row gap-2">
              <Text className="text-[11px] text-gray-400">•</Text>
              <Text className="flex-1 text-[11px] leading-relaxed text-gray-600">{change}</Text>
            </View>
          ))}
        </View>
      )}

      <View className="flex-row flex-wrap gap-2">
        {canDownload('original', resume) && (
          <TouchableOpacity
            onPress={() => onDownload('original')}
            className="rounded-lg bg-gray-900 px-3 py-2"
            activeOpacity={0.8}
            accessibilityRole="button">
            <Text className="text-xs font-semibold text-white">Open original</Text>
          </TouchableOpacity>
        )}
        {(['pdf', 'docx'] as const).map((fmt) =>
          canDownload(fmt, resume) ? (
            <TouchableOpacity
              key={fmt}
              onPress={() => onDownload(fmt)}
              className="rounded-lg bg-gray-100 px-3 py-2"
              activeOpacity={0.7}
              accessibilityRole="button">
              <Text className="text-xs font-medium text-gray-700">.{fmt}</Text>
            </TouchableOpacity>
          ) : null
        )}
      </View>
    </View>
  );
}

export default function ResumeScreen() {
  const [mode, setMode] = useState<'none' | 'typing'>('none');
  const [draft, setDraft] = useState<ResumeContent>(emptyResumeContent());
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const {
    resumes,
    resumesLoading,
    resumesError,
    uploadWarning,
    loadResumes,
    uploadResume,
    createResume,
  } = useJobHelperStore();

  useEffect(() => {
    loadResumes();
  }, [loadResumes]);

  const base = resumes.filter((r) => r.kind === 'base');
  const tailored = resumes.filter((r) => r.kind === 'tailored');

  const pickAndUpload = async () => {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ACCEPTED,
      copyToCacheDirectory: true,
    });
    if (picked.canceled || !picked.assets?.length) return;
    const asset = picked.assets[0];

    setUploading(true);
    try {
      await uploadResume({ uri: asset.uri, name: asset.name, mimeType: asset.mimeType });
      Toast.show({ type: 'success', text1: 'Resume saved', text2: asset.name });
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Could not read that file', text2: e?.message });
    } finally {
      setUploading(false);
    }
  };

  const saveTyped = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await createResume(draft, draft.headline || undefined);
      setDraft(emptyResumeContent());
      setMode('none');
      Toast.show({ type: 'success', text1: 'Resume saved' });
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Could not save', text2: e?.message });
    } finally {
      setSaving(false);
    }
  };

  const download = async (resume: Resume, fmt: any) => {
    const result = await openResume(resume, fmt);
    if (!result.ok && result.message) {
      Toast.show({ type: 'info', text1: 'Download', text2: result.message });
    }
  };

  return (
    <ScrollView
      className="bg-bg flex-1"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 16, maxWidth: 768, width: '100%', alignSelf: 'center' }}>
      {/* The promise, stated once and up front — it is the reason the rest of
          this screen is shaped the way it is. */}
      <View className="mb-4 rounded-xl bg-gray-100 px-4 py-3">
        <Text className="text-xs leading-relaxed text-gray-600">
          Your uploaded file is kept exactly as it is and never edited. Tailoring suggests changes
          you apply in your own document, so your layout stays yours.
        </Text>
      </View>

      {!!uploadWarning && (
        <View className="mb-3 rounded-xl bg-amber-50 px-4 py-3">
          <Text className="text-xs leading-relaxed text-amber-800">{uploadWarning}</Text>
        </View>
      )}
      {!!resumesError && (
        <View className="mb-3 rounded-xl bg-red-50 px-4 py-3">
          <Text className="text-sm text-red-700">{resumesError}</Text>
        </View>
      )}

      {/* Two equal ways in. */}
      {mode === 'none' && (
        <View className="mb-5 flex-row gap-2">
          <TouchableOpacity
            onPress={pickAndUpload}
            disabled={uploading}
            className={`flex-1 items-center rounded-xl py-3 ${
              uploading ? 'bg-indigo-300' : 'bg-indigo-600'
            }`}
            activeOpacity={0.8}
            accessibilityRole="button">
            {uploading ? (
              <ActivityIndicator size="small" color="white" />
            ) : (
              <Text className="text-sm font-semibold text-white">Upload a file</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setMode('typing')}
            className="flex-1 items-center rounded-xl border border-gray-300 bg-white py-3"
            activeOpacity={0.7}
            accessibilityRole="button">
            <Text className="text-sm font-medium text-gray-700">Type it in</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Manual entry — the path for someone with no resume file yet. */}
      {mode === 'typing' && (
        <View className="mb-5 rounded-xl border border-gray-200 bg-white p-4">
          <Text className="mb-3 text-sm font-semibold text-gray-900">Your details</Text>
          <Text className="mb-3 text-[11px] leading-relaxed text-gray-500">
            Enough to score you against a posting. You can add the rest later, and the agent can
            fill things in as you chat.
          </Text>

          <Field
            label="Name"
            value={draft.contact.name ?? ''}
            placeholder="Ada Lovelace"
            onChange={(name) => setDraft((d) => ({ ...d, contact: { ...d.contact, name } }))}
          />
          <Field
            label="Email"
            value={draft.contact.email ?? ''}
            placeholder="you@example.com"
            onChange={(email) => setDraft((d) => ({ ...d, contact: { ...d.contact, email } }))}
          />
          <Field
            label="Headline"
            value={draft.headline ?? ''}
            placeholder="Backend Engineer"
            onChange={(headline) => setDraft((d) => ({ ...d, headline }))}
          />
          <Field
            label="Summary"
            value={draft.summary ?? ''}
            placeholder="Two lines on what you do and what you have shipped."
            multiline
            onChange={(summary) => setDraft((d) => ({ ...d, summary }))}
          />
          <ListField
            label="Skills"
            value={draft.skills}
            placeholder="Python, FastAPI, PostgreSQL"
            onChange={(skills) => setDraft((d) => ({ ...d, skills }))}
          />
          <ListField
            label="Links"
            value={draft.contact.links}
            placeholder="github.com/you, linkedin.com/in/you"
            onChange={(links) => setDraft((d) => ({ ...d, contact: { ...d.contact, links } }))}
          />

          <View className="mt-1 flex-row gap-2">
            <TouchableOpacity
              onPress={() => {
                setMode('none');
                setDraft(emptyResumeContent());
              }}
              className="flex-1 items-center rounded-lg border border-gray-300 py-2.5"
              activeOpacity={0.7}
              accessibilityRole="button">
              <Text className="text-xs font-semibold text-gray-700">Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={saveTyped}
              disabled={saving || !draft.contact.name?.trim()}
              className={`flex-1 items-center rounded-lg py-2.5 ${
                saving || !draft.contact.name?.trim() ? 'bg-gray-200' : 'bg-indigo-600'
              }`}
              activeOpacity={0.8}
              accessibilityRole="button">
              {saving ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <Text className="text-xs font-semibold text-white">Save</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}

      {resumesLoading && resumes.length === 0 && (
        <View className="items-center py-8">
          <ActivityIndicator />
        </View>
      )}

      {base.length > 0 && (
        <View className="mb-5">
          <Text className="mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase">
            Your resume
          </Text>
          {base.map((r) => (
            <ResumeRow key={r.id} resume={r} onDownload={(fmt) => download(r, fmt)} />
          ))}
        </View>
      )}

      {tailored.length > 0 && (
        <View className="mb-5">
          <Text className="mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase">
            Tailored versions · {tailored.length}
          </Text>
          {tailored.map((r) => (
            <ResumeRow key={r.id} resume={r} onDownload={(fmt) => download(r, fmt)} />
          ))}
        </View>
      )}

      {!resumesLoading && resumes.length === 0 && mode === 'none' && (
        <View className="items-center py-10">
          <Text className="mb-2 text-4xl">📄</Text>
          <Text className="text-center text-sm leading-relaxed text-gray-400">
            No resume yet. Upload one, or type in{'\n'}your details to get started.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}
