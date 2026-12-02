import React, { useRef, useState } from 'react';
import {
  Upload,
  FileText,
  Image as ImageIcon,
  ExternalLink,
  Video,
  Trash2,
  Plus,
  CloudCheck,
} from 'lucide-react';
import {
  resolveMediaDisplayUrl,
  isMediaDriveSynced,
  openMediaInNewTab,
} from '../../utils/mediaUrl';

interface FileUploadFieldProps {
  label: string;
  value?: string;
  onChange?: (newValue: string) => void;
  multiple?: boolean;
  values?: string[];
  onChangeMultiple?: (newValues: string[]) => void;
  placeholder?: string;
  helperText?: string;
  allowVideo?: boolean;
  required?: boolean;
  errorText?: string | null;
}

const VIDEO_EXT_REGEX = /\.(mp4|webm|ogg|mov|m4v|3gp)(\?|$)/i;
const MAX_VIDEO_SIZE_BYTES = 35 * 1024 * 1024;
const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024;

export const FileUploadField: React.FC<FileUploadFieldProps> = ({
  label,
  value = '',
  onChange,
  multiple = false,
  values = [],
  onChangeMultiple,
  placeholder,
  helperText,
  allowVideo = false,
  required = false,
  errorText = null,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [urlDraft, setUrlDraft] = useState('');

  const mediaList = multiple
    ? values.filter((v) => typeof v === 'string' && v.trim() !== '')
    : value
    ? [value]
    : [];

  const resolvedPlaceholder =
    placeholder ??
    (allowVideo
      ? 'Atau tempel URL foto/video/dokumen (https://...)'
      : 'Atau tempel URL foto/dokumen (https://...)');

  const resolvedHelperText =
    helperText ??
    (allowVideo
      ? 'Format JPG, PNG, Video (MP4, WebM, MOV maks. 35 MB), atau PDF. Tersinkron otomatis ke Google Drive.'
      : 'Format JPG, PNG, atau PDF. File otomatis dikompresi & tersinkron ke Google Drive.');

  const isVideoFile = (file: File): boolean =>
    file.type.startsWith('video/') || VIDEO_EXT_REGEX.test(file.name);

  const readBlobAsDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (ev) => resolve(String(ev.target?.result || ''));
      reader.onerror = () => reject(new Error('Gagal membaca data file.'));
      reader.readAsDataURL(blob);
    });

  const uploadBlobToServerAndDrive = async (
    blobOrFile: Blob | File,
    fileName: string,
    mimeType: string
  ): Promise<string> => {
    const response = await fetch('/api/media/upload', {
      method: 'POST',
      headers: {
        'Content-Type': mimeType || 'application/octet-stream',
        'X-File-Name': encodeURIComponent(fileName),
      },
      body: blobOrFile,
    });
    const payload = await response.json().catch(() => ({}));
    if (response.ok && payload?.ok && typeof payload?.url === 'string') {
      return payload.url;
    }
    throw new Error(payload?.message || `Gagal mengunggah file (HTTP ${response.status}).`);
  };

  const uploadVideoFile = async (file: File): Promise<string> => {
    if (file.size > MAX_VIDEO_SIZE_BYTES) {
      throw new Error(`Ukuran video "${file.name}" maksimal 35 MB.`);
    }

    try {
      return await uploadBlobToServerAndDrive(
        file,
        file.name,
        file.type || 'video/mp4'
      );
    } catch (uploadErr) {
      if (file.size <= 2 * 1024 * 1024) {
        return readBlobAsDataUrl(file);
      }
      throw uploadErr instanceof Error
        ? uploadErr
        : new Error('Gagal mengunggah file video ke server.');
    }
  };

  const compressAndUploadImageOrPdf = async (file: File): Promise<string> => {
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      if (file.size > MAX_PDF_SIZE_BYTES) {
        throw new Error(`Ukuran PDF "${file.name}" maksimal 10 MB.`);
      }
      try {
        return await uploadBlobToServerAndDrive(file, file.name, 'application/pdf');
      } catch (err) {
        if (file.size <= 600 * 1024) {
          return readBlobAsDataUrl(file);
        }
        throw err instanceof Error
          ? err
          : new Error(`Gagal mengunggah PDF "${file.name}".`);
      }
    }

    const rawDataUrl = await readBlobAsDataUrl(file);
    const compressedBlob = await new Promise<Blob>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 1280;
        const MAX_HEIGHT = 1280;
        let width = img.width;
        let height = img.height;

        if (width > height && width > MAX_WIDTH) {
          height = Math.round((height * MAX_WIDTH) / width);
          width = MAX_WIDTH;
        } else if (height > MAX_HEIGHT) {
          width = Math.round((width * MAX_HEIGHT) / height);
          height = MAX_HEIGHT;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else resolve(file);
          },
          'image/jpeg',
          0.78
        );
      };
      img.onerror = () => reject(new Error(`Gagal memproses file gambar "${file.name}".`));
      img.src = rawDataUrl;
    });

    const uploadName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    try {
      return await uploadBlobToServerAndDrive(compressedBlob, uploadName, 'image/jpeg');
    } catch {
      // Fallback to compressed base64 data URI only if server upload fails
      if (compressedBlob.size <= 1.2 * 1024 * 1024) {
        return readBlobAsDataUrl(compressedBlob);
      }
      return rawDataUrl;
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (selectedFiles.length === 0) return;
    setErrorMsg(null);
    setIsProcessing(true);

    try {
      if (multiple && onChangeMultiple) {
        const uploadedUrls: string[] = [];
        const errors: string[] = [];

        for (const file of selectedFiles) {
          try {
            if (isVideoFile(file)) {
              if (!allowVideo) {
                throw new Error('Upload video tidak diaktifkan untuk kolom ini.');
              }
              const videoUrl = await uploadVideoFile(file);
              uploadedUrls.push(videoUrl);
            } else {
              const fileUrl = await compressAndUploadImageOrPdf(file);
              uploadedUrls.push(fileUrl);
            }
          } catch (itemErr) {
            errors.push(
              itemErr instanceof Error ? itemErr.message : `Gagal mengunggah ${file.name}.`
            );
          }
        }

        if (uploadedUrls.length > 0) {
          onChangeMultiple([...mediaList, ...uploadedUrls]);
        }
        if (errors.length > 0) {
          setErrorMsg(errors.join(' '));
        }
      } else {
        const file = selectedFiles[0];
        if (isVideoFile(file)) {
          if (!allowVideo) {
            throw new Error('Upload video tidak diaktifkan untuk kolom ini.');
          }
          const videoUrl = await uploadVideoFile(file);
          onChange?.(videoUrl);
        } else {
          const fileUrl = await compressAndUploadImageOrPdf(file);
          onChange?.(fileUrl);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunggah file.');
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddUrlMultiple = () => {
    const trimmed = urlDraft.trim();
    if (!trimmed || !onChangeMultiple) return;
    setErrorMsg(null);
    onChangeMultiple([...mediaList, trimmed]);
    setUrlDraft('');
  };

  const handleRemoveAt = (idx: number) => {
    if (multiple && onChangeMultiple) {
      onChangeMultiple(mediaList.filter((_, i) => i !== idx));
    } else {
      onChange?.('');
    }
  };

  const activeError = errorMsg || errorText;

  return (
    <div className="space-y-2">
      <label className="block text-xs font-bold text-slate-700">
        {label}
        {required && (
          <>
            <span className="text-rose-600 ml-1">*</span>
            <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-black uppercase tracking-wide">
              Wajib
            </span>
          </>
        )}
      </label>

      <div className="flex flex-col sm:flex-row gap-2">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isProcessing}
          className="px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0B2545] border border-blue-200 text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-60"
        >
          <Upload className="w-3.5 h-3.5 text-blue-700" />
          <span>
            {isProcessing
              ? 'Mengunggah & Sinkron Drive...'
              : multiple && mediaList.length > 0
              ? 'Tambah Foto / Video'
              : allowVideo
              ? 'Pilih Foto / Video / File'
              : 'Pilih Foto / File Bukti'}
          </span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          multiple={multiple}
          accept={allowVideo ? 'image/*,video/*,application/pdf' : 'image/*,application/pdf'}
          onChange={handleFileChange}
          className="hidden"
        />

        {multiple ? (
          <div className="flex-1 flex gap-1.5">
            <input
              type="text"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddUrlMultiple();
                }
              }}
              placeholder={resolvedPlaceholder}
              className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
            />
            {urlDraft.trim() && (
              <button
                type="button"
                onClick={handleAddUrlMultiple}
                className="px-3 py-2 rounded-xl bg-[#0B2545] hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <input
              type="text"
              value={value.startsWith('data:') ? '[File Lokal Berhasil Diunggah]' : value}
              onChange={(e) => {
                if (!e.target.value.startsWith('[File Lokal')) {
                  onChange?.(e.target.value);
                }
              }}
              placeholder={resolvedPlaceholder}
              className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
            />

            {value && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 text-xs font-semibold transition-colors cursor-pointer shrink-0"
                title="Ganti File Lampiran"
              >
                Ganti File
              </button>
            )}
          </>
        )}
      </div>

      {activeError && (
        <p className="text-[11px] text-rose-600 font-bold">{activeError}</p>
      )}

      {resolvedHelperText && (
        <p className="text-[10px] text-slate-500">{resolvedHelperText}</p>
      )}

      {mediaList.length > 0 && (
        <div
          className={
            multiple
              ? 'mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5'
              : 'mt-2 space-y-2.5'
          }
        >
          {mediaList.map((itemUrl, idx) => {
            const displayUrl = resolveMediaDisplayUrl(itemUrl);
            const driveSynced = isMediaDriveSynced(itemUrl);
            const isPdf =
              itemUrl.startsWith('data:application/pdf') || /\.pdf(\?|$)/i.test(itemUrl);
            const isVideo =
              itemUrl.startsWith('data:video/') || VIDEO_EXT_REGEX.test(itemUrl);

            return (
              <div
                key={`${idx}-${itemUrl.slice(0, 32)}`}
                className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5"
              >
                {isVideo && (
                  <video
                    src={displayUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full max-h-48 rounded-lg border border-slate-300 bg-black"
                  />
                )}

                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center space-x-2.5 overflow-hidden">
                    {isVideo ? (
                      <div className="w-10 h-10 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                        <Video className="w-5 h-5" />
                      </div>
                    ) : isPdf ? (
                      <div className="w-10 h-10 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                    ) : (
                      <img
                        src={displayUrl}
                        alt={`Preview Bukti ${idx + 1}`}
                        className="w-12 h-12 rounded-lg object-cover border border-slate-300 shrink-0 bg-white"
                      />
                    )}
                    <div className="truncate">
                      <div className="text-xs font-bold text-slate-800 flex items-center space-x-1">
                        {isVideo ? (
                          <Video className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <ImageIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        )}
                        <span className="truncate">
                          {multiple
                            ? `${isVideo ? 'Video' : isPdf ? 'Dokumen' : 'Foto'} #${idx + 1}`
                            : isVideo
                            ? 'Lampiran Video Tersimpan'
                            : 'Lampiran Bukti Tersimpan'}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-500 flex items-center gap-1 truncate mt-0.5">
                        {driveSynced ? (
                          <span className="text-emerald-700 font-semibold inline-flex items-center gap-1">
                            <CloudCheck className="w-3 h-3 shrink-0" />
                            <span>Tersinkron Google Drive</span>
                          </span>
                        ) : itemUrl.startsWith('data:') ? (
                          'Tersimpan di database'
                        ) : (
                          itemUrl
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openMediaInNewTab(itemUrl)}
                      className="text-[11px] font-bold text-sky-600 hover:text-sky-800 flex items-center space-x-1 shrink-0 cursor-pointer"
                    >
                      <span>Buka</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveAt(idx)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Hapus Lampiran"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

