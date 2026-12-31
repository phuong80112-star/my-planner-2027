import React, { useState } from 'react';
import type { MonthGoal, StoreState, VisionItem } from '../types';
import { AREA_COLOR_SPECS, COL, getArea, getAreaColorSpec, getItemYear, getVisionForYear } from '../utils/storage';
import { gCid, gState } from '../utils/googleCalendar';

export type ActiveModal =
  | { type: 'vision'; index: number }
  | { type: 'goal'; id: string }
  | { type: 'areas' }
  | { type: 'settings' }
  | null;

interface ModalsProps {
  modal: ActiveModal;
  store: StoreState;
  activeYear: number;
  gStatusTick: number;
  onClose: () => void;
  onOpenAreas: () => void;
  onSaveVision: (index: number, item: VisionItem) => void;
  onDeleteVision: (index: number) => void;
  onSaveMonthGoal: (id: string, patch: Partial<MonthGoal>) => void;
  onAddArea: (ic: string, n: string, c: string) => void;
  onUpdateArea: (id: string, key: 'ic' | 'n' | 'c', val: string) => void;
  onDeleteArea: (id: string) => void;
  onExportJson: () => void;
  onMergeImportJson: (file: File) => void;
  onImportJson: (file: File) => void;
  onResetAll: () => void;
  onSaveGoogleCid: (cid: string) => void;
  onConnectGoogle: (cid: string) => void;
  onDisconnectGoogle: () => void;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
}

export const Modals: React.FC<ModalsProps> = ({
  modal,
  store,
  activeYear,
  onClose,
  onOpenAreas,
  onSaveVision,
  onDeleteVision,
  onSaveMonthGoal,
  onAddArea,
  onUpdateArea,
  onDeleteArea,
  onExportJson,
  onMergeImportJson,
  onImportJson,
  onResetAll,
  onSaveGoogleCid,
  onConnectGoogle,
  onDisconnectGoogle,
  soundEnabled = true,
  onToggleSound,
}) => {
  if (!modal) return null;

  return (
    <div
      className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm flex items-start justify-center p-4 pt-16"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="card w-full max-w-md max-h-[80vh] overflow-auto">
        {modal.type === 'vision' && (
          <VisionModalBody
            index={modal.index}
            store={store}
            activeYear={activeYear}
            initialItem={getVisionForYear(store, activeYear)[modal.index] || { img: '', cap: '' }}
            onSave={(item) => onSaveVision(modal.index, item)}
            onDelete={() => onDeleteVision(modal.index)}
          />
        )}

        {modal.type === 'goal' && (
          <GoalModalBody
            goal={store.months.find((m) => m.id === modal.id)}
            store={store}
            onSave={onSaveMonthGoal}
            onClose={onClose}
          />
        )}

        {modal.type === 'areas' && (
          <AreaMgrBody
            store={store}
            onAdd={onAddArea}
            onUpdate={onUpdateArea}
            onDelete={onDeleteArea}
          />
        )}

        {modal.type === 'settings' && (
          <SettingsModalBody
            store={store}
            onOpenAreas={onOpenAreas}
            onExportJson={onExportJson}
            onMergeImportJson={onMergeImportJson}
            onImportJson={onImportJson}
            onResetAll={onResetAll}
            onSaveGoogleCid={onSaveGoogleCid}
            onConnectGoogle={onConnectGoogle}
            onDisconnectGoogle={onDisconnectGoogle}
            soundEnabled={soundEnabled}
            onToggleSound={onToggleSound}
          />
        )}
      </div>
    </div>
  );
};

