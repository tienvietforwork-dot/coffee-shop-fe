import { useMemo, useState, type ReactNode } from 'react'
import { ArrowRightOutlined } from '@ant-design/icons'
import { Avatar, Button, Card, Descriptions, Modal, Space, Spin, Tag, Timeline, Typography } from 'antd'
import { useQuery } from '@tanstack/react-query'
import dayjs from 'dayjs'
import {
  merchandisingApi,
  sectionLabels,
  type Bundle,
  type MerchCoffee,
  type MerchandisingEntityType,
  type MerchandisingHistoryEntry,
} from '@/api/merchandising'
import { money, photoSrc } from '@/lib/format'

type State = Record<string, unknown>

const actionLabels: Record<string, string> = {
  CREATE: 'Tạo mới', UPDATE: 'Cập nhật', PUBLISH: 'Công bố', UNPUBLISH: 'Thu hồi công bố',
  ACTIVATE: 'Kích hoạt', PAUSE: 'Tạm dừng', DELETE: 'Xóa', UPDATE_COMPONENTS: 'Sửa thành phần',
  AUTO_PAUSE_COMPONENT_DISCONTINUED: 'Tự tạm dừng do món ngừng bán',
  COMPONENT_COFFEE_PRICE_CHANGED: 'Cập nhật giá món thành phần',
}

const fieldLabels: Record<string, string> = {
  name: 'Tên', description: 'Mô tả', type: 'Loại gợi ý', status: 'Trạng thái', statusReason: 'Lý do',
  priority: 'Ưu tiên', anchorName: 'Sản phẩm đang xem', targetName: 'Sản phẩm hiển thị', coffeeName: 'Sản phẩm',
  coffeePrice: 'Giá bán lẻ', bundlePrice: 'Giá combo', standalonePrice: 'Giá mua lẻ', section: 'Khu vực',
  targetCategoryName: 'Danh mục', title: 'Tiêu đề hiển thị', displayOrder: 'Thứ tự hiển thị', active: 'Cấu hình',
  publicationStatus: 'Trạng thái công bố', startsAt: 'Bắt đầu', endsAt: 'Kết thúc', targetType: 'Loại sản phẩm',
  slot: 'Khung giờ', weekdays: 'Ngày áp dụng', months: 'Tháng áp dụng', items: 'Thành phần combo',
  quantity: 'Số lượng', optional: 'Tùy chọn', choiceGroup: 'Nhóm lựa chọn',
}

const technicalFields = new Set([
  'id', 'coffeeId', 'anchorCoffeeId', 'targetCoffeeId', 'targetId', 'targetCategoryId', 'imageId',
  'anchorImageUrl', 'targetImageUrl', 'coffeeImageUrl', 'imageUrl', 'targetType',
])
const detailFields = new Set([...technicalFields, 'items', 'anchorName', 'targetName', 'coffeeName'])

function asState(value: unknown): State | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as State
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value)
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as State : null
    } catch {
      return null
    }
  }
  return null
}

function labelFor(key: string, type: MerchandisingEntityType) {
  if (key === 'name') return type === 'BUNDLE' ? 'Tên combo' : type === 'SCHEDULE' ? 'Tên lịch' : 'Tên quy tắc'
  if (key === 'section') return 'Khu vực trưng bày'
  if (key === 'priority') return type === 'SCHEDULE' ? 'Mức ưu tiên' : 'Ưu tiên'
  return fieldLabels[key] ?? key.replace(/([A-Z])/g, ' $1').replace(/^./, value => value.toLocaleUpperCase())
}

