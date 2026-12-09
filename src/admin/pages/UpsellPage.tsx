import { Typography } from 'antd'
import { UpsellProductsSection } from './UpsellProductsSection'

export function UpsellPage() {
  return (
    <div style={{ padding: 24 }}>
      <Typography.Title level={3} style={{ marginBottom: 0 }}>
        Gợi ý sản phẩm cho khách hàng
      </Typography.Title>
      <Typography.Text type="secondary">
        Quản lý các quy tắc gợi ý sản phẩm cho khách hàng.
      </Typography.Text>
      <UpsellProductsSection />
    </div>
  )
}
