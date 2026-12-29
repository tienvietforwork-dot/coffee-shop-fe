import type { CustomerGroupStatus, PaymentScopeType, PromotionStatus, PromotionType, VoucherScope, VoucherSourceType, VoucherStatus } from '@/api/promotions';
export type OptionMeta = { label: string; color: string };
export type VoucherScopeIconKey = 'global' | 'coffee' | 'wallet' | 'car';
export type VoucherScopeMeta = OptionMeta & { backgroundColor: string; icon: VoucherScopeIconKey };
export function OptionsValue<T extends string>(values: Record<T, OptionMeta>) {
  return (Object.keys(values) as T[]).map(value => ({ value, label: values[value].label }));
}
export const PROMOTION_STATUS: Record<PromotionStatus, OptionMeta> = {
  DRAFT: { label: 'Nháp', color: 'default' },
  ACTIVE: { label: 'Đang hoạt động', color: 'green' },
  PAUSED: { label: 'Tạm dừng', color: 'gold' },
  ENDED: { label: 'Đã kết thúc', color: 'red' },
};
export const PROMOTION_TYPE: Record<PromotionType, OptionMeta> = {
  PERCENTAGE: { label: 'Giảm theo phần trăm', color: 'volcano' },
  FIXED_AMOUNT: { label: 'Giảm số tiền cố định', color: 'cyan' },
  SPECIAL: { label: 'Giảm theo số tiền đặc biệt', color: 'yellow' },
};
export const PROMOTION_TYPE_FILTER = OptionsValue(PROMOTION_TYPE);
export const VOUCHER_SCOPE: Record<VoucherScope, VoucherScopeMeta> = {
  ALL: { label: 'Tất cả', color: 'blue', backgroundColor: '#1677ff', icon: 'global' },
  COFFEE: { label: 'Coffee', color: 'orange', backgroundColor: '#fa8c16', icon: 'coffee' },
  PAYMENT: { label: 'Thanh toán', color: 'gold', backgroundColor: '#d4b106', icon: 'wallet' },
  FREE_SHIP: { label: 'Miễn phí vận chuyển', color: 'green', backgroundColor: '#52c41a', icon: 'car' },
};
export const VOUCHER_SCOPE_FILTER = OptionsValue(VOUCHER_SCOPE);
export const PAYMENT_SCOPE_LABELS: Record<PaymentScopeType, string> = { CASH: 'Tiền mặt', BANK_TRANSFER: 'Chuyển khoản', E_WALLET: 'Ví điện tử', CARD: 'Thẻ' };
export const CUSTOMER_GROUP: Record<CustomerGroupStatus, OptionMeta> = { ALL: { label: 'Tất cả khách hàng', color: 'blue' }, CUSTOMER_GROUP: { label: 'Nhóm khách hàng', color: 'purple' } };
export const CUSTOMER_GROUP_FILTER = (groups: readonly { id: number; name: string }[] = []) => [...OptionsValue(CUSTOMER_GROUP), ...groups.map(group => ({ value: `group:${group.id}`, label: group.name }))];
export const VOUCHER_STATUS: Record<VoucherStatus, OptionMeta> = {
  UNISSUED: { label: 'Chưa phát hành', color: 'default' },
  ISSUED: { label: 'Đã phát hành', color: 'blue' },
  USED: { label: 'Đã sử dụng', color: 'green' },
  EXPIRED: { label: 'Hết hạn', color: 'default' },
  REVOKED: { label: 'Đã thu hồi', color: 'red' },
  ENDED: { label: 'Đã kết thúc', color: 'volcano' },
};
export const VOUCHER_STATUS_FILTER = OptionsValue(VOUCHER_STATUS);
export const VOUCHER_SOURCE_TYPE: Record<VoucherSourceType, OptionMeta> = {
  COMPENSATION: { label: 'Bồi thường', color: 'orange' },
  GIFTED: { label: 'Tặng', color: 'magenta' },
  ISSUED: { label: 'Phát hành', color: 'blue' },
  REDEEMED: { label: 'Đổi thưởng', color: 'green' },
  MINI_GAME: { label: 'Mini game', color: 'gold' },
};
export const VOUCHER_SOURCE_TYPE_FILTER = OptionsValue(VOUCHER_SOURCE_TYPE);
