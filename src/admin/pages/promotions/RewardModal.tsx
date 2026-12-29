import { Button, Modal, Result, Space, Tag, Typography, message } from 'antd';
import { CopyOutlined, GiftOutlined, LockOutlined, SmileOutlined } from '@ant-design/icons';

import type { MiniGamePlayResponse } from '@/api/promotions';

const { Paragraph, Text } = Typography;

export type RewardModalProps = {
  open: boolean;
  result: MiniGamePlayResponse | null;
  errorMessage?: string | null;
  errorStatus?: number | null;
  canPlayAgain?: boolean;
  onPlayAgain?: () => void;
  onClose: () => void;
};

function resolveErrorMeta(status?: number | null, rawMessage?: string | null) {
  const msg = (rawMessage ?? '').trim();

  if (status === 401) {
    return {
      status: 'warning' as const,
      title: 'Cần đăng nhập để nhận thưởng',
      subTitle: msg || 'Vui lòng đăng nhập tài khoản khách hàng trước khi tham gia mini game.',
      icon: <LockOutlined style={{ color: '#d97706' }} />,
    };
  }

  if (status === 403) {
    return {
      status: 'error' as const,
      title: 'Không đủ quyền tham gia',
      subTitle: msg || 'Tài khoản hiện tại không có quyền chơi mini game này (403 Forbidden).',
      icon: <LockOutlined style={{ color: '#dc2626' }} />,
    };
  }

  if (status === 409) {
    return {
      status: 'warning' as const,
      title: 'Không thể chơi lượt này',
      subTitle: msg || 'Mini game đã hết lượt hoặc phần thưởng đã hết.',
      icon: undefined,
    };
  }

  return {
    status: 'error' as const,
    title: 'Xử lý lượt chơi thất bại',
    subTitle: msg || 'Đã xảy ra lỗi khi nhận kết quả. Vui lòng thử lại.',
    icon: undefined,
  };
}

export function RewardModal({ open, result, errorMessage, errorStatus, canPlayAgain = false, onPlayAgain, onClose }: RewardModalProps) {
  const trimmedError = (errorMessage ?? '').trim();
  const hasError = errorStatus != null || trimmedError.length > 0;
  const rewardType = result?.rewardType ?? 'NONE';

  const handleCopy = async () => {
    if (!result?.voucherCode) return;
    try {
      await navigator.clipboard.writeText(result.voucherCode);
      message.success('Đã sao chép mã voucher');
    } catch {
      message.warning('Không thể tự động sao chép');
    }
  };

  const renderContent = () => {
    if (hasError) {
      const meta = resolveErrorMeta(errorStatus, trimmedError);
      return <Result status={meta.status} icon={meta.icon} title={meta.title} subTitle={meta.subTitle} extra={errorStatus != null ? <Tag color="error">HTTP {errorStatus}</Tag> : null} />;
    }

    if (!result) {
      return <Result status="info" title="Chưa có kết quả" subTitle="Hãy hoàn tất lượt chơi để xem phần thưởng." />;
    }

    if (rewardType === 'VOUCHER') {
      return (
        <Result
          status="success"
          icon={<GiftOutlined style={{ color: '#16a34a' }} />}
          title="Chúc mừng! Bạn trúng Voucher"
          subTitle={result.label || 'Voucher đã được lưu vào tài khoản của bạn.'}
          extra={
            <Space direction="vertical" align="center" size={10}>
              {result.voucherCode && (
                <Space>
                  <Tag color="green" style={{ fontSize: 16, padding: '6px 14px', marginInlineEnd: 0 }}>
                    {result.voucherCode}
                  </Tag>
                  <Button icon={<CopyOutlined />} onClick={handleCopy}>
                    Copy mã
                  </Button>
                </Space>
              )}
              {typeof result.remainingPoints === 'number' && <Text type="secondary">Điểm hiện tại: {result.remainingPoints}</Text>}
            </Space>
          }
        />
      );
    }

    if (rewardType === 'POINTS') {
      const points = Number(result.pointsAmount ?? 0);
      return (
        <Result
          status={points > 0 ? 'success' : 'info'}
          title={points > 0 ? `Chúc mừng! +${points} điểm` : 'Đã ghi nhận lượt chơi'}
          subTitle={result.label || 'Điểm đã được cộng vào tài khoản.'}
          extra={
            typeof result.remainingPoints === 'number' ? (
              <Tag color="gold" style={{ fontSize: 14, padding: '4px 12px' }}>
                Tổng điểm: {result.remainingPoints}
              </Tag>
            ) : null
          }
        />
      );
    }

    return (
      <Result
        status="info"
        icon={<SmileOutlined style={{ color: '#d97706' }} />}
        title="Chúc bạn may mắn lần sau!"
        subTitle={result.label || 'Lượt này chưa có quà, thử lại ở lượt tiếp theo nhé.'}
        extra={
          typeof result.remainingPoints === 'number' ? (
            <Paragraph type="secondary" style={{ marginBottom: 0 }}>
              Điểm hiện tại: <Text strong>{result.remainingPoints}</Text>
            </Paragraph>
          ) : null
        }
      />
    );
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      centered
      destroyOnClose
      width={460}
      footer={
        <Space>
          <Button onClick={onClose}>Đóng</Button>
          {!hasError && canPlayAgain && onPlayAgain && (
            <Button
              type="primary"
              onClick={() => {
                onClose();
                onPlayAgain();
              }}>
              Quay tiếp
            </Button>
          )}
        </Space>
      }>
      {renderContent()}
    </Modal>
  );
}

export default RewardModal;
