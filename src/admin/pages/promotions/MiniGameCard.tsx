import { Button, Card, Space, Tag, Typography } from 'antd';
import { PlayCircleOutlined } from '@ant-design/icons';

import type { MiniGameResponse } from '@/api/promotions';

const { Paragraph, Text } = Typography;

export type MiniGameCardProps = {
  game: MiniGameResponse;
  maxPlaysPerUser?: number | null;
  onOpen: (game: MiniGameResponse) => void;
};

export function MiniGameCard({ game, maxPlaysPerUser: maxPlaysPerUserProp, onOpen }: MiniGameCardProps) {
  const isFlipCard = game.gameType === 'FLIP_CARD';
  const remainingQuota = Math.max(0, (game.maxQuantity ?? 0) - (game.quantity ?? 0));
  const maxPlaysPerUser = maxPlaysPerUserProp ?? game.maxPlaysPerUser ?? 1;
  const remainingUserPlays = game.remainingUserPlays ?? null;
  const outOfUserPlays = maxPlaysPerUser > 0 && remainingUserPlays != null && remainingUserPlays <= 0;
  const isActive = String(game.status ?? '').toUpperCase() === 'ACTIVE';
  const description = (game as MiniGameResponse & { description?: string }).description;

  return (
    <Card
      size="small"
      style={{ borderRadius: 14, border: '1px solid #ece5dc' }}
      styles={{
        header: {
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          padding: '10px 14px',
        },
        body: {
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          padding: '12px 14px',
        },
      }}
      title={
        <Space size={6} wrap style={{ minWidth: 0 }}>
          <Text strong ellipsis style={{ maxWidth: 190 }}>
            {game.name}
          </Text>
          <Tag color={isFlipCard ? 'amber' : 'gold'} style={{ marginInlineEnd: 0 }}>
            {isFlipCard ? 'Lật thẻ' : 'Vòng quay'}
          </Tag>
        </Space>
      }
      extra={
        <Space size={4} wrap>
          <Tag color={remainingQuota > 0 ? 'blue' : 'volcano'} style={{ marginInlineEnd: 0 }}>
            {remainingQuota}/{game.maxQuantity ?? 0}
          </Tag>
          <Tag color={outOfUserPlays ? 'volcano' : 'purple'} style={{ marginInlineEnd: 0 }}>
            {maxPlaysPerUser === 0 ? '∞' : remainingUserPlays != null ? ` Còn: ${Math.max(0, remainingUserPlays)}/${maxPlaysPerUser} lượt` : `${maxPlaysPerUser}`}
          </Tag>
        </Space>
      }>
      <Paragraph type="secondary" ellipsis={{ rows: 2 }} style={{ marginBottom: 0, fontSize: 13 }}>
        {description || (isFlipCard ? 'Chọn 1 trong 3 thẻ ẩn để nhận quà.' : 'Quay vòng may mắn để nhận voucher hoặc điểm.')}
      </Paragraph>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 2 }}>
        <Text type="secondary" style={{ fontSize: 12 }}>
          Mã: {game.code}
        </Text>
        <Button size="small" type="primary" icon={<PlayCircleOutlined />} disabled={!isActive || remainingQuota <= 0 || outOfUserPlays} onClick={() => onOpen(game)}>
          {outOfUserPlays ? 'Hết lượt' : 'Chơi ngay'}
        </Button>
      </div>
    </Card>
  );
}

export default MiniGameCard;
