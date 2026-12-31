import React, { useState } from 'react';
import { Gift, Plus, Trash2, X } from 'lucide-react';
import type { CustomRewardsData } from '../utils/extras';
import { P2 } from '../utils/date';

interface RewardsDrawerModalProps {
  open: boolean;
  data: CustomRewardsData;
  onClose: () => void;
  onAddReward: (title: string, cost: number, icon: string) => void;
  onDeleteReward: (id: string) => void;
  onRedeemReward: (id: string) => void;
}

const REWARD_ICONS = ['☕', '🎮', '🎬', '🍰', '🛍️', '📖', '🎧', '🌿', '🎁'];

export const RewardsDrawerModal: React.FC<RewardsDrawerModalProps> = ({
  open,
  data,
  onClose,
  onAddReward,
  onDeleteReward,
  onRedeemReward,
}) => {
  const [title, setTitle] = useState('');
  const [cost, setCost] = useState(30);
  const [icon, setIcon] = useState('🎁');

  if (!open) return null;

  const submit = () => {
    const t = title.trim();
    const c = Math.max(1, Math.round(Number(cost) || 10));
    if (!t) return;
    onAddReward(t, c, icon || '🎁');
    setTitle('');
    setCost(30);
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm flex items-start justify-end p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-zinc-900 border-l sm:border border-zinc-200/80 dark:border-zinc-800 w-full max-w-md h-full sm:h-auto sm:max-h-[88vh] sm:rounded-2xl shadow-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-zinc-200/70 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold">Phần thưởng tự chọn</h2>
              <p className="text-xs text-zinc-500 tabular-nums">
                Hiện có <b className="text-amber-600 dark:text-amber-300">{data.points} điểm</b> · Tổng tích lũy{' '}
                {data.totalEarned}đ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <div className="text-xs text-zinc-500 bg-zinc-50 dark:bg-zinc-800/50 rounded-xl px-3 py-2 border border-zinc-200/60 dark:border-zinc-800">
            Task xong: <b className="text-zinc-700 dark:text-zinc-200">+5đ</b> · Thói quen đủ:{' '}
            <b className="text-zinc-700 dark:text-zinc-200">+10đ</b> · Mức tối thiểu:{' '}
            <b className="text-zinc-700 dark:text-zinc-200">+5đ</b> · Không trừ điểm khi bỏ lỡ.
          </div>

          {/* Rewards List */}
          <div>
            <div className="lbl">Danh sách phần thưởng</div>
            {data.rewards.length === 0 ? (
              <p className="text-xs text-zinc-400">Chưa có phần thưởng nào — hãy tự đặt bên dưới.</p>
            ) : (
              <div className="space-y-2">
                {data.rewards.map((r) => {
                  const canRedeem = data.points >= r.cost;
                  return (
                    <div
                      key={r.id}
                      className="flex items-center gap-2.5 p-2.5 rounded-xl border border-zinc-200/70 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30"
                    >
                      <span className="text-xl shrink-0">{r.icon || '🎁'}</span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate">{r.title}</div>
                        <div className="text-xs text-amber-600 dark:text-amber-300 tabular-nums">
                          {r.cost} điểm
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!canRedeem}
                        onClick={() => onRedeemReward(r.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                          canRedeem
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm cursor-pointer'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400 cursor-not-allowed'
                        }`}
                      >
                        Đổi thưởng
                      </button>
                      <button
                        type="button"
                        title="Xóa phần thưởng"
                        onClick={() => onDeleteReward(r.id)}
                        className="text-zinc-400 hover:text-red-500 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Add New Reward */}
          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/70 dark:border-zinc-800 space-y-2">
            <div className="lbl !mb-1">Thêm phần thưởng mới</div>
            <div className="flex flex-wrap gap-1 mb-1">
              {REWARD_ICONS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setIcon(ic)}
                  className={`w-7 h-7 rounded-lg text-sm border cursor-pointer ${
                    icon === ic
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/20'
                      : 'border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  {ic}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                className="inp flex-1"
                placeholder="Tên phần thưởng tự đặt…"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) submit();
                }}
              />
              <input
                type="number"
                min={1}
                max={9999}
                className="inp !w-20 tabular-nums"
                title="Số điểm cần để đổi"
                value={cost}
                onChange={(e) => setCost(Math.max(1, +e.target.value || 1))}
              />
              <button type="button" onClick={submit} className="btn-p flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm</span>
              </button>
            </div>
          </div>

          {/* Redemption History */}
          <div>
            <div className="lbl">Lịch sử đổi thưởng</div>
            {data.history.length === 0 ? (
              <p className="text-xs text-zinc-400">Chưa có lượt đổi thưởng nào.</p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {data.history.slice(0, 30).map((h) => {
                  const dt = new Date(h.redeemedAt);
                  const ts = `${P2(dt.getDate())}/${P2(dt.getMonth() + 1)} · ${P2(dt.getHours())}:${P2(dt.getMinutes())}`;
                  return (
                    <div
                      key={h.id}
                      className="flex items-center justify-between text-xs py-1.5 px-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/40"
                    >
                      <span className="truncate flex-1 mr-2">{h.rewardTitle}</span>
                      <span className="text-zinc-400 tabular-nums whitespace-nowrap">
                        -{h.cost}đ · {ts}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
