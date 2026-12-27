import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Empty, Skeleton, message } from 'antd';
import { GiftOutlined } from '@ant-design/icons';
import { promotionsApi, type VoucherBundle, type VoucherBundleItem } from '@/api/promotions';
import { errorMessage } from '@/api/client';
import { money } from '@/lib/format';
import { useAuthStore } from '@/store/authStore';
export interface MegaSaverTabProps { compact?: boolean; onSelectBundle?: (bundle: VoucherBundle) => void; onBuyBundle?: (bundle: VoucherBundle) => void; onRegisterBundle?: (bundle: VoucherBundle) => void; onRegisteredBundle?: (bundle: VoucherBundle) => void; buyingBundleId?: number | null; }
function formatItemLabel(item: VoucherBundleItem): string { const name = item.voucherName || item.voucherCode || `Voucher #${item.voucherId}`; const value = Number(item.voucherDiscountValue ?? 0); const maxValue = Number(item.voucherMaxOrderValue ?? 0); return value > 0 ? `${name} (Giảm ${money(value)}, Tối đa ${money(maxValue)})` : name; }
export default function MegaSaverTab({ compact = false, onSelectBundle, onBuyBundle, onRegisterBundle, onRegisteredBundle, buyingBundleId = null }: MegaSaverTabProps) {
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuthStore();
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [msgApi, contextHolder] = message.useMessage();
  const { data: bundles = [], isLoading, error, refetch, } = useQuery({ queryKey: ['available-voucher-bundles'], queryFn: () => promotionsApi.availableVoucherBundles(), enabled: isAuthenticated, retry: false, refetchInterval: 30_000, });
  const registerMutation = useMutation({ mutationFn: (bundle: VoucherBundle) => { if (bundle.id === undefined) { return Promise.reject(new Error('ID gói voucher không hợp lệ')); } return promotionsApi.registerVoucherBundle(bundle.id); }, onSuccess: async (updatedBundle, bundle) => { msgApi.success(`Đã đăng ký gói "${bundle.name}"`); await Promise.all([ queryClient.invalidateQueries({ queryKey: ['available-voucher-bundles'] }), queryClient.invalidateQueries({ queryKey: ['voucher-bundles'] }), queryClient.invalidateQueries({ queryKey: ['my-vouchers'] }), queryClient.invalidateQueries({ queryKey: ['customer-vouchers'] }), ]); onRegisteredBundle?.(updatedBundle); }, onError: (err, bundle) => { msgApi.error(errorMessage(err, `Không thể đăng ký gói "${bundle.name}"`)); }, });
  if (!isAuthenticated) { return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Vui lòng đăng nhập để xem các gói Siêu tiết kiệm dành cho bạn" className="g-mega-empty" />; }
  if (isLoading) { return ( <div className={compact ? 'g-be-list is-compact' : 'g-be-list'}> <Skeleton active paragraph={{ rows: 3 }} /> <Skeleton active paragraph={{ rows: 3 }} /> </div> ); }
  if (error) { return ( <Alert type="warning" showIcon message="Không thể tải gói Siêu tiết kiệm" description={errorMessage(error)} action={ <Button size="small" onClick={() => refetch()}> Thử lại </Button> } /> ); }
  if (bundles.length === 0) { return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Hiện chưa có gói Siêu tiết kiệm khả dụng" className="g-mega-empty" />; }
  const externalRegister = onRegisterBundle ?? onBuyBundle;
  const activeRegisteringId = registerMutation.isPending ? (registerMutation.variables?.id ?? null) : buyingBundleId;
  const toggleExpand = (key: string) => { setExpandedIds(prev => ({ ...prev, [key]: !prev[key] })); };
  const handleClickRegister = (bundle: VoucherBundle) => { if (externalRegister) { externalRegister(bundle); return; } registerMutation.mutate(bundle); };
  return (
    <div className={compact ? 'g-be-list is-compact' : 'g-be-list'}> {contextHolder}
      {bundles.map((bundle, index) => {
        const items = bundle.voucherBundleItems ?? bundle.voucherBundleItem ?? [];
        const remaining = bundle.maxQuantity > 0 ? Math.max(0, bundle.maxQuantity - (bundle.quantity ?? 0)) : null;
        const soldOut = remaining !== null && remaining <= 0;
        const bundleKey = String(bundle.id ?? `${bundle.code}-${index}`);
        const counterOnly = !externalRegister && bundle.price > 0; // gói có phí: trả tiền tại quầy, nhân viên đăng ký
        const isBuying = activeRegisteringId != null && bundle.id === activeRegisteringId;
        const isExpanded = Boolean(expandedIds[bundleKey]);
        const primaryItem = items[0];
        const extraItems = items.slice(1);
        const hasMoreItems = extraItems.length > 0;
        return (
          <article key={bundleKey} className="g-be-card">
            <div className="g-be-head"> <div className="g-be-icon"> <GiftOutlined /> </div> <h4 className="g-be-title">{bundle.name}</h4> </div>
            <div className="g-be-submeta"> <div className="g-be-value-line"> <span>Trị giá đến</span> <strong className="g-be-value-green">{money(bundle.bundleValue)}</strong> <span className="g-be-dot">•</span> <span>{bundle.validDays} ngày</span> </div> {hasMoreItems ? ( <button type="button" className="g-be-more-link" onClick={() => toggleExpand(bundleKey)}> {isExpanded ? 'Thu gọn' : 'Xem thêm'} </button> ) : ( onSelectBundle && ( <button type="button" className="g-be-more-link" onClick={() => onSelectBundle(bundle)}> Chi tiết </button> ) )} </div>
            {primaryItem && ( <div className="g-be-item-row"> <span className="g-be-item-text">{formatItemLabel(primaryItem)}</span> <span className="g-be-qty-badge">x{primaryItem.quantityPerBundle}</span> </div> )} {isExpanded && extraItems.length > 0 && ( <div className="g-be-extra-items"> {extraItems.map((item, idx) => ( <div key={item.id ?? `${item.voucherId}-${idx}`} className="g-be-item-row"> <span className="g-be-item-text">{formatItemLabel(item)}</span> <span className="g-be-qty-badge">x{item.quantityPerBundle}</span> </div> ))} </div> )}
            <div className="g-be-footer"> <div className="g-be-price">{money(bundle.price)}</div> <button type="button" className="g-be-register-btn" disabled={soldOut || isBuying || counterOnly} onClick={() => handleClickRegister(bundle)}> {isBuying ? 'Đang xử lý...' : soldOut ? 'Hết gói' : counterOnly ? 'Mua tại quầy' : 'Đăng ký'} </button> </div>
          </article>
        );
      })}
    </div>
  );
}
