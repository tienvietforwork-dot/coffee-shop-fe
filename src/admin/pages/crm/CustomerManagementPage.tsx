import { Tabs } from 'antd'
import { Navigate, useSearchParams } from 'react-router-dom'
import { CustomersPage } from './CustomersPage'
import { CustomerQualityPage } from './CustomerQualityPage'
import { CustomerRetentionPage } from './CustomerRetentionPage'
import { CustomerDataRightsPage } from './CustomerDataRightsPage'

export function CustomerManagementPage({ legacyQualityRoute = false }: { legacyQualityRoute?: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams()
  if (legacyQualityRoute && searchParams.get('tab') !== 'quality') {
    return <Navigate to="/admin/crm/customers?tab=quality" replace />
  }

  const activeKey = ['quality', 'retention', 'data-rights'].includes(searchParams.get('tab') ?? '') ? searchParams.get('tab')! : 'customers'
  return <Tabs
    activeKey={activeKey}
    onChange={(key) => setSearchParams(key === 'customers' ? {} : { tab: key })}
    items={[
      { key: 'customers', label: 'Hồ sơ khách hàng', children: <CustomersPage /> },
      { key: 'quality', label: 'Chất lượng hồ sơ', children: <CustomerQualityPage /> },
      { key: 'retention', label: 'Lưu trữ & ẩn danh', children: <CustomerRetentionPage /> },
      { key: 'data-rights', label: 'Yêu cầu quyền dữ liệu', children: <CustomerDataRightsPage /> },
    ]}
  />
}
