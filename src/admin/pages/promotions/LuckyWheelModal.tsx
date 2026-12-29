import { useMemo, useState } from 'react';
import { Alert, Button, Card, ColorPicker, DatePicker, Divider, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Switch, Table, Tag, Tooltip, Typography, message } from 'antd';
import { CheckCircleOutlined, DeleteOutlined, EditOutlined, PauseCircleOutlined, PlusOutlined, ReloadOutlined, StopOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';

import { errorMessage } from '@/api/client';
import { promotionsApi, type CustomerGroupStatus, type GameType, type MiniGameItemRequest, type MiniGameRequest, type MiniGameResponse, type PromotionStatus, type RewardType, type Voucher } from '@/api/promotions';
import { date } from '@/lib/format';
import { ServiceGate } from '@/admin/components/ServiceGate';

const { Text } = Typography;

type MiniGameItemFormValue = {
  id?: number | null;
  name: string;
  rewardType: RewardType;
  pointsAmount?: number | null;
  voucherId?: number | null;
  quantity: number;
  weight: number;
  displayOrder: number;
  colorHex: string;
  active: boolean;
};

type MiniGameFormValues = {
  code: string;
  name: string;
  gameType: GameType;
  customerGroupStatus: CustomerGroupStatus;
  customerGroupId?: number | null;
  maxPlaysPerUser?: number | null;
  quantity?: number | null;
  maxQuantity: number;
  dateRange: [dayjs.Dayjs, dayjs.Dayjs];
  items: MiniGameItemFormValue[];
};

const STATUS_META: Record<PromotionStatus, { color: string; label: string }> = {
  ACTIVE: { color: 'success', label: 'Đang chạy' },
  PAUSED: { color: 'warning', label: 'Tạm dừng' },
  DRAFT: { color: 'default', label: 'Nháp' },
  ENDED: { color: 'error', label: 'Đã kết thúc' },
};

const GAME_TYPE_LABEL: Record<GameType, string> = {
  LUCKY_WHEEL: 'Vòng quay may mắn',
  FLIP_CARD: 'Lật thẻ',
};

const CUSTOMER_GROUP_LABEL: Record<CustomerGroupStatus, string> = {
  ALL: 'Tất cả khách hàng',
  CUSTOMER_GROUP: 'Nhóm khách hàng',
};

const SELECTABLE_VOUCHER_STATUSES = new Set(['ACTIVE', 'PAUSED', 'PAUSE', 'DRAFT']);

function normalizeVoucherStatus(status: unknown): string {
  return String(status ?? '')
    .trim()
    .toUpperCase();
}

function getVoucherStatusMeta(status: unknown): {
  code: string;
  label: string;
  tagColor: 'success' | 'warning' | 'default' | 'error';
  isActive: boolean;
} {
  const st = normalizeVoucherStatus(status);
  if (st === 'ACTIVE') {
    return { code: 'ACTIVE', label: 'Đang chạy', tagColor: 'success', isActive: true };
  }
  if (st === 'DRAFT') {
    return { code: 'Nháp', label: 'Nháp', tagColor: 'default', isActive: false };
  }
  if (st === 'ENDED' || st === 'EXPIRED' || st === 'INACTIVE') {
    return { code: st, label: 'Đã kết thúc', tagColor: 'error', isActive: false };
  }
  return { code: st || 'PAUSED', label: 'Tạm dừng', tagColor: 'warning', isActive: false };
}

function unwrapVouchers(raw: unknown): Voucher[] {
  if (Array.isArray(raw)) return raw as Voucher[];
  if (raw && typeof raw === 'object') {
    const obj = raw as { content?: unknown; items?: unknown; data?: unknown };
    if (Array.isArray(obj.content)) return obj.content as Voucher[];
    if (Array.isArray(obj.items)) return obj.items as Voucher[];
    if (Array.isArray(obj.data)) return obj.data as Voucher[];
  }
  return [];
}

function renderVoucherPill(voucher: Voucher | undefined, fallbackId?: number | null) {
  const codeText = voucher?.code ? voucher.code : `#${fallbackId ?? ''}`;
  const nameText = voucher?.name ?? '';
  const meta = getVoucherStatusMeta(voucher?.status);

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        maxWidth: '100%',
        overflow: 'hidden',
        verticalAlign: 'middle',
      }}>
      <Text strong style={{ flexShrink: 0 }}>
        {codeText}
      </Text>
      {nameText ? <span style={{ color: '#8c8c8c', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>· {nameText}</span> : null}
      <Tag color={meta.tagColor} style={{ marginInlineEnd: 0, flexShrink: 0, borderRadius: 6 }}>
        {meta.label}
      </Tag>
    </span>
  );
}

