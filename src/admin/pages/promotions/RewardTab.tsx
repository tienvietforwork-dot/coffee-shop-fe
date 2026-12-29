import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App, Button, Card, Empty, Progress, Tag } from 'antd';
import { useOutletContext } from 'react-router-dom';
import { promotionsApi } from '@/api/promotions';
import { accountApi } from '@/api/auth';
import { errorMessage } from '@/api/client';
import { date, money } from '@/lib/format';
import { ServiceGate } from '@/admin/components/ServiceGate';
import { useAuthStore } from '@/store/authStore';
import { usePerm, P } from '@/lib/perm';

type OrderLike = {
  status?: string;
  orderedAt?: string;
  createdAt?: string;
  completedAt?: string;
  totalAmount?: number | string | null;
};

type AccountProfileCache = {
  loyaltyPoints?: number;
  [key: string]: unknown;
};

export interface RewardsTabProps {
  onRedeemed?: (code?: string) => void;
  /** Bật khi nhúng bên trong Drawer/VoucherPicker để giảm padding, cỡ chữ và tránh tràn ngang */
  compact?: boolean;
}

function toNumber(val: unknown): number {
  const n = Number(val ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function progressPercent(current: number, required: number) {
  if (required <= 0) return 100;
  return Math.min(Math.round((current / required) * 100), 100);
}

function progressColor(percent: number) {
  const colors = ['#ff4d4f', '#ff7a45', '#ffa940', '#ffc53d', '#fadb14', '#a0d911', '#7cb305', '#52c41a', '#389e0d', '#237804', '#135200'];
  return colors[Math.floor(Math.min(Math.max(percent, 0), 100) / 10)];
}

function parseTimestamp(value?: string): number {
  if (!value) return NaN;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : NaN;
}

function completedOrdersInWindow(orders: OrderLike[], startDate?: string, endDate?: string) {
  const start = parseTimestamp(startDate);
  const end = parseTimestamp(endDate);

  return orders.filter(order => {
    if (order.status !== 'COMPLETED') return false;
    const orderTime = parseTimestamp(order.completedAt ?? order.orderedAt ?? order.createdAt);
    if (!Number.isFinite(orderTime)) return true;
    if (Number.isFinite(start) && orderTime < start) return false;
    if (Number.isFinite(end) && orderTime > end) return false;
    return true;
  });
}

export function RewardsTab({ onRedeemed, compact = false }: RewardsTabProps) {
  const { isAuthenticated } = useAuthStore();
  const { can } = usePerm();
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const outletContext = useOutletContext<{ openAuth?: () => void } | null>();
  const openAuth = outletContext?.openAuth;

  const canViewAccount = isAuthenticated && can(P.ACCOUNT);

  const profile = useQuery({
    queryKey: ['account'],
    queryFn: accountApi.profile,
    enabled: canViewAccount,
    refetchInterval: 30_000,
  });

  const orders = useQuery<OrderLike[]>({
    queryKey: ['account-orders'],
    queryFn: async () => {
      const res = await accountApi.orders();
      return Array.isArray(res) ? (res as OrderLike[]) : [];
    },
    enabled: canViewAccount,
    refetchInterval: 30_000,
  });

  const {
    data: templates = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ['available-voucher-templates'],
    queryFn: () => promotionsApi.availableVoucherTemplates(),
    retry: false,
    refetchInterval: 30_000,
  });

  const redeem = useMutation({
    mutationFn: (templateId: number) => promotionsApi.redeemVoucherTemplate(templateId),
    onSuccess: (voucher, templateId) => {
      message.success(`Đổi voucher thành công${voucher?.code ? `: ${voucher.code}` : ''}`);
      const template = templates.find(item => item.id === templateId);
      if (template) {
        queryClient.setQueryData<AccountProfileCache | undefined>(['account'], account =>
          account
            ? {
                ...account,
                loyaltyPoints: Math.max(0, toNumber(account.loyaltyPoints) - toNumber(template.requiredPoints)),
              }
            : account,
        );
      }
      queryClient.invalidateQueries({ queryKey: ['account'] });
      queryClient.invalidateQueries({ queryKey: ['account-vouchers'] });
      queryClient.invalidateQueries({ queryKey: ['account-points'] });
      queryClient.invalidateQueries({ queryKey: ['available-voucher-templates'] });
      queryClient.invalidateQueries({ queryKey: ['voucher-options'] });
      onRedeemed?.(voucher?.code);
    },
    onError: e => message.error(errorMessage(e)),
  });

  const currentPoints = toNumber(profile.data?.loyaltyPoints);

  return (
    <ServiceGate module="Khuyến mãi" loading={isLoading} error={error}>
      {templates.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Hiện chưa có voucher khả dụng" style={{ padding: compact ? '16px 0' : '40px 0', fontSize: compact ? 12 : undefined }} />
      ) : (
        <div style={{ display: 'grid', gap: compact ? 8 : 12 }}>
          {templates.map(template => {
            const orderType = template.orderType ?? 'ALL';
            const periodCompletedOrders = completedOrdersInWindow(orders.data ?? [], template.startDate, template.endDate);
            const periodTotalAmount = periodCompletedOrders.reduce((total, order) => total + toNumber(order.totalAmount), 0);
            const requiredCount = Math.max(0, toNumber(template.completedOrderCount));
            const requiredAmount = Math.max(0, toNumber(template.minOrderAmount));
            const requiredPoints = Math.max(0, toNumber(template.requiredPoints));
            const qualifyingOrderCount = periodCompletedOrders.filter(order => toNumber(order.totalAmount) >= requiredAmount).length;

            const meetsOrderRequirement =
              orderType === 'ALL' ||
              (orderType === 'COUNT' && periodCompletedOrders.length >= requiredCount) ||
              (orderType === 'AMOUNT' && periodTotalAmount >= requiredAmount) ||
              (orderType === 'COUNT_AMOUNT' && qualifyingOrderCount >= requiredCount);

            const hasOrderRequirement = orderType !== 'ALL';
            const hasEnoughPoints = currentPoints >= requiredPoints;
            const redeemedQuantity = toNumber(template.redeemedQuantity);
            const maxQuantity = toNumber(template.maxQuantity);
            const reachedPersonalLimit = maxQuantity > 0 && redeemedQuantity >= maxQuantity;
            const reachedVoucherLimit = template.voucherMaxQuantity != null && toNumber(template.voucherMaxQuantity) > 0 && toNumber(template.voucherQuantity) >= toNumber(template.voucherMaxQuantity);

            let redemptionUnavailableReason = '';
            if (reachedVoucherLimit) {
              redemptionUnavailableReason = 'Voucher đã hết';
            } else if (reachedPersonalLimit) {
              redemptionUnavailableReason = 'Bạn đã hết lượt đổi voucher';
            } else if (!hasEnoughPoints) {
              redemptionUnavailableReason = 'Không đủ điểm';
            }

            const canRedeem = canViewAccount && !!profile.data && !reachedPersonalLimit && !reachedVoucherLimit && hasEnoughPoints && meetsOrderRequirement && (!hasOrderRequirement || orders.isSuccess);

            const redeemButtonText = !isAuthenticated
              ? 'Đăng nhập để đổi'
              : !canViewAccount
                ? 'Chỉ dành cho khách hàng'
                : profile.isLoading
                  ? 'Đang tải tài khoản...'
                  : !profile.data
                    ? 'Không tải được tài khoản'
                    : hasOrderRequirement && orders.isLoading
                      ? 'Đang tải điều kiện...'
                      : hasOrderRequirement && orders.isError
                        ? 'Không tải được điều kiện'
                        : redemptionUnavailableReason
                          ? redemptionUnavailableReason
                          : !meetsOrderRequirement
                            ? 'Chưa đủ điều kiện'
                            : 'Đổi voucher';

            const countAmountPct = progressPercent(qualifyingOrderCount, requiredCount);
            const countPct = progressPercent(periodCompletedOrders.length, requiredCount);
            const amountPct = progressPercent(periodTotalAmount, requiredAmount);

            return (
              <Card
                key={template.id}
                className="g-panel"
                size="small"
                title={template.name}
                extra={
                  <Tag color="gold" style={{ margin: 0, fontSize: compact ? 11 : 12 }}>
                    {requiredPoints} điểm
                  </Tag>
                }
                styles={{
                  header: {
                    padding: compact ? '8px 12px' : '10px 14px',
                    minHeight: 'unset',
                    fontSize: compact ? 13 : 14,
                  },
                  body: {
                    padding: compact ? 12 : 14,
                    fontSize: compact ? 12 : 13,
                  },
                }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ fontSize: compact ? 12.5 : 13.5 }}>
                    <strong>{template.voucherName || 'Voucher'}</strong>
                    {template.voucherCode ? (
                      <span className="g-muted" style={{ marginLeft: 6 }}>
                        ({template.voucherCode})
                      </span>
                    ) : null}
                  </div>
                  {maxQuantity > 0 && (
                    <span className="g-muted" style={{ fontSize: compact ? 11 : 12 }}>
                      Đã đổi: {redeemedQuantity}/{maxQuantity}
                    </span>
                  )}
                </div>

                <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
                  {orderType === 'ALL' && (
                    <div className="g-muted" style={{ fontSize: compact ? 11.5 : 12.5 }}>
                      Điều kiện: Không yêu cầu đơn hàng · Điểm hiện có: {currentPoints}
                    </div>
                  )}

                  {orderType === 'COUNT_AMOUNT' && (
                    <div>
                      <div className="g-muted" style={{ marginBottom: 4, fontSize: compact ? 11.5 : 12.5 }}>
                        Hoàn thành {qualifyingOrderCount}/{requiredCount} đơn có giá trị {money(requiredAmount)} trở lên
                      </div>
                      <Progress percent={countAmountPct} strokeColor={progressColor(countAmountPct)} size="small" />
                    </div>
                  )}

                  {orderType === 'COUNT' && (
                    <div>
                      <div className="g-muted" style={{ marginBottom: 4, fontSize: compact ? 11.5 : 12.5 }}>
                        Hoàn thành số đơn: {periodCompletedOrders.length}/{requiredCount}
                      </div>
                      <Progress percent={countPct} strokeColor={progressColor(countPct)} size="small" />
                    </div>
                  )}

                  {orderType === 'AMOUNT' && (
                    <div>
                      <div className="g-muted" style={{ marginBottom: 4, fontSize: compact ? 11.5 : 12.5 }}>
                        Tổng giá trị mua: {money(periodTotalAmount)}/{money(requiredAmount)}
                      </div>
                      <Progress percent={amountPct} strokeColor={progressColor(amountPct)} size="small" />
                    </div>
                  )}
                </div>

                <div className="g-muted" style={{ marginTop: 8, fontSize: compact ? 11.5 : 12.5 }}>
                  Thời hạn: {date(template.startDate)} – {date(template.endDate)}
                </div>

                <Button
                  type="primary"
                  size={compact ? 'small' : 'middle'}
                  block={compact}
                  style={{ marginTop: 10, fontSize: compact ? 12 : 13 }}
                  disabled={isAuthenticated && (!canRedeem || redeem.isPending)}
                  loading={redeem.isPending && redeem.variables === template.id}
                  onClick={() => {
                    if (isAuthenticated) {
                      redeem.mutate(template.id);
                    } else if (openAuth) {
                      openAuth();
                    } else {
                      message.info('Vui lòng đăng nhập để đổi voucher');
                    }
                  }}>
                  {redeemButtonText}
                </Button>
              </Card>
            );
          })}
        </div>
      )}
    </ServiceGate>
  );
}

export default RewardsTab;
