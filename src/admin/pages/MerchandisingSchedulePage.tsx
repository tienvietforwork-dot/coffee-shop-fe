import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { App, Alert, Button, Card, DatePicker, Form, Input, InputNumber, Modal, Select, Space, Table, Tag, Typography } from 'antd'
import dayjs from 'dayjs'
import { merchandisingApi } from '@/api/merchandising'
import { merchandisingScheduleApi as api, type LegacyScheduleSlot, type SchedulePayload, type ScheduleRow, type ScheduleSlot } from '@/api/merchandisingSchedule'
import { errorMessage } from '@/api/client'
import { MerchandisingHistoryButton } from '@/admin/components/MerchandisingHistoryButton'
const { Title, Text } = Typography
const slots: { value: ScheduleSlot; label: string }[] = [{ value: 'MORNING', label: 'Buổi sáng (05:00–12:00)' }, { value: 'AFTERNOON', label: 'Buổi chiều (12:00–18:00)' }, { value: 'WEEKEND', label: 'Cuối tuần' }]
const legacySlotLabels: Record<LegacyScheduleSlot, string> = { SEASONAL: 'Mùa vụ (lịch cũ)', CUSTOM: 'Theo khoảng thời gian (lịch cũ)' }
const isSupportedSlot = (value: unknown): value is ScheduleSlot => slots.some(option => option.value === value)
const sections = [{ value: 'FEATURED', label: 'Nổi bật' }, { value: 'BEST_SELLER', label: 'Bán chạy' }, { value: 'NEW_ARRIVAL', label: 'Sản phẩm mới' }, { value: 'RECOMMENDED', label: 'Đề xuất' }]
const sectionLabels: Record<string, string> = { HOME: 'Trang chủ', FEATURED: 'Nổi bật', BEST_SELLER: 'Bán chạy', NEW_ARRIVAL: 'Sản phẩm mới', RECOMMENDED: 'Đề xuất' }
type TargetType = 'COFFEE' | 'BUNDLE'
type FormValues = { name?: string; targetType?: TargetType; coffeeId?: number | null; productBundleId?: number | null; section?: SchedulePayload['section']; slot?: ScheduleSlot | LegacyScheduleSlot; priority?: number; dates?: [dayjs.Dayjs, dayjs.Dayjs]; weekdays?: number[]; months?: number[] }

