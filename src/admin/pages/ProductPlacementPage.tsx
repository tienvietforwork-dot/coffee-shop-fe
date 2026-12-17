import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { App, Button, Card, DatePicker, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Switch, Table, Tag, Typography } from 'antd'
import dayjs from 'dayjs'
import { errorMessage } from '@/api/client'
import {
  merchandisingApi,
  sectionLabels,
  type Placement,
  type PlacementPayload,
  type PlacementSection,
  type PlacementSuggestion,
} from '../../api/merchandising'
import { MerchandisingHistoryButton } from '../components/MerchandisingHistoryButton'

type AudienceSegment = 'ALL' | 'NEW' | 'REGULAR' | 'POTENTIAL' | 'VIP' | 'CHURN_RISK'
type Values = { coffeeId: number; section: PlacementSection; targetCategoryId?: number; title?: string; displayOrder?: number; audienceSegment?: AudienceSegment; rotationIntervalMinutes?: number | null; appearanceLimit?: number | null; active: boolean; excluded: boolean; exclusionReason?: string; dates?: [dayjs.Dayjs | null, dayjs.Dayjs | null] | null }
type AdminAction = { run: () => Promise<unknown>; successMessage: string; onSuccess?: () => void }
export function ProductPlacementPage() {
  const { message } = App.useApp()
  const qc = useQueryClient()
  const [form] = Form.useForm<Values>()
  const [visibilityForm] = Form.useForm<{ coffeeId?: number; reason?: string; restoreAt?: dayjs.Dayjs }>()
  const selectedSection = Form.useWatch('section', form)
  const excluded = Form.useWatch('excluded', form)
  const [editing, setEditing] = useState<Placement | null>(null)
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [suggestionSection, setSuggestionSection] = useState<PlacementSection>('BEST_SELLER')
  const [placementSearch, setPlacementSearch] = useState('')
  const [placementSectionFilter, setPlacementSectionFilter] = useState('ALL')
  const [placementStatusFilter, setPlacementStatusFilter] = useState('ALL')
  const [copying, setCopying] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewWidth, setPreviewWidth] = useState(1180)
  const [visibilityOpen, setVisibilityOpen] = useState(false)
  const { data: suggestions = [], isFetching: suggestionsLoading } = useQuery({
    queryKey: ['merch-placement-suggestions', suggestionSection],
    queryFn: () => merchandisingApi.placementSuggestions(suggestionSection),
  })
  const { data = [], isLoading, isError, refetch } = useQuery({ queryKey: ['merch-placements'], queryFn: merchandisingApi.placements })
  const { data: overview } = useQuery({ queryKey: ['merch-placement-overview'], queryFn: merchandisingApi.placementOverview })
  const preview = useQuery({ queryKey: ['merch-public-placements'], queryFn: merchandisingApi.publicPlacements, enabled: previewOpen })
  const coffees = overview?.coffees ?? []
  const hiddenCoffees = coffees.filter(c => c.status === 'HIDDEN')
  const editableCoffeeId = editing?.coffee.id
  const coffeeOptions = coffees
    .filter(c => (c.status === 'AVAILABLE' && !c.autoSoldOut) || c.id === editableCoffeeId)
    .map(c => ({
      value: c.id,
      label: c.status === 'AVAILABLE' && !c.autoSoldOut
        ? c.name
        : `${c.name} · ${c.autoSoldOut || c.status === 'SOLD_OUT' ? 'Hết hàng' : c.status === 'HIDDEN' ? 'Đang ẩn' : 'Ngừng bán'}`,
      disabled: !(c.status === 'AVAILABLE' && !c.autoSoldOut),
    }))
  const action = useMutation({
    mutationFn: (task: AdminAction) => task.run(),
    onSuccess: (_result, task) => {
      void qc.invalidateQueries({ queryKey: ['merch-placement-overview'] })
      void qc.invalidateQueries({ queryKey: ['merch-placements'] })
      void qc.invalidateQueries({ queryKey: ['merch-public-placements'] })
      void qc.invalidateQueries({ queryKey: ['merch-coffees'] })
      void qc.invalidateQueries({ queryKey: ['menu'] })
      task.onSuccess?.()
      message.success(task.successMessage)
    },
    onError: (e) => message.error(errorMessage(e)),
  })
  const edit = (p?: Placement) => {
    setCopying(false)
    setEditing(p ?? null)
    form.resetFields()
    form.setFieldsValue(p ? { coffeeId: p.coffee.id, section: p.section, targetCategoryId: p.targetCategoryId ?? undefined, title: p.title ?? '', displayOrder: p.displayOrder,
      active: p.active, excluded: p.excluded, exclusionReason: p.exclusionReason ?? '', audienceSegment: p.audienceSegment ?? 'ALL', rotationIntervalMinutes: p.rotationIntervalMinutes ?? 0, appearanceLimit: p.appearanceLimit ?? null, dates: [p.startsAt ? dayjs(p.startsAt) : null, p.endsAt ? dayjs(p.endsAt) : null] }
      : { coffeeId: undefined, section: 'FEATURED', targetCategoryId: undefined, title: '', displayOrder: 0, active: true, excluded: false, exclusionReason: '', audienceSegment: 'ALL', rotationIntervalMinutes: 0, appearanceLimit: null, dates: [null, null] })
    setOpen(true)
  }
  const copyPlacement = (p: Placement) => {
    setEditing(null)
    setCopying(true)
    form.resetFields()
    form.setFieldsValue({ coffeeId: undefined, section: p.section, targetCategoryId: p.targetCategoryId ?? undefined,
      title: p.title ?? '', displayOrder: p.displayOrder, active: p.active, excluded: p.excluded, exclusionReason: p.exclusionReason ?? '',
      audienceSegment: p.audienceSegment ?? 'ALL', rotationIntervalMinutes: p.rotationIntervalMinutes ?? 0, appearanceLimit: p.appearanceLimit ?? null,
      dates: [p.startsAt ? dayjs(p.startsAt) : null, p.endsAt ? dayjs(p.endsAt) : null] })
    setOpen(true)
  }
  const save = async () => {
    let v: Values
    try {
      v = await form.validateFields()
    } catch {
      return
    }
    if (v.section === 'CATEGORY' && !v.targetCategoryId) {
      form.setFields([{ name: 'targetCategoryId', errors: ['Chọn danh mục cần trưng bày'] }])
      message.error('Chọn danh mục cần trưng bày')
      return
    }
    const [startsAt, endsAt] = v.dates ?? [null, null]
    if (startsAt && endsAt && !endsAt.isAfter(startsAt)) {
      form.setFields([{ name: 'dates', errors: ['Thời gian kết thúc phải sau thời gian bắt đầu'] }])
      message.error('Thời gian kết thúc phải sau thời gian bắt đầu')
      return
    }
    if (v.excluded && !v.exclusionReason?.trim()) {
      form.setFields([{ name: 'exclusionReason', errors: ['Nhập lý do loại trừ để quản lý dễ kiểm tra'] }])
      message.error('Cần nhập lý do loại trừ sản phẩm')
      return
    }
    const selectedCoffee = coffees.find(c => c.id === v.coffeeId)
    const isCurrentUnavailableCoffee = editing?.coffee.id === v.coffeeId
      && (!selectedCoffee || selectedCoffee.status !== 'AVAILABLE' || selectedCoffee.autoSoldOut)
    if ((!selectedCoffee || selectedCoffee.status !== 'AVAILABLE' || selectedCoffee.autoSoldOut)
      && !isCurrentUnavailableCoffee) {
      const reason = selectedCoffee?.autoSoldOut || selectedCoffee?.status === 'SOLD_OUT'
        ? 'Món đã hết hàng' : selectedCoffee?.status === 'HIDDEN' ? 'Món đang bị ẩn' : 'Chỉ có thể chọn món đang bán và còn hàng'
      form.setFields([{ name: 'coffeeId', errors: [reason] }])
      message.error(reason)
      return
    }
    const targetCategoryId = v.section === 'CATEGORY' ? v.targetCategoryId : undefined
    const duplicate = data.find(p => p.id !== editing?.id && p.coffee.id === v.coffeeId && p.section === v.section
      && (v.section === 'CATEGORY' ? p.targetCategoryId === targetCategoryId : !p.targetCategoryId))
    if (duplicate) {
      const location = v.section === 'CATEGORY' ? `${sectionLabels[v.section]} ${duplicate.targetCategoryName ?? ''}` : sectionLabels[v.section]
      const reason = `${duplicate.coffee.name} đã có cấu hình trong khu vực ${location}`
      form.setFields([{ name: 'coffeeId', errors: [reason] }])
      message.error(reason)
      return
    }
    const body: PlacementPayload = { coffeeId: v.coffeeId, section: v.section, targetCategoryId,
      audienceSegment: v.audienceSegment ?? 'ALL', rotationIntervalMinutes: v.rotationIntervalMinutes || null, appearanceLimit: v.appearanceLimit || null,
      title: v.title?.trim(), displayOrder: v.displayOrder ?? 0,
      active: v.active, excluded: v.excluded, exclusionReason: v.excluded ? v.exclusionReason?.trim() : undefined, publicationStatus: 'DRAFT',
      startsAt: startsAt?.format('YYYY-MM-DDTHH:mm:ss') ?? null,
      endsAt: endsAt?.format('YYYY-MM-DDTHH:mm:ss') ?? null }
    setSaving(true)
    try {
      if (editing) await merchandisingApi.updatePlacement(editing.id, body)
      else await merchandisingApi.createPlacement(body)
      setOpen(false); message.success('Đã lưu cấu hình')
      void qc.invalidateQueries({ queryKey: ['merch-placement-overview'] })
      void qc.invalidateQueries({ queryKey: ['merch-placements'] })
      void qc.invalidateQueries({ queryKey: ['merch-public-placements'] })
    } catch (e) { message.error(errorMessage(e)) }
    finally { setSaving(false) }
  }
  const publish = (placement: Placement) => {
    const coffee = placement.coffee
    if (coffee.autoSoldOut || coffee.status === 'SOLD_OUT') {
      message.error(`${coffee.name} đã hết hàng. Hãy bổ sung nguyên liệu hoặc tồn kho rồi thử công bố lại.`)
      return
    }
    if (coffee.status === 'HIDDEN') {
      message.error(`${coffee.name} đang bị ẩn. Hãy chuyển sang Đang bán trước khi công bố.`)
      return
    }
    if (coffee.status === 'DISCONTINUED') {
      message.error(`${coffee.name} đã ngừng bán và không thể công bố.`)
      return
    }
    if (!placement.active) {
      message.error('Cấu hình đang tắt. Hãy bật cấu hình trước khi công bố.')
      return
    }
    if (placement.endsAt && !dayjs(placement.endsAt).isAfter(dayjs())) {
      message.error('Cấu hình đã hết hạn. Hãy sửa thời gian kết thúc rồi thử lại.')
      return
    }
    action.mutate({ run: () => merchandisingApi.publishPlacement(placement.id), successMessage: `Đã công bố ${coffee.name}` })
  }
  const saveVisibility = async () => {
    try {
      const value = await visibilityForm.validateFields()
      if (!value.coffeeId || !value.restoreAt?.isAfter(dayjs())) {
        message.error('Chọn sản phẩm và thời điểm hiển thị lại trong tương lai')
        return
      }
      await merchandisingApi.updateCoffeeVisibility(value.coffeeId, 'HIDDEN', { reason: value.reason?.trim(), restoreAt: value.restoreAt.format('YYYY-MM-DDTHH:mm:ss') })
      setVisibilityOpen(false)
      visibilityForm.resetFields()
      void qc.invalidateQueries({ queryKey: ['merch-placement-overview'] })
      void qc.invalidateQueries({ queryKey: ['merch-placements'] })
      void qc.invalidateQueries({ queryKey: ['merch-public-placements'] })
      void qc.invalidateQueries({ queryKey: ['menu'] })
      message.success('Đã ẩn sản phẩm và lên lịch hiển thị lại')
    } catch (e) { if (e && typeof e === 'object' && 'errorFields' in e) return; message.error(errorMessage(e)) }
  }
  const restoreVisibility = (coffeeId: number) => action.mutate({ run: () => merchandisingApi.updateCoffeeVisibility(coffeeId, 'AVAILABLE'), successMessage: 'Đã hiện lại sản phẩm' })
  return <div>
    <Space style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
      <div><Typography.Title level={3} style={{ margin: 0 }}>Trưng bày sản phẩm</Typography.Title><Typography.Text type="secondary">Cấu hình vị trí và trạng thái công bố; lịch quản lý ở trang Lịch trưng bày</Typography.Text></div>
      <Space><Button onClick={() => setPreviewOpen(true)}>Xem trước theo thiết bị</Button><Button type="primary" onClick={() => edit()}>+ Tạo cấu hình</Button></Space>
    </Space>
    {isError && <Button onClick={() => refetch()}>Không tải được dữ liệu — Thử lại</Button>}
    <Card>
      <Space wrap style={{ display: 'flex', marginBottom: 16 }}>
        <Input.Search allowClear value={placementSearch} onChange={e => setPlacementSearch(e.target.value)} placeholder="Tìm sản phẩm, tiêu đề hoặc danh mục" style={{ width: 340 }} />
        <Select value={placementSectionFilter} onChange={setPlacementSectionFilter} style={{ width: 190 }} options={[
          { value: 'ALL', label: 'Tất cả khu vực' },
          ...Object.entries(sectionLabels).map(([value, label]) => ({ value, label })),
        ]} />
        <Select value={placementStatusFilter} onChange={setPlacementStatusFilter} style={{ width: 170 }} options={[
          { value: 'ALL', label: 'Mọi trạng thái' },
          { value: 'DRAFT', label: 'Bản nháp' },
          { value: 'PUBLISHED', label: 'Đã công bố' },
        ]} />
      </Space>
      <Table rowKey="id" loading={isLoading} dataSource={data.filter(p => {
        const query = placementSearch.trim().toLocaleLowerCase()
        const label = `${p.coffee.name} ${p.title ?? ''} ${p.targetCategoryName ?? ''}`.toLocaleLowerCase()
        return (!query || label.includes(query))
          && (placementSectionFilter === 'ALL' || p.section === placementSectionFilter)
          && (placementStatusFilter === 'ALL' || p.publicationStatus === placementStatusFilter)
      })} scroll={{ x: 950 }} pagination={{ pageSize: 10 }} columns={[
      { title: 'Sản phẩm', render: (_: unknown, p: Placement) => p.coffee.name },
      { title: 'Khu vực', dataIndex: 'section', render: (v: PlacementSection, p: Placement) =>
        v === 'CATEGORY' ? `${sectionLabels[v]} · ${p.targetCategoryName ?? 'Chưa chọn danh mục'}` : sectionLabels[v] },
      { title: 'Thứ tự', dataIndex: 'displayOrder' },
      { title: 'Đối tượng', dataIndex: 'audienceSegment', render: (v: string) => ({ ALL: 'Mọi khách', NEW: 'Khách mới', REGULAR: 'Khách thường', POTENTIAL: 'Tiềm năng', VIP: 'VIP', CHURN_RISK: 'Có nguy cơ rời bỏ' }[v] ?? v) },
      { title: 'Luân phiên / giới hạn', render: (_: unknown, p: Placement) => `${p.rotationIntervalMinutes ? `${p.rotationIntervalMinutes} phút` : 'Tắt'} · ${p.appearanceLimit ?? 'Không giới hạn'} khu vực` },
      { title: 'Công bố', dataIndex: 'publicationStatus', render: (v: string) => <Tag color={v === 'PUBLISHED' ? 'green' : 'default'}>{v}</Tag> },
      { title: 'Hiển thị thực tế', dataIndex: 'visibleNow', render: (v: boolean, p: Placement) =>
        <Tag color={v ? 'green' : 'orange'}>{p.visibilityReason || (v ? 'Đang hiển thị' : 'Chưa hiển thị')}</Tag> },
      { title: 'Thao tác', width: 390, render: (_: unknown, p: Placement) => <Space wrap>
        <MerchandisingHistoryButton type="PLACEMENT" id={p.id} title={p.coffee.name} />
        <Button size="small" onClick={() => copyPlacement(p)}>Sao chép</Button>
        <Button size="small" title={p.publicationStatus === 'PUBLISHED' ? 'Thu hồi công bố trước khi sửa' : p.coffee.status === 'DISCONTINUED' ? 'Sản phẩm đã ngừng bán' : undefined} disabled={p.publicationStatus === 'PUBLISHED' || p.coffee.status === 'DISCONTINUED'} onClick={() => edit(p)}>Sửa</Button>
        {p.publicationStatus !== 'PUBLISHED' && <Button size="small" type="primary" loading={action.isPending} disabled={action.isPending} onClick={() => publish(p)}>Công bố</Button>}
        {p.publicationStatus === 'PUBLISHED' && <Button size="small" loading={action.isPending} disabled={action.isPending} onClick={() => action.mutate({ run: () => merchandisingApi.unpublishPlacement(p.id), successMessage: `Đã thu hồi ${p.coffee.name}` })}>Thu hồi</Button>}
        <Popconfirm title="Xóa quy tắc trưng bày?" description={`Cấu hình ${p.coffee.name} sẽ bị xóa khỏi khu vực ${sectionLabels[p.section]}.`} okText="Xóa cấu hình" cancelText="Giữ lại" onConfirm={() => action.mutate({ run: () => merchandisingApi.deletePlacement(p.id), successMessage: `Đã xóa cấu hình ${p.coffee.name}` })}><Button size="small" danger disabled={action.isPending}>Xóa</Button></Popconfirm>
      </Space> },
    ]} />
    </Card>
    <Card title="Quản lý sản phẩm bị ẩn" style={{ marginTop: 18 }} extra={<Button onClick={() => { visibilityForm.resetFields(); setVisibilityOpen(true) }}>Ẩn sản phẩm</Button>}>
      <Typography.Paragraph type="secondary">Sản phẩm bị ẩn vẫn được giữ trong cấu hình trưng bày. Khi đến thời điểm dự kiến, hệ thống tự hiện lại nếu sản phẩm còn khả dụng; sản phẩm hết hàng sẽ chuyển sang trạng thái hết hàng.</Typography.Paragraph>
      <Table rowKey="id" loading={!overview && isLoading} dataSource={hiddenCoffees} pagination={{ pageSize: 6 }} columns={[
        { title: 'Sản phẩm', dataIndex: 'name' },
        { title: 'Lý do ẩn', dataIndex: 'visibilityReason', render: (v: string | null) => v || 'Ẩn thủ công trước đó' },
        { title: 'Dự kiến hiện lại', dataIndex: 'restoreAt', render: (v: string | null) => v ? dayjs(v).format('DD/MM/YYYY HH:mm') : 'Chưa đặt lịch' },
        { title: 'Thao tác', render: (_: unknown, c: typeof coffees[number]) => <Button size="small" disabled={c.autoSoldOut} title={c.autoSoldOut ? 'Sản phẩm đang hết nguyên liệu; hãy bổ sung trước khi hiện' : undefined} onClick={() => restoreVisibility(c.id)}>Hiện lại ngay</Button> },
      ]} />
    </Card>
    <Card title="Gợi ý trưng bày từ dữ liệu thực" style={{ marginTop: 18 }} extra={
      <Select value={suggestionSection} style={{ width: 185 }} onChange={setSuggestionSection} options={[
        { value: 'BEST_SELLER', label: 'Bán chạy 30 ngày' },
        { value: 'NEW_ARRIVAL', label: 'Mới trong 30 ngày' },
        { value: 'RECOMMENDED', label: 'Đề xuất phổ biến' },
      ]} />
    }>
      <Typography.Paragraph type="secondary">Dữ liệu tham khảo từ đơn hàng hoàn tất; chưa tự công bố. Chọn “Tạo nháp” để thiết lập lịch và thứ tự trước khi xuất bản.</Typography.Paragraph>
      <Table size="small" rowKey={(s: PlacementSuggestion) => s.coffee.id} loading={suggestionsLoading}
        dataSource={suggestions} pagination={false} columns={[
          { title: 'Sản phẩm', render: (_: unknown, s: PlacementSuggestion) => s.coffee.name },
          { title: 'Đã bán (30 ngày)', dataIndex: 'completedUnitsLast30Days' },
          { title: 'Cơ sở', dataIndex: 'reason' },
          { title: 'Thao tác', render: (_: unknown, s: PlacementSuggestion) =>
            <Button size="small" onClick={() => { edit(); form.setFieldsValue({ coffeeId: s.coffee.id, section: suggestionSection }) }}>Tạo nháp</Button> },
        ]} />
    </Card>
    <Modal title={editing ? 'Sửa cấu hình' : copying ? 'Sao chép cấu hình trưng bày' : 'Tạo cấu hình'} open={open} onCancel={() => { if (!saving) setOpen(false) }} onOk={() => void save()} confirmLoading={saving} okText="Lưu nháp" cancelText="Hủy" destroyOnClose>
      {copying && <Typography.Paragraph type="secondary">Bản sao giữ vị trí, danh mục, tiêu đề, thứ tự và thời gian áp dụng; bản sao luôn lưu ở trạng thái nháp. Chọn sản phẩm đích rồi công bố sau khi kiểm tra.</Typography.Paragraph>}
      <Form form={form} layout="vertical">
        <Form.Item label="Sản phẩm" name="coffeeId" rules={[{ required: true, message: 'Chọn sản phẩm' }]}>
          <Select showSearch optionFilterProp="label" placeholder="Chọn món còn hàng và đang bán" options={coffeeOptions} />
        </Form.Item>
        <Form.Item label="Vị trí trưng bày" name="section" rules={[{ required: true, message: 'Chọn khu vực trưng bày' }]}>
          <Select placeholder="Chọn khu vực" options={Object.entries(sectionLabels).map(([value, label]) => ({ value, label }))}
            onChange={(value) => { if (value !== 'CATEGORY') form.setFieldValue('targetCategoryId', undefined) }} />
        </Form.Item>
        {selectedSection === 'CATEGORY' && <Form.Item label="Danh mục được đặt ở đầu" name="targetCategoryId" rules={[{ required: true, message: 'Chọn danh mục cần trưng bày' }]}>
          <Select showSearch optionFilterProp="label" placeholder="Chọn danh mục" options={(overview?.categories ?? []).map(c => ({ value: c.id, label: c.name }))} />
        </Form.Item>}
        <Form.Item label="Tiêu đề" name="title" rules={[{ max: 150, message: 'Tiêu đề không được quá 150 ký tự' }]}><Input maxLength={150} showCount placeholder="Không bắt buộc" /></Form.Item>
        <Form.Item label="Thứ tự ưu tiên" name="displayOrder" rules={[{ type: 'integer', min: 0, max: 2147483647, message: 'Thứ tự phải là số nguyên từ 0 đến 2.147.483.647' }]}><InputNumber min={0} max={2147483647} precision={0} style={{ width: '100%' }} /></Form.Item>
        <Form.Item label="Nhóm khách được xem" name="audienceSegment" extra="Mọi khách luôn xem được; nhóm còn lại chỉ áp dụng khi khách đăng nhập và thuộc nhóm CRM."><Select options={[{value:'ALL',label:'Mọi khách'},{value:'NEW',label:'Khách mới (chưa có đơn hoàn tất)'},{value:'REGULAR',label:'Khách thường'},{value:'POTENTIAL',label:'Khách tiềm năng'},{value:'VIP',label:'Khách VIP'},{value:'CHURN_RISK',label:'Khách có nguy cơ rời bỏ'}]} /></Form.Item>
        <Form.Item label="Luân phiên vị trí (phút)" name="rotationIntervalMinutes" extra="Để 0 nếu tắt. Khi bật, vị trí đầu trong khu vực sẽ tự luân phiên theo chu kỳ."><InputNumber min={0} max={10080} precision={0} style={{ width: '100%' }} /></Form.Item>
        <Form.Item label="Giới hạn số khu vực sản phẩm xuất hiện" name="appearanceLimit" extra="Để trống nếu không giới hạn; áp dụng khi API thực đơn trả nhiều khu vực cùng lúc."><InputNumber min={1} max={100} precision={0} style={{ width: '100%' }} /></Form.Item>
        <Form.Item label="Thời gian áp dụng" name="dates" rules={[{ validator: async (_, value: Values['dates']) => {
          if (value?.[0] && value?.[1] && !value[1].isAfter(value[0])) throw new Error('Thời gian kết thúc phải sau thời gian bắt đầu')
        } }]}>
          <DatePicker.RangePicker showTime format="DD/MM/YYYY HH:mm" allowEmpty={[true, true]} style={{ width: '100%' }} placeholder={['Bắt đầu (không bắt buộc)', 'Kết thúc (không bắt buộc)']} />
        </Form.Item>
        <Form.Item label="Đang bật cấu hình" name="active" valuePropName="checked"><Switch /></Form.Item>
        <Form.Item label="Loại trừ khỏi khu vực trưng bày" name="excluded" valuePropName="checked" extra="Sản phẩm hết hàng, bị ẩn hoặc ngừng kinh doanh luôn bị loại tự động; mục này dùng để ghi nhận ngoại lệ nghiệp vụ."><Switch /></Form.Item>
        {excluded && <Form.Item label="Lý do loại trừ" name="exclusionReason" rules={[{ required: true, whitespace: true, message: 'Nhập lý do loại trừ' }, { max: 255, message: 'Lý do tối đa 255 ký tự' }]}><Input.TextArea maxLength={255} showCount rows={2} placeholder="Ví dụ: Không phù hợp chương trình mùa này" /></Form.Item>}
      </Form>
    </Modal>
    <Modal title="Ẩn sản phẩm khỏi thực đơn" open={visibilityOpen} onCancel={() => setVisibilityOpen(false)} onOk={() => void saveVisibility()} okText="Ẩn và lên lịch" cancelText="Hủy" destroyOnHidden>
      <Form form={visibilityForm} layout="vertical">
        <Form.Item name="coffeeId" label="Sản phẩm" rules={[{required:true,message:'Chọn sản phẩm'}]}><Select showSearch optionFilterProp="label" options={coffees.filter(c => c.status === 'AVAILABLE' && !c.autoSoldOut).map(c => ({value:c.id,label:c.name}))} placeholder="Chọn sản phẩm đang bán" /></Form.Item>
        <Form.Item name="reason" label="Lý do ẩn" rules={[{required:true,whitespace:true,message:'Nhập lý do ẩn'},{max:255,message:'Tối đa 255 ký tự'}]}><Input.TextArea rows={2} maxLength={255} showCount /></Form.Item>
        <Form.Item name="restoreAt" label="Thời điểm dự kiến hiển thị lại" rules={[{required:true,message:'Chọn thời điểm hiển thị lại'}]}><DatePicker showTime format="DD/MM/YYYY HH:mm" disabledDate={d => d.isBefore(dayjs().startOf('day'))} style={{width:'100%'}} /></Form.Item>
      </Form>
    </Modal>
    <Modal title="Xem trước thực đơn theo thiết bị" open={previewOpen} onCancel={() => setPreviewOpen(false)} footer={null} width={1000} destroyOnHidden>
      <Space wrap style={{ marginBottom: 12 }}>
        <Button type={previewWidth === 1180 ? 'primary' : 'default'} onClick={() => setPreviewWidth(1180)}>Máy tính</Button>
        <Button type={previewWidth === 768 ? 'primary' : 'default'} onClick={() => setPreviewWidth(768)}>Máy tính bảng</Button>
        <Button type={previewWidth === 390 ? 'primary' : 'default'} onClick={() => setPreviewWidth(390)}>Điện thoại</Button>
        <Typography.Text type="secondary">Mô phỏng chiều rộng màn hình; chỉ hiển thị cấu hình đang được công bố.</Typography.Text>
      </Space>
      {preview.isLoading ? <Typography.Text>Đang tải dữ liệu thực đơn…</Typography.Text> : preview.isError ? <Typography.Text type="danger">Không tải được dữ liệu đang công bố.</Typography.Text> : (
        <div style={{ maxHeight: '65vh', overflow: 'auto', background: '#f8f4ef', padding: 16 }}>
          <div style={{ width: `min(${previewWidth}px, 100%)`, margin: '0 auto', background: '#fff', border: '1px solid #eadfd3', borderRadius: 12, padding: 18, transition: 'width .2s' }}>
            <Typography.Title level={4} style={{ marginTop: 0 }}>Coffeeholic · Thực đơn</Typography.Title>
            {Object.entries(sectionLabels).map(([section, label]) => {
              const items = (preview.data ?? []).filter(p => p.section === section && p.visibleNow)
              if (!items.length) return null
              return <div key={section} style={{ marginBottom: 18 }}>
                <Typography.Title level={5}>{label}</Typography.Title>
                <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${previewWidth < 500 ? 130 : 170}px, 1fr))`, gap: 12 }}>
                  {items.map(p => <div key={p.id} style={{ border: '1px solid #eee2d8', borderRadius: 10, overflow: 'hidden' }}>
                    {p.coffee.imageUrl && <img src={p.coffee.imageUrl} alt="" style={{ width: '100%', height: 100, objectFit: 'cover' }} />}
                    <div style={{ padding: 10 }}><strong>{p.title || p.coffee.name}</strong><div>{p.coffee.name}</div><Typography.Text type="secondary">{Number(p.coffee.price).toLocaleString('vi-VN')}đ</Typography.Text></div>
                  </div>)}
                </div>
              </div>
            })}
            {!(preview.data ?? []).some(p => p.visibleNow) && <Typography.Text type="secondary">Hiện chưa có sản phẩm trưng bày được công bố.</Typography.Text>}
          </div>
        </div>
      )}
    </Modal>
  </div>
}