function displayValue(key: string, value: unknown): ReactNode {
  if (value == null || value === '') return '—'
  if (key === 'status') {
    const labels: Record<string, string> = { DRAFT: 'Bản nháp', ACTIVE: 'Đang hoạt động', PAUSED: 'Tạm dừng', PUBLISHED: 'Đã công bố' }
    return labels[String(value)] ?? String(value)
  }
  if (key === 'publicationStatus') return value === 'PUBLISHED' ? 'Đã công bố' : 'Bản nháp'
  if (key === 'section') return sectionLabels[String(value) as keyof typeof sectionLabels] ?? String(value)
  if (key === 'type') return value === 'PRODUCT' ? 'Chỉ định sản phẩm' : 'Gợi ý sản phẩm'
  if (key === 'targetType') return value === 'BUNDLE' ? 'Combo' : 'Cà phê'
  if (key === 'slot') {
    const labels: Record<string, string> = { MORNING: 'Buổi sáng', AFTERNOON: 'Buổi chiều', WEEKEND: 'Cuối tuần', SEASONAL: 'Theo mùa', CUSTOM: 'Khoảng thời gian tùy chỉnh' }
    return labels[String(value)] ?? String(value)
  }
  if (typeof value === 'boolean') return value ? 'Đang bật' : 'Đang tắt'
  if (Array.isArray(value)) {
    if (key === 'weekdays') {
      const weekdays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
      return value.map(day => weekdays[Number(day)] ?? `Ngày ${String(day)}`).join(', ') || 'Mọi ngày'
    }
    if (key === 'months') return value.map(month => `Tháng ${String(month)}`).join(', ') || 'Mọi tháng'
    return value.length ? `${value.length} mục` : 'Không có'
  }
  if (['startsAt', 'endsAt'].includes(key) && typeof value === 'string') {
    const parsed = dayjs(value)
    return parsed.isValid() ? parsed.format('DD/MM/YYYY HH:mm') : value
  }
  if (['bundlePrice', 'standalonePrice', 'coffeePrice', 'price', 'linePrice'].includes(key) && typeof value === 'number') return money(value)
  if (typeof value === 'number') return new Intl.NumberFormat('vi-VN').format(value)
  if (typeof value === 'object') return 'Thông tin đã cập nhật'
  return String(value)
}

function coffeeById(coffees: Map<number, MerchCoffee>, id: unknown, name?: unknown) {
  if (id != null && Number.isFinite(Number(id))) {
    const found = coffees.get(Number(id))
    if (found) return found
  }
  if (typeof name === 'string') return [...coffees.values()].find(coffee => coffee.name === name)
  return undefined
}

function ProductVisual({ name, imageUrl, caption }: { name: string; imageUrl?: string | null; caption?: string }) {
  return <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
    <Avatar shape="square" size={48} src={photoSrc(imageUrl)}>{name.slice(0, 1)}</Avatar>
    <span style={{ minWidth: 0 }}>
      <Typography.Text strong style={{ display: 'block' }}>{name}</Typography.Text>
      {caption && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{caption}</Typography.Text>}
    </span>
  </div>
}

function BundleVisual({ bundle, name }: { bundle?: Bundle; name: string }) {
  return <ProductVisual name={name} imageUrl={bundle?.imageUrl} caption="Combo" />
}

