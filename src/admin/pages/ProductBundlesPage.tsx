import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  App, Avatar, Button, Card, Col, Form, Input, InputNumber, Modal, Popconfirm, Row, Select, Space, Table, Tag,
  Typography, Alert,
} from 'antd'
import dayjs from 'dayjs'
import { coreApi } from '@/api/core'
import { errorMessage } from '@/api/client'
import {
  merchandisingApi,
  type Bundle,
  type BundlePayload,
  type BundleItemPayload,
} from '@/api/merchandising'
import { ImageUpload, type ImageValue } from '../components/ImageUpload'
import { MerchandisingHistoryButton } from '../components/MerchandisingHistoryButton'
import { imageSrc, money } from '@/lib/format'

type BundleForm = {
  name?: string
  description?: string
  image?: ImageValue
  bundlePrice?: number
  salesLimit?: number | null
  perCustomerLimit?: number | null
  items: { coffeeId?: number; quantity?: number }[]
}

const isSellable = (coffee: { status: string; autoSoldOut?: boolean }) =>
  coffee.status === 'AVAILABLE' && !coffee.autoSoldOut

const discountPercent = (saving: number, original: number) =>
  original > 0 ? Math.round((Math.max(0, saving) / original) * 100) : 0
const MAX_BUNDLE_COMPONENTS = 5
const componentSignature = (items: { coffeeId: number; quantity: number }[]) =>
  items.map((item) => `${item.coffeeId}:${item.quantity}`).sort().join('|')
const bundleSignature = (bundle: Bundle) => {
  if (bundle.items.length < 2 || bundle.items.length > MAX_BUNDLE_COMPONENTS
    || bundle.items.some((item) => item.optional || item.choiceGroup?.trim())) return null
  const items = bundle.items.map((item) => ({ coffeeId: item.coffee.id, quantity: item.quantity }))
  if (new Set(items.map((item) => item.coffeeId)).size !== items.length) return null
  return componentSignature(items)
}

const storeEligible = (bundle: Bundle) => bundle.status === 'ACTIVE'
  && bundle.availableNow
  && bundleSignature(bundle) !== null
  && bundle.items.every((item) => item.coffee.categoryType === 'DRINK' && isSellable(item.coffee))
  && Number(bundle.bundlePrice) > 0
  && Number(bundle.bundlePrice) <= Number(bundle.standalonePrice)

