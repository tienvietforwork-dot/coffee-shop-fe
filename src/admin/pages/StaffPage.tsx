import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button, Card, Col, DatePicker, Form, Input, Modal, Popconfirm, Row, Select, Space, Statistic, Table, Tag, Tooltip } from 'antd'
import { PlusOutlined, SearchOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { coreApi, type StaffPayload } from '@/api/core'
import type { Staff } from '@/api/types'
import { WORK_STATUS, date, options } from '@/lib/format'
import { ROLE_LABEL } from '@/lib/perm'
import { matches } from '@/lib/search'
import { PageHeader } from '../components/PageHeader'
import { StatusTag } from '../components/StatusTag'
import { useAction } from '../components/useCrud'

type AccountFilter = 'ALL' | 'HAS' | 'NONE'

/**
 * Hồ sơ nhân sự kèm tài khoản đăng nhập + role (màn Tài khoản / Phân quyền), ca làm tháng này (màn Phân ca & chấm công)
 * và số đơn đã xử lý trong tháng.
 */
export function StaffPage() {
  const { data = [], isLoading } = useQuery({ queryKey: ['staff'], queryFn: coreApi.staff })
  const [edit, setEdit] = useState<Partial<Staff> | null>(null)
  const save = useAction((v: StaffPayload & { id?: number }) => (v.id ? coreApi.updateStaff(v.id, v) : coreApi.createStaff(v)), [['staff']])
  const off = useAction(coreApi.deleteStaff, [['staff']], 'Đã cho nghỉ việc')
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState<Staff['workStatus']>()
  const [account, setAccount] = useState<AccountFilter>('ALL')
  const rows = data.filter((s) => (!status || s.workStatus === status)
    && (account === 'ALL' || (account === 'HAS') === !!s.username)
    && matches(keyword, s.fullName, s.position, s.phone, s.email, s.username))

  const active = data.filter((s) => s.workStatus !== 'RESIGNED')
  const noAccount = active.filter((s) => !s.username).length
  const late = data.reduce((n, s) => n + (s.monthLate ?? 0), 0)
  const orders = data.reduce((n, s) => n + (s.monthOrders ?? 0), 0)

  return (
    <>
      <PageHeader title="Nhân viên" subtitle="Hồ sơ nhân sự; tài khoản đăng nhập tạo ở màn Tài khoản"
        extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => setEdit({ workStatus: 'ACTIVE' })}>Thêm nhân viên</Button>} />
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Đang làm việc" value={active.length} suffix={<span className="a-muted small">/ {data.length}</span>} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Chưa có tài khoản" value={noAccount} valueStyle={{ color: noAccount ? '#d46b08' : undefined }} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Lượt đi muộn tháng này" value={late} valueStyle={{ color: late ? '#cf1322' : undefined }} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Đơn đã xử lý tháng này" value={orders} /></Card></Col>
      </Row>
      <Space wrap style={{ marginBottom: 12 }}>
        <Input allowClear prefix={<SearchOutlined />} placeholder="Họ tên, chức vụ, SĐT, email, tài khoản" style={{ width: 280 }}
          value={keyword} onChange={(e) => setKeyword(e.target.value)} />
        <Select allowClear placeholder="Trạng thái" style={{ width: 160 }} value={status} onChange={setStatus} options={options(WORK_STATUS)} />
        <Select<AccountFilter> style={{ width: 170 }} value={account} onChange={setAccount}
          options={[{ value: 'ALL', label: 'Mọi tài khoản' }, { value: 'HAS', label: 'Có tài khoản' }, { value: 'NONE', label: 'Chưa có tài khoản' }]} />
      </Space>
      <Table rowKey="id" loading={isLoading} dataSource={rows} scroll={{ x: 1100 }}
        columns={[
          { title: 'Họ tên', dataIndex: 'fullName', render: (v, s) => <><b>{v}</b><div className="a-muted small">{s.position ?? '—'}</div></> },
          { title: 'Liên hệ', render: (_, s) => <>{s.phone}<div className="a-muted small">{s.email ?? ''}</div></> },
          { title: 'Ngày vào làm', dataIndex: 'hireDate', render: date },
          {
            title: 'Tài khoản', render: (_, s) => !s.username ? <span className="a-muted">Chưa có</span> : (
              <Space size={4} wrap>
                <Tag>{s.username}</Tag>
                {(s.roles ?? []).map((r) => <Tag key={r} color={ROLE_LABEL[r]?.color}>{ROLE_LABEL[r]?.text ?? r}</Tag>)}
                {s.accountActive === false && <Tag color="red">Đã khóa</Tag>}
              </Space>
            ),
          },
          {
            title: 'Tháng này', sorter: (a, b) => (a.monthWorked ?? 0) - (b.monthWorked ?? 0),
            render: (_, s) => (
              <Space size={4} wrap>
                <Tooltip title="Ca đã chấm vào / ca được xếp"><Tag color="blue">{s.monthWorked ?? 0}/{s.monthShifts ?? 0} ca</Tag></Tooltip>
                {!!s.monthLate && <Tag color="red">{s.monthLate} lần muộn</Tag>}
                {!!s.monthOrders && <Tag color="green">{s.monthOrders} đơn</Tag>}
              </Space>
            ),
          },
          { title: 'Trạng thái', render: (_, s) => <StatusTag label={WORK_STATUS[s.workStatus]} /> },
          {
            title: '', render: (_, s) => (
              <Space>
                <Button size="small" onClick={() => setEdit(s)}>Sửa</Button>
                {s.workStatus !== 'RESIGNED' && <Popconfirm title="Cho nhân viên nghỉ việc?" onConfirm={() => off.mutate(s.id)}><Button size="small" danger>Nghỉ việc</Button></Popconfirm>}
              </Space>
            ),
          },
        ]} />
      <Modal open={!!edit} title={edit?.id ? 'Sửa nhân viên' : 'Thêm nhân viên'} footer={null} onCancel={() => setEdit(null)} destroyOnHidden>
        <Form layout="vertical" initialValues={{ ...edit, hireDate: edit?.hireDate ? dayjs(edit.hireDate) : undefined }}
          onFinish={(v) => save.mutate({ ...v, hireDate: v.hireDate?.format('YYYY-MM-DD'), id: edit?.id }, { onSuccess: () => setEdit(null) })}>
          <Form.Item name="fullName" label="Họ tên" rules={[{ required: true }]}><Input /></Form.Item>
          <div className="a-grid-2">
            <Form.Item name="phone" label="Điện thoại" rules={[{ required: true }]}><Input /></Form.Item>
            <Form.Item name="email" label="Email" rules={[{ type: 'email' }]}><Input /></Form.Item>
            <Form.Item name="position" label="Chức vụ"><Input placeholder="Barista, Thu ngân…" /></Form.Item>
            <Form.Item name="hireDate" label="Ngày vào làm"><DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" /></Form.Item>
          </div>
          <Form.Item name="workStatus" label="Trạng thái"><Select options={options(WORK_STATUS)} /></Form.Item>
          <Button type="primary" htmlType="submit" block loading={save.isPending}>Lưu</Button>
        </Form>
      </Modal>
    </>
  )
}
