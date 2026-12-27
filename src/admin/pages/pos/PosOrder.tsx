import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Card, Checkbox, Col, Dropdown, Empty, Form, Input, InputNumber, Modal, Row, Segmented, Select, Space, Tag, Tooltip } from 'antd'
import {
  ArrowLeftOutlined, CarOutlined, DeleteOutlined, ExclamationCircleFilled, PauseCircleOutlined, SearchOutlined, ShoppingOutlined,
  SwapOutlined, TableOutlined,
} from '@ant-design/icons'
import { holdCart, takeHeld, type CartDraft, type HeldCart, type HeldLine } from '@/lib/posHeld'
import { HeldTabs } from './HeldTabs'
import dayjs from 'dayjs'
import { coreApi } from '@/api/core'
import { publicApi } from '@/api/public'
import { merchandisingApi } from '@/api/merchandising'
import { sellableBundles } from '@/guest/bundles'
import { errorMessage } from '@/api/client'
import type { CustomerLookup, Order, OrderType, PaymentMethod, TableBoard } from '@/api/types'
import { ORDER_STATUS, PAYMENT_METHOD, money, num, options, photoSrc } from '@/lib/format'
import { useDebounced } from '@/lib/useDebounced'
import { useDeliveryArea } from '@/lib/useDeliveryArea'
import { itemPromo } from '@/lib/itemPromo'
import { VnAddressInput } from '@/components/VnAddressInput'
import { isCompleteVnAddress, vnAddressRule } from '@/lib/vnAddress'
import { MoneyInput } from '../../components/MoneyInput'
import { StatusTag } from '../../components/StatusTag'
import { publishDisplay, type DisplayRow } from '@/lib/customerDisplay'
import { orderNo } from '@/lib/orderInfo'
import { printOrderSlip } from '@/lib/print'
import { CustomerDisplayButton } from './CustomerDisplayButton'

/** Đơn đang làm ở màn order tại quầy: một bàn (trả sau), mang về, hoặc giao hàng. */
export type PosTarget = ({ kind: 'TABLE'; table: TableBoard } | { kind: 'TAKE_AWAY' } | { kind: 'DELIVERY' }) & {
  /** giỏ mang theo: mở lại đơn chờ / đổi loại đơn giữa chừng */
  draft?: CartDraft
}

/** one line of the order being taken: a coffee, or a combo when bundleId is set */
type Line = HeldLine

const PHONE = /^0\d{9,10}$/
const unpaidOf = (o: Order) => o.payments.filter((p) => p.status === 'PENDING').reduce((a, p) => a + Number(p.amount), 0)

/**
 * Màn order: thực đơn bên trái, hóa đơn + tạm tính bên phải. Mỗi loại có phần riêng:
 * bàn — các lượt đã gọi, "Gửi món" (trả sau) và "Thanh toán" (thu hết, trả bàn);
 * mang về — thu tiền ngay; giao hàng — SĐT (tìm khách, tự điền tên + địa chỉ đã lưu), họ tên, địa chỉ.
 */