const VisionModalBody: React.FC<{
  index: number;
  store: StoreState;
  activeYear: number;
  initialItem: VisionItem;
  onSave: (item: VisionItem) => void;
  onDelete: () => void;
}> = ({ index, store, activeYear, initialItem, onSave, onDelete }) => {
  const [img, setImg] = useState(initialItem.img || '');
  const [cap, setCap] = useState(initialItem.cap || '');
  const [area, setArea] = useState(initialItem.area || '');
  const [manifest, setManifest] = useState(initialItem.manifest || '');
  const [linkedGoalId, setLinkedGoalId] = useState(initialItem.linkedGoalId || '');

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      const im = new Image();
      im.onload = () => {
        const k = im.width > 600 ? 600 / im.width : 1;
        const c = document.createElement('canvas');
        c.width = Math.round(im.width * k);
        c.height = Math.round(im.height * k);
        c.getContext('2d')?.drawImage(im, 0, 0, c.width, c.height);
        let compressed = '';
        try {
          compressed = c.toDataURL('image/webp', 0.7);
        } catch {
          compressed = '';
        }
        if (!compressed || !compressed.startsWith('data:image/webp')) {
          compressed = c.toDataURL('image/jpeg', 0.7);
        }
        setImg(compressed);
      };
      im.src = String(r.result || '');
    };
    r.readAsDataURL(f);
  };

  const doSave = () =>
    onSave({
      img: img.trim(),
      cap: cap.trim(),
      area: area || undefined,
      manifest: manifest.trim() || undefined,
      linkedGoalId: linkedGoalId || undefined,
    });

  const hasAnyContent = Boolean(img || cap || area || manifest || linkedGoalId);

  return (
    <div>
      <div className="lbl">Ô ảnh {index + 1}</div>
      {img && (
        <img
          src={img}
          alt={cap || manifest || `Vision ${index + 1}`}
          referrerPolicy="no-referrer"
          className="w-full h-36 object-cover rounded-lg mb-2"
        />
      )}
      <input
        className="inp mb-2"
        placeholder="Dán link ảnh (https://…)"
        value={img.startsWith('data:') ? '' : img}
        onChange={(e) => setImg(e.target.value)}
      />
      <label className="btn inline-block cursor-pointer mb-2.5">
        Tải ảnh từ máy
        <input type="file" accept="image/*" className="hidden" onChange={handleFile} />
      </label>

      {/* Area label quick picker */}
      <div className="text-[11px] text-zinc-500 mb-1">Nhãn lĩnh vực</div>
      <div className="flex flex-wrap gap-1.5 mb-2.5">
        <button
          type="button"
          onClick={() => setArea('')}
          className={`px-2 py-1 rounded-lg text-[11px] border cursor-pointer transition ${
            !area
              ? 'border-zinc-800 dark:border-zinc-200 bg-zinc-100 dark:bg-zinc-800 font-medium'
              : 'border-zinc-200 dark:border-zinc-700 opacity-65 hover:opacity-100'
          }`}
        >
          Không gắn
        </button>
        {store.areas.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => setArea(area === a.id ? '' : a.id)}
            className={`px-2 py-1 rounded-lg text-[11px] border cursor-pointer transition ${
              area === a.id
                ? 'border-zinc-800 dark:border-zinc-200 bg-zinc-100 dark:bg-zinc-800 font-medium'
                : 'border-zinc-200 dark:border-zinc-700 opacity-65 hover:opacity-100'
            }`}
          >
            {a.ic} {a.n}
          </button>
        ))}
      </div>

      {/* Short manifest / target line */}
      <div className="text-[11px] text-zinc-500 mb-1">Câu khẳng định / Con số đích (Manifest)</div>
      <input
        className="inp mb-2.5"
        placeholder="vd: Đạt mục tiêu năm · Con số đích"
        value={manifest}
        onChange={(e) => setManifest(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) doSave();
        }}
      />

      {/* Linked year goal */}
      <div className="text-[11px] text-zinc-500 mb-1">Liên kết mục tiêu năm</div>
      <select
        className="inp mb-2.5"
        value={linkedGoalId}
        onChange={(e) => setLinkedGoalId(e.target.value)}
      >
        <option value="">— không liên kết —</option>
        {store.years
          .filter((yg) => getItemYear(yg) === activeYear)
          .map((yg) => {
            const ar = getArea(store.areas, yg.area);
            return (
              <option key={yg.id} value={yg.id}>
                {ar.ic} {yg.t}
              </option>
            );
          })}
      </select>

      <div className="text-[11px] text-zinc-500 mb-1">Chú thích dưới ô</div>
      <input
        className="inp mb-3"
        placeholder="Chú thích ngắn"
        value={cap}
        onChange={(e) => setCap(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) doSave();
        }}
      />
      <div className="flex gap-2">
        <button className="btn-p" onClick={doSave}>
          Lưu
        </button>
        {hasAnyContent && (
          <button className="btn text-red-500" onClick={onDelete}>
            Xóa
          </button>
        )}
      </div>
      <p className="text-xs text-zinc-500 mt-2">
        Ảnh tải lên tự động nén (chiều rộng ≤600px, WebP/JPEG 0.7) trước khi lưu vào localStorage.
      </p>
    </div>
  );
};