function createDefaultItem(displayOrder = 0): MiniGameItemFormValue {
  return {
    id: null,
    name: '',
    rewardType: 'POINTS',
    pointsAmount: 20,
    voucherId: null,
    quantity: 100,
    weight: 10,
    displayOrder,
    colorHex: '#d97706',
    active: true,
  };
}

function validateMiniGameForm(values: MiniGameFormValues): string | null {
  if (!values.code?.trim()) return 'Mã mini game không được để trống';
  if (!values.name?.trim()) return 'Tên mini game không được để trống';

  if (values.customerGroupStatus === 'CUSTOMER_GROUP' && (!values.customerGroupId || values.customerGroupId < 1)) {
    return 'Vui lòng nhập ID nhóm khách hàng hợp lệ (>= 1)';
  }

  const maxPlaysPerUser = values.maxPlaysPerUser ?? 1;
  if (maxPlaysPerUser < 0) return 'Giới hạn lượt chơi / người phải >= 0 (0 = không giới hạn)';

  const qty = values.quantity ?? 0;
  if (qty < 0) return 'Lượt đã chơi phải >= 0';
  if (!values.maxQuantity || values.maxQuantity < 1) return 'Tổng lượt chơi tối đa phải >= 1';
  if (qty > values.maxQuantity) return 'Lượt đã chơi không được vượt quá tổng lượt tối đa';

  const [start, end] = values.dateRange ?? [];
  if (!start || !end || !end.isAfter(start)) {
    return 'Ngày kết thúc phải sau ngày bắt đầu';
  }

  const items = values.items ?? [];
  if (items.length === 0) return 'Cần ít nhất 1 ô thưởng trong mini game';

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item?.name?.trim()) return `Ô thưởng #${i + 1}: tên không được để trống`;
    if (item.rewardType === 'POINTS' && (!item.pointsAmount || item.pointsAmount < 1)) {
      return `Ô thưởng #${i + 1}: điểm thưởng phải >= 1`;
    }
    if (item.rewardType === 'VOUCHER' && (!item.voucherId || item.voucherId < 1)) {
      return `Ô thưởng #${i + 1}: vui lòng chọn voucher`;
    }
    if (item.quantity == null || item.quantity < 0) return `Ô thưởng #${i + 1}: số lượng phải >= 0`;
    if (item.weight == null || item.weight < 1) return `Ô thưởng #${i + 1}: trọng số phải >= 1`;
  }

  return null;
}

