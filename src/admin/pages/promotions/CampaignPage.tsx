import { useEffect, useMemo } from 'react';
import { Tabs } from 'antd';
import { useLocation, useNavigate } from 'react-router-dom';
import { PageHeader } from '@/admin/components/PageHeader';
import CampaignTab from './CampaignTab';
import CampaignAnalyticsTab from './CampaignAnalyticsTab';

const CAMPAIGN_TAB_ROUTER = [
  { label: 'Chiến dịch', key: 'campaigns', path: '/admin/campaigns' },
  { label: 'Thống kê chiến dịch', key: 'analytics', path: '/admin/campaigns/analytics' },
] as const;

type CampaignTabKey = (typeof CAMPAIGN_TAB_ROUTER)[number]['key'];

function resolveActiveKey(pathname: string): CampaignTabKey {
  const normalized = pathname.replace(/\/+$/, '') || '/admin/campaigns';
  if (normalized === '/admin/campaigns/analytics' || normalized.endsWith('/analytics')) {
    return 'analytics';
  }
  return 'campaigns';
}

export function CampaignPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const activeKey = useMemo(() => resolveActiveKey(location.pathname), [location.pathname]);

  useEffect(() => {
    const normalized = location.pathname.replace(/\/+$/, '');
    if (normalized === '/admin/campaigns/analytics' && location.pathname !== normalized) {
      navigate('/admin/campaigns/analytics', { replace: true });
    }
  }, [location.pathname, navigate]);

  const tabItems = useMemo(
    () => [
      {
        key: 'campaigns',
        label: CAMPAIGN_TAB_ROUTER[0].label,
        children: <CampaignTab />,
      },
      {
        key: 'analytics',
        label: CAMPAIGN_TAB_ROUTER[1].label,
        children: <CampaignAnalyticsTab />,
      },
    ],
    [],
  );

  return (
    <div className="a-page">
      <PageHeader title="Quản lý chiến dịch" subtitle="Theo dõi các chiến dịch khuyến mãi và hiệu quả tổng hợp" />
      <Tabs
        activeKey={activeKey}
        items={tabItems}
        destroyInactiveTabPane={false}
        onChange={key => {
          const target = CAMPAIGN_TAB_ROUTER.find(item => item.key === key);
          if (target && target.path !== location.pathname) {
            navigate(target.path);
          }
        }}
      />
    </div>
  );
}

export default CampaignPage;
