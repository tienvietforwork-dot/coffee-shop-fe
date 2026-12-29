import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Modal, Space, Tag, Typography } from 'antd';
import { GiftOutlined, QuestionOutlined, ReloadOutlined } from '@ant-design/icons';

import type { MiniGameItemResponse, MiniGamePlayResponse, MiniGameResponse } from '@/api/promotions';

const { Text, Title } = Typography;

export type MiniGamePlayModalProps = {
  open: boolean;
  game: MiniGameResponse | null;
  playing: boolean;
  playSeq: number;
  resetSeq: number;
  playResult: MiniGamePlayResponse | null;
  onPlay: (game: MiniGameResponse) => void;
  onPlayComplete: (result: MiniGamePlayResponse) => void;
  onClose: () => void;
};

const CARD_COUNT = 3;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function createSlicePath(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return ['M', cx, cy, 'L', start.x, start.y, 'A', r, r, 0, largeArcFlag, 0, end.x, end.y, 'Z'].join(' ');
}

function rewardBadge(item?: MiniGameItemResponse | null) {
  if (!item) return 'Quà tặng';
  if (item.rewardType === 'VOUCHER') return 'Voucher';
  if (item.rewardType === 'POINTS') return `+${item.pointsAmount ?? 0} điểm`;
  return 'May mắn';
}

function getWheelTiming(playSeq: number) {
  const step = Math.max(0, playSeq - 1);
  const durationMs = Math.max(1350, 3200 - step * 350);
  const spins = Math.max(2, 6 - step);
  return { durationMs, spins };
}

