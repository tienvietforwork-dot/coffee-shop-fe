import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs, { type Dayjs } from 'dayjs';
import { DeleteOutlined, DownloadOutlined, EditOutlined, EyeOutlined, MoreOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { Avatar, Button, Checkbox, DatePicker, Divider, Drawer, Dropdown, Form, Input, InputNumber, message, Modal, Popconfirm, Segmented, Select, Space, Switch, Table, Tag, Tooltip, type TableColumnsType } from 'antd';
import { ServiceGate } from '@/admin/components/ServiceGate';
import { useAction } from '@/admin/components/useCrud';
import { MoneyInput } from '@/admin/components/MoneyInput';
import { errorMessage } from '@/api/client';
import { promotionsApi, type AutoActivationStatus, type Promotion, type PromotionItem, type PromotionScope, type PromotionStatus, type PromotionType } from '@/api/promotions';
import { coreApi } from '@/api/core';
import type { Coffee } from '@/api/types';
import { date, imageSrc, money } from '@/lib/format';
import { PROMOTION_STATUS, PROMOTION_TYPE, PROMOTION_TYPE_FILTER } from './Promotion';

type PromotionActionOp = 'active' | 'pause' | 'end' | 'clone' | 'remove' | 'autoActivation';
type PromotionActionPayload = { id: number; op: PromotionActionOp; enabled?: boolean };

type PromotionFormValues = {
  code: string;
  name: string;
  description?: string;
  applyScope: PromotionScope;
  discountType: PromotionType;
  discountValue?: number;
  maxQuantity: number;
  minOrderAmount?: number;
  maxOrderAmount?: number;
  autoActivationEnabled: boolean;
  period: [Dayjs, Dayjs];
};

const PROMOTION_QUERY_KEYS = [['promotions'], ['menu']];

const PROMOTION_SCOPE_META: Record<PromotionScope, { label: string; color: string }> = {
  ORDER: { label: 'Áp dụng cho Order', color: 'purple' },
  COFFEE: { label: 'Áp dụng cho Coffee', color: 'purple' },
};

const SCOPE_FILTER_OPTIONS = (Object.keys(PROMOTION_SCOPE_META) as PromotionScope[]).map(value => ({
  value,
  label: PROMOTION_SCOPE_META[value].label,
}));

const STATUS_FILTER_OPTIONS = (Object.keys(PROMOTION_STATUS) as PromotionStatus[]).map(value => ({
  value,
  label: PROMOTION_STATUS[value].label,
}));

interface DiscountBand {
  value: string;
  label: string;
  min: number;
  max?: number;
  inclusiveMax?: boolean;
  exclusiveMin?: boolean;
}

const PERCENTAGE_DISCOUNT_BANDS: DiscountBand[] = [
  { value: '0-5', label: '0 - 5%', min: 0, max: 5 },
  { value: '5-10', label: '5 - 10%', min: 5, max: 10 },
  { value: '10-20', label: '10 - 20%', min: 10, max: 20 },
  { value: '20-50', label: '20 - 50%', min: 20, max: 50, inclusiveMax: true },
  { value: '50+', label: 'Trên 50%', min: 50, exclusiveMin: true },
];

const AMOUNT_DISCOUNT_BANDS: DiscountBand[] = [
  { value: '0-1000', label: '0 - 1.000đ', min: 0, max: 1000 },
  { value: '1000-5000', label: '1.000 - 5.000đ', min: 1000, max: 5000 },
  { value: '5000-10000', label: '5.000 - 10.000đ', min: 5000, max: 10000 },
  { value: '10000-20000', label: '10.000 - 20.000đ', min: 10000, max: 20000 },
  { value: '20000-50000', label: '20.000 - 50.000đ', min: 20000, max: 50000 },
  { value: '50000-100000', label: '50.000 - 100.000đ', min: 50000, max: 100000, inclusiveMax: true },
  { value: '100000+', label: 'Trên 100.000đ', min: 100000, exclusiveMin: true },
];

function normalizeSearchText(value?: string | number | null): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function resolvePromotionAmountValue(promotion: Promotion): number | undefined {
  if (promotion.discountAmount != null) return Number(promotion.discountAmount);
  const firstItemDiscount = promotion.items?.find(i => i.customDiscount != null)?.customDiscount;
  if (firstItemDiscount != null) return Number(firstItemDiscount);
  if (promotion.discountPercent != null) return Number(promotion.discountPercent);
  return undefined;
}

function formatPromotionDiscount(promotion: Promotion): string {
  const type = promotion.discountType ?? 'PERCENTAGE';
  if (type === 'PERCENTAGE') {
    const pct = promotion.discountPercent ?? promotion.items?.[0]?.customDiscount;
    return pct != null ? `${pct}%` : '—';
  }
  const amount = resolvePromotionAmountValue(promotion);
  if (amount == null) return '—';
  if (type === 'SPECIAL') return `Đồng giá ${money(amount)}`;
  return money(amount);
}

function isPromotionValidDuringRange(promotion: Promotion, range: [Dayjs, Dayjs]): boolean {
  const startDate = dayjs(promotion.startDate);
  const endDate = dayjs(promotion.endDate);
  const [rangeStart, rangeEnd] = range;
  return startDate.isValid() && endDate.isValid() && !startDate.isAfter(rangeEnd, 'day') && !endDate.isBefore(rangeStart, 'day');
}

function getPromotionFormValues(promotion?: Partial<Promotion>): PromotionFormValues {
  const isEdit = promotion?.id !== undefined;
  const start = isEdit && promotion?.startDate && dayjs(promotion.startDate).isValid() ? dayjs(promotion.startDate) : dayjs();
  const end = isEdit && promotion?.endDate && dayjs(promotion.endDate).isValid() ? dayjs(promotion.endDate) : start.add(30, 'day');
  const applyScope = promotion?.applyScope ?? 'ORDER';
  const discountType = promotion?.discountType ?? 'PERCENTAGE';

  return {
    code: promotion?.code ?? '',
    name: promotion?.name ?? '',
    description: promotion?.description ?? '',
    applyScope,
    discountType,
    discountValue: discountType === 'PERCENTAGE' ? promotion?.discountPercent : promotion?.discountAmount,
    maxQuantity: promotion?.maxQuantity ?? 100,
    minOrderAmount: promotion?.minOrderAmount,
    maxOrderAmount: promotion?.maxOrderAmount,
    autoActivationEnabled: promotion?.autoActivationStatus === 'ENABLED',
    period: [start, end],
  };
}

function buildPromotionPayload(values: PromotionFormValues, edit: Partial<Promotion> | null, promotionItems: PromotionItem[]): Promotion {
  const isEdit = edit?.id !== undefined;
  const discountType = values.discountType ?? 'PERCENTAGE';
  const isPercent = discountType === 'PERCENTAGE';
  const items = values.applyScope === 'COFFEE' ? promotionItems : [];
  const totalSold = items.reduce((sum, item) => sum + Number(item.soldQuantity ?? 0), 0);
  const totalMax = items.reduce((sum, item) => sum + Number(item.maxQuantity ?? 0), 0);
  const autoActivationStatus: AutoActivationStatus = values.autoActivationEnabled ? 'ENABLED' : 'DISABLED';
  const preservedQuantity = isEdit ? Number(edit?.quantity ?? 0) : 0;

  return {
    id: edit?.id,
    code: values.code.trim().toUpperCase(),
    name: values.name.trim(),
    description: values.description?.trim() || undefined,
    applyScope: values.applyScope,
    discountType,
    discountPercent: isPercent ? values.discountValue : undefined,
    discountAmount: !isPercent ? values.discountValue : undefined,
    quantity: values.applyScope === 'COFFEE' ? totalSold : preservedQuantity,
    maxQuantity: values.applyScope === 'COFFEE' ? totalMax : Number(values.maxQuantity ?? 0),
    minOrderAmount: values.applyScope === 'ORDER' ? values.minOrderAmount : undefined,
    maxOrderAmount: values.applyScope === 'ORDER' ? values.maxOrderAmount : undefined,
    startDate: values.period[0].format('YYYY-MM-DDTHH:mm:ss'),
    endDate: values.period[1].format('YYYY-MM-DDTHH:mm:ss'),
    status: (edit?.status as PromotionStatus | string) ?? 'DRAFT',
    autoActivationStatus,
    items,
  };
}

function calculateSalePrice(coffeePrice: number, discount: number, type: PromotionType): number {
  if (type === 'SPECIAL') return discount;
  if (type === 'FIXED_AMOUNT') return Math.max(0, coffeePrice - discount);
  return Math.max(0, Math.round((coffeePrice * (100 - discount)) / 100));
}

function updatePromotionList(current: Promotion[] | undefined, payload: Promotion, saved: Promotion): Promotion[] | undefined {
  if (saved.id === undefined) return current;
  const list = current ?? [];
  const idx = list.findIndex(item => item.id === saved.id || (payload.id !== undefined && item.id === payload.id));
  const merged: Promotion = { ...(idx >= 0 ? list[idx] : {}), ...payload, ...saved, id: saved.id };
  return idx < 0 ? [merged, ...list] : list.map((item, i) => (i === idx ? merged : item));
}

function runPromotionAction(action: PromotionActionPayload) {
  if (action.op === 'autoActivation') {
    return promotionsApi.setPromotionAutoActivation(action.id, Boolean(action.enabled));
  }
  return promotionsApi[action.op](action.id);
}

function PromotionDetailDrawerContent({ promotion }: { promotion: Promotion }) {
  const scopeMeta = PROMOTION_SCOPE_META[promotion.applyScope];
  const typeMeta = PROMOTION_TYPE[promotion.discountType];
  const statusMeta = PROMOTION_STATUS[promotion.status as PromotionStatus] ?? {
    label: promotion.status,
    color: 'default',
  };

  const rows: Array<[string, React.ReactNode]> = [
    ['Mã đợt giảm giá', <b>{promotion.code || '—'}</b>],
    ['Tên chương trình', promotion.name],
    ['Mô tả', promotion.description || '—'],
    ['Phạm vi áp dụng', <Tag color={scopeMeta.color}>{scopeMeta.label}</Tag>],
    [
      'Hình thức giảm',
      <Tag color={typeMeta.color}>
        {typeMeta.label}: {formatPromotionDiscount(promotion)}
      </Tag>,
    ],
    ['Trạng thái', <Tag color={statusMeta.color}>{statusMeta.label}</Tag>],
    ['Kích hoạt tự động', promotion.autoActivationStatus === 'ENABLED' ? 'Đang bật' : 'Đang tắt'],
    ['Số lượng', `${promotion.quantity ?? 0} / ${promotion.maxQuantity ?? 0}`],
    ['Đơn tối thiểu', money(promotion.minOrderAmount)],
    ['Đơn tối đa', money(promotion.maxOrderAmount)],
    ['Thời gian', `${date(promotion.startDate)} → ${date(promotion.endDate)}`],
  ];

  const itemColumns: TableColumnsType<PromotionItem> = [
    { title: 'Cà phê', dataIndex: 'coffeeName', key: 'coffeeName' },
    {
      title: 'Mức giảm',
      dataIndex: 'customDiscount',
      key: 'customDiscount',
      render: value => (promotion.discountType === 'PERCENTAGE' ? `${value ?? 0}%` : promotion.discountType === 'SPECIAL' ? `Đồng giá ${money(value)}` : money(value)),
    },
    {
      title: 'Giá sau giảm',
      dataIndex: 'salePrice',
      key: 'salePrice',
      align: 'right',
      render: value => money(value ?? 0),
    },
    {
      title: 'Đã bán / Tối đa',
      key: 'quantity',
      render: (_, item) => `${item.soldQuantity ?? 0} / ${item.maxQuantity ?? 0}`,
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {rows.map(([label, value]) => (
        <div key={label} style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: 12, alignItems: 'center' }}>
          <span className="a-muted">{label}</span>
          <span>{value}</span>
        </div>
      ))}

      {promotion.applyScope === 'COFFEE' && (
        <>
          <Divider style={{ margin: '8px 0' }}>Danh sách cà phê áp dụng</Divider>
          <Table<PromotionItem> rowKey="coffeeId" size="small" pagination={false} columns={itemColumns} dataSource={promotion.items ?? []} locale={{ emptyText: <span className="a-muted">Chưa có cà phê nào</span> }} />
        </>
      )}
    </div>
  );
}

