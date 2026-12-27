import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { App, Button, Form, Input, Modal, Result, Spin, Steps } from 'antd'
import { publicApi } from '@/api/public'
import { errorMessage } from '@/api/client'
import type { InvoiceBuyer, Order, OrderStatus } from '@/api/types'
import { InvoiceBuyerFields } from '@/admin/components/InvoiceBuyerForm'
import { ORDER_STATUS, ORDER_TYPE, PAYMENT_METHOD, PAYMENT_STATUS, SHIPMENT_STATUS, dateTime, money } from '@/lib/format'
import { useOrderLive } from './useOrderLive'
import { ZaloLinkPanel } from './ZaloLinkPanel'

const FINAL: OrderStatus[] = ['COMPLETED', 'CANCELLED', 'REJECTED', 'NO_SHOW']

function steps(order: Order): { key: OrderStatus; title: string }[] {
  const s: { key: OrderStatus; title: string }[] = [
    { key: 'PENDING', title: 'Đã gửi đơn' },
    { key: 'CONFIRMED', title: order.pickupTime ? 'Đã xác nhận · hẹn giờ' : 'Đã xác nhận' },
    { key: 'PREPARING', title: 'Đang pha chế' },
    { key: 'READY', title: order.orderType === 'DINE_IN' ? 'Đang mang ra bàn' : 'Sẵn sàng' },
  ]
  if (order.orderType === 'DELIVERY') s.push({ key: 'DELIVERING', title: 'Đang giao' })
  s.push({ key: 'COMPLETED', title: 'Hoàn tất' })
  return s
}

