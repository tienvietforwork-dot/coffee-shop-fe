import type { CSSProperties } from 'react'
import { App, Button, Tooltip } from 'antd'
import { DesktopOutlined } from '@ant-design/icons'
import { openCustomerDisplay } from '@/lib/customerDisplay'

/** Mở cửa sổ màn hình khách (tự toàn màn hình) — kéo sang màn phụ quay về phía khách nếu chỉ có một màn. */
export function CustomerDisplayButton({ style }: { style?: CSSProperties }) {
  const { message } = App.useApp()
  return (
    <Tooltip title="Mở màn hình cho khách xem hóa đơn đang order (tự toàn màn hình, ưu tiên màn hình phụ)">
      <Button icon={<DesktopOutlined />} style={style} onClick={async () => {
        if (!(await openCustomerDisplay())) message.warning('Trình duyệt chặn cửa sổ bật lên — cho phép popup cho trang này rồi bấm lại')
      }}>
        Màn hình khách
      </Button>
    </Tooltip>
  )
}
