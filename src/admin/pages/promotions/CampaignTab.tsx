import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DeleteOutlined, DownloadOutlined, EditOutlined, EyeOutlined, MoreOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { Alert, Button, Checkbox, DatePicker, Divider, Drawer, Dropdown, Form, Input, InputNumber, message, Modal, Popconfirm, Select, Space, Switch, Table, Tag, Tooltip, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs, { type Dayjs } from 'dayjs';

import { promotionsApi, type AutoActivationStatus, type Campaign, type CampaignItem, type CampaignItemRequest, type CampaignRequest, type PromotionStatus, type PromotionType } from '@/api/promotions';
import { PROMOTION_STATUS, PROMOTION_TYPE } from './Promotion';
import { ServiceGate } from '@/admin/components/ServiceGate';
import { errorMessage } from '@/api/client';

type CampaignScopeStatus = 'PROMOTION' | 'VOUCHER';
type FilterDateRange = [Dayjs | null, Dayjs | null] | null;

const CAMPAIGN_SCOPE_META: Record<CampaignScopeStatus, { label: string; color: string }> = {
  PROMOTION: { label: 'Đợt giảm giá', color: 'purple' },
  VOUCHER: { label: 'Voucher', color: 'cyan' },
};

const CAMPAIGN_SCOPE_OPTIONS: Array<{ value: CampaignScopeStatus; label: string }> = [
  { value: 'PROMOTION', label: CAMPAIGN_SCOPE_META.PROMOTION.label },
  { value: 'VOUCHER', label: CAMPAIGN_SCOPE_META.VOUCHER.label },
];

type CampaignItemFormValue = {
  uid: string;
  campaignScopeStatus: CampaignScopeStatus;
  promotion?: number;
  voucher?: number;
  sortOrder?: number;
  isFeatured?: boolean;
  note?: string;
};

type CampaignFormValues = {
  code?: string;
  name: string;
  description?: string;
  period: [Dayjs, Dayjs];
  autoActivationEnabled: boolean;
};

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

const isSelectableCampaignTarget = (status?: string) => status === 'DRAFT' || status === 'PAUSED';

const resolveScope = (item: CampaignItem): CampaignScopeStatus => (item.campaignScopeStatus === 'VOUCHER' || (!item.promotionId && item.voucherId) ? 'VOUCHER' : 'PROMOTION');

const matchesDateRange = (campaign: Campaign, range: FilterDateRange): boolean => {
  const startFilter = range?.[0]?.startOf('day');
  const endFilter = range?.[1]?.endOf('day');
  if (!startFilter && !endFilter) return true;

  const campaignStart = campaign.startDate && dayjs(campaign.startDate).isValid() ? dayjs(campaign.startDate) : null;
  const campaignEnd = campaign.endDate && dayjs(campaign.endDate).isValid() ? dayjs(campaign.endDate) : campaignStart;

  if (!campaignStart && !campaignEnd) return false;

  const effectiveStart = campaignStart ?? campaignEnd!;
  const effectiveEnd = campaignEnd ?? campaignStart!;

  if (startFilter && effectiveEnd.isBefore(startFilter)) return false;
  if (endFilter && effectiveStart.isAfter(endFilter)) return false;
  return true;
};

const renderDiscount = (item: CampaignItem) => {
  const typeMeta = item.discountType ? PROMOTION_TYPE[item.discountType as PromotionType] : undefined;
  const valueText = item.discountPercent != null ? (item.discountType === 'PERCENTAGE' ? `${item.discountPercent}%` : `${item.discountPercent.toLocaleString('vi-VN')}đ`) : '';

  if (!valueText && !typeMeta) return '—';

  const label = valueText && typeMeta ? `${typeMeta.label}: ${valueText}` : valueText || typeMeta?.label;
  return <Tag color={typeMeta?.color ?? 'default'}>{label}</Tag>;
};

const renderDateRange = (startDate?: string, endDate?: string) => (
  <div style={{ fontSize: 13, lineHeight: 1.5 }}>
    <div>
      <Typography.Text type="secondary">Bắt đầu: </Typography.Text>
      {startDate ? dayjs(startDate).format('DD/MM/YYYY') : '—'}
    </div>
    <div>
      <Typography.Text type="secondary">Kết thúc: </Typography.Text>
      {endDate ? dayjs(endDate).format('DD/MM/YYYY') : '—'}
    </div>
  </div>
);

const renderCombinedStatus = (status?: string, autoActivationStatus?: string, isFeatured?: boolean) => {
  const statusInfo = (status ? PROMOTION_STATUS[status as PromotionStatus] : undefined) ?? {
    label: status || '—',
    color: 'default',
  };
  const isAutoEnabled = autoActivationStatus === 'ENABLED';

  return (
    <Space direction="vertical" size={4} align="start">
      <Tag color={statusInfo.color}>{statusInfo.label}</Tag>
      {isFeatured && <Tag color="gold">Nổi bật</Tag>}
      {isAutoEnabled && <Tag color="blue">Tự kích hoạt</Tag>}
    </Space>
  );
};

function mapCampaignToFormValues(campaign?: Campaign | null): CampaignFormValues {
  const start = campaign?.startDate && dayjs(campaign.startDate).isValid() ? dayjs(campaign.startDate) : dayjs();
  const end = campaign?.endDate && dayjs(campaign.endDate).isValid() ? dayjs(campaign.endDate) : start.add(30, 'day');

  return {
    code: campaign?.code ?? '',
    name: campaign?.name ?? '',
    description: campaign?.description ?? '',
    period: [start, end],
    autoActivationEnabled: campaign?.autoActivationStatus === 'ENABLED',
  };
}

function mapCampaignToFormItems(campaign?: Campaign | null): CampaignItemFormValue[] {
  return (campaign?.items ?? []).map((item, idx) => {
    const scope = resolveScope(item);

    return {
      uid: `item-${item.id ?? idx}-${scope}-${item.promotionId ?? item.voucherId ?? idx}`,
      campaignScopeStatus: scope,
      promotion: scope === 'PROMOTION' ? item.promotionId : undefined,
      voucher: scope === 'VOUCHER' ? item.voucherId : undefined,
      sortOrder: item.sortOrder ?? idx + 1,
      isFeatured: Boolean(item.isFeatured),
      note: item.note ?? '',
    };
  });
}

function buildCampaignRequest(values: CampaignFormValues, items: CampaignItemFormValue[], campaignId?: number): CampaignRequest {
  const status: AutoActivationStatus = values.autoActivationEnabled ? 'ENABLED' : 'DISABLED';
  const campaignItems: CampaignItemRequest[] = items.map((row, idx) => {
    const scope: CampaignScopeStatus = row.campaignScopeStatus === 'VOUCHER' ? 'VOUCHER' : 'PROMOTION';
    return {
      ...(campaignId !== undefined ? { campaign: campaignId } : {}),
      campaignScopeStatus: scope,
      promotion: scope === 'PROMOTION' ? row.promotion : undefined,
      voucher: scope === 'VOUCHER' ? row.voucher : undefined,
      sortOrder: row.sortOrder ?? idx + 1,
      isFeatured: Boolean(row.isFeatured),
      note: row.note?.trim() || undefined,
    };
  });

  return {
    code: values.code?.trim() ? values.code.trim().toUpperCase() : undefined,
    name: values.name.trim(),
    description: values.description?.trim() || undefined,
    startDate: values.period[0].format('YYYY-MM-DDTHH:mm:ss'),
    endDate: values.period[1].format('YYYY-MM-DDTHH:mm:ss'),
    status,
    campaignItems,
  };
}

const createItemColumns = (handlers?: { onView?: (item: CampaignItem) => void; onEdit?: (item: CampaignItem) => void; onDelete?: (item: CampaignItem) => void }): ColumnsType<CampaignItem> => [
  {
    title: 'Thứ tự',
    dataIndex: 'sortOrder',
    key: 'sortOrder',
    width: 85,
    align: 'center',
    sorter: (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0),
    render: (sortOrder?: number) => sortOrder ?? '—',
  },
  {
    title: 'Loại',
    key: 'type',
    width: 130,
    render: (_, item) => {
      const scope = resolveScope(item);
      const meta = CAMPAIGN_SCOPE_META[scope];
      return <Tag color={meta.color}>{scope}</Tag>;
    },
  },
  {
    title: 'Mã và tên mục gắn',
    key: 'target',
    width: 260,
    render: (_, item) => {
      const code = item.promotionCode || item.voucherCode || '—';
      const name = item.promotionName || item.voucherName || 'Chưa có tên';
      return (
        <div>
          <Typography.Text strong>{code}</Typography.Text>
          <div style={{ fontSize: 13, marginTop: 2 }}>{name}</div>
        </div>
      );
    },
  },
  {
    title: 'Ghi chú',
    dataIndex: 'note',
    key: 'note',
    width: 200,
    ellipsis: true,
    render: (note?: string) => note || '—',
  },
  {
    title: 'Giá ưu đãi',
    key: 'discount',
    width: 195,
    render: (_, item) => renderDiscount(item),
  },
  {
    title: 'Ngày bắt đầu kết thúc',
    key: 'dateRange',
    width: 190,
    render: (_, item) => renderDateRange(item.startDate, item.endDate),
  },
  {
    title: 'Trạng thái',
    dataIndex: 'status',
    key: 'status',
    width: 190,
    render: (_, item) => renderCombinedStatus(item.status, item.autoActivationStatus, item.isFeatured),
  },
  {
    title: 'Thao tác',
    key: 'actions',
    width: 120,
    fixed: 'right',
    render: (_, item) => (
      <Space size={4}>
        <Tooltip title="Xem chi tiết">
          <Button type="text" size="small" icon={<EyeOutlined />} onClick={() => handlers?.onView?.(item)} />
        </Tooltip>
        <Tooltip title="Chỉnh sửa">
          <Button type="text" size="small" icon={<EditOutlined />} onClick={() => handlers?.onEdit?.(item)} />
        </Tooltip>
        <Tooltip title="Gỡ khỏi chiến dịch">
          <Button type="text" size="small" danger icon={<DeleteOutlined />} onClick={() => handlers?.onDelete?.(item)} />
        </Tooltip>
      </Space>
    ),
  },
];

const detailItemColumns: ColumnsType<CampaignItem> = [
  {
    title: 'Thứ tự',
    dataIndex: 'sortOrder',
    key: 'sortOrder',
    width: 75,
    align: 'center',
    render: (sortOrder?: number) => sortOrder ?? '—',
  },
  {
    title: 'Loại',
    key: 'type',
    width: 125,
    render: (_, item) => {
      const scope = resolveScope(item);
      const meta = CAMPAIGN_SCOPE_META[scope];
      return <Tag color={meta.color}>{meta.label}</Tag>;
    },
  },
  {
    title: 'Mã / Tên mục gắn',
    key: 'target',
    render: (_, item) => {
      const code = item.promotionCode || item.voucherCode || '—';
      const name = item.promotionName || item.voucherName || 'Chưa có tên';
      return (
        <div>
          <Typography.Text strong>{code}</Typography.Text>
          <div style={{ fontSize: 12, color: '#817268' }}>{name}</div>
        </div>
      );
    },
  },
  {
    title: 'Ưu đãi',
    key: 'discount',
    width: 185,
    render: (_, item) => renderDiscount(item),
  },
  {
    title: 'Trạng thái',
    key: 'status',
    width: 165,
    render: (_, item) => renderCombinedStatus(item.status, item.autoActivationStatus, item.isFeatured),
  },
];

function CampaignDetailDrawerContent({ campaign }: { campaign: Campaign }) {
  const rows: Array<[string, React.ReactNode]> = [
    ['Mã chiến dịch', <Typography.Text strong>{campaign.code || '—'}</Typography.Text>],
    ['Tên chiến dịch', campaign.name || '—'],
    ['Mô tả', campaign.description || '—'],
    ['Trạng thái', renderCombinedStatus(campaign.status, campaign.autoActivationStatus)],
    ['Thời gian', `${campaign.startDate ? dayjs(campaign.startDate).format('DD/MM/YYYY HH:mm') : '—'} → ${campaign.endDate ? dayjs(campaign.endDate).format('DD/MM/YYYY HH:mm') : '—'}`],
    ['Số mục gắn', campaign.items?.length ?? 0],
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {rows.map(([label, value]) => (
        <div key={label as string} style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 12, alignItems: 'center' }}>
          <Typography.Text type="secondary">{label}</Typography.Text>
          <div>{value}</div>
        </div>
      ))}

      <Divider style={{ margin: '8px 0' }}>Danh sách mục trong chiến dịch</Divider>
      <Table<CampaignItem>
        rowKey="id"
        size="small"
        pagination={false}
        columns={detailItemColumns}
        dataSource={campaign.items ?? []}
        locale={{ emptyText: <Typography.Text type="secondary">Chưa có mục nào</Typography.Text> }}
      />
    </div>
  );
}