export function PosOrder({ target, onBack, onSwitch }: {
  target: PosTarget; onBack: () => void
  /** mở màn order khác (loại khác / bàn khác / đơn chờ), mang theo giỏ trong target.draft */
  onSwitch: (t: PosTarget) => void
}) {
  const { message, modal } = App.useApp()
  const qc = useQueryClient()
  const kind = target.kind
  const table = target.kind === 'TABLE' ? target.table : undefined
  const orderType: OrderType = kind === 'TABLE' ? 'DINE_IN' : kind
  const isDelivery = kind === 'DELIVERY'
  const draft = target.draft

  const { data: menu } = useQuery({ queryKey: ['menu'], queryFn: publicApi.menu })
  const { data: bundleData } = useQuery({ queryKey: ['merch-public-bundles'], queryFn: merchandisingApi.publicBundles, retry: 1, refetchInterval: 60_000 })
  const [cat, setCat] = useState<number | 'all' | 'combo'>('all')
  const [search, setSearch] = useState('')
  const [lines, setLines] = useState<Line[]>(draft?.lines ?? [])
  const [payment, setPayment] = useState<PaymentMethod>(draft?.payment ?? 'CASH')
  const [paidNow, setPaidNow] = useState(draft?.paidNow ?? false)
  const [voucher, setVoucher] = useState(draft?.voucher ?? '')
  /** tab đơn chờ đang mở lại (lưu chờ lần nữa thì giữ tên) */
  const [heldMeta, setHeldMeta] = useState(draft?.id ? { id: draft.id, label: draft.label } : undefined)
  const [saved, setSaved] = useState<CustomerLookup['addresses']>([])
  const [form] = Form.useForm()
  const phone = Form.useWatch('customerPhone', form) as string | undefined
  // giao hàng: phí ship theo khu vực, đo lại khi địa chỉ ngừng thay đổi
  const rawAddress = Form.useWatch('address', form) as string | undefined
  const typed = useDebounced(rawAddress?.trim() || undefined)
  const area = useDeliveryArea(isDelivery ? rawAddress : undefined)
  const { data: shipping } = useQuery({ queryKey: ['delivery-settings-public'], queryFn: publicApi.deliverySettings, staleTime: 5 * 60_000, enabled: isDelivery })
  const address = isDelivery && isCompleteVnAddress(typed) ? typed : undefined

  // bàn: các lượt đã gửi còn mở (đang làm / chưa thu tiền)
  const { data: sent = [] } = useQuery({
    queryKey: ['tables', table?.id, 'orders'], queryFn: () => coreApi.tableOrders(table!.id), enabled: !!table, refetchInterval: 30_000,
  })
  const { data: board } = useQuery({ queryKey: ['tables', 'board'], queryFn: coreApi.tableBoard, enabled: !!table })
  const live = board?.find((t) => t.id === table?.id) ?? table
  const due = sent.reduce((a, o) => a + unpaidOf(o), 0)
  const sentTotal = sent.reduce((a, o) => a + Number(o.totalAmount), 0)
  const waiting = sent.filter((o) => o.status === 'PENDING' || o.status === 'CONFIRMED')

  const coffees = useMemo(() => (menu?.categories ?? [])
    .filter((c) => cat === 'all' || c.id === cat)
    .flatMap((c) => c.coffees)
    .filter((c) => !search || c.name.toLowerCase().includes(search.toLowerCase())), [menu, cat, search])
  const allBundles = useMemo(() => sellableBundles(bundleData), [bundleData])
  const bundles = useMemo(() => (cat === 'all' || cat === 'combo' ? allBundles : [])
    .filter((b) => !search || b.name.toLowerCase().includes(search.toLowerCase())), [allBundles, cat, search])

  const items = lines.filter((l) => l.coffeeId != null).map((l) => ({ coffeeId: l.coffeeId!, quantity: l.quantity }))
  const comboLines = lines.filter((l) => l.bundleId != null).map((l) => ({ bundleId: l.bundleId!, quantity: l.quantity }))
  const quote = useQuery({
    queryKey: ['pos-quote', items, comboLines, orderType, voucher, phone, address ?? null],
    queryFn: () => coreApi.quote({ items, bundles: comboLines, orderType, voucherCode: voucher || undefined, customerPhone: phone && PHONE.test(phone) ? phone : undefined, deliveryAddress: address }),
    retry: false,
    enabled: lines.length > 0,
  })
  const q = quote.data
  const itemOff = itemPromo(q?.lines)
  // đơn giao tối thiểu: tiền hàng (sau giảm giá) chưa đạt thì chưa tạo được
  const minDelivery = isDelivery ? shipping?.minOrderAmount ?? undefined : undefined
  const goods = q ? q.total - q.shippingFee : lines.reduce((a, l) => a + l.price * l.quantity, 0)
  const belowMin = !!minDelivery && lines.length > 0 && goods < minDelivery

  // giao hàng: gõ đủ SĐT là tìm khách, tự điền họ tên + địa chỉ mặc định
  const { mutate: findCustomer, isPending: finding } = useMutation({
    mutationFn: coreApi.lookupCustomer,
    onSuccess: (c) => {
      const def = c.addresses.find((a) => a.isDefault) ?? c.addresses[0]
      setSaved(c.addresses)
      form.setFieldsValue({ customerName: c.fullName ?? def?.recipientName, ...(isDelivery && def ? { address: def.address } : {}) })
      message.success(`${c.fullName ?? c.phone} · ${c.loyaltyPoints} điểm${isDelivery && c.addresses.length ? ` · ${c.addresses.length} địa chỉ đã lưu` : ''}`)
      if (c.noShowCount) message.warning(`Khách đã bùng ${c.noShowCount} đơn (đã pha mà không nhận / không trả) — nên thu tiền trước`, 6)
    },
    onError: () => { setSaved([]); message.info(isDelivery ? 'Khách mới — nhập họ tên và địa chỉ' : 'Khách mới — sẽ tạo hồ sơ khi đặt đơn') },
  })
  // giỏ mang sang đã có SĐT: không tự tra lại (tra lại sẽ đè địa chỉ / tên đã nhập)
  const looked = useRef<string | undefined>(draft?.customerPhone)
  useEffect(() => {
    if (draft) form.setFieldsValue({ customerPhone: draft.customerPhone, customerName: draft.customerName, address: draft.address, note: draft.note })
  }, [form, draft])
  useEffect(() => {
    if (!isDelivery || !phone || !/^0\d{9}$/.test(phone) || looked.current === phone) return
    looked.current = phone
    findCustomer(phone)
  }, [isDelivery, phone, findCustomer])

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['orders'] })
    qc.invalidateQueries({ queryKey: ['tables'] })
    qc.invalidateQueries({ queryKey: ['cash-shift'] })
  }

  const create = useMutation({
    mutationFn: coreApi.createOrder,
    onSuccess: (o) => {
      refresh()
      setLines([]); setVoucher('')
      if (table) {
        message.success(`Đã gửi ${o.items.reduce((n, i) => n + i.quantity, 0)} món · bàn ${table.tableNo} · số ${orderNo(o)}`)
        form.resetFields(['note'])
        return
      }
      thanked.current = true
      publishDisplay({ mode: 'thanks', code: orderNo(o), total: Number(o.totalAmount), paid: o.paid, title })
      modal.confirm({
        icon: null, title: `Đã tạo đơn · số ${orderNo(o)}`,
        content: <div className="a-slip-done"><div className="a-slip-no">{orderNo(o)}</div><div className="a-muted">{o.orderCode} · Tổng {money(o.totalAmount)} · {o.paid ? 'đã thanh toán' : 'chưa thu tiền'}</div></div>,
        okText: 'In phiếu số', cancelText: 'Đóng', onOk: () => printOrderSlip(o),
      })
      form.resetFields(); setSaved([]); setHeldMeta(undefined); looked.current = undefined
    },
    onError: (e) => message.error(errorMessage(e)),
  })

  const [payOpen, setPayOpen] = useState(false)
  const [payMethod, setPayMethod] = useState<PaymentMethod>('CASH')
  const [given, setGiven] = useState<number | null>(null)
  const checkout = useMutation({
    mutationFn: () => coreApi.checkoutTable(table!.id, payMethod),
    onSuccess: () => {
      refresh()
      setPayOpen(false)
      thanked.current = true
      publishDisplay({ mode: 'thanks', code: sent.map((o) => orderNo(o)).join(', ') || '—', total: due, paid: true, title: `Bàn ${table!.tableNo}` })
      message.success(due ? `Đã thu ${money(due)} · bàn ${table!.tableNo} đã trống` : `Đã trả bàn ${table!.tableNo}`)
      onBack()
    },
    onError: (e) => message.error(errorMessage(e)),
  })

  const add = (id: number, name: string, price: number, combo = false) =>
    setLines((ls) => {
      const ex = ls.find((l) => (combo ? l.bundleId === id : l.coffeeId === id))
      return ex ? ls.map((l) => (l === ex ? { ...l, quantity: l.quantity + 1 } : l))
        : [...ls, { key: `${combo ? 'b' : 'c'}${id}-${Date.now()}`, ...(combo ? { bundleId: id } : { coffeeId: id }), name, price, quantity: 1 }]
    })
  const patch = (key: string, p: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)))

  const submit = () => form.validateFields().then((v) => create.mutate({
    items, bundles: comboLines, orderType, tableId: table?.id,
    customerName: v.customerName || undefined, customerPhone: v.customerPhone || undefined,
    delivery: isDelivery ? { recipientName: v.customerName, recipientPhone: v.customerPhone, address: v.address } : undefined,
    // bàn: trả sau (thu khi thanh toán bàn); mang về: thu ngay; giao: thu ngay hoặc thu khi giao
    paymentMethod: table ? 'CASH' : payment,
    paidNow: table ? false : kind === 'TAKE_AWAY' ? true : paidNow,
    voucherCode: voucher || undefined, note: v.note || undefined,
  }))

  const blocked = !lines.length || !!q?.voucherMessage || (isDelivery && (!!area?.outside || belowMin))
  const title = table ? `Bàn ${table.tableNo}` : kind === 'TAKE_AWAY' ? 'Mang về' : 'Giao hàng'

  // màn hình khách: gửi hóa đơn đang làm mỗi khi đổi (sau lời cảm ơn thì chờ lần đổi kế tiếp)
  const customerName = Form.useWatch('customerName', form) as string | undefined
  const thanked = useRef(false)
  useEffect(() => {
    if (thanked.current) {
      if (!lines.length) return
      thanked.current = false
    }
    const rows: DisplayRow[] = []
    if (lines.length) {
      rows.push({ label: 'Tạm tính', amount: (q?.subtotal ?? goods) + itemOff.discount })
      if (itemOff.discount) rows.push({ label: itemOff.label, amount: itemOff.discount, tone: 'discount' })
      if (q?.promotionDiscount) rows.push({ label: q.promotionName ?? 'Khuyến mãi', amount: q.promotionDiscount, tone: 'discount' })
      if (q?.voucherDiscount) rows.push({ label: 'Voucher', amount: q.voucherDiscount, tone: 'discount' })
      if (q?.voucherMessage) rows.push({ label: q.voucherMessage, amount: 0, tone: 'warn' })
      if (q?.shippingFee) rows.push({ label: 'Phí giao', amount: q.shippingFee })
    }
    publishDisplay({
      mode: 'order', title, customerName: customerName?.trim() || undefined,
      lines: lines.map((l) => ({ name: l.name, quantity: l.quantity, price: l.price, combo: l.bundleId != null })),
      sent: table ? sent.map((o) => ({
        code: `Số ${orderNo(o)}`, status: ORDER_STATUS[o.status].text,
        items: o.items.map((i) => ({ name: i.coffeeName, quantity: i.quantity, amount: Number(i.lineTotal) })),
      })) : undefined,
      rows,
      total: q?.total ?? lines.reduce((a, l) => a + l.price * l.quantity, 0),
      totalLabel: table && sent.length ? 'Gọi thêm' : 'Tổng cộng',
      due: table ? due : undefined,
    })
  }, [lines, q, sent, due, title, table, customerName, goods, itemOff.discount, itemOff.label])
  // rời màn order → màn khách về màn chào (trừ khi đang hiện lời cảm ơn)
  useEffect(() => () => { if (!thanked.current) publishDisplay({ mode: 'idle' }) }, [])
  const where = table ? [live?.floor, live?.area].filter(Boolean).join(' · ') : undefined

  // ---- đơn chờ & đổi loại đơn: giỏ (món + SĐT, tên, địa chỉ, ghi chú, voucher) đi theo ----
  const draftNow = (): CartDraft => {
    const v = form.getFieldsValue()
    return {
      id: heldMeta?.id, label: heldMeta?.label, lines, payment, paidNow, voucher: voucher || undefined,
      customerPhone: v.customerPhone || undefined, customerName: v.customerName || undefined,
      address: v.address || undefined, note: v.note || undefined,
    }
  }
  const clearCart = () => {
    setLines([]); setVoucher(''); setHeldMeta(undefined); setSaved([])
    form.resetFields(); looked.current = undefined
  }
  /** khách chưa thanh toán được: cất giỏ thành tab chờ, màn order trống cho khách sau */
  const hold = () => {
    if (table || !lines.length) return
    const h = holdCart({ ...draftNow(), kind: kind as HeldCart['kind'], total: q?.total ?? lines.reduce((a, l) => a + l.price * l.quantity, 0) })
    clearCart()
    message.success(`Đã lưu chờ “${h.label}”`)
  }
  const openHeld = (h: HeldCart) => {
    if (table && lines.length) { message.warning('Gửi hoặc xóa các món chưa gửi của bàn trước'); return }
    hold()
    takeHeld(h.id)
    onSwitch({ kind: h.kind, draft: h })
  }
  const [pickTable, setPickTable] = useState(false)
  const { data: tables = [] } = useQuery({ queryKey: ['tables', 'board'], queryFn: coreApi.tableBoard, enabled: pickTable })
  /** khách đổi ý giữa chừng: mang về ↔ giao hàng ↔ tại bàn (bàn: chỉ các món chưa gửi đi theo) */
  const switchTo = (t: PosTarget) => {
    setPickTable(false)
    onSwitch({ ...t, draft: draftNow() })
  }
  const back = () => {
    if (table || !lines.length) { onBack(); return }
    const m = modal.confirm({
      title: 'Giỏ còn món chưa tạo đơn', content: 'Lưu thành đơn chờ để thanh toán sau, hay bỏ giỏ này?',
      maskClosable: false, keyboard: false,
      footer: (
        <Space style={{ marginTop: 16, width: '100%', justifyContent: 'flex-end' }}>
          <Button onClick={() => m.destroy()}>Ở lại</Button>
          <Button danger onClick={() => { m.destroy(); onBack() }}>Bỏ giỏ</Button>
          <Button type="primary" onClick={() => { m.destroy(); hold(); onBack() }}>Lưu chờ</Button>
        </Space>
      ),
    })
  }
  const switchItems = [
    kind !== 'TAKE_AWAY' && { key: 'TAKE_AWAY', icon: <ShoppingOutlined />, label: 'Mang về' },
    kind !== 'DELIVERY' && { key: 'DELIVERY', icon: <CarOutlined />, label: 'Giao hàng' },
    { key: 'TABLE', icon: <TableOutlined />, label: table ? 'Bàn khác…' : 'Tại bàn…' },
  ].filter(Boolean) as { key: string; icon: ReactNode; label: string }[]

  return (
    <>
      <div className="a-pos-bar">
        <Button icon={<ArrowLeftOutlined />} onClick={back}>Sơ đồ bàn</Button>
        <h2>
          {kind === 'TAKE_AWAY' && <ShoppingOutlined />}{isDelivery && <CarOutlined />} {title}
          {heldMeta?.label && <Tag color="gold" bordered={false}>Đơn chờ · {heldMeta.label}</Tag>}
        </h2>
        {where && <span className="a-muted">{where}{table?.capacity ? ` · ${table.capacity} chỗ` : ''}</span>}
        {table && (live?.occupied ? <Tag color="orange">Có khách{live.since ? ` từ ${dayjs(live.since).format('HH:mm')}` : ''}</Tag> : <Tag color="green">Bàn trống</Tag>)}
        <Space style={{ marginLeft: 'auto' }}>
          <Tooltip title={table ? 'Mang các món chưa gửi sang mang về / giao hàng / bàn khác' : 'Khách đổi ý: món đang chọn và thông tin khách đi theo'}>
            <Dropdown disabled={!!table && !lines.length} trigger={['click']}
              menu={{ items: switchItems, onClick: ({ key }) => (key === 'TABLE' ? setPickTable(true) : switchTo({ kind: key as 'TAKE_AWAY' | 'DELIVERY' })) }}>
              <Button icon={<SwapOutlined />}>Chuyển sang</Button>
            </Dropdown>
          </Tooltip>
          <CustomerDisplayButton />
        </Space>
      </div>
      <HeldTabs onOpen={openHeld} />
      <Row gutter={16}>
        <Col xs={24} lg={14}>
          <Card>
            <Space wrap style={{ marginBottom: 12 }}>
              <Segmented<number | 'all' | 'combo'> value={cat} onChange={setCat}
                options={[{ value: 'all', label: 'Tất cả' }, ...(menu?.categories ?? []).map((c) => ({ value: c.id, label: c.name })),
                  ...(allBundles.length ? [{ value: 'combo' as const, label: 'Combo' }] : [])]} />
              <Input prefix={<SearchOutlined />} placeholder="Tìm món" allowClear value={search} onChange={(e) => setSearch(e.target.value)} />
            </Space>
            <div className="a-pos-grid">
              {coffees.map((c) => (
                <button key={c.id} className="a-pos-item" disabled={!c.available} onClick={() => add(c.id, c.name, c.salePrice ?? c.price)}>
                  <img src={photoSrc(c.imageUrl)} alt="" />
                  <b>{c.name}</b>
                  <span>{money(c.salePrice ?? c.price)}{c.salePrice != null && <s> {money(c.price)}</s>}</span>
                  {!c.available && <Tag>Hết</Tag>}
                </button>
              ))}
              {bundles.map((b) => (
                <button key={`b${b.id}`} className="a-pos-item" onClick={() => add(b.id, b.name, b.bundlePrice, true)}>
                  <img src={photoSrc(b.imageUrl || b.items.find((i) => i.coffee.imageUrl)?.coffee.imageUrl)} alt="" />
                  <b><Tag color="gold" bordered={false} style={{ marginInlineEnd: 4 }}>Combo</Tag>{b.name}</b>
                  <span>{money(b.bundlePrice)}{b.standalonePrice > b.bundlePrice && <s> {money(b.standalonePrice)}</s>}</span>
                </button>
              ))}
            </div>
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card title={table ? `Hóa đơn bàn ${table.tableNo}` : kind === 'TAKE_AWAY' ? 'Đơn mang về' : 'Đơn giao hàng'} className="a-pos-cart">
            <Form form={form} layout="vertical" size="small">
              {isDelivery && <>
                <Row gutter={8}>
                  <Col span={12}>
                    <Form.Item name="customerPhone" label="Số điện thoại" rules={[{ required: true, message: 'Nhập SĐT người nhận' }, { pattern: PHONE, message: 'SĐT không hợp lệ' }]}>
                      <Input.Search placeholder="0901234567" loading={finding} enterButton="Tìm" onSearch={(v) => PHONE.test(v) && findCustomer(v)} />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item name="customerName" label="Họ tên" rules={[{ required: true, message: 'Nhập họ tên người nhận' }]}><Input maxLength={100} /></Form.Item>
                  </Col>
                </Row>
                {saved.length > 1 && (
                  <Select style={{ width: '100%', marginBottom: 8 }} placeholder="Chọn địa chỉ đã lưu" value={saved.find((a) => a.address === rawAddress)?.id}
                    onChange={(id) => form.setFieldsValue({ address: saved.find((a) => a.id === id)?.address })}
                    options={saved.map((a) => ({ value: a.id, label: `${a.label ? `${a.label}: ` : ''}${a.address}` }))} />
                )}
                <Form.Item name="address" label="Địa chỉ giao" rules={[vnAddressRule('nơi nhận')]}
                  extra={area?.outside ? <span style={{ color: '#cf1322' }}>{area.message ?? 'Ngoài khu vực giao hàng'}</span>
                    : quote.isError ? <span style={{ color: '#cf1322' }}>{errorMessage(quote.error)}</span>
                    : q?.deliveryZone ? `Giao tới ${q.deliveryZone}${q.deliveryDistanceKm != null ? ` · ~${num(q.deliveryDistanceKm)} km` : ''}${q.deliveryMinutes ? ` · giao ~${q.deliveryMinutes} phút` : ''}` : undefined}>
                  <VnAddressInput deliveryOnly />
                </Form.Item>
              </>}

              {table && sent.length > 0 && (
                <div className="a-pos-sent">
                  <div className="a-pos-sec">Đã gọi</div>
                  {sent.map((o) => (
                    <div key={o.id} className="a-pos-round">
                      <div className="a-pos-round-head">
                        <span className="a-muted small">{dayjs(o.orderedAt).format('HH:mm')} · <b>Số {orderNo(o)}</b></span>
                        <StatusTag label={ORDER_STATUS[o.status]} />
                        {o.paid && <Tag color="green" bordered={false}>Đã thu</Tag>}
                      </div>
                      {o.items.map((i) => (
                        <div key={i.id} className="a-line small"><span>{i.quantity}× {i.coffeeName}</span><span>{money(i.lineTotal)}</span></div>
                      ))}
                      {!!o.discountAmount && <div className="a-line small a-green"><span>Giảm giá</span><span>-{money(o.discountAmount)}</span></div>}
                    </div>
                  ))}
                  <div className="a-line"><b>Đã gọi</b><b>{money(sentTotal)}</b></div>
                </div>
              )}

              {table && <div className="a-pos-sec">{sent.length ? 'Gọi thêm' : 'Món mới'}</div>}
              {lines.length === 0
                ? <Empty description={table && sent.length ? 'Chọn món bên trái để gọi thêm' : 'Chọn món bên trái'} image={Empty.PRESENTED_IMAGE_SIMPLE} />
                : lines.map((l) => (
                  <div key={l.key} className="a-pos-line">
                    <div className="a-pos-line-top">
                      <span><b>{l.bundleId != null && <Tag color="gold" bordered={false} style={{ marginInlineEnd: 4 }}>Combo</Tag>}{l.name}</b><br /><span className="a-muted small">{money(l.price)}</span></span>
                      <Space>
                        <InputNumber min={1} max={99} size="small" value={l.quantity} onChange={(v) => v && patch(l.key, { quantity: v })} />
                        <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} />
                      </Space>
                    </div>
                  </div>
                ))}

              <Row gutter={8} style={{ marginTop: 12 }}>
                {!isDelivery && (
                  <Col span={12}>
                    <Form.Item name="customerPhone" rules={[{ pattern: PHONE, message: 'SĐT không hợp lệ' }]}>
                      <Input placeholder="SĐT khách (tích điểm)" allowClear />
                    </Form.Item>
                  </Col>
                )}
                <Col span={isDelivery ? 24 : 12}>
                  <Input placeholder="Voucher" value={voucher} onChange={(e) => setVoucher(e.target.value.toUpperCase())} />
                </Col>
              </Row>
              <Form.Item name="note" style={{ marginTop: isDelivery ? 8 : 0 }}>
                <Input placeholder={table ? 'Ghi chú cho bar (ít đá, ít ngọt…)' : 'Ghi chú đơn'} />
              </Form.Item>
              {!table && <>
                <Select style={{ width: '100%' }} value={payment} onChange={setPayment} options={options(PAYMENT_METHOD)} />
                {isDelivery && <Checkbox style={{ marginTop: 8 }} checked={paidNow} onChange={(e) => setPaidNow(e.target.checked)}>Đã thu tiền (bỏ chọn = thu khi giao)</Checkbox>}
              </>}
            </Form>

            {lines.length > 0 && (
              <div className="a-pos-total">
                <div className="a-line"><span>Tạm tính</span><span>{money((q?.subtotal ?? 0) + itemOff.discount)}</span></div>
                {!!itemOff.discount && <div className="a-line a-green"><span>{itemOff.label}</span><span>-{money(itemOff.discount)}</span></div>}
                {!!q?.promotionDiscount && <div className="a-line a-green"><span>{q.promotionName}</span><span>-{money(q.promotionDiscount)}</span></div>}
                {!!q?.voucherDiscount && <div className="a-line a-green"><span>Voucher</span><span>-{money(q.voucherDiscount)}</span></div>}
                {q?.voucherMessage && <div className="a-line a-red"><span>{q.voucherMessage}</span></div>}
                {!!q?.shippingFee && <div className="a-line"><span>Phí giao</span><span>{money(q.shippingFee)}</span></div>}
                {q?.deliveryNote && <div className="small" style={{ color: '#d46b08' }}><ExclamationCircleFilled /> {q.deliveryNote}</div>}
                <div className="a-line a-big"><span>{table && sent.length ? 'Gọi thêm' : 'Tổng'}</span><span>{money(q?.total ?? 0)}</span></div>
              </div>
            )}
            {belowMin && <div className="a-muted small" style={{ marginBottom: 8 }}>Giao hàng cho đơn từ {money(minDelivery!)}</div>}
            {table && (sent.length > 0 || live?.occupied) && (
              <div className="a-line a-big a-pos-due"><span>Cần thu</span><span>{money(due)}</span></div>
            )}

            {table ? (
              <Space.Compact block>
                <Button type="primary" size="large" style={{ flex: 1 }} disabled={blocked} loading={create.isPending} onClick={submit}>
                  Gửi món{lines.length ? ` (${lines.reduce((n, l) => n + l.quantity, 0)})` : ''}
                </Button>
                <Button size="large" style={{ flex: 1 }} className="a-pos-pay" disabled={!sent.length && !live?.occupied}
                  onClick={() => { setGiven(null); setPayMethod('CASH'); setPayOpen(true) }}>
                  {due > 0 || sent.length ? 'Thanh toán' : 'Trả bàn'}
                </Button>
              </Space.Compact>
            ) : (
              <Space.Compact block>
                <Tooltip title="Khách chưa thanh toán được: cất giỏ thành đơn chờ, gọi cho khách sau">
                  <Button size="large" icon={<PauseCircleOutlined />} disabled={!lines.length} onClick={hold}>Lưu chờ</Button>
                </Tooltip>
                <Button type="primary" size="large" style={{ flex: 1 }} disabled={blocked || (isDelivery && quote.isError)} loading={create.isPending} onClick={submit}>
                  {kind === 'TAKE_AWAY' ? `Thu tiền & tạo đơn${q ? ` · ${money(q.total)}` : ''}` : 'Tạo đơn giao'}
                </Button>
              </Space.Compact>
            )}
          </Card>
        </Col>
      </Row>

      <Modal open={pickTable} title="Chuyển sang bàn" footer={null} onCancel={() => setPickTable(false)} destroyOnHidden>
        <p className="a-muted">Các món đang chọn{table ? ' (chưa gửi)' : ''} và ghi chú sẽ chuyển sang bàn được chọn — bấm “Gửi món” ở bàn đó để gửi bar.</p>
        <div className="a-pick-tables">
          {tables.filter((t) => t.status !== 'INACTIVE' && t.id !== table?.id).map((t) => (
            <Button key={t.id} onClick={() => switchTo({ kind: 'TABLE', table: t })}
              type={t.occupied ? 'default' : 'dashed'} style={{ height: 'auto', padding: '6px 10px', textAlign: 'left' }}>
              <b>Bàn {t.tableNo}</b>
              <div className="a-muted small">{[t.floor, t.area].filter(Boolean).join(' · ')}{t.occupied ? ' · có khách' : ' · trống'}</div>
            </Button>
          ))}
        </div>
      </Modal>

      {table && (
        <Modal open={payOpen} title={`Thanh toán bàn ${table.tableNo}`} onCancel={() => setPayOpen(false)}
          okText={due ? `Thu ${money(due)} & trả bàn` : 'Trả bàn'} onOk={() => checkout.mutate()}
          okButtonProps={{ disabled: waiting.length > 0, loading: checkout.isPending }} destroyOnHidden>
          {lines.length > 0 && <Alert type="warning" showIcon style={{ marginBottom: 12 }} message={`Còn ${lines.length} món chưa gửi — gửi món hoặc xóa trước khi thanh toán`} />}
          {waiting.length > 0 && <Alert type="error" showIcon style={{ marginBottom: 12 }}
            message={`Đơn khách tự gọi chưa nhận pha: ${waiting.map((o) => `số ${orderNo(o)}`).join(', ')}`} description="Nhận hoặc hủy ở màn Điều phối đơn trước khi thanh toán." />}
          {sent.map((o) => (
            <div key={o.id} className="a-line"><span>Số {orderNo(o)} · {o.items.reduce((n, i) => n + i.quantity, 0)} món</span>
              <span>{o.paid ? <Tag color="green" bordered={false}>Đã thu</Tag> : money(unpaidOf(o))}</span></div>
          ))}
          {!sent.length && <div className="a-muted">Bàn không còn đơn nào — trả bàn để mở lại.</div>}
          <div className="a-line a-big" style={{ borderTop: '1px solid var(--line)', marginTop: 8 }}><span>Cần thu</span><span>{money(due)}</span></div>
          {due > 0 && <>
            <Segmented block value={payMethod} onChange={(v) => setPayMethod(v as PaymentMethod)} options={options(PAYMENT_METHOD)} style={{ margin: '8px 0' }} />
            {payMethod === 'CASH' && (
              <Row gutter={8} align="middle">
                <Col span={14}><MoneyInput placeholder="Khách đưa" value={given ?? undefined} onChange={(v) => setGiven(v)} /></Col>
                <Col span={10} style={{ textAlign: 'right' }}>
                  {given != null && given >= due ? <>Thối lại <b>{money(given - due)}</b></> : given != null ? <span className="a-red">Thiếu {money(due - given)}</span> : null}
                </Col>
              </Row>
            )}
          </>}
        </Modal>
      )}
    </>
  )
}
