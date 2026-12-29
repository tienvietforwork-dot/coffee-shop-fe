import { useState } from 'react';
import { PageHeader } from '@/admin/components/PageHeader';
import { Tabs } from 'antd';
import { useLocation, useNavigate } from 'react-router-dom';
import VouchersTab from './VouchersTab';
import VouchersDetailTab from './VoucherDetailsTab';
import VoucherBundleTab from './VoucherBundlesTab';
import { VoucherAnalyticsTab } from './VoucherAnalyticsTab';
const VOUCHER_TAB_ROUTES = [
  { label: 'Đợt phiếu giảm giá', key: 'vouchers', path: '/admin/vouchers' },
  { label: 'Danh sách người dùng', key: 'voucher-detail', path: '/admin/vouchers/voucher-detail' },
  { label: 'Gói siêu tiết kiệm', key: 'voucher-bundles', path: '/admin/vouchers/voucher-bundles' },
  { label: 'Thống kê phiếu giảm giá', key: 'analytics', path: '/admin/vouchers/analytics' },
] as const;
const PATH_TO_TAB_KEY: Record<string, (typeof VOUCHER_TAB_ROUTES)[number]['key']> = {
  '/admin/vouchers': 'vouchers',
  '/admin/vouchers/voucher-detail': 'voucher-detail',
  '/admin/vouchers/voucher-bundles': 'voucher-bundles',
  '/admin/vouchers/voucher-templates': 'vouchers',
  '/admin/vouchers/analytics': 'analytics',
};
export type VoucherDetailSelection = { voucherId: number; nonce: number };
export function VouchersPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [detailSelection, setDetailSelection] = useState<VoucherDetailSelection | undefined>(undefined);
  const activeTab = PATH_TO_TAB_KEY[location.pathname] ?? VOUCHER_TAB_ROUTES[0].key;
  const changeTab = (key: string) => {
    const tab = VOUCHER_TAB_ROUTES.find(item => item.key === key);
    if (tab) {
      navigate(tab.path);
    }
  };
  const handleSelectVoucherDetail = (voucherId: number) => {
    setDetailSelection(prev => ({ voucherId, nonce: (prev?.nonce ?? 0) + 1 }));
    const detailTab = VOUCHER_TAB_ROUTES.find(item => item.key === 'voucher-detail');
    if (detailTab) {
      navigate(detailTab.path);
    }
  };
  const itemTab = VOUCHER_TAB_ROUTES.map(tab => {
    let children: React.ReactNode = null;
    if (tab.key === 'vouchers') {
      children = <VouchersTab onSelectVoucherDetail={handleSelectVoucherDetail} />;
    } else if (tab.key === 'voucher-detail') {
      children = <VouchersDetailTab detailSelection={detailSelection} />;
    } else if (tab.key === 'voucher-bundles') {
      children = <VoucherBundleTab />;
    } else if (tab.key === 'analytics') {
      children = <VoucherAnalyticsTab />;
    }
    return { key: tab.key, label: tab.label, children };
  });
  return (
    <>
      {' '}
      <PageHeader title="Phiếu giảm giá" subtitle="Phát hành, gán cho khách hàng và theo dõi tình trạng sử dụng." /> <Tabs activeKey={activeTab} onChange={changeTab} items={itemTab} />{' '}
    </>
  );
}