function HistoryStateCard({
  heading, state, type, coffees, bundles, bundleId,
}: {
  heading: string; state: State | null; type: MerchandisingEntityType
  coffees: Map<number, MerchCoffee>; bundles: Map<number, Bundle>; bundleId: number
}) {
  if (!state) return <Card size="small" title={heading}><Typography.Text type="secondary">Chưa có trạng thái</Typography.Text></Card>

  const anchorName = typeof state.anchorName === 'string' ? state.anchorName : null
  const targetName = typeof state.targetName === 'string' ? state.targetName : null
  const anchor = coffeeById(coffees, state.anchorCoffeeId, anchorName)
  const targetIsBundle = state.targetType === 'BUNDLE'
  const targetBundle = targetIsBundle ? bundles.get(Number(state.targetId)) : undefined
  const targetCoffee = targetIsBundle
    ? undefined
    : coffeeById(coffees, state.targetId ?? state.targetCoffeeId ?? state.coffeeId, targetName ?? state.coffeeName)
  const bundle = bundles.get(bundleId)
  const items = Array.isArray(state.items) ? state.items.map(asState).filter((item): item is State => item !== null) : []

  let visual: ReactNode = null
  if (anchorName && targetName) {
    visual = <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto minmax(0,1fr)', alignItems: 'center', gap: 10 }}>
      <ProductVisual name={anchorName} imageUrl={anchor?.imageUrl} caption="Khách đang xem" />
      <ArrowRightOutlined style={{ color: '#80583f' }} />
      <ProductVisual name={targetName} imageUrl={targetCoffee?.imageUrl} caption="Món được gợi ý" />
    </div>
  } else if (typeof state.coffeeName === 'string') {
    const coffee = coffeeById(coffees, state.coffeeId, state.coffeeName)
    visual = <ProductVisual name={state.coffeeName} imageUrl={coffee?.imageUrl} caption="Sản phẩm trưng bày" />
  } else if (targetName) {
    visual = targetIsBundle
      ? <BundleVisual name={targetName} bundle={targetBundle} />
      : <ProductVisual name={targetName} imageUrl={targetCoffee?.imageUrl} caption="Sản phẩm theo lịch" />
  } else if (type === 'BUNDLE') {
    visual = <BundleVisual name={String(state.name ?? 'Combo')} bundle={bundle} />
  }

  const details = Object.entries(state).filter(([key, value]) => !detailFields.has(key) && value != null && value !== '')
  return <Card size="small" title={heading} styles={{ body: { padding: 12 } }}>
    {visual && <div style={{ marginBottom: 12 }}>{visual}</div>}
    {items.length > 0 && <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
      <Typography.Text strong>Thành phần combo</Typography.Text>
      {items.map((item, index) => {
        const name = String(item.coffeeName ?? 'Sản phẩm')
        const coffee = coffeeById(coffees, item.coffeeId, name)
        return <div key={`${String(item.coffeeId)}-${index}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <ProductVisual name={name} imageUrl={coffee?.imageUrl} />
          <Space direction="vertical" size={0} align="end">
            <Typography.Text>× {String(item.quantity ?? 1)}</Typography.Text>
            {item.optional === true && <Tag color="blue">Tùy chọn</Tag>}
          </Space>
        </div>
      })}
    </div>}
    {details.length > 0 && <Descriptions size="small" column={1} bordered>
      {details.map(([key, value]) => <Descriptions.Item key={key} label={labelFor(key, type)}>
        {displayValue(key, value)}
      </Descriptions.Item>)}
    </Descriptions>}
  </Card>
}

function changedFields(before: State | null, after: State | null, type: MerchandisingEntityType) {
  if (!before || !after) return []
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  return [...keys].filter(key => !technicalFields.has(key) && JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .map(key => ({
      key,
      label: labelFor(key, type),
      before: key === 'items' ? `${Array.isArray(before[key]) ? before[key].length : 0} thành phần` : displayValue(key, before[key]),
      after: key === 'items' ? `${Array.isArray(after[key]) ? after[key].length : 0} thành phần` : displayValue(key, after[key]),
    }))
}

export function MerchandisingHistoryButton({ type, id, title }: { type: MerchandisingEntityType; id: number; title: string }) {
  const [open, setOpen] = useState(false)
  const query = useQuery({ queryKey: ['merch-history', type, id], queryFn: () => merchandisingApi.history(type, id), enabled: open })
  const menu = useQuery({ queryKey: ['merch-history-menu'], queryFn: merchandisingApi.placementOverview, enabled: open })
  const bundleQuery = useQuery({
    queryKey: ['merch-history-bundles'], queryFn: merchandisingApi.bundles,
    enabled: open && (type === 'BUNDLE' || type === 'SCHEDULE'),
  })
  const coffees = useMemo(() => new Map((menu.data?.coffees ?? []).map(coffee => [coffee.id, coffee])), [menu.data])
  const bundles = useMemo(() => new Map((bundleQuery.data ?? []).map(bundle => [bundle.id, bundle])), [bundleQuery.data])

  return <>
    <Button size="small" onClick={() => setOpen(true)}>Lịch sử</Button>
    <Modal title={`Lịch sử thay đổi · ${title}`} open={open} onCancel={() => setOpen(false)} footer={null} width={940} destroyOnHidden>
      {query.isLoading ? <Spin /> : query.isError ? <Typography.Text type="danger">Không tải được lịch sử thay đổi.</Typography.Text>
        : !query.data?.length ? <Typography.Text type="secondary">Chưa có lịch sử thay đổi được ghi nhận.</Typography.Text>
          : <Timeline items={query.data.map((item: MerchandisingHistoryEntry) => {
            const before = asState(item.beforeState)
            const after = asState(item.afterState)
            const changes = changedFields(before, after, type)
            return {
              children: <div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <strong>{actionLabels[item.action] ?? 'Cập nhật'}</strong>
                  <Tag>{item.actor}</Tag>
                  <Typography.Text type="secondary">{dayjs(item.changedAt).format('DD/MM/YYYY HH:mm:ss')}</Typography.Text>
                </div>
                {item.note && <Typography.Paragraph type="secondary" style={{ margin: '4px 0' }}>{item.note}</Typography.Paragraph>}
                {changes.length > 0 && <Card size="small" style={{ marginTop: 8, background: '#fbf8f5' }}>
                  <Space direction="vertical" size={4} style={{ width: '100%' }}>
                    {changes.map(change => <div key={change.key} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <Typography.Text strong>{change.label}:</Typography.Text>
                      <Typography.Text type="secondary">{change.before}</Typography.Text>
                      <ArrowRightOutlined />
                      <Typography.Text>{change.after}</Typography.Text>
                    </div>)}
                  </Space>
                </Card>}
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 10, marginTop: 8 }}>
                  <HistoryStateCard heading="Trước thay đổi" state={before} type={type} coffees={coffees} bundles={bundles} bundleId={id} />
                  <HistoryStateCard heading="Sau thay đổi" state={after} type={type} coffees={coffees} bundles={bundles} bundleId={id} />
                </div>
              </div>,
            }
          })} />}
    </Modal>
  </>
}
