import { useQuery } from '@tanstack/react-query'
import { App, Button } from 'antd'
import { QRCodeSVG } from 'qrcode.react'
import { publicApi } from '@/api/public'

/**
 * Nhận tin về đơn qua Zalo: quét QR (hoặc bấm nút trên điện thoại) mở thẳng bot của quán rồi nhắn mã 6 số, chỉ một lần cho
 * mỗi số điện thoại. Ẩn khi quán chưa cấu hình Zalo Bot hoặc máy chủ chưa có tính năng này.
 */
export function ZaloLinkPanel({ orderCode }: { orderCode: string }) {
  const { message } = App.useApp()
  const { data } = useQuery({
    queryKey: ['zalo-link', orderCode],
    queryFn: () => publicApi.zaloLink(orderCode),
    retry: false,
    // chờ khách nhắn mã xong thì tự chuyển sang "đã bật"
    refetchInterval: (q) => (q.state.data?.available && !q.state.data.linked ? 5000 : false),
  })
  if (!data?.available || !data.botLink) return null
  if (data.linked) return (
    <div className="g-panel g-zalo-on">
      <b>✓ Đã bật thông báo Zalo.</b> Tin về đơn sẽ gửi vào Zalo của bạn.
    </div>
  )
  const { code = '', botLink } = data
  /** sao chép mã trước, sang Zalo chỉ việc dán */
  const open = async () => {
    try {
      await navigator.clipboard.writeText(code)
      message.success(`Đã sao chép mã ${code}, dán vào khung chat rồi gửi`)
    } catch { /* trình duyệt không cho sao chép: khách gõ mã đang hiện */ }
    window.location.href = botLink
  }
  return (
    <div className="g-panel g-zalo">
      <div className="g-zalo-qr"><QRCodeSVG value={botLink} size={148} marginSize={2} title="QR mở Zalo Bot của quán" /></div>
      <div className="g-zalo-body">
        <h3>Nhận tin về đơn qua Zalo</h3>
        <p className="g-zalo-scan">Quét mã QR bằng Zalo, rồi nhắn cho bot mã:</p>
        <p className="g-zalo-tap">Bấm nút bên dưới, dán mã vào khung chat rồi gửi:</p>
        <div className="g-zalo-code">{code}</div>
        <Button type="primary" size="large" className="g-zalo-tap" onClick={open}>Sao chép mã và mở Zalo</Button>
        <p className="g-muted">Chỉ cần làm một lần cho số điện thoại này.</p>
      </div>
    </div>
  )
}
