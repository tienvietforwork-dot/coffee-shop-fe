import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Drawer, Empty, Input, Tabs } from 'antd';
import { CheckCircleFilled, GiftOutlined, RightOutlined, StarOutlined, TagOutlined } from '@ant-design/icons';
import { estimateDiscounts, useVoucherOptions, type VoucherOption } from './voucherOptions';
import { useAuthStore } from '@/store/authStore';
import { date, money } from '@/lib/format';
import { voucherLabel, voucherOff } from '@/lib/voucher';
import { RewardsTab } from '@/admin/pages/promotions/RewardTab';
import MegaSaverTab from '@/admin/pages/promotions/MegaSaverTab';

type PickerTab = 'voucher' | 'mega' | 'points';

/**
 * Checkout row "Voucher & khuyến mãi" + a sheet with 3 tabs:
 * 1. Voucher (nhập mã + chọn voucher khả dụng)
 * 2. Siêu khuyến mãi (khuyến mãi cửa hàng / đơn lớn)
 * 3. Đổi điểm thưởng (nhúng trực tiếp RewardsTab)
 */
export function VoucherPicker({ subtotal, applied, voucherDiscount, onApply, }: {
  subtotal: number;
  /** code currently applied to the quote */
  applied?: string;
  /** order promotion the quote applied, if any */
  promotionName?: string;
  voucherDiscount?: number;
  onApply: (code?: string) => void;
}) {
  const queryClient = useQueryClient();
  const authUser = useAuthStore(s => s.user);
  const customerId = authUser?.customerId;
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PickerTab>('voucher');
  const [picked, setPicked] = useState<string | undefined>(applied);
  const [typed, setTyped] = useState('');
  const { vouchers, promotions } = useVoucherOptions();
  useEffect(() => { if (open) { setPicked(applied); setTyped(''); setActiveTab('voucher'); } }, [open, applied]);
  const missing = (min?: number) => Math.max(0, (min ?? 0) - subtotal);
  const afterPromotion = estimateDiscounts(subtotal, promotions, []).afterPromotion;
  const off = (v: VoucherOption) => (missing(v.minOrderValue) > 0 ? 0 : voucherOff(v, afterPromotion));
  const sortedVouchers = useMemo(() => [...vouchers].sort((a, b) => Number(missing(a.minOrderValue) > 0) - Number(missing(b.minOrderValue) > 0) || off(b) - off(a)), [vouchers, subtotal, afterPromotion]);
  const megaPromotions = useMemo( () => [...promotions].sort((a, b) => { const aOff = Number(a.discountPercent ?? 0); const bOff = Number(b.discountPercent ?? 0); return bOff - aOff || Number(missing(a.minOrderAmount) > 0) - Number(missing(b.minOrderAmount) > 0); }), [promotions, subtotal], );
  const best = sortedVouchers.length && off(sortedVouchers[0]) > 0 ? sortedVouchers[0].code : undefined;
  const confirm = (code?: string) => { onApply(code); setOpen(false); };
  return (
    <>
      <button type="button" className="g-voucher-row" onClick={() => setOpen(true)}> <TagOutlined /> <span className="g-voucher-row-label">Voucher & khuyến mãi</span> <span className="g-voucher-row-value"> {applied ? ( <b> {applied} {voucherDiscount ? ` · -${money(voucherDiscount)}` : ''} </b> ) : vouchers.length ? ( `${vouchers.length} voucher` ) : ( 'Chọn hoặc nhập mã' )} </span> <RightOutlined /> </button>
      <Drawer open={open} onClose={() => setOpen(false)} placement="right" width={480} className="g-drawer" title="Voucher & khuyến mãi" footer={ <div className="g-voucher-foot"> <button type="button" className="g-btn-ghost" onClick={() => confirm(undefined)} disabled={!applied && !picked}> Bỏ chọn </button> <button type="button" className="g-cta" onClick={() => confirm(picked)}> Đồng ý </button> </div> }>
        <Tabs
          activeKey={activeTab}
          onChange={key => setActiveTab(key as PickerTab)}
          items={[
            {
              key: 'voucher',
              label: ( <span> <TagOutlined /> Voucher ({sortedVouchers.length}) </span> ),
              children: (
                <>
                  <div className="g-voucher"> <Input placeholder="Nhập mã voucher" value={typed} onChange={e => setTyped(e.target.value.toUpperCase().trim())} onPressEnter={() => typed && confirm(typed)} /> <button type="button" className="g-btn-ghost" disabled={!typed} onClick={() => confirm(typed)}> Áp dụng </button> </div>
                  <div className="g-offer-title">Voucher của bạn</div>
                  {!sortedVouchers.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có voucher — nhập mã ở trên nếu bạn có" />}
                  {sortedVouchers.map(v => {
                    const need = missing(v.minOrderValue);
                    const sel = picked === v.code;
                    return (
                      <button type="button" key={v.code} disabled={need > 0} onClick={() => setPicked(sel ? undefined : v.code)} className={`g-offer ${need > 0 ? 'is-off' : ''} ${sel ? 'is-picked' : ''}`}>
                        <div className="g-offer-badge">{voucherLabel(v)}</div>
                        <div className="g-offer-body"> <b>{v.code}</b> <span> {v.minOrderValue ? `Đơn từ ${money(v.minOrderValue)}` : 'Mọi đơn hàng'} {v.expiresAt ? ` · HSD ${date(v.expiresAt)}` : ''} </span> {need > 0 ? ( <em>Mua thêm {money(need)} để dùng</em> ) : ( <em className={v.code === best ? 'is-on' : ''}> Giảm {money(off(v))} cho đơn này {v.code === best ? ' · giảm nhiều nhất' : ''} </em> )} </div>
                        <span className={`g-offer-radio ${sel ? 'is-on' : ''}`} />
                      </button>
                    ); })} </> ), },
            { key: 'mega', label: ( <span> <GiftOutlined /> Gói tiết kiệm ({megaPromotions.length}) </span> ), children: <MegaSaverTab />, },
            { key: 'points', label: ( <span> <StarOutlined /> Đổi điểm thưởng </span> ), children: !customerId ? ( <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Đăng nhập tài khoản thành viên để xem và đổi điểm thưởng" /> ) : ( <RewardsTab onRedeemed={code => { queryClient.invalidateQueries({ queryKey: ['voucher-options'] }); if (code) setPicked(code); setActiveTab('voucher'); }} /> ), },
          ]} /> </Drawer>
    </>
  );
}