const GoalModalBody: React.FC<{
  goal?: MonthGoal;
  store: StoreState;
  onSave: (id: string, patch: Partial<MonthGoal>) => void;
  onClose: () => void;
}> = ({ goal, store, onSave, onClose }) => {
  const [t, setT] = useState(goal?.t || '');
  const [area, setArea] = useState(goal?.area || store.areas[0]?.id || 'work');
  const [m, setM] = useState(goal?.m || 1);
  const [due, setDue] = useState(goal?.due || '');
  const [yid, setYid] = useState(goal?.yid || '');

  if (!goal) return null;

  const submit = () => {
    const trimmed = t.trim();
    if (!trimmed) return;
    const y = store.years.find((x) => x.id === yid);
    onSave(goal.id, {
      t: trimmed,
      yid: y ? y.id : '',
      area: y ? y.area : area,
      m,
      due,
    });
  };

  return (
    <div>
      <div className="lbl">Sửa mục tiêu tháng</div>
      <input className="inp mb-2" value={t} onChange={(e) => setT(e.target.value)} />
      <div className="grid grid-cols-2 gap-2 mb-2">
        <select className="inp" value={area} onChange={(e) => setArea(e.target.value)}>
          {store.areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.ic} {a.n}
            </option>
          ))}
        </select>
        <select className="inp" value={m} onChange={(e) => setM(+e.target.value)}>
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              Tháng {i + 1}
            </option>
          ))}
        </select>
      </div>
      <label className="text-xs text-zinc-500">Deadline</label>
      <input
        type="date"
        min={`${getItemYear(goal)}-01-01`}
        max={`${getItemYear(goal)}-12-31`}
        className="inp mb-2"
        value={due}
        onChange={(e) => setDue(e.target.value)}
      />
      <select className="inp mb-3" value={yid} onChange={(e) => setYid(e.target.value)}>
        <option value="">— không liên kết mục tiêu năm —</option>
        {store.years
          .filter((y) => getItemYear(y) === getItemYear(goal))
          .map((y) => (
            <option key={y.id} value={y.id}>
              {getArea(store.areas, y.area).ic} {y.t}
            </option>
          ))}
      </select>
      <p className="text-xs text-zinc-500 mb-3">
        Nếu chọn mục tiêu năm, lĩnh vực sẽ theo mục tiêu năm đó.
      </p>
      <div className="flex gap-2">
        <button className="btn-p" onClick={submit}>
          Lưu
        </button>
        <button className="btn" onClick={onClose}>
          Hủy
        </button>
      </div>
    </div>
  );
};

const AreaMgrBody: React.FC<{
  store: StoreState;
  onAdd: (ic: string, n: string, c: string) => void;
  onUpdate: (id: string, key: 'ic' | 'n' | 'c', val: string) => void;
  onDelete: (id: string) => void;
}> = ({ store, onAdd, onUpdate, onDelete }) => {
  const [ai, setAi] = useState('');
  const [an, setAn] = useState('');
  const [ac, setAc] = useState('denim');
  const colorEntries = Object.values(AREA_COLOR_SPECS);

  return (
    <div>
      <div className="lbl">Quản lý lĩnh vực</div>
      {store.areas.map((a) => {
        const spec = getAreaColorSpec(store.areas, a.id);
        return (
          <div key={a.id} className="flex gap-2 mb-2 items-center">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: spec.dotHex }}
              title={spec.label}
            />
            <input
              className="inp !w-12 text-center"
              defaultValue={a.ic}
              onBlur={(e) => onUpdate(a.id, 'ic', e.target.value)}
            />
            <input
              className="inp"
              defaultValue={a.n}
              onBlur={(e) => onUpdate(a.id, 'n', e.target.value)}
            />
            <select
              className="inp !w-auto !text-xs"
              value={AREA_COLOR_SPECS[spec.key] ? spec.key : a.c}
              onChange={(e) => onUpdate(a.id, 'c', e.target.value)}
            >
              {colorEntries.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
            <button
              onClick={() => onDelete(a.id)}
              className="text-zinc-400 hover:text-red-500 px-1 cursor-pointer"
            >
              ×
            </button>
          </div>
        );
      })}

      <div className="lbl mt-4">Thêm lĩnh vực</div>
      <div className="flex gap-2 items-center">
        <input
          className="inp !w-12 text-center"
          placeholder="🙂"
          value={ai}
          onChange={(e) => setAi(e.target.value)}
        />
        <input
          className="inp"
          placeholder="Tên"
          value={an}
          onChange={(e) => setAn(e.target.value)}
        />
        <select className="inp !w-auto !text-xs" value={ac} onChange={(e) => setAc(e.target.value)}>
          {colorEntries.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </select>
        <button
          className="btn"
          onClick={() => {
            if (!an.trim()) return;
            onAdd(ai.trim() || '⭐', an.trim(), ac);
            setAi('');
            setAn('');
          }}
        >
          +
        </button>
      </div>
    </div>
  );
};

