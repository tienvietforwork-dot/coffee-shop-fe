import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Alert, Button, DatePicker, Form, Input, Modal, Segmented, Select, Space, Switch, Table, Tag, Tooltip, Typography } from 'antd'
import type { TextAreaRef } from 'antd/es/input/TextArea'
import dayjs, { type Dayjs } from 'dayjs'
import { coreApi } from '@/api/core'
import type { NotificationMessage, NotificationTemplate } from '@/api/types'
import { dateTime } from '@/lib/format'
import { PageHeader } from '../components/PageHeader'
import { useAction } from '../components/useCrud'

const STATUS: Record<NotificationMessage['status'], { text: string; color: string }> = {
  PENDING: { text: 'Chờ gửi', color: 'gold' }, SENT: { text: 'Đã gửi', color: 'blue' }, DELIVERED: { text: 'Đã nhận', color: 'green' }, FAILED: { text: 'Lỗi', color: 'red' },
}

const CHANNEL_COLOR: Record<string, string> = { ZALO: 'blue', ZNS: 'blue', SMS: 'purple', EMAIL: 'green' }

/** biến BE điền vào nội dung (CustomerNotificationService) + giá trị mẫu để xem trước */
const VARS: { key: string; label: string; sample: string; only?: string }[] = [
  { key: 'customer_name', label: 'Tên khách', sample: 'Nguyễn Văn An' },
  { key: 'order_code', label: 'Mã đơn', sample: 'CH261130ABCD' },
  { key: 'amount', label: 'Tổng tiền', sample: '125.000đ' },
  { key: 'status', label: 'Trạng thái đơn', sample: 'đã xác nhận' },
  { key: 'link', label: 'Link theo dõi đơn', sample: `${window.location.origin}/order/CH261130ABCD` },
  { key: 'driver', label: 'Người giao + SĐT', sample: 'Lê Văn Bình 0901234567', only: 'ORDER_DELIVERING' },
  { key: 'reason', label: 'Lý do hủy', sample: 'Hết nguyên liệu', only: 'ORDER_CANCELLED' },
]
const KNOWN = new Set(VARS.map((v) => v.key))

/** điền biến bằng giá trị mẫu, giữ dấu (bản email) */
const fillSample = (text: string) => VARS.reduce((s, v) => s.split(`{${v.key}}`).join(v.sample), text)
/** giống BE: thay biến rồi bỏ dấu (SMS brandname gửi không dấu) */
const render = (text: string) => fillSample(text).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
const unknownVars = (text: string) => [...new Set([...text.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]).filter((k) => !KNOWN.has(k)))]
/** SMS không dấu: 160 ký tự / tin, dài hơn thì ghép tin 153 ký tự / phần */
const smsParts = (len: number) => (len <= 160 ? 1 : Math.ceil(len / 153))

/**
 * Tin nhắn chăm sóc khách hàng theo đơn (QR / online): Zalo ZNS theo mẫu đã được Zalo duyệt, lỗi thì SMS brandname.
 * Chỉ tin giao dịch (không quảng cáo). Bật / tắt từng mẫu, sửa nội dung SMS, xem nhật ký gửi và gửi lại tin lỗi.
 */
