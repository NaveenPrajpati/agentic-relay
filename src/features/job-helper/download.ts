/**
 * Getting a resume out of the app and onto the user's device.
 *
 * Two different problems wearing one label:
 *
 *   ORIGINAL   The file they uploaded. It already lives in storage, and the
 *              server hands back a short-lived *signed* URL for it — no auth
 *              header needed — so the OS can open it directly on any platform.
 *
 *   PDF/DOCX   Rendered on demand from the stored structure. There is no URL to
 *              hand out: the route needs a bearer token, which `Linking.openURL`
 *              cannot attach. On web we fetch the bytes and save them ourselves.
 *              On native that needs a filesystem module this app does not
 *              install (`expo-file-system`), so rather than fail silently we say
 *              so — and the honest answer is that the in-place `edits` are the
 *              better path anyway, since they keep the user's own layout.
 *
 * Every function resolves to `{ ok, message? }` rather than throwing, so callers
 * can surface one toast without a try/catch around every button.
 */
import { Linking, Platform } from 'react-native';
import { downloadResume } from './jobHelperApi';
import type { DownloadFormat, Resume } from './types';

type Result = { ok: boolean; message?: string };

const NATIVE_RENDER_UNSUPPORTED =
  'Generated PDFs and Word files download from the web app. On mobile, open your original or apply the suggested edits in your own document.';

/** Save a blob under `filename` in the browser. No-op off web. */
function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Revoke on the next tick — revoking synchronously can cancel the download
  // in some browsers before it has read the blob.
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/**
 * Open a resume in the requested format.
 *
 * `resume` is passed whole rather than by id because the original's signed URL
 * travels on it, and that URL is what makes the native path possible at all.
 */
export async function openResume(
  resume: Pick<Resume, 'id' | 'file'>,
  fmt: DownloadFormat = 'original'
): Promise<Result> {
  if (fmt === 'original') {
    const url = resume.file?.url;
    if (!url) {
      return {
        ok: false,
        message: 'This resume has no uploaded file — try the PDF or Word version.',
      };
    }
    try {
      await Linking.openURL(url);
      return { ok: true };
    } catch {
      return { ok: false, message: 'Could not open that file. The link may have expired.' };
    }
  }

  if (Platform.OS !== 'web') {
    return { ok: false, message: NATIVE_RENDER_UNSUPPORTED };
  }

  try {
    const { blob, filename } = await downloadResume(resume.id, fmt);
    saveBlob(blob, filename);
    return { ok: true };
  } catch (e: any) {
    return { ok: false, message: e?.message ?? 'Could not prepare that download.' };
  }
}

/** Whether a format is actually offerable here — drives which buttons render. */
export function canDownload(fmt: DownloadFormat, resume?: Pick<Resume, 'file'>): boolean {
  if (fmt === 'original') return !!resume?.file?.url;
  return Platform.OS === 'web';
}