export function MiniGamePlayModal({ open, game, playing, playSeq, resetSeq, playResult, onPlay, onPlayComplete, onClose }: MiniGamePlayModalProps) {
  const isFlipCard = game?.gameType === 'FLIP_CARD';

  const [rotation, setRotation] = useState(0);
  const [wheelDurationMs, setWheelDurationMs] = useState(3200);
  const [isWheelAnimating, setIsWheelAnimating] = useState(false);

  const [pickedCardIndex, setPickedCardIndex] = useState<number | null>(null);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [isCardAnimating, setIsCardAnimating] = useState(false);
  const [deckRound, setDeckRound] = useState(0);

  const lastResultKeyRef = useRef<string | null>(null);
  const pickedIndexRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onPlayComplete);
  onCompleteRef.current = onPlayComplete;

  const items = useMemo<MiniGameItemResponse[]>(() => {
    const list = Array.isArray(game?.items) ? game.items : [];
    const active = list.filter(i => i.active !== false);
    return (active.length > 0 ? active : list).slice().sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  }, [game]);

  const cards = useMemo(() => {
    if (items.length === 0) return [];
    const offset = deckRound % items.length;
    return Array.from({ length: CARD_COUNT }, (_, idx) => items[(idx + offset) % items.length]);
  }, [items, deckRound]);

  const sliceAngle = items.length > 0 ? 360 / items.length : 360;
  const remainingQuota = Math.max(0, (game?.maxQuantity ?? 0) - (game?.quantity ?? 0));
  const hasEligibleItem = items.some(item => item.active !== false && (item.quantity ?? 0) > 0);
  const isGameActive = String(game?.status ?? '').toUpperCase() === 'ACTIVE';

  const validationReason = useMemo(() => {
    if (!game) return 'Không tìm thấy mini game.';
    if (!isGameActive) return 'Mini game hiện không hoạt động.';
    if (items.length === 0) return 'Mini game chưa có ô thưởng.';
    if (remainingQuota <= 0) return 'Mini game đã hết lượt chơi.';
    if (!hasEligibleItem) return 'Phần thưởng đã hết số lượng hoặc đang tắt.';
    return null;
  }, [game, isGameActive, items.length, remainingQuota, hasEligibleItem]);

  const resetDeck = (bumpRound = false) => {
    pickedIndexRef.current = null;
    setPickedCardIndex(null);
    setCardFlipped(false);
    setIsCardAnimating(false);
    lastResultKeyRef.current = null;
    if (bumpRound) setDeckRound(r => r + 1);
  };

  useEffect(() => {
    if (!open) {
      setIsWheelAnimating(false);
      resetDeck(false);
    }
  }, [open]);

  useEffect(() => {
    if (resetSeq <= 0) return;
    setIsWheelAnimating(false);
    resetDeck(true);
  }, [resetSeq]);

  useEffect(() => {
    if (!playResult) {
      lastResultKeyRef.current = null;
    }
  }, [playResult]);

  useEffect(() => {
    if (!open || !game || !playResult || items.length === 0 || playSeq <= 0) return;

    const resultKey = `${game.id}:${playSeq}:${playResult.itemId ?? ''}:${playResult.voucherCode ?? ''}:${playResult.remainingPoints ?? ''}:${playResult.label ?? ''}`;
    if (lastResultKeyRef.current === resultKey) return;
    lastResultKeyRef.current = resultKey;

    if (!isFlipCard) {
      const targetIndex = Math.max(
        0,
        items.findIndex(item => item.id === playResult.itemId),
      );
      const sliceCenter = targetIndex * sliceAngle + sliceAngle / 2;
      const desiredMod = (360 - sliceCenter + 360) % 360;
      const { durationMs, spins } = getWheelTiming(playSeq);

      setWheelDurationMs(durationMs);
      setIsWheelAnimating(true);
      setRotation(prev => {
        const currentMod = ((prev % 360) + 360) % 360;
        const delta = (desiredMod - currentMod + 360) % 360;
        return prev + 360 * spins + delta;
      });

      const timer = window.setTimeout(() => {
        setIsWheelAnimating(false);
        onCompleteRef.current(playResult);
      }, durationMs + 80);

      return () => window.clearTimeout(timer);
    }

    const fallbackIndex = Math.max(
      0,
      cards.findIndex(item => item.id === playResult.itemId),
    );
    const targetIndex = pickedIndexRef.current ?? fallbackIndex;
    pickedIndexRef.current = targetIndex;

    setPickedCardIndex(targetIndex);
    setIsCardAnimating(true);

    const flipTimer = window.setTimeout(() => setCardFlipped(true), 90);
    const doneTimer = window.setTimeout(() => {
      setIsCardAnimating(false);
      onCompleteRef.current(playResult);
    }, 780);

    return () => {
      window.clearTimeout(flipTimer);
      window.clearTimeout(doneTimer);
    };
  }, [open, game, playResult, playSeq, items, cards, sliceAngle, isFlipCard]);

  const busy = playing || isWheelAnimating || isCardAnimating;
  const canPlay = !busy && validationReason === null;
  const wonItem = useMemo(() => (playResult ? (items.find(i => i.id === playResult.itemId) ?? null) : null), [playResult, items]);

  const nextSpeedText = useMemo(() => {
    if (isFlipCard) return 'Mỗi lượt lật có 3 thẻ ẩn để chọn';
    const nextSeq = Math.max(1, playSeq + (busy ? 0 : 1));
    const { durationMs } = getWheelTiming(nextSeq);
    return `Tốc độ lượt ${nextSeq}: ${(durationMs / 1000).toFixed(1)}s`;
  }, [isFlipCard, playSeq, busy]);

  return (
    <Modal
      open={open}
      title={game ? `${isFlipCard ? 'Lật thẻ may mắn' : 'Vòng quay may mắn'} — ${game.name}` : 'Mini game'}
      footer={null}
      onCancel={busy ? undefined : onClose}
      closable={!busy}
      maskClosable={!busy}
      destroyOnClose
      centered
      width={620}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '8px 0' }}>
        <Space wrap>
          {game?.code && <Tag>{game.code}</Tag>}
          <Tag color={remainingQuota > 0 ? 'blue' : 'volcano'}>
            Còn {remainingQuota}/{game?.maxQuantity ?? 0} lượt
          </Tag>
          <Tag color="gold">{nextSpeedText}</Tag>
        </Space>

        {validationReason && <Alert type="warning" showIcon message={validationReason} style={{ width: '100%' }} />}

        {!game ? null : !isFlipCard ? (
          <>
            <div style={{ position: 'relative', width: 340, height: 340, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div
                style={{
                  position: 'absolute',
                  top: -6,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  zIndex: 10,
                  width: 0,
                  height: 0,
                  borderLeft: '14px solid transparent',
                  borderRight: '14px solid transparent',
                  borderTop: '28px solid #dc2626',
                  filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.25))',
                }}
              />
              <div
                style={{
                  width: 320,
                  height: 320,
                  borderRadius: '50%',
                  border: '8px solid #f59e0b',
                  boxShadow: '0 12px 28px rgba(0,0,0,0.16)',
                  overflow: 'hidden',
                  transform: `rotate(${rotation}deg)`,
                  transition: isWheelAnimating ? `transform ${wheelDurationMs}ms cubic-bezier(0.14, 0.86, 0.2, 1)` : 'none',
                  willChange: 'transform',
                }}>
                <svg viewBox="0 0 320 320" width="320" height="320">
                  {items.map((item, idx) => {
                    const start = idx * sliceAngle;
                    const end = start + sliceAngle;
                    const mid = start + sliceAngle / 2;
                    const fill = item.colorHex || (idx % 2 === 0 ? '#d97706' : '#b45309');
                    const labelPos = polarToCartesian(160, 160, 102, mid);
                    return (
                      <g key={item.id ?? idx}>
                        <path d={createSlicePath(160, 160, 160, start, end)} fill={fill} stroke="#fff" strokeWidth={1.5} />
                        <text
                          x={labelPos.x}
                          y={labelPos.y}
                          fill="#fff"
                          fontSize={items.length > 8 ? 10 : 12}
                          fontWeight={600}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          transform={`rotate(${mid}, ${labelPos.x}, ${labelPos.y})`}>
                          {item.name.length > 14 ? `${item.name.slice(0, 13)}…` : item.name}
                        </text>
                      </g>
                    );
                  })}
                  <circle cx="160" cy="160" r="26" fill="#fff" stroke="#f59e0b" strokeWidth="4" />
                </svg>
              </div>
            </div>

            <Title level={5} style={{ margin: 0 }}>
              {busy ? 'Đang quay...' : 'Nhấn nút bên dưới để quay thưởng'}
            </Title>

            <Space>
              <Button onClick={onClose} disabled={busy}>
                Đóng
              </Button>
              <Button type="primary" size="large" icon={<GiftOutlined />} loading={busy} disabled={!canPlay} onClick={() => onPlay(game)}>
                {busy ? 'Đang quay...' : 'Quay ngay'}
              </Button>
            </Space>
          </>
        ) : (
          <>
            <Title level={5} style={{ margin: 0 }}>
              {busy ? 'Đang mở thẻ...' : 'Chọn 1 trong 3 thẻ ẩn để nhận quà'}
            </Title>

            <div style={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 14 }}>
              {cards.map((item, idx) => {
                const isPicked = pickedCardIndex === idx;
                const showFace = isPicked && cardFlipped && Boolean(playResult);
                const faceColor = (showFace ? wonItem?.colorHex : null) || item.colorHex || '#b45309';

                return (
                  <button
                    key={`${deckRound}-${item.id ?? 'c'}-${idx}`}
                    type="button"
                    disabled={!canPlay}
                    onClick={() => {
                      pickedIndexRef.current = idx;
                      setPickedCardIndex(idx);
                      setCardFlipped(false);
                      onPlay(game);
                    }}
                    style={{
                      position: 'relative',
                      minHeight: 164,
                      padding: 0,
                      border: 'none',
                      background: 'transparent',
                      cursor: canPlay ? 'pointer' : 'default',
                      perspective: 900,
                    }}>
                    <div
                      style={{
                        position: 'relative',
                        width: '100%',
                        height: '100%',
                        minHeight: 164,
                        transformStyle: 'preserve-3d',
                        transition: 'transform 0.5s cubic-bezier(0.22, 1, 0.36, 1)',
                        transform: showFace ? 'rotateY(180deg)' : 'rotateY(0deg)',
                      }}>
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          backfaceVisibility: 'hidden',
                          borderRadius: 14,
                          border: isPicked ? '2px solid #f59e0b' : '1px solid #3f3a36',
                          background: 'linear-gradient(145deg, #292524, #44403c)',
                          color: '#fff',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 8,
                          padding: 12,
                        }}>
                        <QuestionOutlined style={{ fontSize: 26, color: '#fbbf24' }} />
                        <Text strong style={{ color: '#fff' }}>
                          {playing && isPicked ? 'Đang mở...' : `Thẻ #${idx + 1}`}
                        </Text>
                      </div>

                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          backfaceVisibility: 'hidden',
                          transform: 'rotateY(180deg)',
                          borderRadius: 14,
                          border: '2px solid #f59e0b',
                          background: `linear-gradient(145deg, ${faceColor}, #78350f)`,
                          color: '#fff',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 8,
                          padding: 12,
                        }}>
                        <GiftOutlined style={{ fontSize: 24 }} />
                        <Text strong style={{ color: '#fff', textAlign: 'center' }}>
                          {playResult?.label || wonItem?.name || item.name}
                        </Text>
                        <Tag color="gold" style={{ marginInlineEnd: 0 }}>
                          {rewardBadge(wonItem ?? item)}
                        </Tag>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <Space>
              <Button onClick={onClose} disabled={busy}>
                Đóng
              </Button>
              {pickedCardIndex !== null && !busy && remainingQuota > 0 && (
                <Button icon={<ReloadOutlined />} onClick={() => resetDeck(true)}>
                  Đổi bộ 3 thẻ mới
                </Button>
              )}
            </Space>
          </>
        )}

        <Text type="secondary" style={{ fontSize: 12 }}>
          Tỉ lệ trúng được tính theo trọng số và số lượng còn lại trên hệ thống.
        </Text>
      </div>
    </Modal>
  );
}

export default MiniGamePlayModal;
