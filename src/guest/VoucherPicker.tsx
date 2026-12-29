import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Drawer, Empty, Input, Tabs } from 'antd';
import { GiftOutlined, RightOutlined, StarOutlined, TagOutlined } from '@ant-design/icons';
import { estimateDiscounts, useVoucherOptions, type VoucherOption } from './voucherOptions';
import { useAuthStore } from '@/store/authStore';
import { date, money } from '@/lib/format';
import { voucherLabel, voucherOff } from '@/lib/voucher';
import { RewardsTab } from '@/admin/pages/promotions/RewardTab';
import MegaSaverTab from '@/admin/pages/promotions/MegaSaverTab';
import { promotionsApi } from '@/api/promotions';

type PickerTab = 'voucher' | 'mega' | 'points';
type GroupedVoucherOption = VoucherOption & { count: number; codes: string[]; };

export function VoucherPicker({ subtotal, applied, voucherDiscount, onApply }: { subtotal: number; applied?: string; promotionName?: string; voucherDiscount?: number; onApply: (code?: string) => void }) {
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
  const { data: availableBundles = [] } = useQuery({ queryKey: ['available-voucher-bundles'], queryFn: () => promotionsApi.availableVoucherBundles(), enabled: open && Boolean(authUser), retry: false, });
  const best = sortedVouchers.length && off(sortedVouchers[0]) > 0 ? sortedVouchers[0].code : undefined;
  const groupedVouchers = useMemo<GroupedVoucherOption[]>(() => {
    const map = new Map<string, GroupedVoucherOption>();

    for (const v of sortedVouchers) {
      const groupKey = [voucherLabel(v), v.minOrderValue ?? 0, v.discountType ?? '', v.discountValue ?? ''].join('|');
      const existing = map.get(groupKey);
      if (!existing) { map.set(groupKey, { ...v, count: 1, codes: [v.code], }); } else { existing.count += 1; existing.codes.push(v.code); if (v.code === best) { existing.code = v.code; } if (v.expiresAt && (!existing.expiresAt || v.expiresAt > existing.expiresAt)) { existing.expiresAt = v.expiresAt; } }
    }

    return Array.from(map.values());
  }, [sortedVouchers, best]);

  const confirm = (code?: string) => { onApply(code); setOpen(false); };

  return (
    <>
      <button type="button" className="g-voucher-row" onClick={() => setOpen(true)}>
        <TagOutlined />
        <span className="g-voucher-row-label">Voucher & khuyến mãi</span>
        <span className="g-voucher-row-value">
          {applied ? ( <b> {applied} {voucherDiscount ? ` · -${money(voucherDiscount)}` : ''} </b> ) : groupedVouchers.length ? ( `${groupedVouchers.length} voucher` ) : ( 'Chọn hoặc nhập mã' )}
        </span>
        <RightOutlined />
      </button>

      <Drawer open={open} onClose={() => setOpen(false)} placement="right" width={480} className="g-drawer" title="Voucher & khuyến mãi" footer={
          <div className="g-voucher-foot">
            <button type="button" className="g-btn-ghost" onClick={() => confirm(undefined)} disabled={!applied && !picked}> Bỏ chọn </button>
            <button type="button" className="g-cta" onClick={() => confirm(picked)}> Đồng ý </button>
          </div>
        }>
        <Tabs activeKey={activeTab} onChange={key => setActiveTab(key as PickerTab)} items={[
            {
              key: 'voucher',
              label: ( <span> <TagOutlined /> Voucher ({groupedVouchers.length}) </span> ),
              children: (
                <>
                  <div className="g-voucher">
                    <Input placeholder="Nhập mã voucher" value={typed} onChange={e => setTyped(e.target.value.toUpperCase().trim())} onPressEnter={() => typed && confirm(typed)} />
                    <button type="button" className="g-btn-ghost" disabled={!typed} onClick={() => confirm(typed)}> Áp dụng </button>
                  </div>
                  <div className="g-offer-title">Voucher của bạn</div>
                  {!groupedVouchers.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có voucher — nhập mã ở trên nếu bạn có" />}
                  {groupedVouchers.map(v => {
                    const need = missing(v.minOrderValue);
                    const sel = picked === v.code || v.codes.includes(picked ?? '');
                    const isBest = best ? v.codes.includes(best) : false;
                    return (
                      <button type="button" key={v.codes.join('|')} disabled={need > 0} onClick={() => setPicked(sel ? undefined : v.code)} className={`g-offer ${need > 0 ? 'is-off' : ''} ${sel ? 'is-picked' : ''}`}>
                        <div className="g-offer-badge">{voucherLabel(v)}</div>
                        <div className="g-offer-body">
                          <b> {v.code} {v.count > 1 ? ` ×${v.count}` : ''} </b>
                          <span> {v.minOrderValue ? `Đơn từ ${money(v.minOrderValue)}` : 'Mọi đơn hàng'} {v.expiresAt ? ` · HSD ${date(v.expiresAt)}` : ''} </span>
                          {need > 0 ? ( <em>Mua thêm {money(need)} để dùng</em> ) : ( <em className={isBest ? 'is-on' : ''}> Giảm {money(off(v))} cho đơn này {isBest ? ' · giảm nhiều nhất' : ''} </em> )}
                        </div>
                        <span className={`g-offer-radio ${sel ? 'is-on' : ''}`} />
                      </button>
                    );
                  })}
                </>
              ),
            },
            {
              key: 'mega',
              label: (
                <span>
                  <GiftOutlined /> Gói tiết kiệm ({availableBundles.length})
                </span>
              ),
              children: (
                <MegaSaverTab
                  onRegisteredBundle={() => {
                    queryClient.invalidateQueries({ queryKey: ['account-vouchers'] });
                    setActiveTab('voucher');
                  }}
                />
              ),
            },
            {
              key: 'points',
              label: ( <span> <StarOutlined /> Đổi điểm thưởng </span> ),
              children: !customerId ? ( <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Đăng nhập tài khoản thành viên để xem và đổi điểm thưởng" /> ) : (
                <RewardsTab onRedeemed={code => { queryClient.invalidateQueries({ queryKey: ['account-vouchers'] }); if (code) setPicked(code); setActiveTab('voucher'); }} />
              ),
            },
          ]}
        />
      </Drawer>
    </>
  );
}
