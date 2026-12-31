import React, { useEffect, useState } from 'react';
import { Camera, Image as ImageIcon, Link2, Trash2, Upload, X } from 'lucide-react';
import type { GoalMoment, VisionItem } from '../types';
import { uid } from '../utils/date';

interface MomentPinModalProps {
  open: boolean;
  goalTitle: string;
  defaultMonth: number;
  activeYear: number;
  visionItems: VisionItem[];
  moments: GoalMoment[];
  onAddMoment: (moment: GoalMoment) => void;
  onDeleteMoment: (momentId: string) => void;
  onClose: () => void;
}

const MAX_NOTE_LEN = 140;

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Ảnh không hợp lệ'));
      img.onload = () => {
        const maxSide = 520;
        const scale =
          img.width > maxSide || img.height > maxSide
            ? maxSide / Math.max(img.width, img.height)
            : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Không thể nén ảnh'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let compressed = '';
        try {
          compressed = canvas.toDataURL('image/webp', 0.65);
        } catch {
          compressed = '';
        }
        if (!compressed || !compressed.startsWith('data:image/webp')) {
          compressed = canvas.toDataURL('image/jpeg', 0.65);
        }
        resolve(compressed);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const MomentPinModal: React.FC<MomentPinModalProps> = ({
  open,
  goalTitle,
  defaultMonth,
  activeYear,
  visionItems,
  moments,
  onAddMoment,
  onDeleteMoment,
  onClose,
}) => {
  const [month, setMonth] = useState<number>(Math.max(1, Math.min(12, defaultMonth || 1)));
  const [imageUrl, setImageUrl] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [compressing, setCompressing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    setMonth(Math.max(1, Math.min(12, defaultMonth || 1)));
    setImageUrl('');
    setNote('');
    setErrorMsg('');
  }, [open, defaultMonth, goalTitle]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const visionChoices = visionItems.filter((v) => Boolean(v.img && v.img.trim()));

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    setErrorMsg('');
    setCompressing(true);
    try {
      const dataUrl = await compressImageFile(file);
      setImageUrl(dataUrl);
    } catch {
      setErrorMsg('Không thể tải hoặc nén ảnh này. Thử ảnh khác hoặc dán URL.');
    } finally {
      setCompressing(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanImg = imageUrl.trim();
    const cleanNote = note.trim().slice(0, MAX_NOTE_LEN);
    if (!cleanImg && !cleanNote) {
      setErrorMsg('Hãy chọn/dán ảnh hoặc nhập 1 dòng ghi chú khoảnh khắc.');
      return;
    }
    onAddMoment({
      id: uid(),
      month: Math.max(1, Math.min(12, month)),
      imageUrl: cleanImg,
      note: cleanNote,
      createdAt: new Date().toISOString(),
    });
    setImageUrl('');
    setNote('');
    setErrorMsg('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-start justify-center p-4 pt-10 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-[16px] border border-[#E2E5EA] dark:border-[#333B47] bg-[#FFFFFF] dark:bg-[#21262E] shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-4 bg-[#F7F5F0] dark:bg-[#181C22] border-b border-[#E2E5EA] dark:border-[#333B47]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[#6488B4] dark:text-[#7CA0CC] text-[12px] font-medium">
              <Camera className="w-4 h-4 shrink-0" />
              <span>Ghim khoảnh khắc hoàn thành</span>
            </div>
            <h3
              className="text-xl font-semibold italic text-[#1F2937] dark:text-[#F3F4F6] mt-0.5 truncate"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              title={goalTitle}
            >
              {goalTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#526071] hover:text-[#1F2937] dark:text-[#A0AEC0] dark:hover:text-[#F3F4F6] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-[136px_minmax(0,1fr)] gap-3 items-start">
            <div>
              <label className="block text-[11.5px] font-medium text-[#526071] dark:text-[#A0AEC0] mb-1">
                Tháng ({activeYear})
              </label>
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="inp w-full !text-[12px] tabular-nums"
              >
                {Array.from({ length: 12 }, (_, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    Tháng {idx + 1}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11.5px] font-medium text-[#526071] dark:text-[#A0AEC0] mb-1">
                Dán URL ảnh hoặc tải ảnh từ máy
              </label>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <Link2 className="w-4 h-4 text-[#526071] dark:text-[#A0AEC0] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={imageUrl.startsWith('data:') ? '' : imageUrl}
                    onChange={(e) => {
                      setErrorMsg('');
                      setImageUrl(e.target.value);
                    }}
                    placeholder={
                      imageUrl.startsWith('data:')
                        ? 'Đã nén ảnh tải từ máy'
                        : 'https://…'
                    }
                    className="inp w-full !pl-9 !text-[12px]"
                  />
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E2E5EA] dark:border-[#333B47] bg-[#EEF2F6] dark:bg-[#2A323D] hover:border-[#6488B4] text-[12px] font-medium text-[#1F2937] dark:text-[#E5E7EB] cursor-pointer whitespace-nowrap shrink-0 transition">
                  <Upload className="w-4 h-4 text-[#6488B4]" />
                  <span>{compressing ? 'Đang nén…' : 'Tải ảnh'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={compressing}
                    onChange={handleFileUpload}
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Preview */}
          {imageUrl && (
            <div className="relative rounded-[12px] overflow-hidden border border-[#E2E5EA] dark:border-[#333B47] bg-[#EEF2F6] dark:bg-[#2A323D] h-36">
              <img
                src={imageUrl}
                alt="Xem trước khoảnh khắc"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setImageUrl('')}
                className="absolute top-2 right-2 px-2.5 py-1 rounded-md bg-black/60 hover:bg-black/80 text-white text-[11.5px] cursor-pointer"
              >
                Bỏ ảnh
              </button>
            </div>
          )}

          {/* Vision Board Quick Pick */}
          <div>
            <div className="flex items-center justify-between text-[11.5px] text-[#526071] dark:text-[#A0AEC0] mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <ImageIcon className="w-3.5 h-3.5 text-[#6488B4]" />
                Chọn nhanh từ Vision Board {activeYear}
              </span>
              <span className="tabular-nums">{visionChoices.length}/12 ảnh</span>
            </div>
            {visionChoices.length > 0 ? (
              <div className="grid grid-cols-6 gap-1.5">
                {visionItems.map((v, idx) => {
                  if (!v.img || !v.img.trim()) return null;
                  const active = imageUrl === v.img;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setErrorMsg('');
                        setImageUrl(v.img);
                      }}
                      title={v.cap || v.manifest || `Ảnh Vision #${idx + 1}`}
                      className={`aspect-[4/3] rounded-[8px] overflow-hidden border cursor-pointer transition ${
                        active
                          ? 'border-[#6488B4] ring-2 ring-[#6488B4]/45'
                          : 'border-[#E2E5EA] dark:border-[#333B47] hover:border-[#6488B4]'
                      }`}
                    >
                      <img
                        src={v.img}
                        alt={v.cap || `Vision ${idx + 1}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11.5px] text-[#526071] dark:text-[#A0AEC0] italic">
                Chưa có ảnh nào trong Vision Board {activeYear}.
              </p>
            )}
          </div>

          {/* 1-line Short Note (max 140 chars) */}
          <div>
            <div className="flex items-center justify-between text-[11.5px] text-[#526071] dark:text-[#A0AEC0] mb-1">
              <label className="font-medium">Ghi chú ngắn (tối đa 140 ký tự)</label>
              <span className="tabular-nums">
                {note.length}/{MAX_NOTE_LEN}
              </span>
            </div>
            <input
              type="text"
              maxLength={MAX_NOTE_LEN}
              value={note}
              onChange={(e) => {
                setErrorMsg('');
                setNote(e.target.value.slice(0, MAX_NOTE_LEN));
              }}
              placeholder="Cảm xúc hoặc dấu mốc bạn muốn nhớ lại cuối năm…"
              className="inp w-full !text-[12.5px]"
            />
          </div>

          {errorMsg && (
            <p className="text-[12px] text-rose-600 dark:text-rose-400">{errorMsg}</p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11.5px] text-[#526071] dark:text-[#A0AEC0]">
              Ảnh tải lên được nén ≤520px để giữ nhẹ localStorage.
            </span>
            <div className="flex items-center gap-2 shrink-0 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded-lg border border-[#E2E5EA] dark:border-[#333B47] text-[12px] text-[#526071] dark:text-[#A0AEC0] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={compressing}
                className="px-4 py-1.5 rounded-lg bg-[#6488B4] hover:bg-[#5375A0] text-white text-[12px] font-medium cursor-pointer transition disabled:opacity-60"
              >
                Lưu khoảnh khắc
              </button>
            </div>
          </div>
        </form>

        {/* Saved moments list on this goal */}
        {moments.length > 0 && (
          <div className="px-5 py-3.5 bg-[#F7F5F0]/70 dark:bg-[#181C22]/70 border-t border-[#E2E5EA] dark:border-[#333B47] space-y-2 max-h-52 overflow-y-auto">
            <div className="text-[12px] font-semibold text-[#526071] dark:text-[#A0AEC0] tabular-nums">
              Khoảnh khắc đã ghim ({moments.length})
            </div>
            <div className="space-y-1.5">
              {moments.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center gap-2.5 p-2 rounded-[10px] border border-[#E2E5EA] dark:border-[#333B47] bg-[#FFFFFF] dark:bg-[#21262E]"
                >
                  {m.imageUrl ? (
                    <img
                      src={m.imageUrl}
                      alt={m.note || `Tháng ${m.month}`}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-[8px] object-cover shrink-0 border border-[#E2E5EA] dark:border-[#333B47]"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-[8px] bg-[#EEF2F6] dark:bg-[#2A323D] flex items-center justify-center text-[11.5px] font-semibold text-[#6488B4] shrink-0 tabular-nums">
                      T{m.month}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[11.5px] text-[#6488B4] dark:text-[#7CA0CC] font-semibold tabular-nums">
                      <span>Tháng {m.month}</span>
                    </div>
                    <p className="text-[12.5px] text-[#1F2937] dark:text-[#E5E7EB] whitespace-normal break-words">
                      {m.note || 'Khoảnh khắc không có ghi chú'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteMoment(m.id)}
                    title="Xóa khoảnh khắc này"
                    aria-label="Xóa khoảnh khắc này"
                    className="p-1.5 rounded-md text-[#526071] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
