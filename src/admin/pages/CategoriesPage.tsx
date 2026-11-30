import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button, Card, Col, Form, Input, InputNumber, Modal, Popconfirm, Row, Segmented, Select, Space, Statistic, Table, Tag, Tooltip } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { coreApi, type CategoryPayload } from '@/api/core'
import type { Category } from '@/api/types'
import { P, usePerm } from '@/lib/perm'
import { PageHeader } from '../components/PageHeader'
import { useAction } from '../components/useCrud'

type View = 'all' | 'empty' | 'inactive'
type CountKey = 'coffeeCount' | 'availableCount' | 'soldOutCount' | 'hiddenCount' | 'discontinuedCount'

const total = (rows: Category[], key: CountKey) => rows.reduce((s, c) => s + (c[key] ?? 0), 0)

/** danh mục còn món nhưng không món nào đang bán */
const noneOnSale = (c: Category) => (c.coffeeCount ?? 0) > 0 && !c.availableCount

export function CategoriesPage() {
  const { data = [], isLoading } = useQuery({ queryKey: ['categories'], queryFn: coreApi.categories })
  const canEdit = usePerm().can(P.MENU_EDIT)
  const [edit, setEdit] = useState<Partial<Category> | null>(null)
  const [keyword, setKeyword] = useState('')
  const [view, setView] = useState<View>('all')
  const save = useAction((v: CategoryPayload & { id?: number }) => (v.id ? coreApi.updateCategory(v.id, v) : coreApi.createCategory(v)), [['categories'], ['coffees'], ['menu'], ['cross-sell-products'], ['cross-sell-rules']])
  const del = useAction(coreApi.deleteCategory, [['categories']], 'Đã xóa')

  const empty = data.filter((c) => !c.coffeeCount)
  const inactive = data.filter(noneOnSale)
  const kw = keyword.trim().toLowerCase()
  const rows = (view === 'empty' ? empty : view === 'inactive' ? inactive : data)
    .filter((c) => !kw || c.name.toLowerCase().includes(kw) || c.description?.toLowerCase().includes(kw))
  const soldOut = total(data, 'soldOutCount')
  const hidden = total(data, 'hiddenCount')
  const discontinued = total(data, 'discontinuedCount')

  return (
    <>
      <PageHeader title="Danh mục sản phẩm" extra={canEdit && <Button type="primary" icon={<PlusOutlined />} onClick={() => setEdit({ productType: 'DRINK' })}>Thêm danh mục</Button>} />
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Danh mục" value={data.length} suffix={<span className="a-muted small">· {empty.length} trống</span>} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Cà phê đang bán" value={total(data, 'availableCount')} suffix={<span className="a-muted small">/ {total(data, 'coffeeCount')}</span>} valueStyle={{ color: '#389e0d' }} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Hết món" value={soldOut} valueStyle={{ color: soldOut ? '#d46b08' : undefined }} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Ẩn / ngừng bán" value={hidden + discontinued} suffix={<span className="a-muted small">({hidden} ẩn · {discontinued} ngừng)</span>} /></Card></Col>
      </Row>
      <Space wrap style={{ marginBottom: 12 }}>
        <Input.Search allowClear placeholder="Tìm danh mục" style={{ width: 240 }} value={keyword} onChange={(e) => setKeyword(e.target.value)} />
        <Segmented<View> value={view} onChange={setView} options={[
          { value: 'all', label: `Tất cả (${data.length})` },
          { value: 'empty', label: `Trống (${empty.length})` },
          { value: 'inactive', label: `Không món nào đang bán (${inactive.length})` },
        ]} />
      </Space>
      <Table rowKey="id" loading={isLoading} dataSource={rows} pagination={false}
        columns={[
          { title: 'Thứ tự', dataIndex: 'displayOrder', width: 80 },
          { title: 'Tên', dataIndex: 'name' },
          { title: 'Loại sản phẩm', dataIndex: 'productType', render: (v: Category['productType']) => <Tag color={v === 'DRINK' ? 'blue' : v === 'FOOD' ? 'orange' : 'purple'}>{v === 'DRINK' ? 'Đồ uống' : v === 'FOOD' ? 'Đồ ăn / bánh' : 'Món thêm'}</Tag> },
          {
            title: 'Cà phê', key: 'coffees', sorter: (a, b) => (a.coffeeCount ?? 0) - (b.coffeeCount ?? 0),
            render: (_, c) => !c.coffeeCount ? <Tag>Trống</Tag> : (
              <Space size={4} wrap>
                <b>{c.coffeeCount}</b>
                {!!c.availableCount && <Tag color="green">{c.availableCount} đang bán</Tag>}
                {!!c.soldOutCount && <Tag color="orange">{c.soldOutCount} hết món</Tag>}
                {!!c.hiddenCount && <Tag>{c.hiddenCount} ẩn</Tag>}
                {!!c.discontinuedCount && <Tag color="red">{c.discontinuedCount} ngừng bán</Tag>}
              </Space>
            ),
          },
          { title: 'Mô tả', dataIndex: 'description' },
          {
            title: '', width: 140, render: (_, c) => canEdit && (
              <Space>
                <Button size="small" onClick={() => setEdit(c)}>Sửa</Button>
                {c.coffeeCount
                  ? <Tooltip title={`Còn ${c.coffeeCount} cà phê trong danh mục: chuyển hoặc xóa các món trước`}><Button size="small" danger disabled>Xóa</Button></Tooltip>
                  : <Popconfirm title="Xóa danh mục?" onConfirm={() => del.mutate(c.id)}><Button size="small" danger>Xóa</Button></Popconfirm>}
              </Space>
            ),
          },
        ]} />
      <Modal open={!!edit} title={edit?.id ? 'Sửa danh mục' : 'Thêm danh mục'} footer={null} onCancel={() => setEdit(null)} destroyOnHidden>
        <Form layout="vertical" initialValues={{ displayOrder: data.length + 1, productType: 'DRINK', ...edit }} onFinish={(v) => save.mutate({ ...v, id: edit?.id }, { onSuccess: () => setEdit(null) })}>
          <Form.Item name="name" label="Tên" rules={[{ required: true }]}><Input maxLength={100} /></Form.Item>
          <Form.Item name="productType" label="Loại sản phẩm" rules={[{ required: true, message: 'Chọn loại sản phẩm' }]}>
            <Select options={[{ value: 'DRINK', label: 'Đồ uống' }, { value: 'FOOD', label: 'Đồ ăn / bánh' }, { value: 'ADD_ON', label: 'Món thêm / phụ kiện' }]} />
          </Form.Item>
          <Form.Item name="description" label="Mô tả"><Input.TextArea rows={2} /></Form.Item>
          <Form.Item name="displayOrder" label="Thứ tự hiển thị"><InputNumber min={0} /></Form.Item>
          <Button type="primary" htmlType="submit" block loading={save.isPending}>Lưu</Button>
        </Form>
      </Modal>
    </>
  )
}