export default function CampaignTab() {
  const queryClient = useQueryClient();
  const [form] = Form.useForm<CampaignFormValues>();

  const [campaignId, setCampaignId] = useState<number>();
  const [dateRange, setDateRange] = useState<FilterDateRange>(null);
  const [detailCampaign, setDetailCampaign] = useState<Campaign | null>(null);
  const [editingCampaign, setEditingCampaign] = useState<Campaign | null | undefined>(undefined);
  const [confirmEndCampaign, setConfirmEndCampaign] = useState<Campaign | null>(null);
  const [dropdownOpenId, setDropdownOpenId] = useState<number | null>(null);
  const [exportingExcel, setExportingExcel] = useState(false);

  // State quản lý bảng mục gắn trong Modal Thêm / Sửa
  const [draftItems, setDraftItems] = useState<CampaignItemFormValue[]>([]);
  const [selectedItemUids, setSelectedItemUids] = useState<string[]>([]);
  const [pickerScope, setPickerScope] = useState<CampaignScopeStatus>('PROMOTION');
  const [pickerTargetId, setPickerTargetId] = useState<number>();
  const [itemSearch, setItemSearch] = useState('');
  const [itemScopeFilter, setItemScopeFilter] = useState<CampaignScopeStatus>();
  const [bulkFeatured, setBulkFeatured] = useState<boolean | null>(null);
  const [bulkSortOrder, setBulkSortOrder] = useState<number | null>(null);

  const {
    data = [],
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery<Campaign[]>({
    queryKey: ['campaigns'],
    queryFn: () => promotionsApi.campaigns(),
    refetchInterval: 30_000,
  });

  const { data: promotions = [] } = useQuery({
    queryKey: ['promotions'],
    queryFn: promotionsApi.list,
  });

  const { data: vouchers = [] } = useQuery({
    queryKey: ['vouchers'],
    queryFn: promotionsApi.vouchers,
  });

  const promotionsById = useMemo(() => new Map(promotions.filter(p => p.id !== undefined).map(p => [Number(p.id), p])), [promotions]);
  const vouchersById = useMemo(() => new Map(vouchers.filter(v => v.id !== undefined).map(v => [Number(v.id), v])), [vouchers]);

  const resetItemBuilderState = () => {
    setDraftItems([]);
    setSelectedItemUids([]);
    setPickerScope('PROMOTION');
    setPickerTargetId(undefined);
    setItemSearch('');
    setItemScopeFilter(undefined);
    setBulkFeatured(null);
    setBulkSortOrder(null);
  };

  const closeModal = () => {
    setEditingCampaign(undefined);
    resetItemBuilderState();
    form.resetFields();
  };

  const invalidateCampaigns = async () => {
    await queryClient.invalidateQueries({ queryKey: ['campaigns'] });
  };

  const saveMutation = useMutation({
    mutationFn: ({ id, payload }: { id?: number; payload: CampaignRequest }) => (id !== undefined ? promotionsApi.updateCampaign(id, payload) : promotionsApi.createCampaign(payload)),
    onSuccess: async (_, vars) => {
      message.success(vars.id !== undefined ? 'Đã cập nhật chiến dịch' : 'Đã tạo chiến dịch');
      await invalidateCampaigns();
      closeModal();
    },
    onError: err => message.error(errorMessage(err, 'Không thể lưu chiến dịch')),
  });

  const activateMutation = useMutation({
    mutationFn: (id: number) => promotionsApi.activateCampaign(id),
    onSuccess: async (_, id) => {
      message.success(`Đã kích hoạt chiến dịch #${id}`);
      await invalidateCampaigns();
    },
    onError: err => message.error(errorMessage(err, 'Không thể kích hoạt chiến dịch')),
  });

  const pauseMutation = useMutation({
    mutationFn: (id: number) => promotionsApi.pauseCampaign(id),
    onSuccess: async (_, id) => {
      message.success(`Đã tạm dừng chiến dịch #${id}`);
      await invalidateCampaigns();
    },
    onError: err => message.error(errorMessage(err, 'Không thể tạm dừng chiến dịch')),
  });

  const endMutation = useMutation({
    mutationFn: (id: number) => promotionsApi.endCampaign(id),
    onSuccess: async (_, id) => {
      message.success(`Đã kết thúc chiến dịch #${id}`);
      setConfirmEndCampaign(null);
      await invalidateCampaigns();
    },
    onError: err => message.error(errorMessage(err, 'Không thể kết thúc chiến dịch')),
  });

  const deleteDraftMutation = useMutation({
    mutationFn: (id: number) => promotionsApi.deleteCampaign(id),
    onSuccess: async (_, id) => {
      message.success(`Đã xóa bản nháp chiến dịch #${id}`);
      if (campaignId === id) setCampaignId(undefined);
      if (detailCampaign?.id === id) setDetailCampaign(null);
      await invalidateCampaigns();
    },
    onError: err => message.error(errorMessage(err, 'Không thể xóa bản nháp chiến dịch')),
  });

  const autoActivationMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) => promotionsApi.setAutoActivationCampaign(id, enabled),
    onSuccess: async (_, vars) => {
      message.success(vars.enabled ? `Đã bật tự động kích hoạt cho chiến dịch #${vars.id}` : `Đã tắt tự động kích hoạt cho chiến dịch #${vars.id}`);
      await invalidateCampaigns();
    },
    onError: err => message.error(errorMessage(err, 'Không thể cập nhật tự động kích hoạt')),
  });

  const isRowActionPending = activateMutation.isPending || pauseMutation.isPending || endMutation.isPending || deleteDraftMutation.isPending || autoActivationMutation.isPending;

  const handleExportExcel = async () => {
    try {
      setExportingExcel(true);
      const params: { fromDate?: string; toDate?: string } = {};
      if (dateRange?.[0]) params.fromDate = dateRange[0].format('YYYY-MM-DD');
      if (dateRange?.[1]) params.toDate = dateRange[1].format('YYYY-MM-DD');

      const blob = await promotionsApi.exportCampaignsExcel(params);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const suffix = params.fromDate && params.toDate ? `${params.fromDate}-den-${params.toDate}` : dayjs().format('YYYY-MM-DD');
      a.href = url;
      a.download = `thong-ke-chien-dich-${suffix}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      message.success('Đã xuất file Excel chiến dịch');
    } catch (err) {
      message.error(errorMessage(err, 'Không thể xuất file Excel'));
    } finally {
      setExportingExcel(false);
    }
  };

  const openCreateModal = () => {
    form.resetFields();
    form.setFieldsValue(mapCampaignToFormValues(null));
    resetItemBuilderState();
    setEditingCampaign(null);
  };

  const openEditModal = (campaign: Campaign) => {
    form.resetFields();
    form.setFieldsValue(mapCampaignToFormValues(campaign));
    resetItemBuilderState();
    setDraftItems(mapCampaignToFormItems(campaign));
    setEditingCampaign(campaign);
  };

  const pickerOptions = useMemo(() => {
    if (pickerScope === 'VOUCHER') {
      return vouchers
        .filter(v => v.id !== undefined && isSelectableCampaignTarget(v.status) && !draftItems.some(i => i.campaignScopeStatus === 'VOUCHER' && i.voucher === v.id))
        .map(v => ({ value: v.id!, label: `${v.code || '—'} · ${v.name}` }));
    }
    return promotions
      .filter(p => p.id !== undefined && isSelectableCampaignTarget(p.status) && !draftItems.some(i => i.campaignScopeStatus === 'PROMOTION' && i.promotion === p.id))
      .map(p => ({ value: p.id!, label: `${p.code || '—'} · ${p.name}` }));
  }, [pickerScope, promotions, vouchers, draftItems]);

  const addDraftItem = () => {
    if (!pickerTargetId) return;

    const isEligible = pickerScope === 'VOUCHER' ? isSelectableCampaignTarget(vouchersById.get(pickerTargetId)?.status) : isSelectableCampaignTarget(promotionsById.get(pickerTargetId)?.status);
    if (!isEligible) {
      message.warning('Chỉ có thể thêm mục ở trạng thái Nháp (DRAFT) hoặc Tạm dừng (PAUSED)');
      setPickerTargetId(undefined);
      return;
    }

    const isDup =
      (pickerScope === 'PROMOTION' && draftItems.some(i => i.campaignScopeStatus === 'PROMOTION' && i.promotion === pickerTargetId)) ||
      (pickerScope === 'VOUCHER' && draftItems.some(i => i.campaignScopeStatus === 'VOUCHER' && i.voucher === pickerTargetId));
    if (isDup) {
      message.warning('Mục này đã có trong chiến dịch');
      return;
    }

    setDraftItems(prev => [
      ...prev,
      {
        uid: `draft-${Date.now()}-${prev.length + 1}`,
        campaignScopeStatus: pickerScope,
        promotion: pickerScope === 'PROMOTION' ? pickerTargetId : undefined,
        voucher: pickerScope === 'VOUCHER' ? pickerTargetId : undefined,
        sortOrder: prev.length + 1,
        isFeatured: false,
        note: '',
      },
    ]);
    setPickerTargetId(undefined);
  };

  const updateDraftItem = (uid: string, patch: Partial<CampaignItemFormValue>) => {
    setDraftItems(prev => prev.map(item => (item.uid === uid ? { ...item, ...patch } : item)));
  };

  const removeDraftItem = (uid: string) => {
    setDraftItems(prev => prev.filter(item => item.uid !== uid));
    setSelectedItemUids(prev => prev.filter(id => id !== uid));
  };

  const hasBulkChanges = bulkSortOrder !== null || bulkFeatured !== null;

  const updateSelectedDraftItems = (patch: Partial<CampaignItemFormValue>) => {
    const selectedSet = new Set(selectedItemUids);
    setDraftItems(prev => prev.map(item => (selectedSet.has(item.uid) ? { ...item, ...patch } : item)));
  };

  const removeSelectedDraftItems = () => {
    const selectedSet = new Set(selectedItemUids);
    setDraftItems(prev => prev.filter(item => !selectedSet.has(item.uid)));
    setSelectedItemUids([]);
  };

  const visibleDraftItems = useMemo(() => {
    const q = fold(itemSearch.trim());
    return draftItems.filter(item => {
      if (itemScopeFilter && item.campaignScopeStatus !== itemScopeFilter) return false;
      if (!q) return true;
      const promo = item.promotion ? promotionsById.get(item.promotion) : undefined;
      const voucher = item.voucher ? vouchersById.get(item.voucher) : undefined;
      const text = `${promo?.code ?? ''} ${promo?.name ?? ''} ${voucher?.code ?? ''} ${voucher?.name ?? ''} ${item.note ?? ''}`;
      return fold(text).includes(q);
    });
  }, [draftItems, itemScopeFilter, itemSearch, promotionsById, vouchersById]);

  const itemColumns = useMemo(() => createItemColumns(), []);
  const expandedItemColumns = useMemo(() => itemColumns.filter(col => col.key !== 'actions'), [itemColumns]);

  const campaignSelectOptions = useMemo(() => {
    const uniqueMap = new Map<number, Campaign>();
    for (const campaign of data) {
      if (campaign.id !== undefined && !uniqueMap.has(campaign.id)) {
        uniqueMap.set(campaign.id, campaign);
      }
    }
    return Array.from(uniqueMap.values()).map(campaign => ({
      value: campaign.id,
      searchText: `${campaign.code ?? ''} ${campaign.name ?? ''} ${campaign.description ?? ''} #${campaign.id}`,
      label: (
        <>
          {campaign.code || '—'} · <span style={{ color: '#817268', fontSize: 12 }}>{campaign.name}</span>
        </>
      ),
    }));
  }, [data]);

  const filteredData = useMemo(() => {
    return data.filter(campaign => {
      if (campaignId !== undefined && campaign.id !== campaignId) return false;
      return matchesDateRange(campaign, dateRange);
    });
  }, [data, campaignId, dateRange]);

  const columns: ColumnsType<Campaign> = [
    {
      title: 'Mã chiến dịch',
      dataIndex: 'code',
      key: 'code',
      width: 170,
      sorter: (a, b) => (a.code ?? '').localeCompare(b.code ?? ''),
      render: (code: string) => <Typography.Text strong>{code}</Typography.Text>,
    },
    {
      title: 'Tên chiến dịch',
      dataIndex: 'name',
      key: 'name',
      sorter: (a, b) => (a.name ?? '').localeCompare(b.name ?? ''),
      render: (name: string, record) => (
        <div>
          <Typography.Text strong>{name}</Typography.Text>
          {record.description && (
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>
              {record.description}
            </Typography.Text>
          )}
        </div>
      ),
    },
    {
      title: 'Số mục',
      key: 'itemsCount',
      width: 95,
      align: 'center',
      sorter: (a, b) => (a.items?.length ?? 0) - (b.items?.length ?? 0),
      render: (_, record) => <Typography.Text>{record.items?.length ?? 0}</Typography.Text>,
    },
    {
      title: 'Thời gian',
      key: 'timeRange',
      width: 190,
      sorter: (a, b) => (a.startDate ? dayjs(a.startDate).valueOf() : 0) - (b.startDate ? dayjs(b.startDate).valueOf() : 0),
      render: (_, record) => renderDateRange(record.startDate, record.endDate),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 150,
      filters: Object.entries(PROMOTION_STATUS).map(([value, meta]) => ({
        text: meta.label,
        value,
      })),
      onFilter: (value, record) => record.status === value,
      render: (_, record) => renderCombinedStatus(record.status, record.autoActivationStatus),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 160,
      fixed: 'right',
      render: (_, record) => {
        const id = record.id;
        const canActivate = record.status === 'DRAFT' || record.status === 'PAUSED';
        const canPause = record.status === 'ACTIVE';
        const canEnd = record.status === 'DRAFT' || record.status === 'ACTIVE' || record.status === 'PAUSED';

        const menuItems = [
          ...(canActivate ? [{ key: 'activate', label: record.status === 'PAUSED' ? 'Kích hoạt lại' : 'Kích hoạt' }] : []),
          ...(canPause ? [{ key: 'pause', label: 'Tạm dừng' }] : []),
          ...(canEnd ? [{ key: 'end', label: 'Kết thúc', danger: true }] : []),
          ...(record.status === 'DRAFT'
            ? [
                {
                  key: 'setAutoActivation',
                  label: record.autoActivationStatus === 'ENABLED' ? 'Tắt kích hoạt tự động' : 'Kích hoạt tự động',
                },
              ]
            : []),
        ];

        return (
          <Space size={5} style={{ display: 'flex', width: '100%', justifyContent: 'flex-end' }}>
            {(record.status === 'DRAFT' || record.status === 'PAUSED') && (
              <Tooltip title="Chỉnh sửa" placement="top">
                <Button type="text" size="small" aria-label="Chỉnh sửa" icon={<EditOutlined />} onClick={() => openEditModal(record)} />
              </Tooltip>
            )}
            <Tooltip title="Xem chi tiết" placement="top">
              <Button type="text" size="small" aria-label="Xem chi tiết" icon={<EyeOutlined />} onClick={() => setDetailCampaign(record)} />
            </Tooltip>
            {record.status === 'DRAFT' && (
              <Popconfirm
                rootClassName="campaign-end-popconfirm"
                overlayClassName="campaign-end-popconfirm"
                styles={{ root: { maxWidth: 260 } }}
                title="Xóa bản nháp chiến dịch?"
                description={`Xóa "${record.name}"? Thao tác này không thể hoàn tác.`}
                okText="Xóa"
                cancelText="Hủy"
                okButtonProps={{
                  size: 'small',
                  danger: true,
                  loading: deleteDraftMutation.isPending && deleteDraftMutation.variables === id,
                  style: { height: 24, paddingInline: 10, fontSize: 12 },
                }}
                cancelButtonProps={{ size: 'small', style: { height: 24, paddingInline: 10, fontSize: 12 } }}
                placement="topRight"
                onConfirm={() => {
                  if (id !== undefined) deleteDraftMutation.mutate(id);
                }}>
                <Button type="text" danger size="small" aria-label="Xóa bản nháp" icon={<DeleteOutlined />} loading={deleteDraftMutation.isPending && deleteDraftMutation.variables === id} />
              </Popconfirm>
            )}
            {menuItems.length > 0 && (
              <Popconfirm
                rootClassName="campaign-end-popconfirm"
                overlayClassName="campaign-end-popconfirm"
                styles={{ root: { maxWidth: 260 } }}
                open={id !== undefined && confirmEndCampaign?.id === id}
                title="Kết thúc chiến dịch?"
                description={`Kết thúc "${record.name}"?`}
                okText="Kết thúc"
                cancelText="Hủy"
                okButtonProps={{
                  size: 'small',
                  danger: true,
                  loading: endMutation.isPending && endMutation.variables === id,
                  style: { height: 24, paddingInline: 10, fontSize: 12 },
                }}
                cancelButtonProps={{ size: 'small', style: { height: 24, paddingInline: 10, fontSize: 12 } }}
                placement="topRight"
                onConfirm={() => {
                  if (id !== undefined) endMutation.mutate(id);
                }}
                onCancel={() => setConfirmEndCampaign(null)}>
                <Dropdown
                  overlayClassName="promotion-action-menu"
                  trigger={['click']}
                  open={id !== undefined && dropdownOpenId === id && confirmEndCampaign?.id !== id}
                  onOpenChange={open => {
                    if (id === undefined) return;
                    setDropdownOpenId(open ? id : null);
                  }}
                  menu={{
                    items: menuItems,
                    onClick: ({ key }) => {
                      if (id === undefined) return;
                      setDropdownOpenId(null);
                      if (key === 'activate') {
                        activateMutation.mutate(id);
                        return;
                      }
                      if (key === 'pause') {
                        pauseMutation.mutate(id);
                        return;
                      }
                      if (key === 'end') {
                        setConfirmEndCampaign(record);
                        return;
                      }
                      if (key === 'setAutoActivation') {
                        autoActivationMutation.mutate({
                          id,
                          enabled: record.autoActivationStatus !== 'ENABLED',
                        });
                      }
                    },
                  }}>
                  <Button
                    type="text"
                    size="small"
                    aria-label="Thao tác khác"
                    icon={<MoreOutlined />}
                    loading={isRowActionPending && (activateMutation.variables === id || pauseMutation.variables === id || endMutation.variables === id || deleteDraftMutation.variables === id || autoActivationMutation.variables?.id === id)}
                  />
                </Dropdown>
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  if (isError) {
    return (
      <Alert
        type="error"
        showIcon
        message="Không tải được danh sách chiến dịch"
        action={
          <Button size="small" onClick={() => refetch()}>
            Thử lại
          </Button>
        }
      />
    );
  }

  return (
    <ServiceGate module="Khuyến mãi">
      <Space
        style={{
          width: '100%',
          justifyContent: 'space-between',
          marginBottom: 16,
          flexWrap: 'wrap',
        }}>
        <Space wrap>
          <Select<number>
            allowClear
            showSearch
            placeholder="Tìm mã chiến dịch ...."
            popupClassName="promotion-dropdown"
            style={{ width: 280, maxWidth: '100%' }}
            prefix={<SearchOutlined />}
            value={campaignId}
            loading={isFetching}
            filterOption={(input, option) => {
              const keyword = fold(input);
              return !keyword || fold(option?.searchText ?? '').includes(keyword);
            }}
            onChange={setCampaignId}
            options={campaignSelectOptions}
          />

          <DatePicker.RangePicker
            allowClear
            format="DD/MM/YYYY"
            placeholder={['Từ ngày', 'Đến ngày']}
            value={dateRange}
            onChange={values => setDateRange(values)}
          />
        </Space>

        <Space wrap>
          <Typography.Text type="secondary">
            {filteredData.length} / {data.length} chiến dịch
          </Typography.Text>
          <Button icon={<DownloadOutlined />} loading={exportingExcel} onClick={handleExportExcel}>
            Xuất Excel
          </Button>
          <Button icon={<ReloadOutlined />} loading={isFetching} onClick={() => refetch()}>
            Làm mới
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}>
            Tạo chiến dịch
          </Button>
        </Space>
      </Space>

      <Table<Campaign>
        rowKey="id"
        columns={columns}
        dataSource={filteredData}
        loading={isLoading || saveMutation.isPending || isRowActionPending}
        pagination={{ pageSize: 10, showSizeChanger: true, pageSizeOptions: [10, 20, 50], size: 'small' }}
        scroll={{ x: 1240 }}
        expandable={{
          rowExpandable: record => (record.items?.length ?? 0) > 0,
          expandedRowRender: record => (
            <Table<CampaignItem>
              className="campaign-expanded-table"
              rowKey="id"
              size="small"
              columns={expandedItemColumns}
              dataSource={record.items ?? []}
              pagination={false}
              scroll={{ x: 1120 }}
            />
          ),
        }}
      />

      <Modal open={editingCampaign !== undefined} title={editingCampaign?.id ? 'Sửa chiến dịch' : 'Tạo chiến dịch'} footer={null} onCancel={closeModal} destroyOnHidden centered width={1140}>
        <Form
          form={form}
          layout="vertical"
          onFinish={values => {
            const payload = buildCampaignRequest(values, draftItems, editingCampaign?.id);
            saveMutation.mutate({ id: editingCampaign?.id, payload });
          }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 12 }}>
                <Form.Item name="code" label="Mã chiến dịch" rules={[{ max: 50 }]} extra={!editingCampaign?.id ? 'Để trống sẽ tự sinh CMP_001...' : undefined}>
                  <Input placeholder="VD: CMP_001" disabled={!!editingCampaign?.id} />
                </Form.Item>
                <Form.Item name="autoActivationEnabled" label="Tự động kích hoạt khi đến ngày bắt đầu" valuePropName="checked">
                  <Switch checkedChildren="Bật" unCheckedChildren="Tắt" />
                </Form.Item>
              </div>
              <Form.Item name="name" label="Tên chiến dịch" rules={[{ required: true, message: 'Nhập tên chiến dịch' }, { max: 150 }]}>
                <Input placeholder="Tên chiến dịch" />
              </Form.Item>
            </div>

            <div>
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
              <Form.Item name="description" label="Mô tả" rules={[{ max: 500 }]}>
                <Input.TextArea rows={2} placeholder="Mô tả chiến dịch..." />
              </Form.Item>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 12, marginBottom: 12 }}>
            <Space.Compact style={{ width: '100%' }}>
              <Select<CampaignScopeStatus>
                value={pickerScope}
                options={CAMPAIGN_SCOPE_OPTIONS}
                style={{ width: 165 }}
                onChange={value => {
                  setPickerScope(value);
                  setPickerTargetId(undefined);
                }}
              />
              <Select<number>
                showSearch
                allowClear
                value={pickerTargetId}
                onChange={setPickerTargetId}
                placeholder={pickerScope === 'VOUCHER' ? 'Chọn voucher (Nháp / Tạm dừng)' : 'Chọn đợt giảm giá (Nháp / Tạm dừng)'}
                optionFilterProp="label"
                options={pickerOptions}
                style={{ flex: 1 }}
              />
              <Button type="primary" icon={<PlusOutlined />} disabled={!pickerTargetId} onClick={addDraftItem}>
                Thêm mục
              </Button>
            </Space.Compact>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 180px', gap: 8 }}>
              <Input allowClear placeholder="Tìm mã / tên / ghi chú" prefix={<SearchOutlined />} value={itemSearch} onChange={e => setItemSearch(e.target.value)} />
              <Select<CampaignScopeStatus> allowClear placeholder="Lọc theo loại" value={itemScopeFilter} options={CAMPAIGN_SCOPE_OPTIONS} onChange={setItemScopeFilter} />
            </div>
          </div>

          {selectedItemUids.length > 0 && (
            <Space className="promotion-bulk-actions" wrap style={{ width: 720, marginBottom: 12 }}>
              <span>
                <b>Đã chọn: {selectedItemUids.length} mục</b>
              </span>
              <InputNumber min={0} precision={0} placeholder="Thứ tự" value={bulkSortOrder} onChange={setBulkSortOrder} style={{ width: 160 }} />
              <Select<'true' | 'false'>
                allowClear
                placeholder="Nổi bật"
                value={bulkFeatured === null ? undefined : bulkFeatured ? 'true' : 'false'}
                onChange={v => setBulkFeatured(v === undefined ? null : v === 'true')}
                style={{ width: 150 }}
                options={[
                  { value: 'true', label: 'Nổi bật' },
                  { value: 'false', label: 'Thường' },
                ]}
              />
              <Button
                danger={!hasBulkChanges}
                type={hasBulkChanges ? 'primary' : 'default'}
                icon={hasBulkChanges ? undefined : <DeleteOutlined />}
                onClick={() => {
                  if (!hasBulkChanges) {
                    removeSelectedDraftItems();
                    return;
                  }
                  const patch: Partial<CampaignItemFormValue> = {};
                  if (bulkSortOrder !== null) patch.sortOrder = bulkSortOrder;
                  if (bulkFeatured !== null) patch.isFeatured = bulkFeatured;
                  updateSelectedDraftItems(patch);
                }}>
                {hasBulkChanges ? 'Chỉnh sửa' : 'Xóa'}
              </Button>
            </Space>
          )}

          <Table<CampaignItemFormValue>
            className="promotion-items-table"
            size="small"
            rowKey="uid"
            pagination={false}
            scroll={{ y: 256 }}
            dataSource={visibleDraftItems}
            locale={{
              emptyText: draftItems.length === 0 ? 'Chưa có mục nào trong chiến dịch' : 'Không tìm thấy mục phù hợp',
            }}
            columns={[
              {
                title: (
                  <Checkbox
                    disabled={visibleDraftItems.length === 0}
                    checked={visibleDraftItems.length > 0 && visibleDraftItems.every(item => selectedItemUids.includes(item.uid))}
                    indeterminate={visibleDraftItems.some(item => selectedItemUids.includes(item.uid)) && !visibleDraftItems.every(item => selectedItemUids.includes(item.uid))}
                    onChange={e => {
                      const visibleIds = new Set(visibleDraftItems.map(item => item.uid));
                      setSelectedItemUids(ids => (e.target.checked ? Array.from(new Set([...ids, ...visibleIds])) : ids.filter(id => !visibleIds.has(id))));
                    }}
                  />
                ),
                width: 48,
                align: 'center',
                render: (_, item) => <Checkbox checked={selectedItemUids.includes(item.uid)} onChange={e => setSelectedItemUids(ids => (e.target.checked ? [...ids, item.uid] : ids.filter(id => id !== item.uid)))} />,
              },
              {
                title: 'Loại',
                width: 130,
                render: (_, item) => {
                  const meta = CAMPAIGN_SCOPE_META[item.campaignScopeStatus];
                  return <Tag color={meta.color}>{meta.label}</Tag>;
                },
              },
              {
                title: 'Mã / Tên mục gắn',
                width: 250,
                render: (_, item) => {
                  if (item.campaignScopeStatus === 'VOUCHER') {
                    const v = item.voucher ? vouchersById.get(item.voucher) : undefined;
                    return (
                      <div>
                        <Typography.Text strong>{v?.code || (item.voucher ? `#${item.voucher}` : '—')}</Typography.Text>
                        <div className="a-muted small">{v?.name || 'Chưa chọn voucher'}</div>
                      </div>
                    );
                  }
                  const p = item.promotion ? promotionsById.get(item.promotion) : undefined;
                  return (
                    <div>
                      <Typography.Text strong>{p?.code || (item.promotion ? `#${item.promotion}` : '—')}</Typography.Text>
                      <div className="a-muted small">{p?.name || 'Chưa chọn đợt giảm giá'}</div>
                    </div>
                  );
                },
              },
              {
                title: 'Thứ tự',
                dataIndex: 'sortOrder',
                width: 140,
                render: (value, item) => <InputNumber min={0} precision={0} value={value} onChange={next => updateDraftItem(item.uid, { sortOrder: Number(next ?? 0) })} style={{ width: '100%' }} />,
              },
              {
                title: 'Nổi bật',
                dataIndex: 'isFeatured',
                width: 130,
                align: 'center',
                render: (value, item) => <Switch size="small" checked={Boolean(value)} checkedChildren="Bật" unCheckedChildren="Tắt" onChange={checked => updateDraftItem(item.uid, { isFeatured: checked })} />,
              },
              {
                title: 'Ghi chú',
                dataIndex: 'note',
                width: 240,
                render: (value, item) => <Input maxLength={255} placeholder="Ghi chú..." value={value} onChange={e => updateDraftItem(item.uid, { note: e.target.value })} />,
              },
              {
                title: '',
                width: 56,
                align: 'center',
                render: (_, item) => <Button type="text" danger size="small" icon={<DeleteOutlined />} onClick={() => removeDraftItem(item.uid)} />,
              },
            ]}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
            <Button onClick={closeModal}>Hủy</Button>
            <Button type="primary" htmlType="submit" loading={saveMutation.isPending}>
              {editingCampaign?.id ? 'Lưu thay đổi' : 'Tạo chiến dịch'}
            </Button>
          </div>
        </Form>
      </Modal>

      <Drawer
        open={detailCampaign !== null}
        title={detailCampaign ? `Chi tiết chiến dịch · ${detailCampaign.code || detailCampaign.name}` : 'Chi tiết chiến dịch'}
        width={760}
        onClose={() => setDetailCampaign(null)}
        destroyOnClose>
        {detailCampaign && <CampaignDetailDrawerContent campaign={detailCampaign} />}
      </Drawer>
    </ServiceGate>
  );
}