export function PromotionsTab() {
  const queryClient = useQueryClient();
  const [form] = Form.useForm<PromotionFormValues>();

  const [edit, setEdit] = useState<Partial<Promotion> | null>(null);
  const [detailPromotion, setDetailPromotion] = useState<Promotion | null>(null);

  const [promotionId, setPromotionId] = useState<number>();
  const [scopeFilter, setScopeFilter] = useState<PromotionScope>();
  const [typeFilter, setTypeFilter] = useState<PromotionType>();
  const [statusFilter, setStatusFilter] = useState<PromotionStatus>();
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs] | null>(null);

  const [selectedCoffeeId, setSelectedCoffeeId] = useState<number>();
  const [promotionItems, setPromotionItems] = useState<PromotionItem[]>([]);
  const [selectedPromotionCoffeeIds, setSelectedPromotionCoffeeIds] = useState<number[]>([]);
  const [bulkDiscount, setBulkDiscount] = useState<number | null>(null);
  const [bulkDiscountHasValue, setBulkDiscountHasValue] = useState(false);
  const [bulkQuantity, setBulkQuantity] = useState<number | null>(null);
  const [promotionCoffeeSearch, setPromotionCoffeeSearch] = useState('');
  const [promotionDiscountBand, setPromotionDiscountBand] = useState<string>();
  const [exporting, setExporting] = useState(false);

  const scope = Form.useWatch('applyScope', form) ?? 'ORDER';
  const discountType = Form.useWatch('discountType', form) ?? 'PERCENTAGE';

  const {
    data = [],
    isLoading,
    isFetching,
    error,
  } = useQuery({
    queryKey: ['promotions'],
    queryFn: promotionsApi.list,
    retry: false,
  });

  const { data: coffees = [] } = useQuery({
    queryKey: ['coffees'],
    queryFn: coreApi.coffees,
  });

  const coffeesById = useMemo(() => new Map<number, Coffee>(coffees.map(coffee => [Number(coffee.id), coffee])), [coffees]);

  const promotionAction = useAction(runPromotionAction, PROMOTION_QUERY_KEYS, 'Đã cập nhật');
  const savePromotion = useAction(promotionsApi.save, PROMOTION_QUERY_KEYS);

  const hasFilters = promotionId !== undefined || Boolean(scopeFilter) || Boolean(typeFilter) || Boolean(statusFilter) || Boolean(dateRange);

  const promotionSelectOptions = useMemo(() => {
    const uniqueMap = new Map<number, Promotion>();
    for (const promotion of data) {
      if (promotion.id !== undefined && !uniqueMap.has(promotion.id)) {
        uniqueMap.set(promotion.id, promotion);
      }
    }
    return Array.from(uniqueMap.values()).map(promotion => ({
      value: promotion.id!,
      searchText: `${promotion.code ?? ''} ${promotion.name ?? ''} ${promotion.description ?? ''} #${promotion.id ?? ''}`,
      label: (
        <>
          {promotion.code || '—'} · <span className="a-muted small">{promotion.name}</span>
        </>
      ),
    }));
  }, [data]);

  const filteredPromotions = useMemo(
    () =>
      data.filter(promotion => {
        const matchesPromotionId = promotionId === undefined || promotion.id === promotionId;
        const matchesScope = !scopeFilter || promotion.applyScope === scopeFilter;
        const matchesType = !typeFilter || promotion.discountType === typeFilter;
        const matchesStatus = !statusFilter || promotion.status === statusFilter;
        const matchesDate = !dateRange || isPromotionValidDuringRange(promotion, dateRange);
        return matchesPromotionId && matchesScope && matchesType && matchesStatus && matchesDate;
      }),
    [data, promotionId, scopeFilter, typeFilter, statusFilter, dateRange],
  );

  const discountTypes: PromotionType[] = scope === 'COFFEE' ? ['PERCENTAGE', 'FIXED_AMOUNT', 'SPECIAL'] : ['PERCENTAGE', 'FIXED_AMOUNT'];

  const discountBands = discountType === 'PERCENTAGE' ? PERCENTAGE_DISCOUNT_BANDS : AMOUNT_DISCOUNT_BANDS;
  const selectedDiscountBand = discountBands.find(band => band.value === promotionDiscountBand);
  const normalizedCoffeeSearch = normalizeSearchText(promotionCoffeeSearch);

  const visiblePromotionItems = useMemo(
    () =>
      promotionItems.filter(item => {
        const matchesName = !normalizedCoffeeSearch || normalizeSearchText(item.coffeeName).includes(normalizedCoffeeSearch);
        const discount = Number(item.customDiscount ?? 0);
        const matchesDiscount =
          !selectedDiscountBand ||
          ((selectedDiscountBand.exclusiveMin ? discount > selectedDiscountBand.min : discount >= selectedDiscountBand.min) &&
            (selectedDiscountBand.max === undefined || (selectedDiscountBand.inclusiveMax ? discount <= selectedDiscountBand.max : discount < selectedDiscountBand.max)));
        return matchesName && matchesDiscount;
      }),
    [promotionItems, normalizedCoffeeSearch, selectedDiscountBand],
  );

  const resetModalState = () => {
    setEdit(null);
    setSelectedCoffeeId(undefined);
    setPromotionItems([]);
    setSelectedPromotionCoffeeIds([]);
    setBulkDiscount(null);
    setBulkDiscountHasValue(false);
    setBulkQuantity(null);
    setPromotionCoffeeSearch('');
    setPromotionDiscountBand(undefined);
    form.resetFields();
  };

  const openPromotion = (promotion?: Partial<Promotion>) => {
    form.resetFields();
    setSelectedCoffeeId(undefined);
    setPromotionItems(promotion?.items ?? []);
    setSelectedPromotionCoffeeIds([]);
    setBulkDiscount(null);
    setBulkDiscountHasValue(false);
    setBulkQuantity(null);
    setPromotionCoffeeSearch('');
    setPromotionDiscountBand(undefined);
    form.setFieldsValue(getPromotionFormValues(promotion));
    setEdit(promotion ?? {});
  };

  const clearFilters = () => {
    setPromotionId(undefined);
    setScopeFilter(undefined);
    setTypeFilter(undefined);
    setStatusFilter(undefined);
    setDateRange(null);
  };

  const addCoffeeToPromotion = () => {
    if (!selectedCoffeeId || promotionItems.some(item => item.coffeeId === selectedCoffeeId)) return;
    const coffee = coffeesById.get(selectedCoffeeId);
    if (!coffee) return;
    const discount = Number(form.getFieldValue('discountValue') ?? 0);
    setPromotionItems(items => [
      ...items,
      {
        coffeeId: coffee.id,
        coffeeName: coffee.name,
        customDiscount: discount,
        salePrice: calculateSalePrice(coffee.price, discount, discountType),
        maxQuantity: 1,
        soldQuantity: 0,
      },
    ]);
    setSelectedCoffeeId(undefined);
  };

  const updatePromotionItem = (coffeeId: number, patch: Partial<PromotionItem>) => {
    setPromotionItems(items =>
      items.map(item => {
        if (item.coffeeId !== coffeeId) return item;
        const updated = { ...item, ...patch };
        if (patch.customDiscount !== undefined) {
          const coffee = coffeesById.get(coffeeId);
          if (coffee) {
            updated.salePrice = calculateSalePrice(coffee.price, Number(patch.customDiscount ?? 0), discountType);
          }
        }
        return updated;
      }),
    );
  };

  const updateSelectedPromotionItems = (patch: Partial<PromotionItem>) => {
    const selectedIds = new Set(selectedPromotionCoffeeIds);
    if (selectedIds.size === 0) return;
    setPromotionItems(items =>
      items.map(item => {
        if (!selectedIds.has(item.coffeeId)) return item;
        const updated = { ...item, ...patch };
        if (patch.customDiscount !== undefined) {
          const coffee = coffeesById.get(item.coffeeId);
          if (coffee) {
            updated.salePrice = calculateSalePrice(coffee.price, patch.customDiscount, discountType);
          }
        }
        return updated;
      }),
    );
  };

  const removeSelectedPromotionItems = () => {
    const selectedIds = new Set(selectedPromotionCoffeeIds);
    setPromotionItems(items => items.filter(item => !selectedIds.has(item.coffeeId)));
    setSelectedPromotionCoffeeIds([]);
  };

  const toggleAutoActivation = (promotion: Promotion, enabled: boolean) => {
    if (promotion.id === undefined) return;
    if (enabled && !dayjs(promotion.startDate).isValid()) {
      message.error('Đợt giảm giá phải có ngày bắt đầu để bật kích hoạt tự động');
      return;
    }
    const targetId = promotion.id;
    promotionAction.mutate(
      { id: targetId, op: 'autoActivation', enabled },
      {
        onSuccess: updated => {
          queryClient.setQueryData<Promotion[]>(['promotions'], current =>
            current?.map(item =>
              item.id === targetId
                ? {
                    ...item,
                    autoActivationStatus: (updated as Promotion | undefined)?.autoActivationStatus ?? (enabled ? 'ENABLED' : 'DISABLED'),
                  }
                : item,
            ),
          );
        },
        onError: err => errorMessage(err, 'Không thể cập nhật tự động kích hoạt'),
      },
    );
  };

  const hasBulkChanges = bulkDiscountHasValue || bulkQuantity !== null;

  const columns: TableColumnsType<Promotion> = [
    {
      title: 'Mã / Tên đợt giảm giá',
      dataIndex: 'code',
      width: 260,
      render: (code, promotion) => (
        <>
          <b>{code || '—'}</b>
          <div className="a-muted small">{promotion.name}</div>
        </>
      ),
    },
    {
      title: 'Áp dụng cho',
      dataIndex: 'applyScope',
      render: (applyScope: PromotionScope) => {
        const meta = PROMOTION_SCOPE_META[applyScope];
        return <Tag color={meta?.color}>{meta?.label ?? applyScope}</Tag>;
      },
    },
    {
      title: 'Hình thức giảm',
      render: (_, promotion) => {
        const meta = PROMOTION_TYPE[promotion.discountType];
        return <Tag color={meta?.color ?? 'default'}>{meta ? `${meta.label}: ${formatPromotionDiscount(promotion)}` : formatPromotionDiscount(promotion)}</Tag>;
      },
    },
    {
      title: 'Đơn tối thiểu / tối đa',
      width: 210,
      render: (_, promotion) => {
        if (promotion.applyScope !== 'ORDER') return <span className="a-muted">—</span>;
        const minText = promotion.minOrderAmount != null ? money(promotion.minOrderAmount) : '—';
        const maxText = promotion.maxOrderAmount != null ? money(promotion.maxOrderAmount) : '—';
        return `${minText} - ${maxText}`;
      },
    },
    {
      title: 'Số lượng',
      width: 120,
      render: (_, promotion) => `${promotion.quantity ?? 0} / ${promotion.maxQuantity ?? 0}`,
    },
    {
      title: 'Thời gian',
      width: 190,
      render: (_, promotion) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div>
            <span className="a-muted">Bắt đầu: </span>
            {date(promotion.startDate)}
          </div>
          <div>
            <span className="a-muted">Kết thúc: </span>
            {date(promotion.endDate)}
          </div>
        </div>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 190,
      render: (_, promotion) => {
        const statusInfo = PROMOTION_STATUS[promotion.status as PromotionStatus] ?? {
          label: promotion.status,
          color: 'default',
        };
        const isAutoEnabled = promotion.autoActivationStatus === 'ENABLED';

        return (
          <Space direction="vertical" size={4} align="start">
            <Tag color={statusInfo.color}>{statusInfo.label}</Tag>
            {isAutoEnabled && <Tag color="blue">Tự kích hoạt</Tag>}
          </Space>
        );
      },
    },
    {
      title: 'Thao tác',
      width: 170,
      render: (_, promotion) => {
        const menuItems = [
          ...(promotion.status === 'DRAFT' || promotion.status === 'PAUSED' ? [{ key: 'active', label: 'Kích hoạt' }] : []),
          ...(promotion.status === 'ACTIVE' ? [{ key: 'pause', label: 'Tạm dừng' }] : []),
          ...(promotion.status === 'ACTIVE' || promotion.status === 'PAUSED' ? [{ key: 'end', label: 'Kết thúc', danger: true }] : []),
          ...(promotion.status === 'DRAFT'
            ? [
                {
                  key: 'autoActivation',
                  label: promotion.autoActivationStatus === 'ENABLED' ? 'Tắt kích hoạt tự động' : 'Kích hoạt tự động',
                },
              ]
            : []),
          { key: 'clone', label: 'Nhân bản' },
        ];

        return (
          <Space size={5} style={{ display: 'flex', width: '100%', justifyContent: 'flex-end' }}>
            {promotion.status !== 'ENDED' && promotion.status !== 'ACTIVE' && (
              <Tooltip title="Sửa đợt giảm giá" placement="top">
                <Button type="text" size="small" aria-label="Sửa đợt giảm giá" icon={<EditOutlined />} onClick={() => openPromotion(promotion)} />
              </Tooltip>
            )}
            <Tooltip title="Xem chi tiết" placement="top">
              <Button type="text" size="small" aria-label="Xem chi tiết" icon={<EyeOutlined />} onClick={() => setDetailPromotion(promotion)} />
            </Tooltip>
            {promotion.status === 'DRAFT' && promotion.id !== undefined && (
              <Popconfirm
                title="Xóa bản nháp đợt giảm giá?"
                description={`Xóa "${promotion.name}"? Thao tác này không thể hoàn tác.`}
                okText="Xóa"
                cancelText="Hủy"
                okButtonProps={{ danger: true }}
                placement="topRight"
                onConfirm={() => promotionAction.mutate({ id: promotion.id!, op: 'remove' }, { onError: err => errorMessage(err, 'Không thể xóa đợt giảm giá') })}>
                <Button type="text" danger size="small" aria-label="Xóa bản nháp" icon={<DeleteOutlined />} />
              </Popconfirm>
            )}
            <Dropdown
              trigger={['click']}
              menu={{
                items: menuItems,
                onClick: ({ key }) => {
                  if (promotion.id === undefined) return;
                  if (key === 'autoActivation') {
                    toggleAutoActivation(promotion, promotion.autoActivationStatus !== 'ENABLED');
                    return;
                  }
                  if (key !== 'active' && key !== 'pause' && key !== 'end' && key !== 'clone') return;
                  const targetId = promotion.id;
                  promotionAction.mutate(
                    { id: targetId, op: key },
                    {
                      onSuccess: async saved => {
                        if (key === 'clone' && saved && typeof saved === 'object' && 'id' in saved) {
                          queryClient.setQueryData<Promotion[]>(['promotions'], current => updatePromotionList(current, promotion, saved as Promotion));
                          await queryClient.invalidateQueries({ queryKey: ['promotions'], exact: true });
                          return;
                        }
                        const nextStatus = key === 'active' ? 'ACTIVE' : key === 'pause' ? 'PAUSED' : key === 'end' ? 'ENDED' : undefined;
                        if (!nextStatus) return;
                        queryClient.setQueryData<Promotion[]>(['promotions'], current => current?.map(item => (item.id === targetId ? { ...item, status: nextStatus } : item)));
                      },
                    },
                  );
                },
              }}>
              <Button type="text" size="small" aria-label="Thao tác khác" icon={<MoreOutlined />} />
            </Dropdown>
          </Space>
        );
      },
    },
  ];

  const isTableLoading = isLoading || isFetching || savePromotion.isPending || (promotionAction.isPending && promotionAction.variables?.op !== 'remove' && promotionAction.variables?.op !== 'autoActivation');

  const exportPromotionList = async () => {
    setExporting(true);
    try {
      const selectedCode = promotionId !== undefined ? data.find(item => item.id === promotionId)?.code : undefined;
      await promotionsApi.exportPromotions({
        applyScope: scopeFilter,
        discountType: typeFilter,
        status: statusFilter,
        startDate: dateRange?.[0] ? dateRange[0].startOf('day').format('YYYY-MM-DDTHH:mm:ss') : undefined,
        endDate: dateRange?.[1] ? dateRange[1].endOf('day').format('YYYY-MM-DDTHH:mm:ss') : undefined,
        q: selectedCode?.trim() || undefined,
      });
      message.success('Đã xuất danh sách đợt giảm giá');
    } catch (err) {
      message.error(errorMessage(err, 'Không thể xuất Excel'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <ServiceGate module="Khuyến mãi" loading={isLoading} error={error}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 16 }}>
        <Space wrap style={{ flex: '1 1 auto' }}>
          <Select<number>
            allowClear
            showSearch
            placeholder="Tìm mã đợt giảm giá ...."
            popupClassName="promotion-dropdown"
            style={{ width: 300 }}
            prefix={<SearchOutlined />}
            value={promotionId}
            loading={isFetching}
            filterOption={(input, option) => {
              const keyword = normalizeSearchText(input);
              return !keyword || normalizeSearchText(option?.searchText).includes(keyword);
            }}
            onChange={setPromotionId}
            options={promotionSelectOptions}
          />
          <Select<PromotionScope> allowClear placeholder="Phạm vi áp dụng" value={scopeFilter} options={SCOPE_FILTER_OPTIONS} onChange={setScopeFilter} style={{ width: 185 }} />
          <Select<PromotionType> allowClear placeholder="Hình thức giảm" value={typeFilter} options={PROMOTION_TYPE_FILTER} onChange={setTypeFilter} style={{ width: 195 }} />
          <Select<PromotionStatus> allowClear placeholder="Trạng thái" value={statusFilter} options={STATUS_FILTER_OPTIONS} onChange={setStatusFilter} style={{ width: 160 }} />
          <DatePicker.RangePicker allowClear format="DD/MM/YYYY" placeholder={['Từ ngày', 'Đến ngày']} value={dateRange} onChange={value => setDateRange(value?.[0] && value[1] ? [value[0], value[1]] : null)} />
          {hasFilters && <Button onClick={clearFilters}>Xóa lọc</Button>}
        </Space>

        <Space>
          <Button icon={<DownloadOutlined />} loading={exporting} onClick={exportPromotionList}>
            Xuất Excel
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openPromotion({ applyScope: 'ORDER', discountType: 'PERCENTAGE' })}>
            Tạo đợt giảm giá
          </Button>
        </Space>
      </div>

      <Table<Promotion>
        className="promotion-table"
        rowKey="id"
        dataSource={filteredPromotions}
        loading={isTableLoading}
        locale={{
          emptyText: hasFilters ? 'Không tìm thấy đợt giảm giá phù hợp' : 'Chưa có chương trình khuyến mãi',
        }}
        columns={columns}
        pagination={{ size: 'small' }}
      />

      <Modal open={edit !== null} title={edit?.id ? 'Sửa đợt giảm giá' : 'Tạo đợt giảm giá'} footer={null} onCancel={resetModalState} destroyOnHidden centered width={1200}>
        <Form
          form={form}
          layout="vertical"
          onFinish={values => {
            const payload = buildPromotionPayload(values, edit, promotionItems);
            savePromotion.mutate(payload, {
              onSuccess: async saved => {
                queryClient.setQueryData<Promotion[]>(['promotions'], current => updatePromotionList(current, payload, saved));
                await queryClient.invalidateQueries({ queryKey: ['promotions'], exact: true });
                resetModalState();
              },
            });
          }}>
          <div className="promotion-form-layout">
            <div>
              <div className="a-grid-2">
                <Form.Item name="code" label="Mã khuyến mãi" rules={[{ max: 50 }]} extra={!edit?.id ? 'Để trống sẽ tự sinh PM_001, PM_002...' : undefined}>
                  <Input placeholder="VD: PM_001" disabled={!!edit?.id} />
                </Form.Item>
                <Form.Item name="autoActivationEnabled" label="Tự động kích hoạt khi đến ngày bắt đầu" valuePropName="checked">
                  <Switch checkedChildren="Bật" unCheckedChildren="Tắt" />
                </Form.Item>
              </div>
              <Form.Item name="name" label="Tên chương trình" rules={[{ required: true, message: 'Nhập tên chương trình' }, { max: 150 }]}>
                <Input />
              </Form.Item>
              <Form.Item name="description" label="Mô tả">
                <Input.TextArea rows={4} />
              </Form.Item>
            </div>

            <div>
              <Form.Item name="applyScope" label="Áp dụng cho" rules={[{ required: true }]}>
                <Segmented
                  block
                  options={SCOPE_FILTER_OPTIONS.map(opt => ({
                    value: opt.value,
                    label: (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <span
                          aria-hidden="true"
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            backgroundColor: PROMOTION_SCOPE_META[opt.value].color,
                          }}
                        />
                        {opt.label}
                      </span>
                    ),
                  }))}
                />
              </Form.Item>
              <Form.Item name="discountType" label="Hình thức giảm" rules={[{ required: true }]}>
                <Segmented
                  block
                  options={discountTypes.map(value => ({
                    value,
                    label: (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <span
                          aria-hidden="true"
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            backgroundColor: PROMOTION_TYPE[value].color,
                          }}
                        />
                        {PROMOTION_TYPE[value].label}
                      </span>
                    ),
                  }))}
                  onChange={value => {
                    const selectedType = discountTypes.find(type => type === value);
                    if (!selectedType) return;
                    form.setFieldValue('discountType', selectedType);
                    form.setFieldValue('discountValue', undefined);
                    setPromotionDiscountBand(undefined);
                    setBulkDiscount(null);
                    setBulkDiscountHasValue(false);
                    setPromotionItems(items =>
                      items.map(item => {
                        const coffee = coffeesById.get(item.coffeeId);
                        return coffee ? { ...item, salePrice: calculateSalePrice(coffee.price, item.customDiscount, selectedType) } : item;
                      }),
                    );
                  }}
                />
              </Form.Item>

              <div className="a-grid-2">
                <Form.Item
                  name="discountValue"
                  label={discountType === 'FIXED_AMOUNT' ? 'Số tiền giảm' : discountType === 'SPECIAL' ? 'Giá đồng giá' : 'Phần trăm giảm'}
                  rules={[{ required: scope === 'ORDER', message: 'Nhập mức giảm' }]}>
                  {discountType === 'FIXED_AMOUNT' || discountType === 'SPECIAL' ? <MoneyInput /> : <InputNumber min={1} max={100} addonAfter="%" style={{ width: '100%' }} />}
                </Form.Item>
                <Form.Item
                  name="period"
                  label="Thời gian áp dụng"
                  rules={[
                    { required: true, message: 'Chọn thời gian áp dụng' },
                    {
                      validator: (_, value: [Dayjs, Dayjs] | undefined) => {
                        if (!value?.[0] || !value?.[1]) return Promise.resolve();
                        return value[1].isBefore(value[0]) ? Promise.reject(new Error('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu')) : Promise.resolve();
                      },
                    },
                  ]}>
                  <DatePicker.RangePicker showTime format="DD/MM HH:mm" style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item
                  name="maxQuantity"
                  label="Số lượng tối đa"
                  rules={[
                    { required: true },
                    ({ getFieldValue }) => ({
                      validator(_, val) {
                        void getFieldValue;
                        const minAllowed = scope === 'COFFEE' ? 0 : Math.max(0, Number(edit?.quantity ?? 0));
                        return val == null || Number(val) >= minAllowed ? Promise.resolve() : Promise.reject(new Error('Số lượng tối đa phải >= số lượng hiện tại'));
                      },
                    }),
                  ]}>
                  <InputNumber min={0} precision={0} disabled={scope === 'COFFEE'} style={{ width: '100%' }} />
                </Form.Item>
                {scope === 'ORDER' && (
                  <>
                    <Form.Item name="minOrderAmount" label="Đơn tối thiểu">
                      <MoneyInput />
                    </Form.Item>
                    <Form.Item
                      name="maxOrderAmount"
                      label="Đơn tối đa / Giảm tối đa"
                      dependencies={['minOrderAmount']}
                      rules={[
                        ({ getFieldValue }) => ({
                          validator(_, val) {
                            const minVal = getFieldValue('minOrderAmount');
                            return val == null || minVal == null || Number(val) >= Number(minVal) ? Promise.resolve() : Promise.reject(new Error('Giá trị tối đa phải >= đơn tối thiểu'));
                          },
                        }),
                      ]}>
                      <MoneyInput />
                    </Form.Item>
                  </>
                )}
              </div>
            </div>
          </div>

          {scope === 'COFFEE' && (
            <div>
              <div className="promotion-coffee-controls">
                <Space.Compact style={{ width: '100%' }}>
                  <Select
                    showSearch
                    allowClear
                    value={selectedCoffeeId}
                    onChange={setSelectedCoffeeId}
                    placeholder="Chọn cà phê"
                    optionFilterProp="label"
                    options={coffees.filter(coffee => !promotionItems.some(item => item.coffeeId === coffee.id)).map(coffee => ({ value: coffee.id, label: coffee.name }))}
                    optionRender={option => {
                      const coffee = coffeesById.get(Number(option.value));
                      return (
                        <Space>
                          <Avatar shape="square" size={32} src={imageSrc(coffee?.imageUrl)}>
                            ☕
                          </Avatar>
                          <span>{coffee?.name}</span>
                        </Space>
                      );
                    }}
                    style={{ width: 'calc(100% - 150px)' }}
                  />
                  <Button type="primary" icon={<PlusOutlined />} onClick={addCoffeeToPromotion} disabled={!selectedCoffeeId} style={{ width: 150 }}>
                    Thêm cà phê
                  </Button>
                </Space.Compact>

                <div className="promotion-coffee-filters">
                  <Input.Search allowClear placeholder="Tìm tên cà phê" prefix={<SearchOutlined />} value={promotionCoffeeSearch} onChange={e => setPromotionCoffeeSearch(e.target.value)} style={{ width: '100%' }} />
                  <Select
                    allowClear
                    placeholder="Lọc cà phê theo mức giảm"
                    value={promotionDiscountBand}
                    onChange={setPromotionDiscountBand}
                    options={discountBands.map(({ value, label }) => ({ value, label }))}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              {selectedPromotionCoffeeIds.length > 0 && (
                <Space className="promotion-bulk-actions" wrap style={{ width: 720, marginBottom: 12 }}>
                  <span>
                    <b>Đã chọn: {selectedPromotionCoffeeIds.length} cà phê</b>
                  </span>
                  {discountType === 'PERCENTAGE' ? (
                    <InputNumber
                      min={0}
                      max={100}
                      addonAfter="%"
                      placeholder="Phần trăm giảm"
                      value={bulkDiscount}
                      onChange={value => {
                        setBulkDiscount(value);
                        setBulkDiscountHasValue(value !== null);
                      }}
                      style={{ width: 180 }}
                    />
                  ) : (
                    <InputNumber<number>
                      min={0}
                      step={1000}
                      addonAfter="đ"
                      placeholder={discountType === 'SPECIAL' ? 'Giá đặc biệt' : 'Số tiền giảm'}
                      value={bulkDiscount}
                      onChange={setBulkDiscount}
                      onInput={value => setBulkDiscountHasValue(value.trim() !== '')}
                      formatter={value => `${value ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                      parser={value => {
                        const parsed = (value ?? '').replace(/\./g, '');
                        return parsed === '' ? 0 : Number(parsed);
                      }}
                      style={{ width: 180 }}
                    />
                  )}
                  <InputNumber min={1} precision={0} placeholder="Số lượng tối đa" value={bulkQuantity} onChange={setBulkQuantity} style={{ width: 180 }} />
                  <Button
                    danger={!hasBulkChanges}
                    type={hasBulkChanges ? 'primary' : 'default'}
                    icon={hasBulkChanges ? undefined : <DeleteOutlined />}
                    onClick={() => {
                      if (!hasBulkChanges) return removeSelectedPromotionItems();
                      const patch: Partial<PromotionItem> = {};
                      if (bulkDiscountHasValue) patch.customDiscount = bulkDiscount ?? 0;
                      if (bulkQuantity !== null) patch.maxQuantity = bulkQuantity;
                      updateSelectedPromotionItems(patch);
                    }}>
                    {hasBulkChanges ? 'Chỉnh sửa' : 'Xóa'}
                  </Button>
                </Space>
              )}

              <Table<PromotionItem>
                className="promotion-items-table"
                size="small"
                rowKey="coffeeId"
                pagination={false}
                scroll={{ y: 256 }}
                dataSource={visiblePromotionItems}
                locale={{
                  emptyText: promotionItems.length === 0 ? 'Chưa có cà phê trong khuyến mãi' : 'Không tìm thấy cà phê phù hợp',
                }}
                columns={[
                  {
                    title: (
                      <Checkbox
                        disabled={visiblePromotionItems.length === 0}
                        checked={visiblePromotionItems.length > 0 && visiblePromotionItems.every(item => selectedPromotionCoffeeIds.includes(item.coffeeId))}
                        indeterminate={visiblePromotionItems.some(item => selectedPromotionCoffeeIds.includes(item.coffeeId)) && !visiblePromotionItems.every(item => selectedPromotionCoffeeIds.includes(item.coffeeId))}
                        onChange={e => {
                          const visibleIds = new Set(visiblePromotionItems.map(item => item.coffeeId));
                          setSelectedPromotionCoffeeIds(ids => (e.target.checked ? Array.from(new Set([...ids, ...visibleIds])) : ids.filter(id => !visibleIds.has(id))));
                        }}
                      />
                    ),
                    width: 48,
                    align: 'center',
                    render: (_, item) => (
                      <Checkbox
                        checked={selectedPromotionCoffeeIds.includes(item.coffeeId)}
                        onChange={e => setSelectedPromotionCoffeeIds(ids => (e.target.checked ? [...ids, item.coffeeId] : ids.filter(id => id !== item.coffeeId)))}
                      />
                    ),
                  },
                  {
                    title: 'Hình ảnh',
                    width: 90,
                    render: (_, item) => (
                      <Avatar shape="square" size={48} src={imageSrc(coffeesById.get(item.coffeeId)?.imageUrl)}>
                        ☕
                      </Avatar>
                    ),
                  },
                  { title: 'Tên cà phê', dataIndex: 'coffeeName', width: 250 },
                  {
                    title: 'Giá coffee',
                    width: 160,
                    align: 'right',
                    render: (_, item) => money(coffeesById.get(item.coffeeId)?.price ?? 0),
                  },
                  {
                    title: discountType === 'PERCENTAGE' ? 'Giảm (%)' : discountType === 'FIXED_AMOUNT' ? 'Số tiền giảm' : 'Giá đặc biệt',
                    dataIndex: 'customDiscount',
                    width: 200,
                    render: (value, item) =>
                      discountType === 'PERCENTAGE' ? (
                        <InputNumber min={1} max={100} addonAfter="%" value={value} onChange={next => updatePromotionItem(item.coffeeId, { customDiscount: Number(next ?? 0) })} style={{ width: '100%' }} />
                      ) : (
                        <MoneyInput value={value} onChange={next => updatePromotionItem(item.coffeeId, { customDiscount: Number(next ?? 0) })} />
                      ),
                  },
                  {
                    title: 'Giá sau giảm',
                    dataIndex: 'salePrice',
                    width: 180,
                    align: 'right',
                    render: value => money(value ?? 0),
                  },
                  {
                    title: 'Số lượng tối đa',
                    dataIndex: 'maxQuantity',
                    width: 200,
                    render: (value, item) => <InputNumber min={1} precision={0} value={value} onChange={next => updatePromotionItem(item.coffeeId, { maxQuantity: Number(next ?? 1) })} style={{ width: '100%' }} />,
                  },
                ]}
              />
            </div>
          )}

          <Button type="primary" htmlType="submit" block loading={savePromotion.isPending} style={{ marginTop: 16 }}>
            Lưu đợt giảm giá
          </Button>
        </Form>
      </Modal>

      <Drawer open={detailPromotion !== null} title="Chi tiết đợt giảm giá" placement="right" onClose={() => setDetailPromotion(null)} destroyOnHidden width={680}>
        {detailPromotion && <PromotionDetailDrawerContent promotion={detailPromotion} />}
      </Drawer>
    </ServiceGate>
  );
}

export default PromotionsTab;
