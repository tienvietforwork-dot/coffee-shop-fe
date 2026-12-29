import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Avatar, Badge, Button, Dropdown, Grid, Input, Layout, Menu, Tag, Tooltip, type MenuProps } from 'antd';
import {
  DashboardOutlined,
  ProfileOutlined,
  ShopOutlined,
  CarOutlined,
  WarningOutlined,
  CoffeeOutlined,
  AppstoreOutlined,
  ExperimentOutlined,
  TableOutlined,
  TeamOutlined,
  UserOutlined,
  IdcardOutlined,
  MessageOutlined,
  CommentOutlined,
  ClusterOutlined,
  BarChartOutlined,
  GiftOutlined,
  TagsOutlined,
  FundOutlined,
  LineChartOutlined,
  LogoutOutlined,
  ArrowLeftOutlined,
  SafetyCertificateOutlined,
  KeyOutlined,
  StarOutlined,
  SwapOutlined,
  DollarOutlined,
  ScheduleOutlined,
  FileSearchOutlined,
  CreditCardOutlined,
  FileTextOutlined,
  NotificationOutlined,
  SearchOutlined,
  NodeIndexOutlined,
  SyncOutlined,
  RobotOutlined,
  RocketOutlined,
  CarryOutOutlined,
} from '@ant-design/icons';
import type { ReactNode } from 'react';
import { useAuthStore } from '@/store/authStore';
import { P, ROLE_LABEL, usePerm } from '@/lib/perm';
import { useRealtime } from './RealtimeProvider';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { AttendanceButton } from './components/AttendanceButton';

const { Sider, Header, Content } = Layout;
type MenuItem = Required<MenuProps>['items'][number];

interface Entry {
  key: string;
  icon: ReactNode;
  label: string;
  perm: string;
  children?: Entry[];
}

const GROUPS: { label: string; icon: ReactNode; items: Entry[] }[] = [
  {
    label: '',
    icon: null,
    items: [{ key: '/admin', icon: <DashboardOutlined />, label: 'Tổng quan', perm: P.DASHBOARD }],
  },
  {
    label: 'Bán hàng & vận hành',
    icon: <ShopOutlined />,
    items: [
      { key: '/admin/orders', icon: <ProfileOutlined />, label: 'Điều phối đơn hàng', perm: P.ORDERS },
      { key: '/admin/pos', icon: <ShopOutlined />, label: 'Order tại quầy', perm: P.POS },
      { key: '/admin/cash-shifts', icon: <DollarOutlined />, label: 'Ca thu ngân', perm: P.CASH_SHIFTS },
      { key: '/admin/payment-reconciliation', icon: <CreditCardOutlined />, label: 'Đối soát thanh toán', perm: P.PAYMENT_RECONCILIATION },
      { key: '/admin/invoices', icon: <FileTextOutlined />, label: 'Hóa đơn điện tử', perm: P.INVOICES },
      { key: '/admin/shipments', icon: <CarOutlined />, label: 'Giao hàng', perm: P.SHIPMENTS },
      { key: '/admin/my-deliveries', icon: <NodeIndexOutlined />, label: 'Đơn giao của tôi', perm: P.MY_DELIVERIES },
      { key: '/admin/subscriptions', icon: <SyncOutlined />, label: 'Gói giao định kỳ', perm: P.SUBSCRIPTIONS },
      { key: '/admin/incidents', icon: <WarningOutlined />, label: 'Sự cố đơn hàng', perm: P.INCIDENTS },
      { key: '/admin/notifications', icon: <NotificationOutlined />, label: 'Thông báo Zalo / SMS / Email', perm: P.NOTIFICATIONS },
      { key: '/admin/chatbot', icon: <RobotOutlined />, label: 'Chatbot', perm: P.CHATBOT },
      { key: '/admin/tables', icon: <TableOutlined />, label: 'Bàn & mã QR', perm: P.TABLES },
    ],
  },
  {
    label: 'Thực đơn',
    icon: <CoffeeOutlined />,
    items: [
      { key: '/admin/coffees', icon: <CoffeeOutlined />, label: 'Cà phê & công thức', perm: P.MENU },
      { key: '/admin/materials', icon: <ExperimentOutlined />, label: 'Nguyên liệu', perm: P.MATERIALS },
      { key: '/admin/categories', icon: <AppstoreOutlined />, label: 'Danh mục', perm: P.CATEGORIES },
    ],
  },
  {
    label: 'Khách hàng',
    icon: <TeamOutlined />,
    items: [
      { key: '/admin/crm/customers', icon: <IdcardOutlined />, label: 'Hồ sơ khách hàng', perm: P.CRM_CUSTOMERS },
      { key: '/admin/crm/interactions', icon: <MessageOutlined />, label: 'Tương tác & chăm sóc', perm: P.CRM_INTERACTIONS },
      { key: '/admin/crm/feedbacks', icon: <CommentOutlined />, label: 'Phản hồi & khiếu nại', perm: P.CRM_FEEDBACKS },
      { key: '/admin/crm/groups', icon: <ClusterOutlined />, label: 'Nhóm khách hàng', perm: P.CRM_GROUPS },
      { key: '/admin/crm/insights', icon: <BarChartOutlined />, label: 'Phân tích khách hàng', perm: P.CRM_INSIGHTS },
      { key: '/admin/crm/referrals', icon: <GiftOutlined />, label: 'Giới thiệu khách hàng', perm: P.CRM_GROUPS },
      { key: '/admin/crm/campaigns', icon: <MessageOutlined />, label: 'Chiến dịch chăm sóc', perm: P.CRM_GROUPS },
    ],
  },
  {
    label: 'Khuyến mãi',
    icon: <GiftOutlined />,
    items: [
      { key: '/admin/promotions', icon: <GiftOutlined />, label: 'Đợt giảm giá', perm: P.PROMOTIONS },
      { key: '/admin/vouchers', icon: <TagsOutlined />, label: 'Voucher', perm: P.VOUCHERS },
      { key: '/admin/campaigns', icon: <RocketOutlined />, label: 'Chiến dịch', perm: P.PROMOTIONS },
      { key: '/admin/quests', icon: <CarryOutOutlined />, label: 'Nhiệm vụ & MiniGames', perm: P.VOUCHERS},
      { key: '/admin/product-placement', icon: <StarOutlined />, label: 'Trưng bày sản phẩm', perm: P.MENU },
      { key: '/admin/merchandising-analytics', icon: <BarChartOutlined />, label: 'Merchandising Analytics', perm: P.STATS },
      { key: '/admin/merchandising-schedule', icon: <StarOutlined />, label: 'Lịch trưng bày', perm: P.MENU },
      { key: '/admin/upsell', icon: <SwapOutlined />, label: 'Gợi ý sản phẩm', perm: P.MENU },
      { key: '/admin/product-bundles', icon: <GiftOutlined />, label: 'Combo sản phẩm', perm: P.MENU },
    ],
  },
  {
    label: 'Thống kê & hệ thống',
    icon: <LineChartOutlined />,
    items: [
      { key: '/admin/stats', icon: <LineChartOutlined />, label: 'Thống kê doanh thu', perm: P.STATS },
      { key: '/admin/staff', icon: <TeamOutlined />, label: 'Nhân viên', perm: P.STAFF },
      { key: '/admin/work-shifts', icon: <ScheduleOutlined />, label: 'Phân ca & chấm công', perm: P.WORK_SHIFTS },
      { key: '/admin/users', icon: <UserOutlined />, label: 'Tài khoản', perm: P.USERS },
      { key: '/admin/roles', icon: <SafetyCertificateOutlined />, label: 'Phân quyền', perm: P.ROLES },
      { key: '/admin/audit-logs', icon: <FileSearchOutlined />, label: 'Nhật ký thao tác', perm: P.AUDIT_LOGS },
    ],
  },
];