export function MerchandisingSchedulePage() {
  const { message, modal } = App.useApp()
  const queryClient = useQueryClient()
  const [form] = Form.useForm<FormValues>()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<ScheduleRow | null>(null)
  const [saving, setSaving] = useState(false)
  const [preview, setPreview] = useState<ScheduleRow | null>(null)
  const [scheduleSearch, setScheduleSearch] = useState('')
  const [scheduleStatusFilter, setScheduleStatusFilter] = useState('ALL')
  const [scheduleTargetFilter, setScheduleTargetFilter] = useState('ALL')
  const targetType = Form.useWatch('targetType', form) ?? 'COFFEE'
  const rows = useQuery({ queryKey: ['merch-schedules'], queryFn: api.list })
  const menu = useQuery({ queryKey: ['merch-menu'], queryFn: merchandisingApi.placementOverview })
  const bundles = useQuery({ queryKey: ['merch-bundles'], queryFn: merchandisingApi.bundles })
  const products = menu.data?.coffees ?? []
  function isDisplayedNow(row: ScheduleRow): boolean | null {
    if (!row.visibleNow) return false
    if (row.targetType === 'BUNDLE' || row.productBundleId) {
      if (bundles.isLoading) return null
      const bundle = (bundles.data ?? []).find(item => item.id === row.productBundleId)
      return Boolean(bundle?.status === 'ACTIVE' && bundle.availableNow)
    }
    if (menu.isLoading) return null
    const coffee = products.find(item => item.id === row.coffeeId)
    return Boolean(coffee && coffee.status === 'AVAILABLE' && !coffee.autoSoldOut)
  }
  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['merch-schedules'] }),
      queryClient.invalidateQueries({ queryKey: ['merch-bundles'] }),
      queryClient.invalidateQueries({ queryKey: ['merch-public-bundles'] }),
    ])
  }

  function edit(row: ScheduleRow | null) {
    setEditing(row)
    form.resetFields()
    const rowTargetType = row?.targetType ?? (row?.productBundleId ? 'BUNDLE' : 'COFFEE')
    form.setFieldsValue(row ? {
      name: row.name,
      targetType: rowTargetType,
      coffeeId: row.coffeeId,
      productBundleId: row.productBundleId,
      section: row.section,
      slot: row.slot,
      priority: row.priority,
      dates: [dayjs(row.startsAt), dayjs(row.endsAt)],
      weekdays: row.weekdays,
      months: row.months,
    } : { name: '', targetType: 'COFFEE', section: 'FEATURED', slot: 'MORNING', priority: 0, weekdays: [], months: [] })
    setOpen(true)
  }

  async function save() {
    try {
      const values = await form.validateFields()
      if (!isSupportedSlot(values.slot)) throw Error('Chọn buổi sáng, buổi chiều hoặc cuối tuần')
      if (!values.dates?.[0] || !values.dates?.[1] || !values.dates[0].isBefore(values.dates[1])) {
        throw Error('Ngày kết thúc phải sau ngày bắt đầu')
      }
      const payload: SchedulePayload = {
        name: (values.name ?? '').trim(),
        coffeeId: values.targetType === 'COFFEE' ? values.coffeeId ?? undefined : undefined,
        productBundleId: values.targetType === 'BUNDLE' ? values.productBundleId ?? undefined : undefined,
        section: values.targetType === 'BUNDLE' ? 'HOME' : values.section ?? 'FEATURED',
        slot: values.slot,
        priority: values.priority ?? 0,
        startsAt: values.dates[0].format('YYYY-MM-DDTHH:mm:ss'),
        endsAt: values.dates[1].format('YYYY-MM-DDTHH:mm:ss'),
        weekdays: values.weekdays ?? [],
        months: values.months ?? [],
      }
      setSaving(true)
      if (editing) await api.update(editing.id, payload)
      else await api.create(payload)
      message.success('Đã lưu lịch nháp')
      setOpen(false)
      await refresh()
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in e) return
      message.error(e instanceof Error && !('response' in e) ? e.message : errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  async function run(fn: () => Promise<unknown>) {
    try { await fn(); message.success('Cập nhật thành công'); await refresh() }
    catch (e) { message.error(errorMessage(e)) }
  }

  async function show(row: ScheduleRow) {
    try { const result = await api.preview(row.id); setPreview(result[0] ?? null) }
    catch (e) { message.error(errorMessage(e)) }
  }

  return <div style={{ padding: 24 }}>
    <Space style={{ width: '100%', justifyContent: 'space-between' }} wrap>
      <div><Title level={3} style={{ marginBottom: 0 }}>Lịch trưng bày</Title><Text type="secondary">Một nơi quản lý lịch hiển thị cà phê và lịch bán combo</Text></div>
      <Button type="primary" onClick={() => edit(null)}>+ Tạo lịch</Button>
    </Space>
    {rows.isError && <Alert type="error" showIcon message="Không tải được lịch trưng bày" action={<Button size="small" onClick={() => void rows.refetch()}>Thử lại</Button>} style={{ marginTop: 16 }} />}
    <Card style={{ marginTop: 20 }}>
      <Alert type="info" showIcon style={{ marginBottom: 16 }} message="Cách đọc trạng thái hiển thị" description="Đang hiển thị nghĩa là lịch đã công bố, đang đúng ngày/giờ áp dụng và sản phẩm còn bán. Combo còn cần ở trạng thái kích hoạt. Lịch đã công bố nhưng ngoài thời gian áp dụng, bản nháp hoặc sản phẩm tạm ngưng/hết hàng sẽ chưa hiển thị với khách." />
      <Space wrap style={{ display: 'flex', marginBottom: 16 }}>
        <Input.Search allowClear value={scheduleSearch} onChange={e => setScheduleSearch(e.target.value)} placeholder="Tìm tên lịch, cà phê hoặc combo" style={{ width: 330 }} />
        <Select value={scheduleStatusFilter} onChange={setScheduleStatusFilter} style={{ width: 170 }} options={[
          { value: 'ALL', label: 'Mọi trạng thái' }, { value: 'DRAFT', label: 'Bản nháp' }, { value: 'PUBLISHED', label: 'Đã công bố' },
        ]} />
        <Select value={scheduleTargetFilter} onChange={setScheduleTargetFilter} style={{ width: 160 }} options={[
          { value: 'ALL', label: 'Cà phê và combo' }, { value: 'COFFEE', label: 'Cà phê' }, { value: 'BUNDLE', label: 'Combo' },
        ]} />
      </Space>
      <Table<ScheduleRow> rowKey="id" loading={rows.isLoading} dataSource={(rows.data ?? []).filter(row => {
        const query = scheduleSearch.trim().toLocaleLowerCase()
        const isBundle = row.targetType === 'BUNDLE' || Boolean(row.productBundleId)
        const searchable = `${row.name} ${row.targetName ?? ''} ${row.coffeeName ?? ''}`.toLocaleLowerCase()
        return (!query || searchable.includes(query))
          && (scheduleStatusFilter === 'ALL' || row.status === scheduleStatusFilter)
          && (scheduleTargetFilter === 'ALL' || (scheduleTargetFilter === 'BUNDLE') === isBundle)
      })} scroll={{ x: 1100 }} pagination={{ pageSize: 8 }} columns={[
        { title: 'Tên lịch', dataIndex: 'name' },
        { title: 'Đối tượng', render: (_: unknown, r: ScheduleRow) => <Space><Tag color={r.targetType === 'BUNDLE' || r.productBundleId ? 'purple' : 'blue'}>{r.targetType === 'BUNDLE' || r.productBundleId ? 'Combo' : 'Cà phê'}</Tag>{r.targetName ?? r.coffeeName}</Space> },
        { title: 'Khu vực', dataIndex: 'section', render: (v: string, r: ScheduleRow) => r.targetType === 'BUNDLE' || r.productBundleId ? 'Danh sách combo' : sectionLabels[v] ?? v },
        { title: 'Khung', dataIndex: 'slot', render: (v: ScheduleRow['slot']) => isSupportedSlot(v) ? slots.find(s => s.value === v)?.label : legacySlotLabels[v] },
        { title: 'Từ', dataIndex: 'startsAt', render: (v: string) => dayjs(v).format('DD/MM/YYYY HH:mm') },
        { title: 'Đến', dataIndex: 'endsAt', render: (v: string) => dayjs(v).format('DD/MM/YYYY HH:mm') },
        { title: 'Ưu tiên', dataIndex: 'priority' },
        { title: 'Trạng thái', render: (_: unknown, r: ScheduleRow) => {
          const displayed = isDisplayedNow(r)
          return <Space wrap>
            <Tag color={r.status === 'PUBLISHED' ? 'green' : 'default'}>{r.status === 'PUBLISHED' ? 'ĐÃ CÔNG BỐ' : 'BẢN NHÁP'}</Tag>
            <Tag color={displayed === null ? 'default' : displayed ? 'blue' : 'orange'}>{displayed === null ? 'Đang kiểm tra' : displayed ? 'Đang hiển thị' : 'Chưa hiển thị'}</Tag>
          </Space>
        } },
        { title: 'Thao tác', render: (_: unknown, r: ScheduleRow) => <Space wrap>
          <MerchandisingHistoryButton type="SCHEDULE" id={r.id} title={r.name} />
          <Button size="small" title={r.status === 'PUBLISHED' ? 'Thu hồi lịch trước khi sửa' : undefined} disabled={r.status === 'PUBLISHED'} onClick={() => edit(r)}>Sửa</Button>
          <Button size="small" onClick={() => run(() => r.status === 'PUBLISHED' ? api.unpublish(r.id) : api.publish(r.id))}>{r.status === 'PUBLISHED' ? 'Thu hồi' : 'Công bố'}</Button>
          <Button size="small" onClick={() => show(r)}>Xem trước</Button>
          <Button danger size="small" title={r.status === 'PUBLISHED' ? 'Thu hồi lịch trước khi xóa' : undefined} disabled={r.status === 'PUBLISHED'} onClick={() => modal.confirm({ title: 'Xóa lịch?', onOk: () => run(() => api.remove(r.id)) })}>Xóa</Button>
        </Space> },
      ]} />
    </Card>

    <Modal title={editing ? 'Sửa lịch' : 'Tạo lịch'} open={open} onCancel={() => setOpen(false)} onOk={() => void save()} confirmLoading={saving} okText="Lưu nháp" forceRender width={680}>
      <Form form={form} layout="vertical">
        <Form.Item label="Tên lịch" name="name" rules={[{ required: true, whitespace: true, message: 'Nhập tên lịch' }, { max: 150, message: 'Tên tối đa 150 ký tự' }]}><Input maxLength={150} /></Form.Item>
        <Form.Item label="Áp dụng cho" name="targetType" rules={[{ required: true }]}>
          <Select options={[{ value: 'COFFEE', label: 'Cà phê' }, { value: 'BUNDLE', label: 'Combo' }]} onChange={(value: TargetType) => {
            form.setFieldsValue({ coffeeId: undefined, productBundleId: undefined, section: value === 'BUNDLE' ? 'HOME' : 'FEATURED' })
          }} />
        </Form.Item>
        {targetType === 'COFFEE'
          ? <>
            <Form.Item label="Sản phẩm" name="coffeeId" rules={[{ required: true, message: 'Chọn sản phẩm' }]}>
              <Select showSearch optionFilterProp="label" loading={menu.isLoading} options={products.map(c => ({ value: c.id, label: `${c.name} · ${Number(c.price).toLocaleString('vi-VN')}đ` }))} />
            </Form.Item>
            <Space style={{ display: 'flex' }} align="start">
              <Form.Item label="Khu vực" name="section" rules={[{ required: true }]}><Select style={{ width: 210 }} options={sections} /></Form.Item>
              <Form.Item label="Ưu tiên" name="priority"><InputNumber min={0} max={10000} style={{ width: 110 }} /></Form.Item>
            </Space>
          </>
          : <>
            <Form.Item label="Combo" name="productBundleId" rules={[{ required: true, message: 'Chọn combo' }]}>
              <Select showSearch optionFilterProp="label" loading={bundles.isLoading} options={(bundles.data ?? []).map(b => ({ value: b.id, label: `${b.name} · ${Number(b.bundlePrice).toLocaleString('vi-VN')}đ · ${b.status}` }))} />
            </Form.Item>
            <Form.Item label="Ưu tiên" name="priority"><InputNumber min={0} max={10000} style={{ width: 110 }} /></Form.Item>
            <Alert type="info" showIcon message="Lịch combo dùng chung khung giờ và ngày áp dụng với lịch trưng bày. Combo chỉ hiện cho khách khi combo đang kích hoạt và lịch đã công bố." />
          </>}
        <Form.Item label="Khung hiển thị" name="slot" rules={[{ required: true, validator: (_, value) => isSupportedSlot(value) ? Promise.resolve() : Promise.reject(new Error('Chọn buổi sáng, buổi chiều hoặc cuối tuần')) }]}>
          <Select options={[...(editing && !isSupportedSlot(editing.slot) ? [{ value: editing.slot, label: legacySlotLabels[editing.slot], disabled: true }] : []), ...slots]} />
        </Form.Item>
        {editing && !isSupportedSlot(editing.slot) && <Text type="warning">Khung lịch cũ đã ngừng hỗ trợ. Chọn khung mới trước khi lưu.</Text>}
        <Form.Item label="Thời gian áp dụng" name="dates" rules={[{ required: true, message: 'Chọn ngày bắt đầu và kết thúc' }, { validator: (_, value?: [dayjs.Dayjs, dayjs.Dayjs]) => !value?.[0] || !value?.[1] || value[0].isBefore(value[1]) ? Promise.resolve() : Promise.reject(new Error('Ngày kết thúc phải sau ngày bắt đầu')) }]}>
          <DatePicker.RangePicker showTime format="DD/MM/YYYY HH:mm" style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item label="Ngày trong tuần (để trống = mọi ngày; cuối tuần = T7/CN)" name="weekdays"><Select mode="multiple" options={['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((label, i) => ({ value: i + 1, label }))} /></Form.Item>
        <Form.Item label="Tháng áp dụng (để trống = mọi tháng)" name="months"><Select mode="multiple" options={Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: `Tháng ${i + 1}` }))} /></Form.Item>
        <Text type="secondary">Lưu nháp trước, kiểm tra xung đột rồi công bố. Múi giờ cửa hàng: Việt Nam (UTC+7).</Text>
      </Form>
    </Modal>
    <Modal title="Xem trước lịch" open={!!preview} footer={null} onCancel={() => setPreview(null)}>{preview && <Space direction="vertical"><b>{preview.name}</b><div>{preview.targetName ?? preview.coffeeName} · {Number(preview.price).toLocaleString('vi-VN')}đ</div><div>Khu vực: {preview.targetType === 'BUNDLE' || preview.productBundleId ? 'Danh sách combo' : preview.section} · Khung: {preview.slot}</div><div>Hiệu lực: {dayjs(preview.startsAt).format('DD/MM/YYYY HH:mm')} – {dayjs(preview.endsAt).format('DD/MM/YYYY HH:mm')}</div><Tag color={isDisplayedNow(preview) ? 'green' : 'orange'}>{isDisplayedNow(preview) ? 'Đang hiển thị' : 'Chưa hiển thị lúc này'}</Tag></Space>}</Modal>
  </div>
}