export function NotificationsPage() {
  const [tab, setTab] = useState<'log' | 'templates'>('log')
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().subtract(30, 'day'), dayjs()])
  const [status, setStatus] = useState<NotificationMessage['status']>()
  const [phone, setPhone] = useState('')
  const params = { from: range[0].format('YYYY-MM-DD'), to: range[1].format('YYYY-MM-DD'), status, phone: phone || undefined }
  const { data: messages = [], isLoading } = useQuery({ queryKey: ['notification-messages', params], enabled: tab === 'log', queryFn: () => coreApi.notificationMessages(params) })
  const { data: templates = [] } = useQuery({ queryKey: ['notification-templates'], queryFn: coreApi.notificationTemplates })
  const { data: channels } = useQuery({ queryKey: ['notification-channels'], queryFn: coreApi.notificationChannels })
  const [testOpen, setTestOpen] = useState(false)
  const test = useAction(coreApi.testNotification, [['notification-messages']], '')
  const resend = useAction(coreApi.resendNotification, [['notification-messages']], 'Đã đưa lại vào hàng đợi')
  const update = useAction((v: { code: string } & Partial<NotificationTemplate>) => coreApi.updateNotificationTemplate(v.code, v), [['notification-templates']], 'Đã lưu mẫu tin')
  const [edit, setEdit] = useState<NotificationTemplate | null>(null)
  const [form] = Form.useForm()
  const content = (Form.useWatch('smsContent', form) as string | undefined) ?? ''
  const name = (code: string) => code === 'TEST' ? 'Tin thử' : templates.find((t) => t.code === code)?.name ?? code
  const textRef = useRef<TextAreaRef>(null)

  /** chèn biến vào chỗ con trỏ đang đứng */
  const insert = (key: string) => {
    const el = textRef.current?.resizableTextArea?.textArea
    const token = `{${key}}`
    const start = el?.selectionStart ?? content.length
    const end = el?.selectionEnd ?? content.length
    form.setFieldValue('smsContent', content.slice(0, start) + token + content.slice(end))
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(start + token.length, start + token.length) })
  }

  const preview = render(content)
  const unknown = unknownVars(content)

  return (
    <>
      <PageHeader title="Thông báo Zalo / SMS / Email" subtitle="Thông báo theo đơn qua Zalo ZNS, SMS và email: xác nhận, sẵn sàng, đang giao, hoàn tất, hủy" />
      {channels && (
        <Space wrap style={{ marginBottom: 12, display: 'flex' }}>
          <ChannelTag label="SMS" live={channels.smsLive} via={channels.smsProvider === 'ANDROID' ? 'SIM của quán' : 'eSMS'} />
          <ChannelTag label="Zalo" live={!!channels.zaloBotLive || channels.znsLive} via={channels.zaloBotLive ? 'Zalo Bot' : 'eSMS'} />
          <ChannelTag label="Email" live={channels.emailLive} />
          <Tooltip title={channels.smsLive ? undefined : 'Chưa cấu hình kênh SMS thật'}>
            <Button size="small" disabled={!channels.smsLive} onClick={() => { test.reset(); setTestOpen(true) }}>Gửi thử SMS</Button>
          </Tooltip>
        </Space>
      )}
      <Segmented value={tab} onChange={(v) => setTab(v as typeof tab)} style={{ marginBottom: 12 }}
        options={[{ value: 'log', label: 'Nhật ký gửi' }, { value: 'templates', label: 'Mẫu tin' }]} />
      {tab === 'log' && <>
        <Space wrap style={{ marginBottom: 12 }}>
          <DatePicker.RangePicker value={range} onChange={(v) => v && setRange([v[0]!, v[1]!])} format="DD/MM/YYYY" allowClear={false} />
          <Select allowClear placeholder="Trạng thái" style={{ width: 150 }} value={status} onChange={setStatus}
            options={Object.entries(STATUS).map(([k, v]) => ({ value: k, label: v.text }))} />
          <Input allowClear placeholder="Số điện thoại" value={phone} onChange={(e) => setPhone(e.target.value)} style={{ width: 160 }} />
        </Space>
        <Table<NotificationMessage> rowKey="id" size="small" loading={isLoading} dataSource={messages} scroll={{ x: 1000 }}
          columns={[
            { title: 'Lúc', dataIndex: 'createdAt', render: dateTime, width: 140 },
            { title: 'Đơn', dataIndex: 'orderCode' },
            { title: 'Mẫu', dataIndex: 'templateCode', render: name },
            { title: 'Gửi tới', render: (_, m) => m.email ?? m.phone },
            { title: 'Kênh', dataIndex: 'channel', render: (v) => (v ? <Tag color={CHANNEL_COLOR[v as string] ?? 'default'}>{v}</Tag> : '—') },
            { title: 'Nội dung', dataIndex: 'content', ellipsis: true },
            { title: 'Trạng thái', render: (_, m) => <>{m.providerRef?.startsWith('SIM-') ? <Tag>Mô phỏng</Tag> : <Tag color={STATUS[m.status].color}>{STATUS[m.status].text}</Tag>}{m.error && <div className="small a-limit">{m.error}</div>}</> },
            { title: '', render: (_, m) => m.status === 'FAILED' && m.templateCode !== 'TEST' && <Button size="small" onClick={() => resend.mutate(m.id)}>Gửi lại</Button> },
          ]} />
      </>}
      {tab === 'templates' && <>
        <Alert type="info" showIcon style={{ marginBottom: 12 }}
          message="Mẫu ZNS phải được Zalo duyệt trước khi gửi (nhập ID mẫu đã duyệt). SMS brandname tự bỏ dấu khi gửi, tối đa 320 ký tự; chỉ dùng cho tin chăm sóc khách hàng." />
        <Table<NotificationTemplate> rowKey="code" size="small" pagination={false} dataSource={templates}
          columns={[
            { title: 'Mẫu', dataIndex: 'name', render: (v, t) => <><b>{v}</b><div className="a-muted small">{t.code}</div></> },
            { title: 'Bật', dataIndex: 'enabled', render: (v, t) => <Switch checked={v} onChange={(enabled) => update.mutate({ code: t.code, enabled })} /> },
            { title: 'Kênh gửi', render: (_, t) => <Space size={4} wrap>
              {t.znsTemplateId ? <Tooltip title={`ID mẫu ZNS ${t.znsTemplateId}`}><Tag color="blue">ZNS</Tag></Tooltip> : null}
              {(!t.znsTemplateId || t.smsFallback) && <Tag color="purple">{t.znsTemplateId ? 'SMS dự phòng' : 'SMS'}</Tag>}
              {t.emailEnabled && <Tooltip title="Gửi thêm cho khách có email"><Tag color="green">Email</Tag></Tooltip>}
            </Space> },
            {
              title: <Tooltip title="Gửi thêm email (miễn phí) cho khách có email">Email</Tooltip>, dataIndex: 'emailEnabled',
              render: (v, t) => <Switch size="small" checked={v} disabled={!t.enabled} onChange={(emailEnabled) => update.mutate({ code: t.code, emailEnabled })} />,
            },
            {
              title: <Tooltip title="Bản SMS bỏ dấu; rê chuột vào để xem bản email (giữ dấu)">SMS khách nhận (ví dụ)</Tooltip>,
              render: (_, t) => <Tooltip title={<>Email: {fillSample(t.smsContent)}</>}><span className="small">{render(t.smsContent)}</span></Tooltip>,
            },
            { title: '', render: (_, t) => <Button size="small" onClick={() => { setEdit(t); form.setFieldsValue(t) }}>Sửa</Button> },
          ]} />
      </>}
      <Modal open={testOpen} title="Gửi thử SMS" footer={null} destroyOnHidden onCancel={() => setTestOpen(false)}>
        <Form layout="vertical" onFinish={(v: { phone: string }) => test.mutate(v.phone)}>
          <Form.Item name="phone" label="Số điện thoại nhận" extra="Gửi một tin thật, tính cước như SMS thường" rules={[{ required: true, message: 'Nhập số điện thoại' }]}>
            <Input inputMode="tel" placeholder="VD: 0912345678" />
          </Form.Item>
          {test.data && <Alert showIcon style={{ marginBottom: 12 }} type={test.data.error ? 'error' : 'success'}
            message={test.data.error ?? 'Đã giao tin cho nhà cung cấp, kiểm tra điện thoại nhận'} />}
          <Button type="primary" htmlType="submit" block loading={test.isPending}>Gửi</Button>
        </Form>
      </Modal>
      <Modal open={!!edit} width={640} title={edit && `Mẫu tin · ${edit.name}`} onCancel={() => setEdit(null)} destroyOnHidden
        footer={<Button type="primary" loading={update.isPending} disabled={unknown.length > 0} onClick={() => form.submit()}>Lưu</Button>}>
        <Form form={form} layout="vertical" onFinish={(v) => update.mutate({ code: edit!.code, ...v }, { onSuccess: () => setEdit(null) })}>
          <Form.Item label="Chèn thông tin của đơn (bấm để chèn vào chỗ con trỏ)" style={{ marginBottom: 8 }}>
            <Space size={[4, 4]} wrap>
              {VARS.filter((v) => !v.only || v.only === edit?.code).map((v) => (
                <Tooltip key={v.key} title={`{${v.key}} · ví dụ: ${v.sample}`}>
                  <Tag color="geekblue" style={{ cursor: 'pointer' }} onClick={() => insert(v.key)}>+ {v.label}</Tag>
                </Tooltip>
              ))}
            </Space>
          </Form.Item>
          <Form.Item name="smsContent" label="Nội dung SMS (gõ có dấu cũng được, hệ thống tự bỏ dấu khi gửi)" rules={[{ required: true, message: 'Nhập nội dung' }]}
            validateStatus={unknown.length || preview.length > 320 ? 'error' : undefined}
            help={unknown.length ? `Biến không tồn tại: ${unknown.map((k) => `{${k}}`).join(', ')} — bấm các nút ở trên để chèn đúng`
              : preview.length > 320 ? 'Tin sau khi điền thông tin dài quá 320 ký tự' : undefined}>
            <Input.TextArea ref={textRef} rows={4} />
          </Form.Item>
          <div className="a-muted small" style={{ marginBottom: 4 }}>
            Xem trước với đơn mẫu · {preview.length} ký tự · {smsParts(preview.length)} tin SMS
          </div>
          <Typography.Paragraph style={{ background: 'rgba(140,106,82,.08)', padding: '8px 12px', borderRadius: 8, whiteSpace: 'pre-wrap' }}>
            {preview || <span className="a-muted">Chưa có nội dung</span>}
          </Typography.Paragraph>
          <div className="a-grid-2">
            <Form.Item name="znsTemplateId" label="ID mẫu ZNS (Zalo đã duyệt)" extra="Để trống: chỉ gửi SMS">
              <Input placeholder="VD: 298765" />
            </Form.Item>
            <Form.Item name="smsFallback" label="Gửi SMS khi Zalo lỗi" valuePropName="checked"><Switch /></Form.Item>
          </div>
          <Form.Item name="emailEnabled" label="Gửi thêm email (giữ dấu tiếng Việt, kèm nút Theo dõi đơn)" valuePropName="checked"
            extra="Chỉ gửi cho khách đã nhập email lúc đặt đơn hoặc trong tài khoản"><Switch /></Form.Item>
        </Form>
      </Modal>
    </>
  )
}

function ChannelTag({ label, live, via }: { label: string; live: boolean; via?: string }) {
  return <Tag color={live ? 'green' : 'gold'}>{label}: {live ? `gửi thật${via ? ` qua ${via}` : ''}` : 'mô phỏng'}</Tag>
}