const SettingsModalBody: React.FC<{
  store: StoreState;
  onOpenAreas: () => void;
  onExportJson: () => void;
  onMergeImportJson: (file: File) => void;
  onImportJson: (file: File) => void;
  onResetAll: () => void;
  onSaveGoogleCid: (cid: string) => void;
  onConnectGoogle: (cid: string) => void;
  onDisconnectGoogle: () => void;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
}> = ({
  store,
  onOpenAreas,
  onExportJson,
  onMergeImportJson,
  onImportJson,
  onResetAll,
  onSaveGoogleCid,
  onConnectGoogle,
  onDisconnectGoogle,
  soundEnabled = true,
  onToggleSound,
}) => {
  const [cid, setCid] = useState(() => gCid());
  const b = store.lastBackup;
  const dd = b ? Math.floor((Date.now() - b) / 864e5) : null;
  const gs = gState();

  return (
    <div>
      <div className="lbl">Cài đặt &amp; Sao lưu</div>
      <p className="text-sm mb-3">
        {b
          ? `Sao lưu lần cuối: ${new Date(b).toLocaleDateString('vi-VN')} (${dd} ngày trước)`
          : 'Bạn chưa từng sao lưu dữ liệu.'}
      </p>
      <div className="flex flex-wrap gap-2 mb-3">
        <button className="btn-p" onClick={onExportJson}>
          Export JSON
        </button>
        <label
          className="btn cursor-pointer border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300"
          title="Gộp dữ liệu mới từ file JSON mà vẫn giữ nguyên dữ liệu hiện tại"
        >
          Import &amp; Gộp an toàn
          <input
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onMergeImportJson(f);
              e.currentTarget.value = '';
            }}
          />
        </label>
        <label className="btn cursor-pointer" title="Thay thế toàn bộ dữ liệu bằng file JSON">
          Khôi phục (ghi đè)
          <input
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportJson(f);
              e.currentTarget.value = '';
            }}
          />
        </label>
      </div>
      <button className="btn mb-3" onClick={onOpenAreas}>
        Quản lý lĩnh vực
      </button>
      {onToggleSound && (
        <label className="flex items-center justify-between gap-3 p-2.5 mb-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/80 dark:border-zinc-700 cursor-pointer">
          <div>
            <div className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
              Âm thanh phản hồi khi tick
            </div>
            <div className="text-[11px] text-zinc-500">
              Phát tiếng click rất khẽ khi hoàn thành việc hoặc thói quen
            </div>
          </div>
          <input
            type="checkbox"
            checked={soundEnabled}
            onChange={onToggleSound}
            className="w-4 h-4 accent-indigo-600 cursor-pointer"
          />
        </label>
      )}
      <button className="btn text-red-500" onClick={onResetAll}>
        Xóa toàn bộ dữ liệu
      </button>
      <p className="text-xs text-zinc-500 mt-3">
        Dữ liệu chỉ lưu trong trình duyệt này — hãy Export định kỳ (nhắc sau 14 ngày).
      </p>

      <div className="lbl mt-5">Kết nối Google Calendar</div>
      <input
        className="inp mb-2"
        placeholder="Dán Google OAuth Client ID (xxxx.apps.googleusercontent.com)"
        value={cid}
        onChange={(e) => setCid(e.target.value)}
      />
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <button className="btn" onClick={() => onSaveGoogleCid(cid)}>
          Lưu Client ID
        </button>
        <button className="btn-p" onClick={() => onConnectGoogle(cid)}>
          Đăng nhập / Kết nối Google
        </button>
        <button className="btn" onClick={onDisconnectGoogle}>
          Ngắt kết nối
        </button>
      </div>
      <div className="text-sm">
        <span className={`${gs.tc} font-medium`}>
          {gs.dot} {gs.txt}
        </span>
        {!cid.trim() && (
          <span className="text-xs text-zinc-400"> · chưa có Client ID</span>
        )}
      </div>
      <p className="text-xs text-zinc-500 mt-2">
        Việc ở tab Daily có nhập khung giờ sẽ tự tạo sự kiện trên lịch chính (múi giờ
        Asia/Ho_Chi_Minh); xóa việc sẽ xóa luôn sự kiện. Client ID chỉ lưu trong trình duyệt này,
        không nằm trong file Export.
      </p>
    </div>
  );
};
