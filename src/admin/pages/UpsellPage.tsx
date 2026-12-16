import { Typography } from 'antd'
import { RecommendationRulesSection } from './RecommendationPage'

export function UpsellPage() {
  return (
    <div style={{ padding: 24 }}>
      <Typography.Title level={3} style={{ marginBottom: 0 }}>
        Gợi ý sản phẩm cho khách hàng
      </Typography.Title>
      <Typography.Text type="secondary">
        Quản lý quy tắc gợi ý sản phẩm và theo dõi hiệu quả chuyển đổi.
      </Typography.Text>
      <RecommendationRulesSection />
    </div>
  )
}