export function OrderTrackingPage() {
  const { code = '' } = useParams()
  const { message } = App.useApp()
  const qc = useQueryClient()
  const [cancelOpen, setCancelOpen] = useState(false)
  const [reason, setReason] = useState('')
  const liveRef = useRef(false)

  const { data: order, isLoading, isError } = useQuery({
    queryKey: ['track', code],
    queryFn: () => publicApi.order(code),
    // có realtime thì chỉ tải lại thưa để phòng mất kết nối
    refetchInterval: (q) => (q.state.data && FINAL.includes(q.state.data.status) ? false : liveRef.current ? 30000 : 5000),
  })
  const finished = !!order && FINAL.includes(order.status)
  const live = useOrderLive(code, !!order && !finished, (status) => {
    qc.invalidateQueries({ queryKey: ['track', code] })
    if (status === 'COMPLETED') qc.invalidateQueries({ queryKey: ['track-invoices', code] })
  })
  liveRef.current = live

  const completed = order?.status === 'COMPLETED'
  const { data: invoices = [] } = useQuery({ queryKey: ['track-invoices', code], enabled: completed || order?.status === 'NO_SHOW', queryFn: () => publicApi.invoices(code), refetchInterval: 15000 })
  const invoice = [...invoices].reverse().find((i) => i.kind !== 'ADJUSTMENT' && i.status !== 'REPLACED')
  const [invoiceOpen, setInvoiceOpen] = useState(false)
  const [invoiceForm] = Form.useForm()
  const requestInvoice = useMutation({
    mutationFn: (v: InvoiceBuyer & { kind?: string }) => publicApi.requestInvoice(code, v.kind === 'person'
      ? { buyerName: v.buyerName, buyerIdNumber: v.buyerIdNumber, buyerEmail: v.buyerEmail }
      : { buyerTaxCode: v.buyerTaxCode, buyerCompany: v.buyerCompany, buyerAddress: v.buyerAddress, buyerName: v.buyerName, buyerEmail: v.buyerEmail }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['track-invoices', code] })
      setInvoiceOpen(false)
      message.success('Đã ghi thông tin xuất hóa đơn')
    },
    onError: (e) => message.error(errorMessage(e)),
  })

  const cancel = useMutation({
    mutationFn: () => publicApi.cancelOrder(code, reason || 'Khách hủy'),
    onSuccess: (o) => {
      qc.setQueryData(['track', code], o)
      setCancelOpen(false)
      message.success('Đã hủy đơn')
    },
    onError: (e) => message.error(errorMessage(e)),
  })

  if (isLoading) return <div className="g-container g-page g-center"><Spin size="large" /></div>
  if (isError || !order) return <Result status="404" title="Không tìm thấy đơn hàng" extra={<Link to="/menu" className="g-cta">Về thực đơn</Link>} />

  const closed = order.status === 'CANCELLED' || order.status === 'REJECTED' || order.status === 'NO_SHOW'
  const st = steps(order)
  const current = Math.max(0, st.findIndex((s) => s.key === order.status))

  return (
    <div className="g-container g-page g-narrow">
      <div className="g-track-head">
        <div>
          <span className="g-eyebrow">Mã đơn</span>
          <h1>{order.orderCode}</h1>
          <span className="g-muted">{ORDER_TYPE[order.orderType]}{order.tableNo && ` · Bàn ${order.tableNo}`} · {dateTime(order.orderedAt)}</span>
        </div>
        <div style={{ textAlign: 'right' }}>
          <span className={`g-status g-status-${order.status.toLowerCase()}`}>{ORDER_STATUS[order.status].text}</span>
          {!finished && (
            <div className="g-muted" style={{ fontSize: 12, marginTop: 6 }}>
              <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 4, marginRight: 6, background: live ? '#52c41a' : '#bfbfbf' }} />
              {live ? 'Cập nhật trực tiếp' : 'Tự cập nhật mỗi vài giây'}
            </div>
          )}
        </div>
      </div>

      {closed ? (
        <div className="g-panel g-closed">
          <strong>{order.status === 'REJECTED' ? 'Cửa hàng không thể nhận đơn này' : 'Đơn đã được hủy'}</strong>
          {order.cancelReason && <p>Lý do: {order.cancelReason}</p>}
          {order.payments.some((p) => p.status === 'REFUNDED') && <p>Số tiền đã thanh toán sẽ được hoàn lại.</p>}
        </div>
      ) : (
        <div className="g-panel">
          <Steps className="g-track-steps" labelPlacement="vertical" size="small" current={current} status={order.status === 'COMPLETED' ? 'finish' : 'process'} items={st.map((s) => ({ title: s.title }))} responsive />
        </div>
      )}

      {!finished && order.channel !== 'COUNTER' && <ZaloLinkPanel orderCode={order.orderCode} />}

      <div className="g-panel">
        <h3>Chi tiết</h3>
        <ul className="g-sum-lines">
          {order.items.map((i) => (
            <li key={i.id}>
              <span><b>{i.quantity}×</b> {i.coffeeName}</span>
              <span>{money(i.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <div className="g-totals">
          <div className="g-row"><span>Tạm tính</span><span>{money(order.subtotal)}</span></div>
          {order.discountAmount > 0 && <div className="g-row g-green"><span>Giảm giá</span><span>-{money(order.discountAmount)}</span></div>}
          {order.shippingFee > 0 && <div className="g-row"><span>Phí giao hàng</span><span>{money(order.shippingFee)}</span></div>}
          <div className="g-row g-total"><span>Tổng cộng</span><span>{money(order.totalAmount)}</span></div>
        </div>
        {order.payments.map((p) => (
          <div key={p.id}><div className="g-row g-muted">
            <span>{PAYMENT_METHOD[p.method]}</span><span>{PAYMENT_STATUS[p.status].text}</span>
          </div>
          {p.status === 'REFUND_PENDING' && <div className="g-muted" style={{ fontSize: 12, color: '#d46b08' }}>Quán sẽ liên hệ để chuyển khoản trả lại {money(p.amount - p.refundAmount)}.</div>}
          {p.status === 'REFUNDED' && p.refundRef && <div className="g-muted" style={{ fontSize: 12 }}>Mã hoàn tiền: {p.refundRef}</div>} </div>
        ))}
        {order.status === 'PENDING' && order.channel !== 'COUNTER' && order.payments.some((p) => p.method !== 'CASH' && p.status === 'PENDING') && (
          <div className="g-row" style={{ marginTop: 8 }}>
            <span className="g-muted">Đơn chờ thanh toán online — tự hủy nếu quá 15 phút chưa thanh toán</span>
            <Button type="primary" onClick={async () => { const l = await publicApi.pay(order.orderCode); window.location.href = l.paymentUrl }}>Thanh toán ngay</Button>
          </div>
        )}
        {order.shipment && (
          <div className="g-ship">
            <strong>Giao đến:</strong> {order.shipment.recipientName} · {order.shipment.address}
            <div className="g-muted">
              {SHIPMENT_STATUS[order.shipment.status].text}
              {order.shipment.distanceKm != null && ` · ${order.shipment.distanceKm.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km`}
            </div>
          </div>
        )}
      </div>

      {(completed || invoice) && (
        <div className="g-panel">
          <h3>Hóa đơn điện tử</h3>
          {invoice ? (
            <div className="g-muted">
              {invoice.status === 'ISSUED'
                ? <>Số {invoice.invoiceNo} · ký hiệu {invoice.series} · mã tra cứu <b>{invoice.lookupCode}</b>
                  {invoice.lookupUrl && <> tại <a href={invoice.lookupUrl} target="_blank" rel="noreferrer">{invoice.lookupUrl}</a></>}</>
                : 'Hóa đơn đang được phát hành, vui lòng xem lại sau ít phút.'}
              {(invoice.buyerCompany || invoice.buyerName) && <div>Người mua: {invoice.buyerCompany ?? invoice.buyerName}{invoice.buyerTaxCode && ` · MST ${invoice.buyerTaxCode}`}</div>}
            </div>
          ) : <div className="g-muted">Hóa đơn được lập tự động khi đơn hoàn tất.</div>}
          <button className="g-btn-ghost" style={{ marginTop: 8 }} onClick={() => { invoiceForm.resetFields(); setInvoiceOpen(true) }}>Xuất hóa đơn công ty / cá nhân</button>
        </div>
      )}

      <div className="g-actions">
        {order.status === 'PENDING' && (
          <button className="g-btn-ghost g-danger" onClick={() => setCancelOpen(true)}>Hủy đơn</button>
        )}
        {order.status === 'COMPLETED' && <Link to={`/feedback?order=${order.orderCode}`} className="g-btn-ghost">Đánh giá đơn hàng</Link>}
        <Link to="/menu" className="g-cta">Đặt thêm món</Link>
      </div>

      <Modal
        open={cancelOpen}
        title="Hủy đơn hàng?"
        okText="Hủy đơn"
        okButtonProps={{ danger: true, loading: cancel.isPending }}
        cancelText="Không"
        onOk={() => cancel.mutate()}
        onCancel={() => setCancelOpen(false)}
      >
        <Input.TextArea rows={3} placeholder="Lý do (không bắt buộc)" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Modal>
      <Modal open={invoiceOpen} title="Thông tin xuất hóa đơn" okText="Gửi" okButtonProps={{ loading: requestInvoice.isPending }}
        onOk={() => invoiceForm.submit()} onCancel={() => setInvoiceOpen(false)} destroyOnHidden>
        <Form form={invoiceForm} layout="vertical" onFinish={(v) => requestInvoice.mutate(v)}>
          <InvoiceBuyerFields />
          <p className="g-muted">Nếu hóa đơn đã phát hành, cửa hàng lập hóa đơn thay thế với thông tin mới.</p>
        </Form>
      </Modal>
    </div>
  )
}
