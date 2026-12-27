import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Card, Checkbox, Descriptions, Form, Input, Modal, Popconfirm, Select, Space, Table, Tag, Typography } from 'antd'
import dayjs from 'dayjs'
import { crmApi } from '@/api/crm'

const TYPE_LABEL: Record<string, string> = { ACCESS: 'Xin xem dữ liệu', CORRECT: 'Sửa dữ liệu', DELETE: 'Ẩn danh hồ sơ CRM' }
const STATUS_LABEL: Record<string, string> = {
  SUBMITTED: 'Đã tiếp nhận', IN_REVIEW: 'Đang xử lý', NEED_INFO: 'Cần khách bổ sung',
  WAITING_ACCOUNT_CLOSURE: 'Chờ xử lý tài khoản', COMPLETED: 'Đã hoàn tất',
  PARTIALLY_REJECTED: 'Chấp nhận một phần', REJECTED: 'Không thể xử lý',
}
const SCOPE_LABEL: Record<string, string> = {
  PROFILE: 'Thông tin hồ sơ CRM', INTERACTIONS: 'Lịch sử chăm sóc', FEEDBACK: 'Góp ý và phản hồi',
  SURVEYS: 'Khảo sát', CONSENT_HISTORY: 'Lịch sử nhận tin', REFERRALS: 'Giới thiệu bạn bè',
}
const FIELD_LABEL: Record<string, string> = { DATE_OF_BIRTH: 'Ngày sinh', GENDER: 'Giới tính', DESCRIPTION: 'Mô tả hồ sơ' }
const TAG_COLOR: Record<string, string> = {
  COMPLETED: 'green', REJECTED: 'red', PARTIALLY_REJECTED: 'orange', IN_REVIEW: 'blue',
  NEED_INFO: 'gold', WAITING_ACCOUNT_CLOSURE: 'purple', SUBMITTED: 'default',
}

