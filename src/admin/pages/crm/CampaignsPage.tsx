import { App, Alert, Button, Card, Col, DatePicker, Form, Input, InputNumber, Modal, Popconfirm, Row, Select, Space, Statistic, Switch, Table, Tabs, Tag, Typography } from 'antd'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import dayjs from 'dayjs'
import { crmApi } from '@/api/crm'
import { crmProgramsApi, type Campaign, type MessageTemplate } from '@/api/crmPrograms'

const CHANNELS = [
  { value: 'EMAIL', label: 'Email' }, { value: 'SMS', label: 'SMS' },
  { value: 'ZALO', label: 'Zalo' }, { value: 'IN_APP', label: 'Thông báo trong tài khoản' },
]
const channelLabel = (value: string) => CHANNELS.find((x) => x.value === value)?.label ?? value

export function CampaignsPage() {
  const { message } = App.useApp()
  const qc = useQueryClient()
  const [form] = Form.useForm()
  const [eventForm] = Form.useForm()
  const [settingsForm] = Form.useForm()
  const [suppressionForm] = Form.useForm()
  const [templateForm] = Form.useForm()
  const [previewForm] = Form.useForm()
  const campaignType = Form.useWatch('campaignType', form) as string | undefined
  const campaignChannel = Form.useWatch('channel', form) as string | undefined
  const [createOpen, setCreateOpen] = useState(false)
  const [suppressionOpen, setSuppressionOpen] = useState(false)
  const [templateOpen, setTemplateOpen] = useState(false)
  const [templatePreviewOpen, setTemplatePreviewOpen] = useState(false)
  const [editingTemplate, setEditingTemplate] = useState<MessageTemplate | null>(null)
  const [preview, setPreview] = useState<{subject:string;content:string}|null>(null)
  const [customerSearch, setCustomerSearch] = useState('')
  const [editing, setEditing] = useState<Campaign | null>(null)
  const [selected, setSelected] = useState<Campaign | null>(null)
  const [eventTarget, setEventTarget] = useState<{ id: number; type: 'OPEN' | 'CLICK' | 'CONVERSION' } | null>(null)
  const campaigns = useQuery({ queryKey: ['crm-campaigns'], queryFn: crmProgramsApi.campaigns })
  const deliveryMode = useQuery({ queryKey: ['crm-campaign-delivery-mode'], queryFn: crmProgramsApi.deliveryMode })
  const groups = useQuery({ queryKey: ['crm-groups'], queryFn: crmApi.groups })
  const consent = useQuery({ queryKey: ['crm-consent-history'], queryFn: () => crmProgramsApi.consentHistory() })
  const report = useQuery({ queryKey: ['crm-campaign-report', selected?.id], queryFn: () => crmProgramsApi.campaignReport(selected!.id), enabled: !!selected })
  const deliveries = useQuery({ queryKey: ['crm-campaign-deliveries', selected?.id], queryFn: () => crmProgramsApi.deliveries(selected!.id), enabled: !!selected })
  const sendSettings = useQuery({ queryKey: ['crm-campaign-send-settings'], queryFn: crmProgramsApi.sendSettings })
  const suppressions = useQuery({ queryKey: ['crm-campaign-suppressions'], queryFn: crmProgramsApi.suppressions })
  const templates = useQuery({ queryKey: ['crm-message-templates'], queryFn: crmProgramsApi.templates })
  const matchingCustomers = useQuery({ queryKey: ['crm-customer-search', customerSearch], queryFn: () => crmApi.customers(customerSearch), enabled: suppressionOpen && customerSearch.trim().length >= 2 })
  const refresh = () => {
    for (const key of [['crm-campaigns'], ['crm-consent-history'], ['crm-campaign-report'], ['crm-campaign-deliveries'], ['crm-campaign-suppressions'], ['crm-campaign-send-settings'], ['crm-message-templates']] as const)
      qc.invalidateQueries({ queryKey: [...key] })
  }
  const save = useMutation({
    mutationFn: (v: Record<string, any>) => crmProgramsApi.saveCampaign({ ...v, groupId: v.groupId || null, scheduledAt: v.scheduledAt?.format('YYYY-MM-DDTHH:mm:ss') ?? null }, editing?.id),
    onSuccess: () => { message.success(editing ? 'Đã cập nhật chương trình' : 'Đã tạo chương trình'); setCreateOpen(false); setEditing(null); form.resetFields(); refresh() },
    onError: (e: any) => message.error(e?.response?.data?.message ?? 'Không lưu được chương trình'),
  })
  const remove = useMutation({ mutationFn: crmProgramsApi.deleteCampaign, onSuccess: () => { message.success('Đã xóa bản nháp'); refresh() }, onError: (e: any) => message.error(e?.response?.data?.message ?? 'Không xóa được chương trình') })
  const launch = useMutation({ mutationFn: ({ id, journey }: { id: number; journey: boolean }) => crmProgramsApi.launchCampaign(id, journey), onSuccess: () => { message.success('Đã tạo hàng đợi cho khách đồng ý nhận tin'); refresh() }, onError: (e: any) => message.error(e?.response?.data?.message ?? 'Không khởi chạy được') })
  const pause = useMutation({ mutationFn: ({ id, value }: { id: number; value: boolean }) => crmProgramsApi.pauseCampaign(id, value), onSuccess: refresh, onError: (e: any) => message.error(e?.response?.data?.message ?? 'Không đổi được trạng thái') })
  const delivery = useMutation({ mutationFn: ({ id, status }: { id: number; status: 'SENT' | 'FAILED' }) => crmProgramsApi.updateDelivery(id, status, status === 'FAILED' ? 'Đánh dấu lỗi khi kiểm thử' : ''), onSuccess: refresh, onError: (e: any) => message.error(e?.response?.data?.message ?? 'Không cập nhật được lượt gửi') })
  const retry = useMutation({ mutationFn: crmProgramsApi.retryDelivery, onSuccess: refresh, onError: (e: any) => message.error(e?.response?.data?.message ?? 'Không xếp hàng gửi lại được') })
  const recordEvent = useMutation({
    mutationFn: (values: { revenue?: number }) => crmProgramsApi.recordEvent(eventTarget!.id, eventTarget!.type, values.revenue ?? 0),
    onSuccess: () => { message.success('Đã ghi nhận sự kiện'); setEventTarget(null); eventForm.resetFields(); refresh() },
    onError: () => message.error('Không ghi nhận được sự kiện'),
  })
  const saveSettings = useMutation({ mutationFn: crmProgramsApi.saveSendSettings, onSuccess: () => { message.success('Đã lưu giới hạn gửi'); refresh() }, onError: (e:any) => message.error(e?.response?.data?.message ?? 'Không lưu được giới hạn') })
  const addSuppression = useMutation({ mutationFn: crmProgramsApi.addSuppression, onSuccess: () => { message.success('Đã thêm khách vào danh sách không gửi'); setSuppressionOpen(false); suppressionForm.resetFields(); refresh() }, onError: (e:any) => message.error(e?.response?.data?.message ?? 'Không thêm được khách') })
  const removeSuppression = useMutation({ mutationFn: crmProgramsApi.removeSuppression, onSuccess: () => { message.success('Đã bỏ khách khỏi danh sách không gửi'); refresh() }, onError: (e:any) => message.error(e?.response?.data?.message ?? 'Không bỏ được quy tắc') })
  const saveTemplate = useMutation({ mutationFn: (v:Record<string,any>) => crmProgramsApi.saveTemplate(v,editingTemplate?.id), onSuccess: () => { message.success(editingTemplate?'Đã cập nhật mẫu tin':'Đã tạo mẫu tin'); setTemplateOpen(false); setEditingTemplate(null); templateForm.resetFields(); refresh() }, onError: (e:any) => message.error(e?.response?.data?.message ?? 'Không lưu được mẫu tin') })
  const deleteTemplate = useMutation({ mutationFn: crmProgramsApi.deleteTemplate, onSuccess: () => { message.success('Đã xóa mẫu tin'); refresh() }, onError: (e:any) => message.error(e?.response?.data?.message ?? 'Không xóa được mẫu tin') })
  const renderPreview = useMutation({ mutationFn: crmProgramsApi.previewTemplate, onSuccess: (v) => setPreview(v), onError: (e:any) => message.error(e?.response?.data?.message ?? 'Không xem trước được') })

  const openCreate = (row?: Campaign) => {
    setEditing(row ?? null)
    form.resetFields()
    if (row) form.setFieldsValue({
      name: row.name, campaignType: row.campaign_type, groupId: row.group_id ?? undefined,
      channel: row.channel, subject: row.subject, content: row.content, abTest: row.ab_test,
      offerText: row.offer_text,
      zaloTemplateId: row.zalo_template_id, zaloParamOrder: row.zalo_param_order,
      journeySteps: row.journey_steps ?? [],
      variantAContent: row.variant_a_content, variantBContent: row.variant_b_content,
      budget: Number(row.budget ?? 0), scheduledAt: row.scheduled_at ? dayjs(row.scheduled_at) : undefined,
    })
    else form.setFieldsValue({ campaignType: 'CAMPAIGN', channel: 'EMAIL', abTest: false, budget: 0, journeySteps: [] })
    setCreateOpen(true)
  }

  const campaignColumns = [
    { title: 'Tên chương trình', dataIndex: 'name' },
    { title: 'Loại', dataIndex: 'campaign_type', render: (v: string) => v === 'JOURNEY' ? 'Hành trình' : 'Chiến dịch' },
    { title: 'Kênh', dataIndex: 'channel', render: channelLabel },
    { title: 'Trạng thái', dataIndex: 'status', render: (v: string) => <Tag color={v === 'ACTIVE' ? 'green' : 'default'}>{({ DRAFT: 'Bản nháp', SCHEDULED: 'Đã lên lịch', ACTIVE: 'Đang chạy', COMPLETED: 'Hoàn tất', PAUSED: 'Tạm dừng' } as any)[v] ?? v}</Tag> },
    { title: 'Đủ điều kiện', dataIndex: 'audience_count', render: (v: number) => v ?? '—' },
    { title: 'Đã gửi', dataIndex: 'sent_count', render: (v: number) => v ?? 0 },
    { title: 'Lỗi gửi', dataIndex: 'failed_count', render: (v: number) => v ?? 0 },
    { title: 'Thao tác', key: 'actions', render: (_: unknown, row: Campaign) => <Space wrap>
      <Button size="small" onClick={() => setSelected(row)}>Báo cáo</Button>
      {['DRAFT', 'SCHEDULED'].includes(row.status) && <><Button size="small" onClick={() => openCreate(row)}>Sửa</Button><Popconfirm title="Xóa bản nháp này?" onConfirm={() => remove.mutate(row.id)}><Button size="small" danger>Xóa</Button></Popconfirm><Button size="small" type="primary" loading={launch.isPending} onClick={() => launch.mutate({ id: row.id, journey: row.campaign_type === 'JOURNEY' })}>{row.campaign_type === 'JOURNEY' ? 'Chạy hành trình' : 'Khởi chạy'}</Button></>}
      {row.status === 'ACTIVE' && <Button size="small" onClick={() => pause.mutate({ id: row.id, value: true })}>Tạm dừng</Button>}
      {row.status === 'PAUSED' && <Button size="small" onClick={() => pause.mutate({ id: row.id, value: false })}>Tiếp tục</Button>}
    </Space> },
  ]
  const consentColumns = [
    { title: 'Khách hàng', render: (_: unknown, r: any) => <>{r.customer_name} · #{r.customer_id}<div>{r.phone}</div></> },
    { title: 'Kênh', dataIndex: 'channel', render: channelLabel },
    { title: 'Lựa chọn', dataIndex: 'consent', render: (v: boolean) => <Tag color={v ? 'green' : 'default'}>{v ? 'Đồng ý' : 'Không đồng ý'}</Tag> },
    { title: 'Nguồn cập nhật', dataIndex: 'source' }, { title: 'Phiên bản chính sách', dataIndex: 'policy_version' },
    { title: 'Thời điểm', dataIndex: 'changed_at', render: (v: string) => dayjs(v).format('DD/MM/YYYY HH:mm') },
  ]
  const templateColumns = [
    { title: 'Tên mẫu', dataIndex: 'name' }, { title: 'Kênh', dataIndex: 'channel', render: channelLabel },
    { title: 'Tiêu đề', dataIndex: 'subject', render: (v:string) => v || '—' },
    { title: 'Trạng thái', dataIndex: 'active', render: (v:boolean) => <Tag color={v?'green':'default'}>{v?'Đang dùng':'Đã tắt'}</Tag> },
    { title: 'Thao tác', render: (_:unknown,row:MessageTemplate) => <Space><Button size="small" onClick={()=>{setEditingTemplate(row);templateForm.setFieldsValue(row);setTemplateOpen(true)}}>Sửa</Button><Popconfirm title="Xóa mẫu tin này?" onConfirm={()=>deleteTemplate.mutate(row.id)}><Button size="small" danger>Xóa</Button></Popconfirm></Space> },
  ]
  const suppressionColumns = [
    { title: 'Mã mục', render: (_:unknown,r:any) => `Quy tắc #${r.id}` },
    { title: 'Kênh không gửi', dataIndex: 'channel', render: (v:string) => v==='ALL'?'Tất cả kênh':channelLabel(v) },
    { title: 'Lý do', dataIndex: 'reason', render: (v:string) => v||'—' },
    { title: 'Trạng thái', dataIndex: 'active', render: (v:boolean) => <Tag color={v?'red':'default'}>{v?'Đang chặn':'Đã bỏ chặn'}</Tag> },
    { title: 'Thao tác', render: (_:unknown,r:any) => r.active?<Popconfirm title="Gỡ quy tắc này khỏi danh sách không gửi?" onConfirm={()=>removeSuppression.mutate(r.id)}><Button size="small">Gỡ quy tắc</Button></Popconfirm>:'—' },
  ]
  const addTemplateVariable = (token:string) => templateForm.setFieldValue('content',`${templateForm.getFieldValue('content')??''}${token}`)
  const openTemplateCreate = (row?:MessageTemplate) => {
    setEditingTemplate(row??null);templateForm.resetFields()
    templateForm.setFieldsValue(row?row:{channel:'EMAIL',active:true})
    setTemplateOpen(true)
  }
  const openTemplatePreview = async () => {
    const v=await templateForm.validateFields(['content'])
    const sample=previewForm.getFieldsValue()
    setPreview(null);setTemplatePreviewOpen(true)
    renderPreview.mutate({subject:templateForm.getFieldValue('subject')??'',content:v.content,...sample})
  }

  return <div className="a-page">
    <div className="a-page-heading"><div><Typography.Title level={3}>Chiến dịch chăm sóc CRM</Typography.Title><Typography.Paragraph type="secondary">Tạo chương trình theo nhóm, lên lịch, chạy hành trình và theo dõi kết quả.</Typography.Paragraph></div></div>
    <Tabs items={[
      { key: 'campaigns', label: 'Chiến dịch & hành trình', children: <Card title="Danh sách chương trình" extra={<Button type="primary" onClick={() => openCreate()}>Tạo chương trình</Button>}><Table rowKey="id" loading={campaigns.isLoading} dataSource={campaigns.data ?? []} columns={campaignColumns} scroll={{ x: 1100 }} /></Card> },
      { key: 'send-controls', label: 'Giới hạn & danh sách không gửi', children: <Space direction="vertical" size="large" style={{width:'100%'}}>
        <Card title="Giới hạn số lần gửi"><Form form={settingsForm} layout="inline" onFinish={(v)=>saveSettings.mutate(v)} initialValues={sendSettings.data} key={JSON.stringify(sendSettings.data)}>
          <Form.Item name="maxSends" label="Số tin tối đa" rules={[{required:true}]}><InputNumber min={1} max={50} /></Form.Item>
          <Form.Item name="windowDays" label="Trong số ngày gần nhất" rules={[{required:true}]}><InputNumber min={1} max={365} /></Form.Item>
          <Button type="primary" htmlType="submit" loading={saveSettings.isPending}>Lưu giới hạn</Button>
        </Form><Typography.Text type="secondary">Giới hạn gộp tất cả kênh tiếp thị CRM (email, SMS, Zalo và thông báo trong tài khoản) cho mỗi khách trong khoảng thời gian chọn. Tin đang chờ cũng được tính; tin xác nhận đơn hàng ngoài chiến dịch không bị tính.</Typography.Text></Card>
        <Card title="Danh sách không gửi" extra={<Button type="primary" onClick={()=>{setCustomerSearch('');suppressionForm.resetFields();setSuppressionOpen(true)}}>Thêm khách vào danh sách</Button>}>
          <Typography.Paragraph type="secondary">Danh sách này chỉ hiển thị mã quy tắc, kênh và trạng thái; thông tin liên hệ khách hàng được ẩn.</Typography.Paragraph>
          <Table rowKey="id" loading={suppressions.isLoading} dataSource={suppressions.data??[]} columns={suppressionColumns} scroll={{x:850}} />
        </Card>
      </Space> },
      { key: 'templates', label: 'Mẫu tin nhắn', children: <Card title="Thư viện mẫu" extra={<Button type="primary" onClick={()=>openTemplateCreate()}>Tạo mẫu tin</Button>}><Table rowKey="id" loading={templates.isLoading} dataSource={templates.data??[]} columns={templateColumns} scroll={{x:750}} /></Card> },
      { key: 'consent', label: 'Lịch sử đồng ý nhận tin', children: <Card title="Lịch sử lựa chọn nhận tin" extra={<Button onClick={() => consent.refetch()}>Tải lại</Button>}><Table rowKey="id" loading={consent.isLoading} dataSource={consent.data ?? []} columns={consentColumns} scroll={{ x: 850 }} /></Card> },
    ]} />

    <Modal title={editing ? 'Sửa chương trình' : 'Tạo chương trình'} open={createOpen} onCancel={() => { setCreateOpen(false); setEditing(null) }} onOk={() => form.submit()} confirmLoading={save.isPending} width={760} destroyOnClose>
      <Form form={form} layout="vertical" onFinish={(v) => save.mutate(v)}>
        <Row gutter={12}><Col span={15}><Form.Item name="name" label="Tên chương trình" rules={[{ required: true, whitespace: true }]}><Input maxLength={160} /></Form.Item></Col><Col span={9}><Form.Item name="campaignType" label="Loại" rules={[{ required: true }]}><Select onChange={(value) => { if (value !== 'JOURNEY') form.setFieldValue('journeySteps', []) }} options={[{ value: 'CAMPAIGN', label: 'Chiến dịch chăm sóc' }, { value: 'JOURNEY', label: 'Hành trình chăm sóc' }]} /></Form.Item></Col></Row>
        <Row gutter={12}><Col span={12}><Form.Item name="groupId" label="Nhóm khách hàng (để trống = mọi khách đủ điều kiện)"><Select allowClear showSearch optionFilterProp="label" options={(groups.data ?? []).map((g: any) => ({ value: g.id, label: `${g.name} · #${g.id}` }))} /></Form.Item></Col><Col span={6}><Form.Item name="channel" label="Kênh gửi" rules={[{ required: true }]}><Select options={CHANNELS} /></Form.Item></Col><Col span={6}><Form.Item name="budget" label="Ngân sách (đồng)"><InputNumber min={0} precision={0} style={{ width: '100%' }} /></Form.Item></Col></Row>
        <Form.Item label="Dùng nội dung từ mẫu tin"><Select allowClear placeholder="Chọn mẫu để điền tiêu đề và nội dung" options={(templates.data??[]).filter((t)=>t.active).map((t)=>({value:t.id,label:`${t.name} · ${channelLabel(t.channel)}`}))} onChange={(id)=>{const t=(templates.data??[]).find((x)=>x.id===id);if(t)form.setFieldsValue({channel:t.channel,subject:t.subject??'',content:t.content})}} /></Form.Item>
        <Form.Item name="subject" label="Tiêu đề" rules={[{ required: true, whitespace: true }]}><Input maxLength={200} /></Form.Item>
        <Form.Item name="content" label="Nội dung chính" rules={[{ required: true, whitespace: true }]}><Input.TextArea rows={3} maxLength={10000} showCount /></Form.Item>
        <Form.Item name="offerText" label="Ưu đãi để thay vào mẫu tin (nếu có)"><Input maxLength={300} placeholder="Ví dụ: Giảm 10% cho đơn từ 150.000đ" /></Form.Item>
        {campaignChannel === 'ZALO' && <>
          <Form.Item name="zaloTemplateId" label="Mã mẫu Zalo ZNS" rules={[{ required: deliveryMode.data?.automaticChannels.includes('ZALO'), message: 'Nhập mã mẫu đã được nhà cung cấp duyệt để tự gửi Zalo' }]}><Input maxLength={80} placeholder="Mã mẫu do eSMS/Zalo cung cấp" /></Form.Item>
          <Form.Item name="zaloParamOrder" label="Thứ tự biến trong mẫu Zalo" extra="Nhập các biến theo đúng thứ tự của mẫu đã đăng ký, ví dụ: fullName,offer"><Input maxLength={200} placeholder="fullName,offer" /></Form.Item>
        </>}
        <Row gutter={12}><Col span={12}><Form.Item name="abTest" label="Thử nghiệm A/B" rules={[{ required: true }]}><Select options={[{ value: false, label: 'Không' }, { value: true, label: 'Có' }]} /></Form.Item></Col><Col span={12}><Form.Item name="scheduledAt" label="Thời gian chạy (để trống = chạy thủ công)"><DatePicker showTime style={{ width: '100%' }} disabledDate={(d) => d.isBefore(dayjs().startOf('day'))} /></Form.Item></Col></Row>
        <Row gutter={12}><Col span={12}><Form.Item name="variantAContent" label="Nội dung phương án A"><Input.TextArea rows={2} /></Form.Item></Col><Col span={12}><Form.Item name="variantBContent" label="Nội dung phương án B"><Input.TextArea rows={2} /></Form.Item></Col></Row>
        {campaignType === 'JOURNEY' && <Card size="small" title="Các bước tiếp theo (không bắt buộc)" style={{ marginBottom: 16 }}>
          <Typography.Paragraph type="secondary">Bước đầu chạy ngay. Mỗi bước sau được xếp hàng sau khi bước trước đã gửi thành công và chờ đủ số giờ bạn chọn.</Typography.Paragraph>
          <Form.List name="journeySteps">{(fields, { add, remove }) => <Space direction="vertical" style={{ width: '100%' }}>
            {fields.map((field, index) => <Card key={field.key} size="small" title={`Bước ${index + 2}`} extra={<Button danger type="link" onClick={() => remove(field.name)}>Bỏ bước</Button>}>
              <Form.Item name={[field.name, 'delayHours']} label="Chờ bao nhiêu giờ sau bước trước?" rules={[{ required: true, message: 'Nhập số giờ' }]}><InputNumber min={1} max={8760} style={{ width: '100%' }} /></Form.Item>
              <Form.Item name={[field.name, 'subject']} label="Tiêu đề riêng (không bắt buộc)"><Input maxLength={200} /></Form.Item>
              <Form.Item name={[field.name, 'content']} label="Nội dung bước này" rules={[{ required: true, whitespace: true, message: 'Nhập nội dung bước' }]}><Input.TextArea rows={3} maxLength={10000} showCount /></Form.Item>
            </Card>)}
            {fields.length < 5 && <Button onClick={() => add({ delayHours: 24, content: '' })}>Thêm bước chăm sóc</Button>}
          </Space>}</Form.List>
        </Card>}
        <Alert type="info" showIcon message="Chỉ khách đã đồng ý nhận tin qua kênh đã chọn mới được đưa vào hàng đợi." description={`Chế độ gửi hiện tại: ${deliveryMode.data?.mode ?? 'đang tải'}. Kênh có nhà cung cấp được cấu hình sẽ tự gửi; kênh còn lại giữ chế độ ghi nhận thủ công.`} />
      </Form>
    </Modal>

    <Modal title="Thêm khách vào danh sách không gửi" open={suppressionOpen} onCancel={()=>setSuppressionOpen(false)} onOk={()=>suppressionForm.submit()} confirmLoading={addSuppression.isPending} destroyOnClose>
      <Form form={suppressionForm} layout="vertical" onFinish={(v)=>addSuppression.mutate(v)}>
        <Typography.Paragraph type="secondary">Nhập ít nhất 2 ký tự tên hoặc số điện thoại. Kết quả tìm kiếm hiện tên và số liên hệ để bạn chọn đúng hồ sơ; các thông tin này không hiện trong bảng danh sách không gửi.</Typography.Paragraph>
        {matchingCustomers.isError && <Alert style={{marginBottom:12}} type="error" showIcon message="Không tải được kết quả tìm khách"
          description={(matchingCustomers.error as any)?.response?.data?.message ?? 'Kiểm tra app-crm đang chạy và thử tải lại.'}
          action={<Button size="small" onClick={()=>matchingCustomers.refetch()}>Thử lại</Button>} />}
        <Form.Item name="customerId" label="Tìm khách bằng tên hoặc số điện thoại" rules={[{required:true,message:'Chọn khách hàng'}]}><Select showSearch filterOption={false} onSearch={setCustomerSearch} loading={matchingCustomers.isFetching} placeholder="Nhập ít nhất 2 ký tự"
          notFoundContent={customerSearch.trim().length<2?'Nhập ít nhất 2 ký tự để tìm':matchingCustomers.isFetching?'Đang tìm khách...':matchingCustomers.isError?'Không tải được kết quả':'Không tìm thấy khách phù hợp'}
          options={(matchingCustomers.data??[]).map((c:any)=>({value:c.id,label:`${c.fullName||'Chưa có tên'} · ${c.phone}${c.email?` · ${c.email}`:''}`}))} /></Form.Item>
        <Form.Item name="channel" label="Không gửi qua kênh" initialValue="ALL" rules={[{required:true}]}><Select options={[{value:'ALL',label:'Tất cả kênh'},...CHANNELS]} /></Form.Item>
        <Form.Item name="reason" label="Lý do (không bắt buộc)"><Input maxLength={500} placeholder="Ví dụ: khách yêu cầu không nhận khuyến mãi" /></Form.Item>
      </Form>
    </Modal>

    <Modal title={editingTemplate?'Sửa mẫu tin':'Tạo mẫu tin'} open={templateOpen} onCancel={()=>{setTemplateOpen(false);setEditingTemplate(null)}} onOk={()=>templateForm.submit()} confirmLoading={saveTemplate.isPending} width={720} destroyOnClose>
      <Form form={templateForm} layout="vertical" onFinish={(v)=>saveTemplate.mutate(v)}>
        <Row gutter={12}><Col span={15}><Form.Item name="name" label="Tên mẫu" rules={[{required:true,whitespace:true}]}><Input maxLength={160} placeholder="Ví dụ: Mời khách quay lại" /></Form.Item></Col><Col span={9}><Form.Item name="channel" label="Kênh" rules={[{required:true}]}><Select options={CHANNELS} /></Form.Item></Col></Row>
        <Form.Item name="subject" label="Tiêu đề Email"><Input maxLength={200} placeholder="Chỉ cần điền nếu gửi Email" /></Form.Item>
        <Form.Item name="content" label="Nội dung" rules={[{required:true,whitespace:true}]}><Input.TextArea rows={6} maxLength={10000} showCount /></Form.Item>
        <Space wrap style={{marginBottom:12}}><Typography.Text type="secondary">Chèn thông tin tự động:</Typography.Text><Button size="small" onClick={()=>addTemplateVariable('{{fullName}}')}>Tên khách</Button><Button size="small" onClick={()=>addTemplateVariable('{{brandName}}')}>Tên quán</Button><Button size="small" onClick={()=>addTemplateVariable('{{offer}}')}>Ưu đãi</Button></Space>
        <Form.Item name="description" label="Ghi chú"><Input maxLength={500} /></Form.Item>
        <Form.Item name="active" label="Cho phép sử dụng" valuePropName="checked"><Switch /></Form.Item>
        <Button onClick={openTemplatePreview} loading={renderPreview.isPending}>Xem trước nội dung</Button>
      </Form>
    </Modal>
    <Modal title="Xem trước mẫu tin" open={templatePreviewOpen} onCancel={()=>setTemplatePreviewOpen(false)} footer={<Button onClick={()=>setTemplatePreviewOpen(false)}>Đóng</Button>}>
      <Form form={previewForm} layout="vertical" initialValues={{fullName:'Nguyễn Văn A',brandName:'Coffeeholic',offer:'Giảm 10%'}} onValuesChange={()=>{const t=templateForm.getFieldsValue();if(t.content)renderPreview.mutate({subject:t.subject??'',content:t.content,...previewForm.getFieldsValue()})}}>
        <Typography.Text type="secondary">Thay thông tin mẫu bằng ví dụ để xem tin gửi sẽ trông như thế nào.</Typography.Text>
        <Row gutter={10}><Col span={12}><Form.Item name="fullName" label="Tên khách"><Input /></Form.Item></Col><Col span={12}><Form.Item name="brandName" label="Tên quán"><Input /></Form.Item></Col></Row>
        <Form.Item name="offer" label="Ưu đãi"><Input /></Form.Item>
      </Form>
      {preview&&<Card size="small" title={preview.subject||'Nội dung tin nhắn'}><Typography.Paragraph style={{whiteSpace:'pre-wrap',marginBottom:0}}>{preview.content}</Typography.Paragraph></Card>}
    </Modal>

    <Modal title={selected ? `Báo cáo: ${selected.name}` : 'Báo cáo'} open={!!selected} onCancel={() => setSelected(null)} footer={<Button onClick={() => setSelected(null)}>Đóng</Button>} width={920} destroyOnClose>
      <Row gutter={[12, 12]}>{[['Người nhận', report.data?.recipients], ['Đã gửi', report.data?.sent], ['Gửi lỗi', report.data?.failed], ['Khách mua hàng', report.data?.conversions], ['Đơn được ghép tự động', report.data?.attributed_orders], ['Doanh thu', report.data?.revenue], ['ROI', report.data?.roi == null ? '—' : `${(Number(report.data.roi) * 100).toFixed(1)}%`]].map(([title, value]) => <Col span={8} key={String(title)}><Card><Statistic title={String(title)} value={value as any} /></Card></Col>)}</Row>
      <Typography.Title level={5}>So sánh phương án A/B</Typography.Title><Table rowKey="variant" pagination={false} dataSource={report.data?.variants ?? []} columns={[{ title: 'Phương án', dataIndex: 'variant' }, { title: 'Người nhận', dataIndex: 'recipients' }, { title: 'Đã gửi', dataIndex: 'sent' }, { title: 'Mở', dataIndex: 'opened' }, { title: 'Nhấp', dataIndex: 'clicked' }, { title: 'Chuyển đổi', dataIndex: 'conversions' }, { title: 'Doanh thu', dataIndex: 'revenue' }]} />
      <Typography.Title level={5}>Trạng thái từng lượt gửi</Typography.Title>
      <Table rowKey="id" loading={deliveries.isLoading} dataSource={deliveries.data ?? []} pagination={{ pageSize: 5 }} scroll={{ x: 700 }} columns={[
        { title: 'Khách hàng', render: (_: unknown, r: any) => <>{r.customer_name} · #{r.customer_id}<div>{r.phone}</div></> }, { title: 'Bước', dataIndex: 'step_no', render: (v: number) => v > 1 ? `Bước ${v}` : 'Bước đầu' }, { title: 'Phương án', dataIndex: 'variant' }, { title: 'Trạng thái', dataIndex: 'status', render: (v: string) => ({ QUEUED: 'Đang chờ gửi', SENT: 'Đã gửi', FAILED: 'Gửi lỗi' } as any)[v] ?? v }, { title: 'Nhà cung cấp', dataIndex: 'provider_status', render: (v: string) => ({ ACCEPTED: 'Đã nhận yêu cầu', DELIVERED: 'Đã gửi tới khách', FAILED: 'Báo gửi lỗi' } as any)[v] ?? '—' }, { title: 'Chi tiết lỗi', dataIndex: 'last_error', render: (v: string) => v || '—' }, { title: 'Mã nhà cung cấp', dataIndex: 'provider_ref', render: (v: string) => v || '—' },
        { title: 'Cập nhật', render: (_: unknown, r: any) => <Space wrap>{r.status === 'QUEUED' && (deliveryMode.data?.automaticChannels.includes(selected?.channel ?? '')
          ? <Tag color="blue">Đang chờ hệ thống gửi</Tag>
          : <><Button size="small" onClick={() => delivery.mutate({ id: r.id, status: 'SENT' })}>Ghi nhận đã gửi</Button><Button size="small" danger onClick={() => delivery.mutate({ id: r.id, status: 'FAILED' })}>Ghi nhận lỗi</Button></>)}{r.status === 'FAILED' && <Button size="small" onClick={() => retry.mutate(r.id)}>Xếp hàng gửi lại</Button>}{r.status === 'SENT' && <>{(['OPEN', 'CLICK', 'CONVERSION'] as const).map((type) => <Button key={type} size="small" onClick={() => { setEventTarget({ id: r.id, type }); eventForm.resetFields() }}>{({ OPEN: 'Ghi nhận mở', CLICK: 'Ghi nhận nhấp', CONVERSION: 'Ghi nhận mua hàng' } as any)[type]}</Button>)}</>}</Space> },
      ]} />
      <Alert type="info" showIcon style={{ marginTop: 12 }} message={report.data?.attributionNote ?? 'Đơn hàng được ghép với lượt gửi CRM gần nhất của cùng khách trong vòng 7 ngày.'} description="ROI = (doanh thu được ghi nhận − ngân sách) / ngân sách. Số đơn được ghép tự động chỉ có sau khi chạy migration CRM mới." />
    </Modal>
    <Modal title="Ghi nhận sự kiện" open={!!eventTarget} onCancel={() => setEventTarget(null)} onOk={() => eventForm.submit()} confirmLoading={recordEvent.isPending}>
      <Form form={eventForm} layout="vertical" onFinish={(v) => recordEvent.mutate(v)}>
        <Typography.Paragraph>{eventTarget?.type === 'CONVERSION' ? 'Nhập doanh thu của đơn hàng được quy cho lượt gửi này.' : `Xác nhận ghi nhận sự kiện ${eventTarget?.type === 'OPEN' ? 'mở' : 'nhấp'} cho lượt gửi.`}</Typography.Paragraph>
        {eventTarget?.type === 'CONVERSION' && <Form.Item name="revenue" label="Doanh thu (đồng)" rules={[{ required: true }]}><InputNumber min={0} precision={0} style={{ width: '100%' }} /></Form.Item>}
      </Form>
    </Modal>
  </div>
}