// Bo dau tieng Viet de tim "phan quyen" van ra "Phân quyền"
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const groupKey = (label: string) => `group:${label}`;
const allowedEntries = (entries: Entry[], can: (permission: string) => boolean): Entry[] =>
  entries.flatMap(entry => {
    const children = entry.children ? allowedEntries(entry.children, can) : undefined;
    return can(entry.perm) && (!entry.children || children!.length > 0) ? [{ ...entry, children }] : [];
  });
const matchingEntries = (entries: Entry[], query: string): Entry[] =>
  entries.flatMap(entry => {
    if (fold(entry.label).includes(query)) return [entry];
    if (!entry.children) return [];
    const children = matchingEntries(entry.children, query);
    return children.length ? [{ ...entry, children }] : [];
  });
const flattenEntries = (entries: Entry[]): Entry[] => entries.flatMap(entry => (entry.children ? flattenEntries(entry.children) : [entry]));
const nestedMenuKeys = (entries: Entry[]): string[] => entries.flatMap(entry => (entry.children ? [entry.key, ...nestedMenuKeys(entry.children)] : []));
const toMenuItems = (entries: Entry[]): MenuItem[] => entries.map(({ key, icon, label, children }) => ({ key, icon, label, ...(children ? { children: toMenuItems(children) } : {}) }));