export function CustomerDataRightsPage() {
  const { message } = App.useApp()
  const qc = useQueryClient()
  const [filter, setFilter] = useState('OPEN')
  const [selected, setSelected] = useState<any>(null)
  const [form] = Form.useForm()
  const rows = useQuery({ queryKey: ['crm-data-rights-requests', filter], queryFn: () => crmApi.dataRightsRequests(filter) })
  const review = useMutation({
    mutationFn: (values: { status: 'IN_REVIEW' | 'NEED_INFO' | 'WAITING_ACCOUNT_CLOSURE' | 'COMPLETED' | 'PARTIALLY_REJECTED' | 'REJECTED'; resolutionNote?: string }) => crmApi.reviewDataRightsRequest(selected.id, values),
    onSuccess: () => {
      message.success('Đã cập nhật kết quả xử lý yêu cầu')
      setSelected(null)
      form.resetFields()
      qc.invalidateQueries({ queryKey: ['crm-data-rights-requests'] })
      qc.invalidateQueries({ queryKey: ['customer-data-rights-requests'] })
    },
    onError: (error) => message.error((error as any)?.response?.data?.message ?? 'Không cập nhật được yêu cầu'),
  })
  const anonymize = useMutation({
    mutationFn: (id: number) => crmApi.anonymizeDataRightsRequest(id),
    onSuccess: (row) => {
      const waiting = row?.status === 'WAITING_ACCOUNT_CLOSURE'
      message.success(waiting ? 'Tài khoản còn hoạt động; yêu cầu đã chuyển sang chờ xử lý tài khoản' : 'Đã ẩn danh hồ sơ và hoàn tất yêu cầu xóa')
      setSelected(waiting ? row : null)
      qc.invalidateQueries({ queryKey: ['crm-data-rights-requests'] })
      qc.invalidateQueries({ queryKey: ['customer-data-rights-requests'] })
      qc.invalidateQueries({ queryKey: ['crm-retention-preview'] })
      qc.invalidateQueries({ queryKey: ['crm-retention-runs'] })
    },
    onError: (error) => message.error((error as any)?.response?.data?.message ?? 'Không thể ẩn danh hồ sơ'),
  })
  const openReview = (row: any) => {
    setSelected(row)
    const status = row.status === 'SUBMITTED' || (row.status === 'WAITING_ACCOUNT_CLOSURE' && !row.activeLoginAccount) ? 'IN_REVIEW' : row.status
    form.setFieldsValue({ status, resolutionNote: row.resolutionNote })
  }
  const closeReview = () => {
    if (form.isFieldsTouched()) {
      Modal.confirm({ title: 'Đóng cửa sổ xử lý?', content: 'Các thay đổi chưa lưu sẽ bị bỏ.', okText: 'Đóng', cancelText: 'Tiếp tục chỉnh sửa', onOk: () => setSelected(null) })
    } else setSelected(null)
  }

  const columns = [
    { title: 'Thời điểm', dataIndex: 'requestedAt', render: (value: string) => dayjs(value).format('DD/MM/YYYY HH:mm') },
    { title: 'Khách hàng', render: (_: unknown, row: any) => <>{row.customerName || 'Chưa có tên'} · #{row.customerId}<div>{row.phone}{row.email ? ` · ${row.email}` : ''}</div></> },
    { title: 'Yêu cầu', dataIndex: 'requestType', render: (value: string) => TYPE_LABEL[value] ?? value },
    { title: 'Nội dung', render: (_: unknown, row: any) => <Typography.Text ellipsis={{ tooltip: requestSummary(row) }} style={{ maxWidth: 300 }}>{requestSummary(row)}</Typography.Text> },
    { title: 'Trạng thái', dataIndex: 'status', render: (value: string) => <Tag color={TAG_COLOR[value]}>{STATUS_LABEL[value] ?? value}</Tag> },
    { title: 'Tin mới', render: (_: unknown, row: any) => row.staffUnreadCount > 0 ? <Tag color="blue">{row.staffUnreadCount} tin khách</Tag> : '—' },
    { title: 'Thao tác', render: (_: unknown, row: any) => !['COMPLETED', 'REJECTED', 'PARTIALLY_REJECTED'].includes(row.status) ? <Button size="small" type="primary" onClick={() => openReview(row)}>Xử lý</Button> : '—' },
  ]

  return <Space direction="vertical" size="middle" style={{ width: '100%' }}>
    <Card title="Yêu cầu quyền dữ liệu cá nhân" extra={<Button onClick={() => rows.refetch()}>Tải lại</Button>}>
      <Alert type="info" showIcon style={{ marginBottom: 16 }} message="Các yêu cầu cần được cửa hàng xem xét và phản hồi"
        description="Hoàn tất hoặc từ chối yêu cầu sẽ lưu người xử lý, thời điểm và kết luận để khách xem trong tài khoản." />
      <Space style={{ marginBottom: 12 }}>
        <Typography.Text>Hiển thị:</Typography.Text>
        <Select value={filter} onChange={setFilter} style={{ width: 210 }} options={[
          { value: 'OPEN', label: 'Chưa hoàn tất' }, { value: 'SUBMITTED', label: 'Đã tiếp nhận' },
          { value: 'NEED_INFO', label: 'Cần khách bổ sung' }, { value: 'IN_REVIEW', label: 'Đang xử lý' },
          { value: 'WAITING_ACCOUNT_CLOSURE', label: 'Chờ xử lý tài khoản' }, { value: 'COMPLETED', label: 'Đã hoàn tất' },
          { value: 'PARTIALLY_REJECTED', label: 'Chấp nhận một phần' }, { value: 'REJECTED', label: 'Không thể xử lý' },
        ]} />
      </Space>
      <Table rowKey="id" loading={rows.isLoading} dataSource={rows.data ?? []} columns={columns} scroll={{ x: 1300 }} />
    </Card>
    <Modal title={selected ? `Xử lý yêu cầu #${selected.id}` : 'Xử lý yêu cầu'} open={!!selected} onCancel={closeReview} onOk={() => form.submit()} okText="Lưu kết quả" cancelText="Đóng" confirmLoading={review.isPending} destroyOnClose width={720}>
      {selected && <>
        <Descriptions size="small" bordered column={1} style={{ marginBottom: 16 }}>
          <Descriptions.Item label="Khách hàng">{selected.customerName} · #{selected.customerId} · {selected.phone}{selected.email ? ` · ${selected.email}` : ''}</Descriptions.Item>
          <Descriptions.Item label="Yêu cầu">{TYPE_LABEL[selected.requestType] ?? selected.requestType}</Descriptions.Item>
          {selected.requestType === 'ACCESS' && <Descriptions.Item label="Phạm vi">{selected.scopeCodes?.split(',').map((x: string) => SCOPE_LABEL[x] ?? x).join(', ') || selected.details || 'Yêu cầu cũ chưa có phạm vi chi tiết'}</Descriptions.Item>}
          {selected.requestType === 'CORRECT' && <>
            <Descriptions.Item label="Trường cần sửa">{FIELD_LABEL[selected.requestField] ?? selected.requestField ?? 'Yêu cầu cũ chưa có trường chi tiết'}</Descriptions.Item>
            <Descriptions.Item label="Giá trị hiện tại">{selected.currentValue ?? 'Chưa có giá trị'}</Descriptions.Item>
            <Descriptions.Item label="Giá trị khách đề nghị">{selected.requestedValue ?? selected.details ?? '—'}</Descriptions.Item>
          </>}
          {selected.requestType === 'DELETE' && <Descriptions.Item label="Phạm vi">Ẩn danh toàn bộ dữ liệu nhận diện CRM và địa chỉ; điểm tích lũy về 0. Giữ mã hồ sơ và liên kết đơn hàng.</Descriptions.Item>}
          {selected.details && selected.requestType !== 'CORRECT' && <Descriptions.Item label="Ghi chú của khách">{selected.details}</Descriptions.Item>}
        </Descriptions>
        <Button size="small" href={`/admin/crm/customers?tab=customers&customerId=${selected.customerId}`} target="_blank" rel="noreferrer" style={{ marginBottom: 12 }}>Mở hồ sơ khách</Button>
        {selected.requestType === 'DELETE' && <Alert type={selected.activeLoginAccount ? 'warning' : 'info'} showIcon style={{ marginBottom: 16 }}
          message={selected.activeLoginAccount ? 'Tài khoản đăng nhập vẫn đang hoạt động' : 'Có thể ẩn danh hồ sơ CRM'}
          description={selected.activeLoginAccount ? 'CRM không tự đóng tài khoản. Hãy chuyển trạng thái sang “Chờ xử lý tài khoản” và xử lý tài khoản bằng luồng hiện có.' : 'Thao tác này ẩn danh hồ sơ CRM, địa chỉ và tài khoản liên kết; điểm về 0. Đơn hàng và liên kết đơn hàng được giữ.'} />}
        <Form form={form} layout="vertical" onFinish={(values) => review.mutate(values)}>
          <Form.Item name="status" label="Kết quả" rules={[{ required: true }]}><Select options={[
            { value: 'IN_REVIEW', label: 'Đang xử lý' }, { value: 'NEED_INFO', label: 'Cần khách bổ sung' },
            ...(selected.requestType === 'DELETE' && selected.activeLoginAccount ? [{ value: 'WAITING_ACCOUNT_CLOSURE', label: 'Chờ xử lý tài khoản' }] : []),
            { value: 'COMPLETED', label: 'Đã hoàn tất' }, { value: 'PARTIALLY_REJECTED', label: 'Chấp nhận một phần' }, { value: 'REJECTED', label: 'Không thể xử lý' },
          ]} /></Form.Item>
          <Form.Item noStyle shouldUpdate={(before, after) => before.status !== after.status}>{({ getFieldValue }) => {
            const status = getFieldValue('status')
            const conclusion = ['COMPLETED', 'PARTIALLY_REJECTED', 'REJECTED'].includes(status)
            const required = ['REJECTED', 'PARTIALLY_REJECTED'].includes(status)
            if (!conclusion && status !== 'NEED_INFO') return null
            const label = status === 'NEED_INFO' ? 'Câu hỏi gửi khách' : status === 'COMPLETED' ? 'Kết luận gửi khách (không bắt buộc)' : status === 'PARTIALLY_REJECTED' ? 'Phần chưa xử lý được và lý do' : 'Lý do không thể xử lý'
            const isRequired = required || status === 'NEED_INFO'
            return <Form.Item name="resolutionNote" label={label} rules={isRequired ? [{ required: true, whitespace: true, message: status === 'NEED_INFO' ? 'Nhập câu hỏi cần khách trả lời' : 'Nhập kết luận gửi khách' }] : []}>
              <Input.TextArea rows={3} maxLength={2000} showCount />
            </Form.Item>
          }}</Form.Item>
        </Form>
        <Typography.Title level={5}>Trao đổi với khách</Typography.Title>
        <DataRightsConversation key={selected.id} requestId={selected.id} />
        {selected.requestType === 'DELETE' && <Popconfirm title="Ẩn danh toàn bộ thông tin CRM?" description="Điểm tích lũy sẽ về 0; thông tin nhận diện không thể khôi phục. Đơn hàng vẫn được giữ." okText="Ẩn danh" cancelText="Hủy" disabled={selected.activeLoginAccount} onConfirm={() => anonymize.mutate(selected.id)}>
          <Button danger style={{ marginTop: 12 }} loading={anonymize.isPending} disabled={selected.activeLoginAccount}>Ẩn danh và hoàn tất</Button>
        </Popconfirm>}
      </>}
    </Modal>
  </Space>
}

function requestSummary(row: any) {
  if (row.requestType === 'ACCESS' && row.scopeCodes) return row.scopeCodes.split(',').map((x: string) => SCOPE_LABEL[x] ?? x).join(', ')
  if (row.requestType === 'CORRECT' && row.requestField) return `Sửa ${FIELD_LABEL[row.requestField] ?? row.requestField}: ${row.requestedValue ?? ''}`
  return row.details || (row.requestType === 'DELETE' ? 'Ẩn danh toàn bộ hồ sơ CRM' : 'Yêu cầu cũ chưa có nội dung chi tiết')
}

function DataRightsConversation({ requestId }: { requestId: number }) {
  const { message } = App.useApp()
  const qc = useQueryClient()
  const [form] = Form.useForm<{ message: string; needsCustomerReply?: boolean }>()
  const thread = useQuery({ queryKey: ['crm-data-rights-messages', requestId], queryFn: () => crmApi.dataRightsMessages(requestId) })
  const marked = useRef(false)
  useEffect(() => {
    if (!marked.current && thread.data?.some((item: any) => item.senderType === 'CUSTOMER' && !item.readAt)) {
      marked.current = true
      crmApi.markDataRightsMessagesRead(requestId).then(() => qc.invalidateQueries({ queryKey: ['crm-data-rights-requests'] })).catch(() => { marked.current = false })
    }
  }, [requestId, thread.data, qc])
  const send = useMutation({
    mutationFn: (values: { message: string; needsCustomerReply?: boolean }) => crmApi.replyToDataRightsRequest(requestId, values.message, values.needsCustomerReply === true),
    onSuccess: (_data, values) => {
      form.resetFields()
      qc.invalidateQueries({ queryKey: ['crm-data-rights-messages', requestId] })
      qc.invalidateQueries({ queryKey: ['crm-data-rights-requests'] })
      qc.invalidateQueries({ queryKey: ['customer-data-rights-requests'] })
      message.success(values.needsCustomerReply ? 'Đã gửi câu hỏi và chuyển sang chờ khách bổ sung' : 'Đã gửi trao đổi cho khách')
    },
    onError: (error) => message.error((error as any)?.response?.data?.message ?? 'Không gửi được trao đổi'),
  })
  return <Space direction="vertical" style={{ width: '100%' }}>
    {thread.isError ? <Alert type="error" showIcon message="Chưa tải được trao đổi" /> : <Table size="small" rowKey="id" pagination={false} loading={thread.isLoading} dataSource={thread.data ?? []} columns={[
      { title: 'Người gửi', dataIndex: 'senderType', render: (value: string) => value === 'STAFF' ? 'Cửa hàng' : 'Khách hàng' },
      { title: 'Thời điểm', dataIndex: 'sentAt', render: (value: string) => dayjs(value).format('DD/MM/YYYY HH:mm') },
      { title: 'Nội dung', dataIndex: 'message' },
      { title: 'Đã đọc', dataIndex: 'readAt', render: (value: string | null) => value ? 'Có' : 'Chưa' },
    ]} />}
    <Form form={form} layout="vertical" onFinish={(values) => send.mutate(values)}>
      <Form.Item name="message" label="Gửi trao đổi cho khách" required={false} rules={[{ required: true, whitespace: true, message: 'Nhập nội dung' }]}><Input.TextArea rows={2} maxLength={2000} showCount /></Form.Item>
      <Form.Item name="needsCustomerReply" valuePropName="checked"><Checkbox>Cần khách trả lời · chuyển trạng thái sang “Cần khách bổ sung”</Checkbox></Form.Item>
      <Button size="small" htmlType="submit" loading={send.isPending}>Gửi trao đổi</Button>
    </Form>
  </Space>
}