export function ProductBundlesPage() {
  const { message } = App.useApp()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { data = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['merch-bundles'], queryFn: merchandisingApi.bundles,
  })
  const { data: coffees = [], isLoading: coffeesLoading, isError: coffeesError } = useQuery({
    queryKey: ['merch-coffees'], queryFn: coreApi.coffees,
  })
  const drinkCoffees = coffees.filter((coffee) => coffee.categoryType === 'DRINK')
  const coffeeById = useMemo(() => new Map(coffees.map((coffee) => [coffee.id, coffee])), [coffees])
  const duplicateBundleIds = useMemo(() => {
    const grouped = new Map<string, Bundle[]>()
    for (const bundle of data) {
      const signature = bundleSignature(bundle)
      if (!signature) continue
      grouped.set(signature, [...(grouped.get(signature) ?? []), bundle])
    }
    return new Set(
      [...grouped.values()]
        .filter((group) => group.length > 1)
        .flatMap((group) => group.map((bundle) => bundle.id)),
    )
  }, [data])
  const customerVisibleBundleIds = useMemo(() => {
    const eligibleByConfiguration = new Map<string, Bundle[]>()
    for (const bundle of data) {
      if (!storeEligible(bundle)) continue
      const signature = bundleSignature(bundle)!
      eligibleByConfiguration.set(signature, [...(eligibleByConfiguration.get(signature) ?? []), bundle])
    }
    return new Set([...eligibleByConfiguration.values()].map((group) =>
      [...group].sort((a, b) => Number(a.bundlePrice) - Number(b.bundlePrice) || a.id - b.id)[0].id,
    ))
  }, [data])
  const customerVisibilityReason = (bundle: Bundle) => {
    if (bundle.status === 'DRAFT') return 'Bản nháp'
    if (bundle.status === 'PAUSED') return bundle.statusReason || 'Đang tạm dừng'
    if (bundle.salesLimitReached) return 'Đã đạt giới hạn bán'
    if (bundle.scheduleConfigured) {
      if (!bundle.schedulePublished) return 'Lịch chưa công bố'
      if (!bundle.availableNow) return 'Ngoài khung lịch hiện tại'
    } else if (!bundle.availableNow) {
      if (bundle.startsAt && dayjs(bundle.startsAt).isAfter(dayjs())) return 'Chưa đến lịch bán'
      if (bundle.endsAt && !dayjs(bundle.endsAt).isAfter(dayjs())) return 'Lịch bán đã kết thúc'
      return 'Chưa đến lịch bán'
    }
    if (bundle.items.length < 2 || bundle.items.length > MAX_BUNDLE_COMPONENTS) return 'Cần từ 2 đến 5 món'
    if (bundle.items.some((item) => item.optional || item.choiceGroup?.trim())) return 'Có thành phần không hỗ trợ'
    if (new Set(bundle.items.map((item) => item.coffee.id)).size !== bundle.items.length) return 'Trùng cà phê trong combo'
    if (bundle.items.some((item) => item.coffee.categoryType !== 'DRINK')) return 'Thành phần không phải đồ uống'
    if (bundle.items.some((item) => !isSellable(item.coffee))) return 'Có món đang ẩn hoặc hết hàng'
    if (Number(bundle.bundlePrice) <= 0 || Number(bundle.bundlePrice) > Number(bundle.standalonePrice)) return 'Giá combo cần được kiểm tra'
    if (duplicateBundleIds.has(bundle.id) && !customerVisibleBundleIds.has(bundle.id)) return 'Trùng cấu hình; khách thấy combo giá thấp hơn'
    return customerVisibleBundleIds.has(bundle.id) ? 'Đang hiển thị với khách' : 'Chưa đủ điều kiện hiển thị'
  }
  const [form] = Form.useForm<BundleForm>()
  const watchedItems = Form.useWatch('items', form) ?? []
  const watchedBundlePrice = Form.useWatch('bundlePrice', form) ?? 0
  const [editing, setEditing] = useState<Bundle | null>(null)
  const [dialog, setDialog] = useState(false)
  const [saving, setSaving] = useState(false)
  const [priceNeedsReentry, setPriceNeedsReentry] = useState(false)
  const [bundleSearch, setBundleSearch] = useState('')
  const [bundleStatus, setBundleStatus] = useState('ALL')

  const standalonePrice = watchedItems.reduce((total, item) => {
    const coffee = coffeeById.get(Number(item.coffeeId))
    const quantity = Number(item.quantity) || 0
    return total + (coffee ? Number(coffee.price) * quantity : 0)
  }, 0)
  const savingAmount = Math.max(0, standalonePrice - Number(watchedBundlePrice || 0))
  const savingPercent = discountPercent(savingAmount, standalonePrice)
  const priceOverLimit = standalonePrice > 0 && Number(watchedBundlePrice) > standalonePrice

  const pending = useMutation({
    mutationFn: async (fn: () => Promise<unknown>) => fn(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['merch-bundles'] })
      void qc.invalidateQueries({ queryKey: ['merch-public-bundles'] })
      message.success('Đã cập nhật combo')
    },
    onError: (e) => message.error(errorMessage(e)),
  })
  const run = (fn: () => Promise<unknown>) => pending.mutate(fn)

  const showAnalytics = async (bundle: Bundle) => {
    try {
      const report = await merchandisingApi.bundleAnalytics(bundle.id)
      Modal.info({
        title: `Hiệu quả combo · ${bundle.name}`,
        width: 560,
        content: <div>
          <p>Đã bán: <strong>{report.estimatedSoldQuantity}</strong> combo</p>
          <p>Doanh thu: <strong>{money(Number(report.estimatedRevenue))}</strong></p>
          <p>Giá vốn nguyên liệu: <strong>{report.profitAvailable ? money(Number(report.estimatedCost)) : 'Chưa đủ dữ liệu'}</strong></p>
          <p>Lợi nhuận gộp: <strong>{report.profitAvailable ? money(Number(report.estimatedGrossProfit)) : 'Chưa đủ dữ liệu giá vốn'}</strong></p>
            <p>Độ phủ giá vốn: {Number(report.costCoveragePercent || 0).toFixed(0)}%</p>
          <Typography.Text type="secondary">Lợi nhuận dùng giá vốn nguyên liệu từ snapshot tại thời điểm đơn hoàn tất; chưa gồm chi phí vận hành.</Typography.Text>
        </div>,
      })
    } catch (error) { message.error(errorMessage(error)) }
  }

  const open = (bundle?: Bundle) => {
    setEditing(bundle ?? null)
    setPriceNeedsReentry(false)
    const items: { coffeeId?: number; quantity: number }[] = bundle?.items.map((item) => ({ coffeeId: item.coffee.id, quantity: item.quantity })) ?? []
    while (items.length < 2) items.push({ quantity: 1 })

    form.resetFields()
    form.setFieldsValue(bundle ? {
      name: bundle.name,
      description: bundle.description ?? '',
      image: bundle.imageUrl ? { id: bundle.imageId ?? undefined, url: bundle.imageUrl } : undefined,
      bundlePrice: bundle.bundlePrice,
      salesLimit: bundle.salesLimit ?? null,
      perCustomerLimit: bundle.perCustomerLimit ?? null,
      items,
    } : {
      name: '', description: '', image: undefined, bundlePrice: undefined, salesLimit: null, perCustomerLimit: null, items,
    })
    setDialog(true)
  }

  const submit = async () => {
    try {
      const value = await form.validateFields()
      const items = value.items ?? []
      if (items.length < 2 || items.length > MAX_BUNDLE_COMPONENTS) {
        message.error(`Combo cần từ 2 đến ${MAX_BUNDLE_COMPONENTS} loại cà phê khác nhau`)
        return
      }
      const duplicateIndex = items.findIndex((item, index) =>
        item.coffeeId != null && items.some((other, otherIndex) => otherIndex !== index && other.coffeeId === item.coffeeId))
      if (duplicateIndex >= 0) {
        form.setFields([{ name: ['items', duplicateIndex, 'coffeeId'], errors: ['Mỗi loại cà phê chỉ thêm một lần; hãy tăng số lượng nếu cần'] }])
        return
      }
      const selected = items.map((item) => ({
        coffee: item.coffeeId == null ? undefined : coffeeById.get(Number(item.coffeeId)),
        quantity: Number(item.quantity),
      }))
      const invalidIndex = selected.findIndex((item) => !item.coffee || item.coffee.categoryType !== 'DRINK' || !item.coffee.hasRecipe)
      if (invalidIndex >= 0) {
        form.setFields([{ name: ['items', invalidIndex, 'coffeeId'], errors: ['Chọn cà phê/đồ uống có công thức đang áp dụng'] }])
        return
      }
      const duplicateBundle = data.find((bundle) => bundle.id !== editing?.id
        && bundleSignature(bundle) === componentSignature(items.map((item) => ({
          coffeeId: Number(item.coffeeId), quantity: Number(item.quantity),
        }))))
      if (duplicateBundle) {
        message.error(`Cấu hình món và số lượng này đã có trong “${duplicateBundle.name}”. Hãy chọn thành phần khác.`)
        return
      }
      const calculatedStandalone = selected.reduce((total, item) =>
        total + Number(item.coffee!.price) * item.quantity, 0)
      if (Number(value.bundlePrice) > calculatedStandalone) {
        form.setFields([{
          name: 'bundlePrice',
          errors: [`Giá combo không được vượt tổng giá lẻ ${money(calculatedStandalone)}`],
        }])
        return
      }
      const body: BundlePayload = {
        name: (value.name ?? '').trim(),
        description: value.description?.trim() || undefined,
        imageId: value.image?.id,
        imageUrl: value.image?.id ? undefined : value.image?.url?.trim() || undefined,
        bundlePrice: Number(value.bundlePrice),
        salesLimit: value.salesLimit == null ? null : Number(value.salesLimit),
        perCustomerLimit: value.perCustomerLimit == null ? null : Number(value.perCustomerLimit),
        status: editing?.status ?? 'DRAFT',
        items: items.map((item, index): BundleItemPayload => ({
          coffeeId: Number(item.coffeeId),
          quantity: Number(item.quantity),
          optional: false,
          displayOrder: index,
        })),
      }
      setSaving(true)
      if (editing) await merchandisingApi.updateBundle(editing.id, body)
      else await merchandisingApi.createBundle(body)
      setDialog(false)
      message.success(editing ? 'Đã cập nhật combo' : `Đã tạo combo với ${items.length} loại cà phê`)
      void qc.invalidateQueries({ queryKey: ['merch-bundles'] })
      void qc.invalidateQueries({ queryKey: ['merch-public-bundles'] })
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in e) return
      message.error(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const coffeeOptions = [
    ...((editing?.items ?? [])
      .filter((item) => item.coffee.categoryType !== 'DRINK')
      .map((item) => ({
        label: `${item.coffee.name} · Không phải đồ uống, hãy thay món này`,
        value: item.coffee.id,
        disabled: true,
      }))),
    ...drinkCoffees.map((coffee) => ({
      label: `${coffee.name} · ${money(coffee.price)}${coffee.hasRecipe ? '' : ' · Chưa có công thức'}${isSellable(coffee) ? '' : ' · Hết hàng/ẩn'}`,
      value: coffee.id,
      disabled: !isSellable(coffee) || !coffee.hasRecipe,
    })),
  ]

  return <div>
    <Space style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
      <div>
        <Typography.Title level={3} style={{ margin: 0 }}>Combo sản phẩm</Typography.Title>
        <Typography.Text type="secondary">Kết hợp từ 2 đến {MAX_BUNDLE_COMPONENTS} loại cà phê có công thức, thiết lập số lượng và giá combo</Typography.Text>
      </div>
      <Space><Button onClick={() => navigate('/admin/merchandising-schedule')}>Lịch trưng bày</Button><Button type="primary" onClick={() => open()}>+ Tạo combo</Button></Space>
    </Space>

    {isError && <Card><Button onClick={() => void refetch()}>Không tải được combo — Thử lại</Button></Card>}

    <Card>
      <Space wrap style={{ display: 'flex', marginBottom: 16 }}>
        <Input.Search allowClear value={bundleSearch} onChange={e => setBundleSearch(e.target.value)} placeholder="Tìm tên combo hoặc cà phê thành phần" style={{ width: 340 }} />
        <Select value={bundleStatus} onChange={setBundleStatus} style={{ width: 180 }} options={[
          { value: 'ALL', label: 'Tất cả trạng thái' },
          { value: 'DRAFT', label: 'Bản nháp' },
          { value: 'ACTIVE', label: 'Đang bán' },
          { value: 'PAUSED', label: 'Tạm dừng' },
        ]} />
      </Space>
      {duplicateBundleIds.size > 0 && <Alert
        type="warning"
        showIcon
        message="Có combo đang trùng thành phần và số lượng"
        description="Các combo cũ bị trùng sẽ chỉ hiển thị một combo có giá thấp nhất cho khách. Hãy tạm dừng, xóa hoặc sửa cấu hình các combo được đánh dấu."
        style={{ marginBottom: 16 }}
      />}
      <Alert
        type="info"
        showIcon
        message={`${customerVisibleBundleIds.size} / ${data.length} combo đang hiển thị với khách`}
        description="Khách chỉ thấy combo đang bán, đúng lịch."
        style={{ marginBottom: 16 }}
      />
      <Table rowKey="id" loading={isLoading} dataSource={data.filter(bundle => {
        const query = bundleSearch.trim().toLocaleLowerCase()
        const matchesSearch = !query || bundle.name.toLocaleLowerCase().includes(query)
          || bundle.items.some(item => item.coffee.name.toLocaleLowerCase().includes(query))
        return matchesSearch && (bundleStatus === 'ALL' || bundle.status === bundleStatus)
      })} scroll={{ x: 1370 }} pagination={{ pageSize: 10 }} columns={[
        {
          title: 'Combo', dataIndex: 'name', render: (name: string, bundle: Bundle) => <Space>
            <Avatar shape="square" size={48} src={imageSrc(bundle.imageUrl)}>🎁</Avatar>
            <span>
              <strong>{name}</strong>
              {duplicateBundleIds.has(bundle.id) && <> <Tag color="warning" title="Có combo khác dùng cùng thành phần và số lượng">Trùng cấu hình</Tag></>}
              <br /><Typography.Text type="secondary">{bundle.items.length} sản phẩm</Typography.Text>
            </span>
          </Space>,
        },
        { title: 'Giá lẻ trước', dataIndex: 'standalonePrice', render: (value: number) => <Typography.Text delete>{money(value)}</Typography.Text> },
        { title: 'Giá combo sau', dataIndex: 'bundlePrice', render: (value: number) => <Typography.Text strong style={{ color: '#8b4d20' }}>{money(value)}</Typography.Text> },
        {
          title: 'Khách tiết kiệm', render: (_: unknown, bundle: Bundle) => {
            const amount = Math.max(0, Number(bundle.savingAmount))
            return <Space direction="vertical" size={0}>
              <Typography.Text strong style={{ color: amount > 0 ? '#4c8452' : undefined }}>{money(amount)} ({discountPercent(amount, Number(bundle.standalonePrice))}%)</Typography.Text>
              <Typography.Text type="secondary">so với mua lẻ</Typography.Text>
            </Space>
          },
        },
        {
          title: 'Lịch bán', render: (_: unknown, bundle: Bundle) => <Typography.Text type="secondary">
            {bundle.scheduleConfigured
              ? bundle.schedulePublished ? 'Theo lịch đã công bố' : 'Có lịch nháp · chưa áp dụng'
              : bundle.startsAt || bundle.endsAt
                ? `${bundle.startsAt ? dayjs(bundle.startsAt).format('DD/MM/YYYY HH:mm') : 'Từ bây giờ'} – ${bundle.endsAt ? dayjs(bundle.endsAt).format('DD/MM/YYYY HH:mm') : 'Không giới hạn'}`
                : 'Bán ngay sau khi kích hoạt'}
          </Typography.Text>,
        },
        {
          title: 'Đã bán / giới hạn', width: 145, render: (_: unknown, bundle: Bundle) => bundle.salesLimit == null
            ? <Typography.Text type="secondary">{bundle.soldQuantity ?? 0} · Không giới hạn</Typography.Text>
            : <Space direction="vertical" size={0}>
              <Typography.Text>{bundle.soldQuantity ?? 0} / {bundle.salesLimit}</Typography.Text>
              <Typography.Text type="secondary">Còn {bundle.remainingQuantity ?? 0}</Typography.Text>
            </Space>,
        },
        { title: 'Giới hạn / khách', width: 115, dataIndex: 'perCustomerLimit', render: (v: number | null) => v == null ? 'Không giới hạn' : `${v} combo` },
        {
          title: 'Trạng thái', render: (_: unknown, bundle: Bundle) => <Space direction="vertical" size={4}>
            <Tag color={bundle.status === 'ACTIVE' ? 'green' : bundle.status === 'PAUSED' ? 'orange' : 'default'}>
              {bundle.status === 'ACTIVE' ? 'ĐANG BÁN' : bundle.status === 'PAUSED' ? 'TẠM DỪNG' : 'BẢN NHÁP'}
            </Tag>
            <Tag color={customerVisibleBundleIds.has(bundle.id) ? 'success' : 'default'}>
              {customerVisibilityReason(bundle)}
            </Tag>
          </Space>,
        },
        {
          title: 'Thao tác', width: 410, render: (_: unknown, bundle: Bundle) => <Space wrap>
            <Button size="small" onClick={() => void showAnalytics(bundle)}>Báo cáo</Button>
            <MerchandisingHistoryButton type="BUNDLE" id={bundle.id} title={bundle.name} />
            <Button size="small" title={bundle.status === 'ACTIVE' ? 'Tạm dừng combo trước khi sửa' : undefined} onClick={() => open(bundle)} disabled={bundle.status === 'ACTIVE'}>Sửa combo</Button>
            {bundle.status !== 'ACTIVE'
              ? <Button size="small" type="primary" loading={pending.isPending} onClick={() => run(() => merchandisingApi.activateBundle(bundle.id))}>Kích hoạt</Button>
              : <Button size="small" loading={pending.isPending} onClick={() => run(() => merchandisingApi.pauseBundle(bundle.id))}>Tạm dừng</Button>}
            <Popconfirm title="Xóa combo này? Dữ liệu đơn cũ vẫn được giữ." onConfirm={() => run(() => merchandisingApi.deleteBundle(bundle.id))}>
              <Button size="small" danger>Xóa</Button>
            </Popconfirm>
          </Space>,
        },
      ]} />
    </Card>

    <Modal className="bundle-editor-modal" title={editing ? 'Sửa combo' : 'Tạo combo'} open={dialog} onCancel={() => setDialog(false)} onOk={() => void submit()} confirmLoading={saving} okText={editing ? 'Lưu combo' : 'Lưu nháp'} destroyOnClose width={820}>
      <Form
        form={form}
        layout="vertical"
        onValuesChange={(changed) => {
          if (Object.prototype.hasOwnProperty.call(changed, 'items')) {
            form.setFieldValue('bundlePrice', undefined)
            setPriceNeedsReentry(true)
          } else if (changed.bundlePrice != null) {
            setPriceNeedsReentry(false)
          }
        }}
      >
        <Form.Item name="name" label="Tên combo" rules={[{ required: true, whitespace: true, message: 'Nhập tên combo' }, { max: 150, message: 'Tên tối đa 150 ký tự' }]}>
          <Input maxLength={150} showCount />
        </Form.Item>
        <Form.Item name="description" label="Mô tả" rules={[{ max: 10000, message: 'Mô tả tối đa 10.000 ký tự' }]}>
          <Input.TextArea rows={2} maxLength={10000} showCount />
        </Form.Item>
        <Form.Item name="image" label="Ảnh combo" rules={[{ required: true, message: 'Thêm ảnh combo trước khi lưu' }]}>
          <ImageUpload />
        </Form.Item>

        <Alert
          type="info"
          showIcon
          message={`Chọn từ 2 đến ${MAX_BUNDLE_COMPONENTS} cà phê khác nhau cho một combo`}
          description="Mỗi thành phần được liên kết với sản phẩm cà phê và công thức đang áp dụng. Khi khách đặt combo, đơn hàng tạo dòng cho từng cà phê để hệ thống tính nguyên liệu theo công thức. Mỗi loại chỉ chọn một lần; hãy chỉnh số lượng nếu cần nhiều ly cùng loại."
          style={{ marginBottom: 16 }}
        />
        {coffeesError && <Alert type="error" showIcon message="Không tải được danh sách cà phê. Hãy tải lại trang trước khi lưu combo." style={{ marginBottom: 16 }} />}
        <Form.List name="items">
          {(fields, { add, remove }) => <Space direction="vertical" style={{ display: 'flex', width: '100%' }} size={4}>
            {fields.map((field, index) => <Row key={field.key} gutter={12} align="top">
              <Col flex="auto">
                <Form.Item name={[field.name, 'coffeeId']} label={`Cà phê ${index + 1}`} rules={[{ required: true, message: 'Chọn cà phê cho thành phần này' }]}>
                  <Select
                    showSearch
                    optionFilterProp="label"
                    loading={coffeesLoading}
                    disabled={coffeesError}
                    placeholder="Chọn cà phê đang bán, có công thức"
                    options={coffeeOptions.map((option) => ({
                      ...option,
                      disabled: option.disabled || (option.value !== watchedItems[field.name]?.coffeeId
                        && watchedItems.some((item, otherIndex) => otherIndex !== field.name && item.coffeeId === option.value)),
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col flex="150px">
                <Form.Item name={[field.name, 'quantity']} label="Số lượng" rules={[{ required: true, type: 'number', min: 1, max: 99, message: 'Nhập số lượng từ 1 đến 99' }]}>
                  <InputNumber min={1} max={99} precision={0} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              {fields.length > 2 && <Col flex="80px"><Button danger style={{ marginTop: 30 }} onClick={() => remove(field.name)}>Bỏ món</Button></Col>}
            </Row>)}
            {fields.length < MAX_BUNDLE_COMPONENTS
              ? <Button onClick={() => add({ quantity: 1 })}>+ Thêm cà phê</Button>
              : <Typography.Text type="secondary">Đã đạt giới hạn {MAX_BUNDLE_COMPONENTS} loại cà phê cho mỗi combo.</Typography.Text>}
          </Space>}
        </Form.List>

        <Card size="small" style={{ marginBottom: 16, background: '#fffaf5' }}>
          <Space direction="vertical" size={6} style={{ width: '100%' }}>
            <Typography.Text strong>Giá bán và mức tiết kiệm</Typography.Text>
            {watchedItems.map((item, index) => {
              const coffee = coffeeById.get(Number(item.coffeeId))
              if (!coffee) return null
              const quantity = Number(item.quantity) || 0
              return <Space key={`${coffee.id}-${index}`}>
                <Avatar shape="square" size={32} src={imageSrc(coffee.imageUrl)}>{index + 1}</Avatar>
                <Typography.Text>{quantity} × {coffee.name} · {money(Number(coffee.price) * quantity)}</Typography.Text>
              </Space>
            })}
            <Row gutter={[16, 8]}>
              <Col xs={24} sm={8}><Typography.Text>Giá lẻ trước: <Typography.Text delete>{money(standalonePrice)}</Typography.Text></Typography.Text></Col>
              <Col xs={24} sm={8}><Typography.Text>Giá combo sau: <Typography.Text strong>{watchedBundlePrice ? money(Number(watchedBundlePrice)) : 'Chưa nhập'}</Typography.Text></Typography.Text></Col>
              <Col xs={24} sm={8}><Typography.Text type={savingAmount > 0 ? 'success' : undefined}>Tiết kiệm: {money(savingAmount)} ({savingPercent}%)</Typography.Text></Col>
            </Row>
            {priceOverLimit && <Typography.Text type="danger">Giá combo không được vượt tổng giá lẻ {money(standalonePrice)}.</Typography.Text>}
            {priceNeedsReentry && <Typography.Text type="warning">Thành phần đã thay đổi; hãy nhập lại giá combo để kiểm tra theo tổng giá lẻ mới.</Typography.Text>}
          </Space>
        </Card>

        <Form.Item name="bundlePrice" label="Giá combo (đ)" rules={[
          { required: true, message: 'Nhập giá bán combo sau ưu đãi' },
          { type: 'number', min: 1, message: 'Giá combo phải lớn hơn 0' },
          { validator: (_, value) => standalonePrice > 0 && Number(value) > standalonePrice
            ? Promise.reject(new Error(`Giá combo không được vượt tổng giá lẻ ${money(standalonePrice)}`))
            : Promise.resolve() },
        ]}>
          <InputNumber min={1} precision={0} style={{ width: '100%' }} placeholder="Nhập giá khách sẽ trả" />
        </Form.Item>

        <Form.Item name="salesLimit" label="Giới hạn số combo được bán" extra="Để trống nếu không giới hạn. Hệ thống khóa lượt đặt cuối để tránh bán vượt số lượng.">
          <InputNumber min={1} precision={0} style={{ width: '100%' }} placeholder="Không giới hạn" />
        </Form.Item>

        <Form.Item name="perCustomerLimit" label="Giới hạn mua trên mỗi khách hàng" extra="Để trống nếu không giới hạn. Khách được xác định theo tài khoản hoặc số điện thoại khi đặt hàng.">
          <InputNumber min={1} precision={0} style={{ width: '100%' }} placeholder="Không giới hạn" />
        </Form.Item>

        <Alert type="info" showIcon message="Lịch bán được quản lý chung tại Lịch trưng bày" description="Sau khi lưu combo, mở Lịch trưng bày để đặt khung giờ/ngày áp dụng. Combo không có lịch riêng trong biểu mẫu này." />
        <Typography.Text type="secondary">Giá combo phải nhỏ hơn hoặc bằng tổng giá bán lẻ của tất cả thành phần.</Typography.Text>
      </Form>
    </Modal>
  </div>
}