export function QuestTab() {
  const queryClient = useQueryClient();
  const [gameForm] = Form.useForm<MiniGameFormValues>();

  const [statusFilter, setStatusFilter] = useState<'ALL' | PromotionStatus>('ALL');
  const [gameTypeFilter, setGameTypeFilter] = useState<'ALL' | GameType>('ALL');
  const [search, setSearch] = useState('');
  const [gameModalOpen, setGameModalOpen] = useState(false);
  const [editingGame, setEditingGame] = useState<MiniGameResponse | null>(null);

  const customerGroupWatch = Form.useWatch('customerGroupStatus', gameForm);
  const itemsWatch = Form.useWatch('items', gameForm) ?? [];

  const {
    data: games = [],
    isLoading,
    refetch,
  } = useQuery<MiniGameResponse[]>({
    queryKey: ['admin-mini-games'],
    queryFn: () => promotionsApi.listMinigames(),
    retry: false,
  });

  const {
    data: rawVouchers,
    isLoading: vouchersLoading,
    isError: vouchersError,
  } = useQuery<Voucher[] | unknown>({
    queryKey: ['minigame-voucher-options'],
    queryFn: () => promotionsApi.vouchers(),
    enabled: true,
    retry: false,
  });

  const allVouchers = useMemo(() => unwrapVouchers(rawVouchers), [rawVouchers]);

  const voucherMap = useMemo(() => {
    const map = new Map<number, Voucher>();
    for (const v of allVouchers) {
      if (typeof v?.id === 'number') {
        map.set(v.id, v);
      }
    }
    return map;
  }, [allVouchers]);

  const voucherOptions = useMemo(() => {
    const filtered = allVouchers.filter(v => SELECTABLE_VOUCHER_STATUSES.has(normalizeVoucherStatus(v.status)));

    const existingIds = new Set((Array.isArray(itemsWatch) ? itemsWatch : []).map(item => Number(item?.voucherId)).filter(id => Number.isFinite(id) && id > 0));

    if (existingIds.size === 0) return filtered;

    const presentIds = new Set(filtered.map(v => Number(v.id)));
    const preserved = allVouchers.filter(v => {
      const id = Number(v.id);
      return existingIds.has(id) && !presentIds.has(id);
    });

    return [...filtered, ...preserved];
  }, [allVouchers, itemsWatch]);

  const nonActiveFormVouchers = useMemo(() => {
    const list = Array.isArray(itemsWatch) ? itemsWatch : [];
    const warnings: string[] = [];
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!item || item.rewardType !== 'VOUCHER') continue;
      if (!item.active || (item.quantity ?? 0) <= 0) continue;
      if (!item.voucherId) continue;

      const voucher = voucherMap.get(item.voucherId);
      if (!voucher) continue;

      const meta = getVoucherStatusMeta(voucher.status);
      if (!meta.isActive) {
        warnings.push(`Ô #${i + 1}: ${voucher.code || `#${voucher.id}`} (${meta.label})`);
      }
    }
    return warnings;
  }, [itemsWatch, voucherMap]);

  const totalEligibleWeight = useMemo(() => (Array.isArray(itemsWatch) ? itemsWatch : []).filter(i => i?.active && (i?.quantity ?? 0) > 0).reduce((sum, i) => sum + (Number(i?.weight) || 0), 0), [itemsWatch]);

  const invalidateGames = () => queryClient.invalidateQueries({ queryKey: ['admin-mini-games'] });

  const saveGameMutation = useMutation({
    mutationFn: (payload: MiniGameRequest) => {
      if (editingGame) return promotionsApi.updateMinigame(editingGame.id, payload);
      return promotionsApi.createMinigame(payload);
    },
    onSuccess: () => {
      message.success(editingGame ? 'Đã cập nhật mini game & ô thưởng' : 'Đã tạo mini game & ô thưởng');
      setGameModalOpen(false);
      setEditingGame(null);
      gameForm.resetFields();
      invalidateGames();
    },
    onError: err => message.error(errorMessage(err, 'Không lưu được mini game')),
  });

  const activateGameMutation = useMutation({
    mutationFn: (id: number) => promotionsApi.activateMinigame(id),
    onSuccess: () => {
      message.success('Đã kích hoạt mini game');
      invalidateGames();
    },
    onError: err => message.error(errorMessage(err, 'Không thể kích hoạt mini game')),
  });

  const pauseGameMutation = useMutation({
    mutationFn: (id: number) => promotionsApi.pauseMinigame(id),
    onSuccess: () => {
      message.success('Đã tạm dừng mini game');
      invalidateGames();
    },
    onError: err => message.error(errorMessage(err, 'Không thể tạm dừng mini game')),
  });

  const endGameMutation = useMutation({
    mutationFn: (id: number) => promotionsApi.endMinigame(id),
    onSuccess: () => {
      message.success('Đã kết thúc mini game');
      invalidateGames();
    },
    onError: err => message.error(errorMessage(err, 'Không thể kết thúc mini game')),
  });

  const deleteDraftMutation = useMutation({
    mutationFn: (id: number) => promotionsApi.deleteDraftMinigame(id),
    onSuccess: () => {
      message.success('Đã xóa bản nháp mini game');
      invalidateGames();
    },
    onError: err => message.error(errorMessage(err, 'Không thể xóa bản nháp mini game')),
  });

  const filteredGames = useMemo(() => {
    const list = Array.isArray(games) ? games : [];
    const q = search.trim().toLowerCase();
    return list.filter(game => {
      const matchStatus = statusFilter === 'ALL' || game.status === statusFilter;
      const matchType = gameTypeFilter === 'ALL' || game.gameType === gameTypeFilter;
      const matchText = !q || (game.name ?? '').toLowerCase().includes(q) || (game.code ?? '').toLowerCase().includes(q);
      return matchStatus && matchType && matchText;
    });
  }, [games, statusFilter, gameTypeFilter, search]);

  const getActivationBlockers = (record: MiniGameResponse): string[] => {
    const items = Array.isArray(record.items) ? record.items : [];
    const blockers = new Set<string>();

    for (const item of items) {
      if (item.rewardType !== 'VOUCHER') continue;
      if (!item.active || (item.quantity ?? 0) <= 0) continue;

      const voucherId = item.voucherId;
      if (!voucherId) continue;

      const voucher = voucherMap.get(voucherId);
      if (!voucher) {
        blockers.add(`#${voucherId} (chưa xác minh)`);
        continue;
      }

      const meta = getVoucherStatusMeta(voucher.status);
      if (!meta.isActive) {
        blockers.add(`${voucher.code || `#${voucherId}`} (${meta.label})`);
      }
    }

    return Array.from(blockers);
  };

  const openCreateGame = () => {
    setEditingGame(null);
    gameForm.resetFields();
    gameForm.setFieldsValue({
      code: '',
      name: '',
      gameType: 'LUCKY_WHEEL',
      customerGroupStatus: 'ALL',
      customerGroupId: null,
      maxPlaysPerUser: 1,
      quantity: 0,
      maxQuantity: 1000,
      dateRange: [dayjs(), dayjs().add(30, 'day')],
      items: [createDefaultItem(0), createDefaultItem(1)],
    });
    setGameModalOpen(true);
  };

  const openEditGame = async (record: MiniGameResponse) => {
    setEditingGame(record);
    let sourceItems = Array.isArray(record.items) ? record.items : [];
    try {
      const latestItems = await promotionsApi.listMinigameItems(record.id);
      if (Array.isArray(latestItems) && latestItems.length > 0) {
        sourceItems = latestItems;
      }
    } catch (err) {
      message.warning(errorMessage(err, 'Không tải được danh sách ô thưởng mới nhất, dùng dữ liệu hiện có'));
    }

    gameForm.setFieldsValue({
      code: record.code,
      name: record.name,
      gameType: record.gameType,
      customerGroupStatus: record.customerGroupStatus ?? 'ALL',
      customerGroupId: record.customerGroupId ?? null,
      maxPlaysPerUser: record.maxPlaysPerUser ?? 1,
      quantity: record.quantity ?? 0,
      maxQuantity: record.maxQuantity ?? 1000,
      dateRange: [record.startDate ? dayjs(record.startDate) : dayjs(), record.endDate ? dayjs(record.endDate) : dayjs().add(30, 'day')],
      items:
        sourceItems.length > 0
          ? sourceItems.map((item, idx) => ({
              id: item.id,
              name: item.name,
              rewardType: item.rewardType,
              pointsAmount: item.pointsAmount ?? null,
              voucherId: item.voucherId ?? null,
              quantity: item.quantity ?? 0,
              weight: item.weight ?? 1,
              displayOrder: item.displayOrder ?? idx,
              colorHex: item.colorHex || '#d97706',
              active: item.active ?? true,
            }))
          : [createDefaultItem(0)],
    });
    setGameModalOpen(true);
  };

  const handleSubmitGame = async () => {
    if (saveGameMutation.isPending) return;
    const values = await gameForm.validateFields();
    const validationError = validateMiniGameForm(values);
    if (validationError) {
      message.warning(validationError);
      return;
    }

    const [start, end] = values.dateRange;
    const targetGameId = editingGame?.id ?? 0;

    const itemPayloads: MiniGameItemRequest[] = (values.items ?? []).map((item, idx) => ({
      id: item.id ?? null,
      miniGameId: targetGameId,
      name: item.name.trim(),
      rewardType: item.rewardType,
      pointsAmount: item.rewardType === 'POINTS' ? (item.pointsAmount ?? 0) : null,
      voucherId: item.rewardType === 'VOUCHER' ? (item.voucherId ?? null) : null,
      quantity: item.quantity ?? 0,
      weight: item.weight ?? 1,
      displayOrder: item.displayOrder ?? idx,
      colorHex: item.colorHex || '#d97706',
      active: item.active ?? true,
    }));

    const payload: MiniGameRequest = {
      code: values.code.trim().toUpperCase(),
      name: values.name.trim(),
      gameType: values.gameType,
      customerGroupStatus: values.customerGroupStatus,
      customerGroupId: values.customerGroupStatus === 'CUSTOMER_GROUP' ? (values.customerGroupId ?? null) : null,
      maxPlaysPerUser: values.maxPlaysPerUser ?? 1,
      quantity: values.quantity ?? 0,
      maxQuantity: values.maxQuantity,
      startDate: start.toISOString(),
      endDate: end.toISOString(),
      items: itemPayloads,
    };

    saveGameMutation.mutate(payload);
  };

  const gameColumns: ColumnsType<MiniGameResponse> = [
    {
      title: 'Mini game',
      dataIndex: 'name',
      key: 'name',
      render: (name, record) => (
        <div>
          <Text strong>{name}</Text>
          <div style={{ fontSize: 12, color: '#817268' }}>
            Mã: <Tag style={{ marginInlineEnd: 0 }}>{record.code}</Tag>
          </div>
        </div>
      ),
    },
    {
      title: 'Loại & Đối tượng',
      key: 'type',
      width: 210,
      render: (_, record) => (
        <div>
          <div>{GAME_TYPE_LABEL[record.gameType] ?? record.gameType}</div>
          <small style={{ color: '#817268' }}>
            {CUSTOMER_GROUP_LABEL[record.customerGroupStatus] ?? record.customerGroupStatus}
            {record.customerGroupStatus === 'CUSTOMER_GROUP' && record.customerGroupId ? ` (#${record.customerGroupId})` : ''}
          </small>
        </div>
      ),
    },
    {
      title: 'Lượt chơi',
      key: 'quota',
      width: 175,
      render: (_, record) => {
        const perUser = record.maxPlaysPerUser ?? 1;
        return (
          <Space direction="vertical" size={2}>
            <Tag color={record.quantity >= record.maxQuantity ? 'volcano' : 'blue'} style={{ marginInlineEnd: 0 }}>
              {record.quantity ?? 0} / {record.maxQuantity ?? 0}
            </Tag>
            <small style={{ color: '#817268' }}>{perUser === 0 ? 'Không giới hạn / người' : `Tối đa ${perUser} lượt / người`}</small>
          </Space>
        );
      },
    },
    {
      title: 'Ô thưởng',
      key: 'itemsCount',
      width: 100,
      render: (_, record) => <span>{Array.isArray(record.items) ? record.items.length : 0} ô</span>,
    },
    {
      title: 'Hiệu lực',
      key: 'period',
      width: 190,
      render: (_, record) => (
        <span style={{ fontSize: 12 }}>
          {date(record.startDate)} → {date(record.endDate)}
        </span>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 125,
      render: (st: PromotionStatus) => {
        const meta = STATUS_META[st] ?? STATUS_META.DRAFT;
        return <Tag color={meta.color}>{meta.label}</Tag>;
      },
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 305,
      render: (_, record) => {
        const activationBlockers = getActivationBlockers(record);
        const canActivate = activationBlockers.length === 0;

        return (
          <Space size={4} wrap>
            <Button size="small" icon={<EditOutlined />} disabled={record.status === 'ACTIVE' || record.status === 'ENDED'} onClick={() => openEditGame(record)}>
              Sửa
            </Button>
            {(record.status === 'DRAFT' || record.status === 'PAUSED') && (
              <Tooltip title={canActivate ? undefined : `Không thể kích hoạt: voucher chưa ở trạng thái Đang chạy (${activationBlockers.join(', ')})`}>
                <Popconfirm
                  disabled={!canActivate}
                  title={record.status === 'PAUSED' ? 'Tiếp tục chạy mini game này?' : 'Kích hoạt mini game này?'}
                  okText="Kích hoạt"
                  cancelText="Hủy"
                  onConfirm={() => activateGameMutation.mutate(record.id)}>
                  <Button size="small" type="primary" disabled={!canActivate} icon={<CheckCircleOutlined />} loading={activateGameMutation.isPending}>
                    {record.status === 'PAUSED' ? 'Tiếp tục' : 'Kích hoạt'}
                  </Button>
                </Popconfirm>
              </Tooltip>
            )}
            {record.status === 'ACTIVE' && (
              <Popconfirm title="Tạm dừng mini game này?" okText="Tạm dừng" cancelText="Hủy" onConfirm={() => pauseGameMutation.mutate(record.id)}>
                <Button size="small" icon={<PauseCircleOutlined />} loading={pauseGameMutation.isPending}>
                  Tạm dừng
                </Button>
              </Popconfirm>
            )}
            {record.status !== 'ENDED' && (
              <Popconfirm title="Kết thúc mini game này?" okText="Kết thúc" cancelText="Hủy" onConfirm={() => endGameMutation.mutate(record.id)}>
                <Button size="small" danger icon={<StopOutlined />} loading={endGameMutation.isPending}>
                  Kết thúc
                </Button>
              </Popconfirm>
            )}
            {record.status === 'DRAFT' && (
              <Popconfirm title="Xóa bản nháp này?" okText="Xóa" cancelText="Hủy" onConfirm={() => deleteDraftMutation.mutate(record.id)}>
                <Button size="small" danger type="text" icon={<DeleteOutlined />} loading={deleteDraftMutation.isPending}>
                  Xóa nháp
                </Button>
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <ServiceGate module="Khuyến mãi">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <Space wrap>
          <Input.Search allowClear placeholder="Tìm theo mã hoặc tên mini game..." value={search} onChange={e => setSearch(e.target.value)} style={{ width: 250 }} />
          <Select<'ALL' | GameType>
            value={gameTypeFilter}
            onChange={setGameTypeFilter}
            style={{ width: 175 }}
            options={[
              { value: 'ALL', label: 'Tất cả loại game' },
              { value: 'LUCKY_WHEEL', label: 'Vòng quay may mắn' },
              { value: 'FLIP_CARD', label: 'Lật thẻ' },
            ]}
          />
          <Select<'ALL' | PromotionStatus>
            value={statusFilter}
            onChange={setStatusFilter}
            style={{ width: 165 }}
            options={[
              { value: 'ALL', label: 'Tất cả trạng thái' },
              { value: 'ACTIVE', label: 'Đang chạy' },
              { value: 'PAUSED', label: 'Tạm dừng' },
              { value: 'DRAFT', label: 'Nháp' },
              { value: 'ENDED', label: 'Đã kết thúc' },
            ]}
          />
        </Space>

        <Space>
          <Button icon={<ReloadOutlined />} onClick={() => refetch()}>
            Làm mới
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreateGame}>
            Tạo mini game
          </Button>
        </Space>
      </div>

      <Table rowKey="id" loading={isLoading} columns={gameColumns} dataSource={filteredGames} pagination={{ size: 'small', pageSize: 10, showSizeChanger: true }} scroll={{ x: 1085 }} />

      <Modal
        title={editingGame ? `Sửa mini game #${editingGame.id} & ô thưởng` : 'Tạo mini game & ô thưởng'}
        open={gameModalOpen}
        onOk={handleSubmitGame}
        okText={editingGame ? 'Lưu thay đổi' : 'Tạo mini game'}
        cancelText="Hủy"
        onCancel={() => {
          setGameModalOpen(false);
          setEditingGame(null);
        }}
        confirmLoading={saveGameMutation.isPending}
        destroyOnClose
        width={960}>
        <Form form={gameForm} layout="vertical">
          <Space style={{ display: 'flex' }} wrap>
            <Form.Item
              name="code"
              label="Mã mini game"
              rules={[
                { required: true, message: 'Nhập mã mini game' },
                { whitespace: true, message: 'Mã không được để trống' },
                { max: 50, message: 'Tối đa 50 ký tự' },
              ]}
              style={{ flex: 1, minWidth: 180 }}>
              <Input placeholder="VD: MN_001" />
            </Form.Item>

            <Form.Item name="gameType" label="Loại game" rules={[{ required: true }]} style={{ flex: 1, minWidth: 180 }}>
              <Select
                options={[
                  { value: 'LUCKY_WHEEL', label: 'Vòng quay may mắn' },
                  { value: 'FLIP_CARD', label: 'Lật thẻ' },
                ]}
              />
            </Form.Item>

            <Form.Item
              name="name"
              label="Tên mini game"
              rules={[
                { required: true, message: 'Nhập tên mini game' },
                { whitespace: true, message: 'Tên không được để trống' },
                { max: 150, message: 'Tối đa 150 ký tự' },
              ]}
              style={{ flex: 2, minWidth: 260 }}>
              <Input placeholder="VD: Vòng quay may mắn đầu năm" />
            </Form.Item>
          </Space>

          <Space style={{ display: 'flex' }} wrap>
            <Form.Item name="customerGroupStatus" label="Đối tượng khách hàng" rules={[{ required: true }]} style={{ flex: 1, minWidth: 200 }}>
              <Select
                options={[
                  { value: 'ALL', label: 'Tất cả khách hàng' },
                  { value: 'CUSTOMER_GROUP', label: 'Nhóm khách hàng' },
                ]}
              />
            </Form.Item>

            {customerGroupWatch === 'CUSTOMER_GROUP' && (
              <Form.Item
                name="customerGroupId"
                label="ID Nhóm khách hàng"
                rules={[
                  { required: true, message: 'Nhập ID nhóm khách hàng' },
                  { type: 'number', min: 1, message: 'ID nhóm phải >= 1' },
                ]}
                style={{ flex: 1, minWidth: 160 }}>
                <InputNumber<number> min={1} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            )}

            <Form.Item
              name="maxPlaysPerUser"
              label="Giới hạn / người"
              tooltip="0 = không giới hạn lượt/người"
              rules={[
                { required: true, message: 'Nhập giới hạn / người' },
                { type: 'number', min: 0, message: '>= 0' },
              ]}
              style={{ flex: 1, minWidth: 150 }}>
              <InputNumber<number> min={0} precision={0} style={{ width: '100%' }} />
            </Form.Item>

            <Form.Item name="quantity" label="Lượt đã chơi" rules={[{ type: 'number', min: 0 }]} style={{ flex: 1, minWidth: 140 }}>
              <InputNumber<number> min={0} precision={0} disabled={!editingGame} style={{ width: '100%' }} />
            </Form.Item>

            <Form.Item
              name="maxQuantity"
              label="Tổng lượt tối đa"
              rules={[
                { required: true, message: 'Nhập tổng lượt tối đa' },
                { type: 'number', min: 1, message: '>= 1' },
              ]}
              style={{ flex: 1, minWidth: 150 }}>
              <InputNumber<number> min={1} precision={0} style={{ width: '100%' }} />
            </Form.Item>
          </Space>

          <Form.Item
            name="dateRange"
            label="Thời gian hiệu lực"
            rules={[
              { required: true, message: 'Chọn khoảng thời gian' },
              {
                validator: async (_, value: [dayjs.Dayjs, dayjs.Dayjs] | undefined) => {
                  if (!value?.[0] || !value?.[1]) return;
                  if (!value[1].isAfter(value[0])) {
                    throw new Error('Ngày kết thúc phải sau ngày bắt đầu');
                  }
                },
              },
            ]}>
            <DatePicker.RangePicker showTime style={{ width: '100%' }} />
          </Form.Item>

          <Divider style={{ margin: '12px 0' }} />

          <Form.List name="items">
            {(fields, { add, remove }) => (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <Space>
                    <Text strong>Danh sách ô thưởng ({fields.length})</Text>
                    <Tag color="gold">Tổng trọng số khả dụng: {totalEligibleWeight}</Tag>
                  </Space>
                  <Button size="small" type="dashed" icon={<PlusOutlined />} onClick={() => add(createDefaultItem(fields.length))}>
                    Thêm ô thưởng
                  </Button>
                </div>

                {fields.length > 0 && totalEligibleWeight <= 0 && <Alert type="warning" showIcon style={{ marginBottom: 10 }} message="Chưa có ô thưởng khả dụng (cần bật và có số lượng > 0 để kích hoạt game)." />}

                {nonActiveFormVouchers.length > 0 && (
                  <Alert type="warning" showIcon style={{ marginBottom: 10 }} message={`Voucher chưa ở trạng thái Đang chạy (không thể kích hoạt game): ${nonActiveFormVouchers.join('; ')}`} />
                )}

                <Space direction="vertical" style={{ width: '100%' }} size={10}>
                  {fields.map((field, index) => {
                    const currentItem = itemsWatch?.[index];
                    const rewardType = currentItem?.rewardType ?? 'POINTS';
                    const isEligible = Boolean(currentItem?.active && (currentItem?.quantity ?? 0) > 0 && totalEligibleWeight > 0);
                    const ratePct = isEligible ? (((Number(currentItem?.weight) || 0) / totalEligibleWeight) * 100).toFixed(1) : '0.0';

                    return (
                      <Card
                        key={field.key}
                        size="small"
                        title={
                          <Space>
                            <Text strong>Ô #{index + 1}</Text>
                            <Tag color={isEligible ? 'gold' : 'default'}>{ratePct}%</Tag>
                          </Space>
                        }
                        extra={
                          fields.length > 1 && (
                            <Button size="small" danger type="text" icon={<DeleteOutlined />} onClick={() => remove(field.name)}>
                              Xóa ô
                            </Button>
                          )
                        }>
                        <Form.Item name={[field.name, 'id']} hidden>
                          <InputNumber />
                        </Form.Item>

                        <Space style={{ display: 'flex' }} wrap>
                          <Form.Item name={[field.name, 'name']} label="Tên ô" rules={[{ required: true, whitespace: true, message: 'Nhập tên ô' }]} style={{ flex: 2, minWidth: 180 }}>
                            <Input placeholder="VD: +50 điểm / Voucher 20K" />
                          </Form.Item>

                          <Form.Item name={[field.name, 'rewardType']} label="Loại thưởng" rules={[{ required: true }]} style={{ flex: 1, minWidth: 140 }}>
                            <Select
                              onChange={(val: RewardType) => {
                                if (val === 'POINTS') gameForm.setFieldValue(['items', field.name, 'voucherId'], null);
                                if (val === 'VOUCHER') gameForm.setFieldValue(['items', field.name, 'pointsAmount'], null);
                                if (val === 'NONE') {
                                  gameForm.setFieldValue(['items', field.name, 'pointsAmount'], null);
                                  gameForm.setFieldValue(['items', field.name, 'voucherId'], null);
                                }
                              }}
                              options={[
                                { value: 'POINTS', label: 'Điểm thưởng' },
                                { value: 'VOUCHER', label: 'Voucher' },
                                { value: 'NONE', label: 'Không thưởng' },
                              ]}
                            />
                          </Form.Item>

                          {rewardType === 'POINTS' && (
                            <Form.Item name={[field.name, 'pointsAmount']} label="Điểm" rules={[{ required: true, type: 'number', min: 1, message: '>= 1' }]} style={{ width: 115 }}>
                              <InputNumber<number> min={1} precision={0} style={{ width: '100%' }} />
                            </Form.Item>
                          )}

                          {rewardType === 'VOUCHER' && (
                            <Form.Item name={[field.name, 'voucherId']} label="Voucher" rules={[{ required: true, message: 'Chọn voucher' }]} style={{ flex: 1.5, minWidth: 280 }}>
                              <Select
                                showSearch
                                optionFilterProp="label"
                                loading={vouchersLoading}
                                placeholder="Chọn voucher (ACTIVE / PAUSED / DRAFT)"
                                notFoundContent={vouchersLoading ? 'Đang tải voucher...' : vouchersError ? 'Không tải được danh sách voucher' : 'Không có voucher ACTIVE / PAUSED / DRAFT'}
                                labelRender={option => {
                                  const id = Number(option?.value);
                                  return renderVoucherPill(voucherMap.get(id), id);
                                }}
                                options={voucherOptions.map(v => {
                                  const meta = getVoucherStatusMeta(v.status);
                                  const codeText = v.code ? v.code : `#${v.id}`;
                                  return {
                                    value: v.id,
                                    label: `${codeText} ${v.name ?? ''} ${meta.label}`,
                                  };
                                })}
                                optionRender={opt => {
                                  const id = Number(opt.value);
                                  return renderVoucherPill(voucherMap.get(id), id);
                                }}
                              />
                            </Form.Item>
                          )}
                        </Space>

                        <Space style={{ display: 'flex', alignItems: 'center' }} wrap>
                          <Form.Item name={[field.name, 'quantity']} label="Số lượng" rules={[{ required: true, type: 'number', min: 0 }]} style={{ width: 115 }}>
                            <InputNumber<number> min={0} precision={0} style={{ width: '100%' }} />
                          </Form.Item>

                          <Form.Item name={[field.name, 'weight']} label="Trọng số" rules={[{ required: true, type: 'number', min: 1 }]} style={{ width: 115 }}>
                            <InputNumber<number> min={1} precision={0} style={{ width: '100%' }} />
                          </Form.Item>

                          <Form.Item name={[field.name, 'displayOrder']} label="Thứ tự" rules={[{ required: true, type: 'number', min: 0 }]} style={{ width: 100 }}>
                            <InputNumber<number> min={0} precision={0} style={{ width: '100%' }} />
                          </Form.Item>

                          <Form.Item name={[field.name, 'colorHex']} label="Màu ô" style={{ width: 95 }}>
                            <ColorPicker format="hex" value={currentItem?.colorHex || '#d97706'} onChange={(_, hex) => gameForm.setFieldValue(['items', field.name, 'colorHex'], hex)} />
                          </Form.Item>

                          <Form.Item name={[field.name, 'active']} label="Bật" valuePropName="checked">
                            <Switch />
                          </Form.Item>
                        </Space>
                      </Card>
                    );
                  })}
                </Space>
              </div>
            )}
          </Form.List>
        </Form>
      </Modal>
    </ServiceGate>
  );
}

export default QuestTab;
