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
const WHEEL_DURATION_MS = 2600;
const WHEEL_TURNS = 5;
const WHEEL_EASING = 'cubic-bezier(0.18, 0.88, 0.24, 1)';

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

export function MiniGamePlayModal({ open, game, playing, playSeq, resetSeq, playResult, onPlay, onPlayComplete, onClose }: MiniGamePlayModalProps) {
  const isFlipCard = game?.gameType === 'FLIP_CARD';

  const [rotation, setRotation] = useState(0);
  const [wheelTransition, setWheelTransition] = useState('none');
  const [isWheelAnimating, setIsWheelAnimating] = useState(false);

  const [pickedCardIndex, setPickedCardIndex] = useState<number | null>(null);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [isCardAnimating, setIsCardAnimating] = useState(false);
  const [deckRound, setDeckRound] = useState(0);
  const [activeResult, setActiveResult] = useState<MiniGamePlayResponse | null>(null);

  const rotationRef = useRef(0);
  rotationRef.current = rotation;

  const landedSeqRef = useRef(0);
  const completedSeqRef = useRef(0);
  const pickedIndexRef = useRef<number | null>(null);
  const pickLockRef = useRef(false);
  const deckSessionRef = useRef(0);
  const flipTimersRef = useRef<{ flip?: number; done?: number }>({});
  const wheelFinishTimerRef = useRef<number | null>(null);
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
  const maxPlaysPerUser = game?.maxPlaysPerUser ?? 1;
  const remainingUserPlays = game?.remainingUserPlays ?? null;
  const outOfUserPlays = maxPlaysPerUser > 0 && remainingUserPlays != null && remainingUserPlays <= 0;
  const hasEligibleItem = items.some(item => item.active !== false && (item.quantity ?? 0) > 0);
  const isGameActive = String(game?.status ?? '').toUpperCase() === 'ACTIVE';

  const validationReason = useMemo(() => {
    if (!game) return 'Không tìm thấy mini game.';
    if (!isGameActive) return 'Mini game hiện không hoạt động.';
    if (items.length === 0) return 'Mini game chưa có ô thưởng.';
    if (remainingQuota <= 0) return 'Mini game đã hết lượt chơi.';
    if (outOfUserPlays) return `Bạn đã đạt giới hạn ${maxPlaysPerUser} lượt chơi cho mini game này.`;
    if (!hasEligibleItem) return 'Phần thưởng đã hết số lượng hoặc đang tắt.';
    return null;
  }, [game, isGameActive, items.length, remainingQuota, outOfUserPlays, maxPlaysPerUser, hasEligibleItem]);

  const clearFlipTimers = () => {
    if (flipTimersRef.current.flip) window.clearTimeout(flipTimersRef.current.flip);
    if (flipTimersRef.current.done) window.clearTimeout(flipTimersRef.current.done);
    flipTimersRef.current = {};
  };

  const clearWheelTimer = () => {
    if (wheelFinishTimerRef.current != null) {
      window.clearTimeout(wheelFinishTimerRef.current);
      wheelFinishTimerRef.current = null;
    }
  };

  const resetDeck = (bumpRound = false) => {
    clearFlipTimers();
    deckSessionRef.current += 1;
    pickLockRef.current = false;
    pickedIndexRef.current = null;
    setPickedCardIndex(null);
    setCardFlipped(false);
    setIsCardAnimating(false);
    setActiveResult(null);
    if (bumpRound) setDeckRound(r => r + 1);
  };

  useEffect(() => {
    if (!open) {
      clearWheelTimer();
      pickLockRef.current = false;
      setIsWheelAnimating(false);
      setWheelTransition('none');
      resetDeck(false);
    }
  }, [open]);

  useEffect(() => {
    if (!playing && !isWheelAnimating) {
      pickLockRef.current = false;
    }
  }, [playing, isWheelAnimating]);

  useEffect(() => {
    if (resetSeq <= 0) return;
    clearWheelTimer();
    setIsWheelAnimating(false);
    setWheelTransition('none');
    resetDeck(true);
  }, [resetSeq]);

  useEffect(() => {
    if (!open || !game || !playResult || playSeq <= 0) return;

    if (!isFlipCard) {
      if (landedSeqRef.current === playSeq) return;
      landedSeqRef.current = playSeq;

      clearWheelTimer();
      const targetIndex =
        items.length > 0
          ? Math.max(
              0,
              items.findIndex(item => item.id === playResult.itemId),
            )
          : 0;
      const sliceCenter = targetIndex * sliceAngle + sliceAngle / 2;
      const desiredMod = (360 - sliceCenter + 360) % 360;

      const currentDeg = rotationRef.current;
      const currentMod = ((currentDeg % 360) + 360) % 360;
      const delta = (desiredMod - currentMod + 360) % 360;
      const finalDeg = currentDeg + 360 * WHEEL_TURNS + delta;

      setIsWheelAnimating(true);
      setWheelTransition(`transform ${WHEEL_DURATION_MS}ms ${WHEEL_EASING}`);
      setRotation(finalDeg);

      wheelFinishTimerRef.current = window.setTimeout(() => {
        wheelFinishTimerRef.current = null;
        setIsWheelAnimating(false);
        setWheelTransition('none');
        pickLockRef.current = false;
        setActiveResult(playResult);
        if (completedSeqRef.current !== playSeq) {
          completedSeqRef.current = playSeq;
          onCompleteRef.current(playResult);
        }
      }, WHEEL_DURATION_MS);

      return () => clearWheelTimer();
    }

    if (completedSeqRef.current === playSeq) return;
    const sessionAtStart = deckSessionRef.current;
    const fallbackIndex =
      cards.length > 0
        ? Math.max(
            0,
            cards.findIndex(item => item.id === playResult.itemId),
          )
        : 0;
    const targetIndex = pickedIndexRef.current ?? fallbackIndex;

    clearFlipTimers();
    setPickedCardIndex(targetIndex);
    setActiveResult(playResult);
    setIsCardAnimating(true);

    flipTimersRef.current.flip = window.setTimeout(() => {
      if (deckSessionRef.current !== sessionAtStart) return;
      setCardFlipped(true);
    }, 20);

    flipTimersRef.current.done = window.setTimeout(() => {
      if (deckSessionRef.current !== sessionAtStart) return;
      setIsCardAnimating(false);
      if (completedSeqRef.current !== playSeq) {
        completedSeqRef.current = playSeq;
        onCompleteRef.current(playResult);
      }
    }, 360);

    return () => clearFlipTimers();
  }, [open, game, playResult, playSeq, items, cards, sliceAngle, isFlipCard]);

  const busy = playing || isWheelAnimating || isCardAnimating;
  const hasFlippedThisRound = pickedCardIndex !== null;
  const canPlay = !busy && validationReason === null;
  const canFlip = canPlay && !hasFlippedThisRound;

  const wonItem = useMemo(() => (activeResult ? (items.find(i => i.id === activeResult.itemId) ?? null) : null), [activeResult, items]);

  const nextSpeedText = useMemo(() => {
    if (isFlipCard) return hasFlippedThisRound ? 'Đã lật 1 thẻ ở lượt này' : 'Mỗi lượt lật 1 thẻ (~0.35s)';
    return `Thời gian quay: ${(WHEEL_DURATION_MS / 1000).toFixed(1)}s`;
  }, [isFlipCard, hasFlippedThisRound]);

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
          <Tag color={outOfUserPlays ? 'volcano' : 'purple'}>
            {maxPlaysPerUser === 0 ? 'Không giới hạn / người' : remainingUserPlays != null ? `Còn ${Math.max(0, remainingUserPlays)}/${maxPlaysPerUser} lượt` : `Tối đa ${maxPlaysPerUser} / người`}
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
                  transition: wheelTransition,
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
              <Button
                type="primary"
                size="large"
                icon={<GiftOutlined />}
                loading={busy}
                disabled={!canPlay}
                onClick={() => {
                  if (!canPlay || pickLockRef.current) return;
                  pickLockRef.current = true;
                  onPlay(game);
                }}>
                {busy ? 'Đang quay...' : 'Quay ngay'}
              </Button>
            </Space>
          </>
        ) : (
          <>
            <Title level={5} style={{ margin: 0 }}>
              {busy ? 'Đang mở thẻ...' : hasFlippedThisRound ? 'Đã lật thẻ cho lượt này' : 'Chọn 1 trong 3 thẻ ẩn để nhận quà'}
            </Title>

            <div style={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 14 }}>
              {cards.map((item, idx) => {
                const isPicked = pickedCardIndex === idx;
                const showFace = isPicked && cardFlipped && Boolean(activeResult);
                const cardDisabled = !canFlip || (hasFlippedThisRound && !isPicked);
                const faceColor = (showFace ? wonItem?.colorHex : null) || item.colorHex || '#b45309';

                return (
                  <button
                    key={`${deckRound}-${item.id ?? 'c'}-${idx}`}
                    type="button"
                    disabled={cardDisabled}
                    onClick={() => {
                      if (cardDisabled || pickLockRef.current) return;
                      pickLockRef.current = true;
                      pickedIndexRef.current = idx;
                      setPickedCardIndex(idx);
                      setCardFlipped(false);
                      setActiveResult(null);
                      onPlay(game);
                    }}
                    style={{
                      position: 'relative',
                      minHeight: 164,
                      padding: 0,
                      border: 'none',
                      background: 'transparent',
                      cursor: cardDisabled ? 'default' : 'pointer',
                      opacity: hasFlippedThisRound && !isPicked ? 0.55 : 1,
                      perspective: 900,
                    }}>
                    <div
                      style={{
                        position: 'relative',
                        width: '100%',
                        height: '100%',
                        minHeight: 164,
                        transformStyle: 'preserve-3d',
                        transition: 'transform 0.3s cubic-bezier(0.22, 1, 0.36, 1)',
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
                          {activeResult?.label || wonItem?.name || item.name}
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
              {hasFlippedThisRound && !busy && !outOfUserPlays && remainingQuota > 0 && (
                <Button icon={<ReloadOutlined />} onClick={() => resetDeck(true)}>
                  Reset lại thẻ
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
