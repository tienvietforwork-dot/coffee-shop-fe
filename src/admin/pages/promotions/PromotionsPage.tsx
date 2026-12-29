import { PageHeader } from '@/admin/components/PageHeader';
import { Tabs } from 'antd';
import { useLocation, useNavigate } from 'react-router-dom';
import { PromotionsTab } from './PromotionsTab';
import PromotionAnalyticsTab from './PromotionAnalyticsTab';

const PROMOTION_TAB_ROUTES = [
  { label: 'Đợt giảm giá', key: 'promotions', path: '/admin/promotions' },
  { label: 'Thống kê đợt giảm giá', key: 'analytics', path: '/admin/promotions/analytics' },
] as const;

const PATH_TO_TAB_KEY: Record<string, (typeof PROMOTION_TAB_ROUTES)[number]['key']> = {
  '/admin/promotions': 'promotions',
  '/admin/promotions/analytics': 'analytics',
};

export function PromotionsPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const activeTab = PATH_TO_TAB_KEY[location.pathname] ?? PROMOTION_TAB_ROUTES[0].key;

  const changeTab = (key: string) => {
    const tab = PROMOTION_TAB_ROUTES.find(item => item.key === key);
    if (tab) {
      navigate(tab.path);
    }
  };

  const itemTab = PROMOTION_TAB_ROUTES.map(tab => {
    let children: React.ReactNode = null;
    if (tab.key === 'promotions') {
      children = <PromotionsTab />;
    } else if (tab.key === 'analytics') {
      children = <PromotionAnalyticsTab />;
    }
    return { key: tab.key, label: tab.label, children };
  });

  return (
    <>
      <PageHeader title="Đợt giảm giá" subtitle="Giảm giá hóa đơn (% và đơn tối thiểu) hoặc cho cà phê cụ thể (mức giảm giá riêng và số lượng tối đa)." />
      <Tabs activeKey={activeTab} onChange={changeTab} items={itemTab} />
    </>
  );
}
