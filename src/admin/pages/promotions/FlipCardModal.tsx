import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Modal, Space, Tag, Typography } from 'antd';
import { GiftOutlined, QuestionOutlined } from '@ant-design/icons';

import type { MiniGameItemResponse, MiniGamePlayResponse, MiniGameResponse } from '@/api/promotions';

const { Text, Title } = Typography;

type FlipCardModalProps = {
  open: boolean;
  game: MiniGameResponse | null;
  spinning: boolean;
  playResult: MiniGamePlayResponse | null;
  onFlip: () => void;
  onFlipComplete: (result: MiniGamePlayResponse) => void;
  onClose: () => void;
};

const CARD_COUNT = 6;

function rewardBadge(item?: MiniGameItemResponse | null) {
  if (!item) return 'Phần thưởng';
  if (item.rewardType === 'VOUCHER') return 'Voucher';
  if (item.rewardType === 'POINTS') return `+${item.pointsAmount ?? 0} điểm`;
  return 'Chúc may mắn';
}

export function FlipCardModal({ open, game, spinning, playResult, onFlip, onFlipComplete, onClose }: FlipCardModalProps) {
  const [pickedIndex, setPickedIndex] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);

  const completedResultRef = useRef<MiniGamePlayResponse | null>(null);
  const onFlipCompleteRef = useRef(onFlipComplete);
  onFlipCompleteRef.current = onFlipComplete;

  const items = useMemo<MiniGameItemResponse[]>(() => {
    const list = Array.isArray(game?.items) ? game.items : [];
    const active = list.filter(i => i.active !== false);
    return (active.length > 0 ? active : list).slice().sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  }, [game]);

  const cards = useMemo(() => {
    if (items.length === 0) return [];
    const total = Math.max(items.length, Math.min(CARD_COUNT, Math.max(3, items.length)));
    return Array.from({ length: total }, (_, idx) => items[idx % items.length]);
  }, [items]);

  useEffect(() => {
    if (!open) {
      setPickedIndex(null);
      setRevealed(false);
      completedResultRef.current = null;
    }
  }, [open]);

  useEffect(() => {
    if (spinning) {
      setRevealed(false);
      completedResultRef.current = null;
    }
  }, [spinning]);

  useEffect(() => {
    if (!open || !playResult || cards.length === 0) return;
    if (completedResultRef.current === playResult) return;

    const targetIndex =
      pickedIndex ??
      Math.max(
        0,
        cards.findIndex(item => item.id === playResult.itemId),
      );
    setPickedIndex(targetIndex);
    setRevealed(true);

    const timer = window.setTimeout(() => {
      completedResultRef.current = playResult;
      onFlipCompleteRef.current(playResult);
    }, 1100);

    return () => window.clearTimeout(timer);
  }, [open, playResult, cards, pickedIndex]);

  const remainingQuota = Math.max(0, (game?.maxQuantity ?? 0) - (game?.quantity ?? 0));
  const maxPlaysPerUser = game?.maxPlaysPerUser ?? 1;
  const remainingUserPlays = game?.remainingUserPlays ?? null;
  const outOfUserPlays = maxPlaysPerUser > 0 && remainingUserPlays != null && remainingUserPlays <= 0;
  const busy = spinning || (pickedIndex !== null && revealed && completedResultRef.current !== playResult);
  const hasEligibleItem = items.some(item => item.active !== false && (item.quantity ?? 0) > 0);
  const isGameActive = String(game?.status ?? '').toUpperCase() === 'ACTIVE';

  const validationReason = useMemo(() => {
    if (!game) return 'Không tìm thấy thông tin mini game.';
    if (!isGameActive) return 'Mini game hiện không ở trạng thái đang chạy.';
    if (items.length === 0) return 'Mini game chưa có thẻ thưởng.';
    if (remainingQuota <= 0) return 'Mini game đã hết lượt chơi.';
    if (outOfUserPlays) return `Bạn đã đạt giới hạn ${maxPlaysPerUser} lượt chơi cho mini game này.`;
    if (!hasEligibleItem) return 'Tất cả thẻ thưởng đã hết số lượng hoặc đang tắt.';
    return null;
  }, [game, isGameActive, items.length, remainingQuota, outOfUserPlays, maxPlaysPerUser, hasEligibleItem]);

  const canFlip = !busy && validationReason === null;

  const handlePickCard = (index: number) => {
    if (!canFlip) return;
    setPickedIndex(index);
    setRevealed(false);
    onFlip();
  };

  const handleResetDeck = () => {
    if (busy || outOfUserPlays || remainingQuota <= 0) return;
    setPickedIndex(null);
    setRevealed(false);
    completedResultRef.current = null;
  };

  const wonItem = useMemo(() => {
    if (!playResult) return null;
    return items.find(i => i.id === playResult.itemId) ?? null;
  }, [playResult, items]);

  return (
    <Modal open={open} title={game ? `Lật thẻ may mắn — ${game.name}` : 'Lật thẻ may mắn'} footer={null} onCancel={busy ? undefined : onClose} closable={!busy} maskClosable={!busy} destroyOnClose width={640}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: '6px 0' }}>
        <Space wrap style={{ justifyContent: 'center' }}>
          {game?.code && <Tag>{game.code}</Tag>}
          <Tag color={remainingQuota > 0 ? 'blue' : 'volcano'}>
            Còn {remainingQuota} / {game?.maxQuantity ?? 0} lượt
          </Tag>
          <Tag color={outOfUserPlays ? 'volcano' : 'purple'}>
            {maxPlaysPerUser === 0 ? 'Không giới hạn / người' : remainingUserPlays != null ? `Còn ${Math.max(0, remainingUserPlays)}/${maxPlaysPerUser} / người` : `Tối đa ${maxPlaysPerUser} / người`}
          </Tag>
        </Space>

        {validationReason && <Alert type="warning" showIcon message={validationReason} />}

        <Title level={5} style={{ margin: 0, textAlign: 'center' }}>
          {spinning ? 'Đang mở thẻ...' : revealed ? `Bạn lật trúng: ${playResult?.label || wonItem?.name || 'Phần thưởng'}` : 'Chọn 1 lá bài bất kỳ để lật nhận quà'}
        </Title>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
            gap: 12,
          }}>
          {cards.map((item, idx) => {
            const isPicked = pickedIndex === idx;
            const showFace = isPicked && revealed && Boolean(playResult);
            const faceColor = (showFace ? wonItem?.colorHex : null) || item.colorHex || '#b45309';

            return (
              <button
                key={`${item.id ?? 'card'}-${idx}`}
                type="button"
                disabled={!canFlip}
                onClick={() => handlePickCard(idx)}
                style={{
                  minHeight: 148,
                  padding: 14,
                  borderRadius: 14,
                  border: isPicked ? '2px solid #f59e0b' : '1px solid #e5e7eb',
                  background: showFace ? `linear-gradient(145deg, ${faceColor}, #78350f)` : 'linear-gradient(145deg, #292524, #44403c)',
                  color: '#ffffff',
                  cursor: canFlip ? 'pointer' : 'default',
                  opacity: !canFlip && !isPicked ? 0.72 : 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  boxShadow: isPicked ? '0 10px 24px rgba(217, 119, 6, 0.28)' : '0 4px 12px rgba(0, 0, 0, 0.08)',
                  transition: 'transform 0.25s ease, box-shadow 0.25s ease',
                  transform: showFace ? 'scale(1.02)' : 'scale(1)',
                }}>
                {showFace ? (
                  <>
                    <GiftOutlined style={{ fontSize: 26 }} />
                    <Text strong style={{ color: '#ffffff', textAlign: 'center' }}>
                      {playResult?.label || wonItem?.name || item.name}
                    </Text>
                    <Tag color="gold" style={{ marginInlineEnd: 0 }}>
                      {rewardBadge(wonItem ?? item)}
                    </Tag>
                  </>
                ) : (
                  <>
                    <QuestionOutlined style={{ fontSize: 26, color: '#fbbf24' }} />
                    <Text strong style={{ color: '#ffffff' }}>
                      {spinning && isPicked ? 'Đang lật...' : `Thẻ #${idx + 1}`}
                    </Text>
                    <Text style={{ color: '#d6d3d1', fontSize: 12 }}>{canFlip ? 'Nhấn để lật' : 'Đã khóa'}</Text>
                  </>
                )}
              </button>
            );
          })}
        </div>

        {items.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
            {items.map(item => (
              <Tag key={item.id} color={(item.quantity ?? 0) > 0 ? 'gold' : 'default'}>
                {item.name} (còn {item.quantity ?? 0})
              </Tag>
            ))}
          </div>
        )}

        <Space style={{ justifyContent: 'center' }}>
          <Button onClick={onClose} disabled={busy}>
            Đóng
          </Button>
          {pickedIndex !== null && !busy && remainingQuota > 0 && !outOfUserPlays && (
            <Button type="primary" onClick={handleResetDeck}>
              Lật lượt mới
            </Button>
          )}
        </Space>
      </div>
    </Modal>
  );
}

export default FlipCardModal;