export function AdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const { can } = usePerm();
  const { connected } = useRealtime();
  const screens = Grid.useBreakpoint();
  const [collapsed, setCollapsed] = useState(false);
  const [pwdOpen, setPwdOpen] = useState(false);
  const [filter, setFilter] = useState('');

  // Menu = only the screens this account has a permission for
  const groups = GROUPS.map(g => ({ ...g, items: allowedEntries(g.items, can) })).filter(g => g.items.length);

  // Loc menu theo tu khoa (khong phan biet dau); khop ten nhom thi giu ca nhom
  const q = fold(filter.trim());
  const shown = q ? groups.map(g => ({ ...g, items: fold(g.label).includes(q) ? g.items : matchingEntries(g.items, q) })).filter(g => g.items.length) : groups;
  // Moi nhom la mot submenu thu gon / mo rong duoc
  const items = shown.flatMap<MenuItem>(g => {
    const children = toMenuItems(g.items);
    return g.label ? [{ key: groupKey(g.label), icon: g.icon, label: g.label, children }] : children;
  });
  const keys = groups.flatMap(g => flattenEntries(g.items).map(i => i.key));
  const selected = keys.filter(k => location.pathname === k || (k !== '/admin' && location.pathname.startsWith(k + '/'))).sort((a, b) => b.length - a.length)[0] ?? '/admin';

  // Nhom dang mo: mac dinh mo nhom chua man hinh hien tai; khi dang loc thi mo het nhom khop
  const currentGroup = groups.find(g => g.label && flattenEntries(g.items).some(i => i.key === selected))?.label;
  const [openKeys, setOpenKeys] = useState<string[]>(currentGroup ? [groupKey(currentGroup)] : []);
  useEffect(() => {
    setOpenKeys(prev => [...new Set([...prev, ...(currentGroup ? [groupKey(currentGroup)] : [])])]);
  }, [currentGroup, selected]);
  const menuOpenKeys = q ? shown.flatMap(g => [...(g.label ? [groupKey(g.label)] : []), ...nestedMenuKeys(g.items)]) : openKeys;

  // Cuon menu toi muc dang mo (vd. vao thang /admin/roles)
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const box = scrollRef.current;
      const item = box?.querySelector<HTMLElement>('.ant-menu-item-selected');
      if (!box || !item) return;
      const top = item.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
      if (top < box.scrollTop || top + item.offsetHeight > box.scrollTop + box.clientHeight) {
        box.scrollTop = top - (box.clientHeight - item.offsetHeight) / 2;
      }
    });
    return () => cancelAnimationFrame(id);
  }, [selected, collapsed]);

  return (
    <Layout className="admin" style={{ minHeight: '100vh' }}>
      <Sider width={240} theme="light" collapsible collapsed={collapsed} onCollapse={setCollapsed} breakpoint="lg" collapsedWidth={screens.md ? 64 : 0} className="a-sider">
        <Link to="/admin" className="a-brand">
          <span>☕</span>
          {!collapsed && <b>Coffeeholic</b>}
        </Link>
        {!collapsed && (
          <div className="a-menu-filter">
            <Input
              allowClear
              size="small"
              prefix={<SearchOutlined />}
              placeholder="Tìm chức năng…"
              value={filter}
              onChange={e => setFilter(e.target.value)}
              onKeyDown={e => {
                // Enter -> mo chuc nang dau tien khop
                const first = shown[0]?.items.flatMap(entry => flattenEntries([entry]))[0];
                if (e.key === 'Enter' && q && first) {
                  navigate(first.key);
                  setFilter('');
                }
              }}
            />
          </div>
        )}
        <div className="a-menu-scroll" ref={scrollRef}>
          <Menu
            mode="inline"
            inlineIndent={14}
            selectedKeys={[selected]}
            items={items}
            onClick={e => navigate(e.key)}
            {...(collapsed
              ? {}
              : {
                  openKeys: menuOpenKeys,
                  onOpenChange: (k: string[]) => {
                    if (!q) setOpenKeys(k);
                  },
                })}
          />
          {!items.length && <div className="a-menu-empty">Không có chức năng phù hợp</div>}
        </div>
      </Sider>
      <Layout>
        <Header className="a-header">
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/')}>
            {screens.sm && 'Trang gọi món'}
          </Button>
          <div className="a-header-right">
            {user?.staffId && <AttendanceButton />}
            <Tooltip title={connected ? 'Đang nhận thông báo realtime' : 'Mất kết nối realtime'}>
              <Badge status={connected ? 'success' : 'default'} text={screens.sm ? (connected ? 'Trực tuyến' : 'Ngoại tuyến') : ''} />
            </Tooltip>
            <Dropdown
              menu={{
                items: [
                  { key: 'pwd', icon: <KeyOutlined />, label: 'Đổi mật khẩu' },
                  { key: 'logout', icon: <LogoutOutlined />, label: 'Đăng xuất' },
                ],
                onClick: e => {
                  if (e.key === 'pwd') setPwdOpen(true);
                  else {
                    logout();
                    navigate('/admin/login');
                  }
                },
              }}>
              <span className="a-user">
                <Avatar style={{ background: '#6f4e37' }}>{(user?.fullName || user?.username || '?')[0].toUpperCase()}</Avatar>
                {screens.sm && (
                  <span>
                    {user?.fullName || user?.username}
                    <small>{user?.roles.map(r => ROLE_LABEL[r]?.text ?? r).join(', ')}</small>
                  </span>
                )}
                {!screens.sm && user?.roles[0] && <Tag>{ROLE_LABEL[user.roles[0]]?.text}</Tag>}
              </span>
            </Dropdown>
          </div>
        </Header>
        <Content className="a-content">
          <Outlet />
        </Content>
      </Layout>
      <ChangePasswordModal open={pwdOpen} onClose={() => setPwdOpen(false)} />
    </Layout>
  );
}
