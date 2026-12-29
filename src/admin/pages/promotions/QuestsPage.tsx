import type { ReactNode } from 'react';
import { Tabs } from 'antd';
import { useLocation, useNavigate } from 'react-router-dom';

import { PageHeader } from '@/admin/components/PageHeader';
import { QuestTab } from './QuestTab';
import { VoucherTemplateTab } from './VoucherTemplateTab';

const QUEST_TAB_ROUTES = [
  { label: 'Mẫu nhiệm vụ voucher', key: 'quests', path: '/admin/quests' },
  { label: 'Mini game', key: 'mini-games', path: '/admin/quests/mini-games' },
] as const;

const PATH_TO_TAB_KEY: Record<string, (typeof QUEST_TAB_ROUTES)[number]['key']> = {
  '/admin/quests': 'quests',
  '/admin/quests/mini-games': 'mini-games',
};

export function QuestsPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const activeTab = PATH_TO_TAB_KEY[location.pathname] ?? QUEST_TAB_ROUTES[0].key;

  const changeTab = (key: string) => {
    const tab = QUEST_TAB_ROUTES.find(item => item.key === key);
    if (tab && tab.path !== location.pathname) {
      navigate(tab.path);
    }
  };

  const tabItems = QUEST_TAB_ROUTES.map(tab => {
    let children: ReactNode = null;
    if (tab.key === 'mini-games') {
      children = <QuestTab />;
    } else if (tab.key === 'quests') {
      children = <VoucherTemplateTab />;
    }
    return {
      key: tab.key,
      label: tab.label,
      children,
    };
  });

  return (
    <>
      <PageHeader title="Nhiệm vụ & Mini game" subtitle="Quản lý vòng quay / lật thẻ nhận thưởng và các mẫu nhiệm vụ đổi voucher cho khách hàng." />
      <Tabs activeKey={activeTab} onChange={changeTab} items={tabItems} destroyOnHidden />
    </>
  );
}

export default QuestsPage;
