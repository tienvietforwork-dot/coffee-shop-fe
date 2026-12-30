import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App as AntApp, ConfigProvider, Spin, message } from 'antd';
import type { AxiosError } from 'axios';
import { errorMessage } from '@/api/client';
import viVN from 'antd/locale/vi_VN';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';
import { GuestLayout } from '@/guest/GuestLayout';
import { MenuPage } from '@/guest/MenuPage';
import { HomePage } from '@/guest/HomePage';
import { CheckoutPage } from '@/guest/CheckoutPage';
import { OrderTrackingPage } from '@/guest/OrderTrackingPage';
import { PaymentResultPage } from '@/guest/PaymentResultPage';
import { MyOrdersPage } from '@/guest/MyOrdersPage';
import { TableEntryPage } from '@/guest/TableEntryPage';
import { FeedbackPage } from '@/guest/FeedbackPage';
import { AdminLayout } from '@/admin/AdminLayout';
import { LoginPage } from '@/admin/LoginPage';
import { AdminHome, Guard, RequireAdmin } from '@/admin/ProtectedRoute';
import { AccountPage } from '@/guest/AccountPage';
import { RealtimeProvider } from '@/admin/RealtimeProvider';
const DashboardPage = lazy(() => import('@/admin/pages/DashboardPage').then(m => ({ default: m.DashboardPage })));
const OrdersBoardPage = lazy(() => import('@/admin/pages/OrdersBoardPage').then(m => ({ default: m.OrdersBoardPage })));
const PosPage = lazy(() => import('@/admin/pages/PosPage').then(m => ({ default: m.PosPage })));
const ShipmentsPage = lazy(() => import('@/admin/pages/ShipmentsPage').then(m => ({ default: m.ShipmentsPage })));
const MyDeliveriesPage = lazy(() => import('@/admin/pages/MyDeliveriesPage').then(m => ({ default: m.MyDeliveriesPage })));
const SubscriptionsPage = lazy(() => import('@/admin/pages/SubscriptionsPage').then(m => ({ default: m.SubscriptionsPage })));
const IncidentsPage = lazy(() => import('@/admin/pages/IncidentsPage').then(m => ({ default: m.IncidentsPage })));
const CoffeesPage = lazy(() => import('@/admin/pages/CoffeesPage').then(m => ({ default: m.CoffeesPage })));
const CategoriesPage = lazy(() => import('@/admin/pages/CategoriesPage').then(m => ({ default: m.CategoriesPage })));
const MaterialsPage = lazy(() => import('@/admin/pages/MaterialsPage').then(m => ({ default: m.MaterialsPage })));
const CashShiftsPage = lazy(() => import('@/admin/pages/CashShiftsPage').then(m => ({ default: m.CashShiftsPage })));
const WorkShiftsPage = lazy(() => import('@/admin/pages/WorkShiftsPage').then(m => ({ default: m.WorkShiftsPage })));
const AuditLogsPage = lazy(() => import('@/admin/pages/AuditLogsPage').then(m => ({ default: m.AuditLogsPage })));
const PaymentReconciliationPage = lazy(() => import('@/admin/pages/PaymentReconciliationPage').then(m => ({ default: m.PaymentReconciliationPage })));
const InvoicesPage = lazy(() => import('@/admin/pages/InvoicesPage').then(m => ({ default: m.InvoicesPage })));
const NotificationsPage = lazy(() => import('@/admin/pages/NotificationsPage').then(m => ({ default: m.NotificationsPage })));
const ChatbotPage = lazy(() => import('@/admin/pages/ChatbotPage').then(m => ({ default: m.ChatbotPage })));
const TablesPage = lazy(() => import('@/admin/pages/TablesPage').then(m => ({ default: m.TablesPage })));
const StaffPage = lazy(() => import('@/admin/pages/StaffPage').then(m => ({ default: m.StaffPage })));
const RolesPage = lazy(() => import('@/admin/pages/RolesPage').then(m => ({ default: m.RolesPage })));
const UsersPage = lazy(() => import('@/admin/pages/UsersPage').then(m => ({ default: m.UsersPage })));
const CustomerAnalyticsPage = lazy(() => import('@/admin/pages/CustomerAnalyticsPage').then(m => ({ default: m.CustomerAnalyticsPage })));
const StatsPage = lazy(() => import('@/admin/pages/StatsPage').then(m => ({ default: m.StatsPage })));
const CustomerManagementPage = lazy(() => import('@/admin/pages/crm/CustomerManagementPage').then(m => ({ default: m.CustomerManagementPage })));
const InteractionsPage = lazy(() => import('@/admin/pages/crm/InteractionsPage').then(m => ({ default: m.InteractionsPage })));
const FeedbacksPage = lazy(() => import('@/admin/pages/crm/FeedbacksPage').then(m => ({ default: m.FeedbacksPage })));
const GroupsPage = lazy(() => import('@/admin/pages/crm/GroupsPage').then(m => ({ default: m.GroupsPage })));
const InsightsPage = lazy(() => import('@/admin/pages/crm/InsightsPage').then(m => ({ default: m.InsightsPage })));
const CampaignsPage = lazy(() => import('@/admin/pages/crm/CampaignsPage').then(m => ({ default: m.CampaignsPage })));
const ReferralsPage = lazy(() => import('@/admin/pages/crm/ReferralsPage').then(m => ({ default: m.ReferralsPage })));
const MerchandisingAnalyticsPage = lazy(() => import('@/admin/pages/MerchandisingAnalyticsPage').then(m => ({ default: m.MerchandisingAnalyticsPage })));
const MerchandisingSchedulePage = lazy(() => import('@/admin/pages/MerchandisingSchedulePage').then(m => ({ default: m.MerchandisingSchedulePage })));
const ProductPlacementPage = lazy(() => import('@/admin/pages/ProductPlacementPage').then(m => ({ default: m.ProductPlacementPage })));
const UpsellPage = lazy(() => import('@/admin/pages/UpsellPage').then(m => ({ default: m.UpsellPage })));
const ProductBundlesPage = lazy(() => import('@/admin/pages/ProductBundlesPage').then(m => ({ default: m.ProductBundlesPage })));
const PromotionsPage = lazy(() => import('@/admin/pages/promotions/PromotionsPage').then(m => ({ default: m.PromotionsPage })));
const VouchersPage = lazy(() => import('@/admin/pages/promotions/VouchersPage').then(m => ({ default: m.VouchersPage })));
const CampaignPage = lazy(() => import('@/admin/pages/promotions/CampaignPage').then(m => ({ default: m.CampaignPage })));
const QuestsPage = lazy(() => import('@/admin/pages/promotions/QuestsPage'));

dayjs.locale('vi');
const queryClient = new QueryClient({
  // Mọi lần tải dữ liệu thất bại (máy chủ tắt, 5xx, 403…) đều báo cho người dùng, kể cả trang không tự hiện lỗi.
  // Cùng nội dung lỗi chỉ hiện một thông báo; 401 đã có luồng đăng nhập lại; meta.silentError để trang tự xử lý.
  queryCache: new QueryCache({ onError: (err, query) => { if (query.meta?.silentError || (err as AxiosError)?.response?.status === 401) return; const text = errorMessage(err, 'Không tải được dữ liệu'); message.error({ content: text, key: `query-error:${text}`, duration: 5 }); }, }),
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 10_000 } },
});

const theme = {
  token: { colorPrimary: '#6f4e37', colorLink: '#8a5a3b', colorSuccess: '#43805a', colorWarning: '#c8873a', colorError: '#bd5b4c', colorText: '#2b211c', colorTextSecondary: '#817268', colorBorder: '#e7ddd2', colorBorderSecondary: '#eee7df', colorBgLayout: '#f7f4ef', colorBgContainer: '#fffdfa', borderRadius: 11, borderRadiusLG: 17, controlHeight: 40, fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif", },
  components: { Button: { borderRadius: 10, primaryShadow: '0 5px 12px rgba(111, 78, 55, 0.16)' }, Card: { borderRadiusLG: 17, bodyPadding: 20, headerHeight: 54, headerFontSize: 15 }, Table: { borderRadius: 12, headerBg: '#f8f5f1', headerColor: '#514239', rowHoverBg: '#fbf7f2', borderColor: '#eee6dd', cellPaddingBlock: 13, cellPaddingInline: 15 }, Modal: { borderRadiusLG: 17, titleFontSize: 18 }, Tabs: { inkBarColor: '#c8873a', itemSelectedColor: '#6f4e37', itemHoverColor: '#9a6947', itemActiveColor: '#4a2e20' }, },
};

export default function App() {
  return (
    <ConfigProvider theme={theme} locale={viVN}>
      <AntApp>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <Routes>
              {/* Guest ordering site – no login */}
              <Route element={<GuestLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/menu" element={<MenuPage />} />
                <Route path="/checkout" element={<CheckoutPage />} />
                <Route path="/order/:code" element={<OrderTrackingPage />} />
                <Route path="/payment/result" element={<PaymentResultPage />} />
                <Route path="/orders" element={<MyOrdersPage />} />
                <Route path="/feedback" element={<FeedbackPage />} />
                <Route path="/account" element={<AccountPage />} />
              </Route>
              <Route path="/t/:qr" element={<TableEntryPage />} />

              {/* Admin system */}
              <Route path="/admin/login" element={<LoginPage />} />
              <Route element={<RequireAdmin />}>
                <Route
                  element={ <RealtimeProvider> {' '} <AdminLayout />{' '} </RealtimeProvider> }>
                  <Route
                    element={ <Suspense fallback={ <div className="a-center"> {' '} <Spin />{' '} </div> }> {' '} <Outlet />{' '} </Suspense> }>
                    <Route path="/admin" element={ <AdminHome> {' '} <DashboardPage />{' '} </AdminHome> } />
                    <Route path="/admin/orders" element={ <Guard perm="orders"> {' '} <OrdersBoardPage />{' '} </Guard> } />{' '}
                    <Route path="/admin/pos" element={ <Guard perm="pos"> {' '} <PosPage />{' '} </Guard> } />
                    <Route path="/admin/shipments" element={ <Guard perm="shipments"> {' '} <ShipmentsPage />{' '} </Guard> } />
                    <Route path="/admin/my-deliveries" element={ <Guard perm="my-deliveries"> {' '} <MyDeliveriesPage />{' '} </Guard> } />
                    <Route path="/admin/delivery-schedule" element={<Navigate to="/admin/orders" replace />} />
                    <Route path="/admin/subscriptions" element={ <Guard perm="subscriptions"> {' '} <SubscriptionsPage />{' '} </Guard> } />
                    <Route path="/admin/incidents" element={ <Guard perm="incidents"> {' '} <IncidentsPage />{' '} </Guard> } />
                    <Route path="/admin/merchandising-analytics" element={ <Guard perm="stats"> {' '} <MerchandisingAnalyticsPage />{' '} </Guard> } />
                    <Route path="/admin/merchandising-schedule" element={ <Guard perm="menu"> {' '} <MerchandisingSchedulePage />{' '} </Guard> } />
                    <Route path="/admin/product-placement" element={ <Guard perm="menu"> {' '} <ProductPlacementPage />{' '} </Guard> } />
                    <Route path="/admin/recommendation" element={<Navigate to="/admin/upsell" replace />} />
                    <Route path="/admin/upsell" element={ <Guard perm="menu"> {' '} <UpsellPage />{' '} </Guard> } />
                    <Route path="/admin/cross-sell" element={<Navigate to="/admin" replace />} />
                    <Route path="/admin/product-bundles" element={ <Guard perm="menu"> {' '} <ProductBundlesPage />{' '} </Guard> } />
                    <Route path="/admin/coffees" element={ <Guard perm="menu"> {' '} <CoffeesPage />{' '} </Guard> } />
                    <Route path="/admin/categories" element={ <Guard perm="categories"> {' '} <CategoriesPage />{' '} </Guard> } />
                    <Route path="/admin/materials" element={ <Guard perm="materials"> {' '} <MaterialsPage />{' '} </Guard> } />
                    <Route path="/admin/cash-shifts" element={ <Guard perm="cash-shifts"> {' '} <CashShiftsPage />{' '} </Guard> } />
                    <Route path="/admin/work-shifts" element={ <Guard perm="work-shifts"> {' '} <WorkShiftsPage />{' '} </Guard> } />
                    <Route path="/admin/audit-logs" element={ <Guard perm="audit-logs"> {' '} <AuditLogsPage />{' '} </Guard> } />
                    <Route path="/admin/payment-reconciliation" element={ <Guard perm="payment-reconciliation"> {' '} <PaymentReconciliationPage />{' '} </Guard> } />
                    <Route path="/admin/delivery-zones" element={<Navigate to="/admin/shipments?tab=fee" replace />} />
                    <Route path="/admin/invoices" element={ <Guard perm="invoices"> {' '} <InvoicesPage />{' '} </Guard> } />
                    <Route path="/admin/notifications" element={ <Guard perm="notifications"> {' '} <NotificationsPage />{' '} </Guard> } />
                    <Route path="/admin/chatbot" element={ <Guard perm="chatbot"> {' '} <ChatbotPage />{' '} </Guard> } />
                    <Route path="/admin/tables" element={ <Guard perm="tables"> {' '} <TablesPage />{' '} </Guard> } />
                    <Route path="/admin/crm/customers" element={ <Guard perm="crm.customers"> {' '} <CustomerManagementPage />{' '} </Guard> } />
                    <Route path="/admin/crm/customer-quality" element={ <Guard perm="crm.customers"> {' '} <CustomerManagementPage legacyQualityRoute />{' '} </Guard> } />
                    <Route path="/admin/crm/interactions" element={ <Guard perm="crm.interactions"> {' '} <InteractionsPage />{' '} </Guard> } />
                    <Route path="/admin/crm/feedbacks" element={ <Guard perm="crm.feedbacks"> {' '} <FeedbacksPage />{' '} </Guard> } />
                    <Route path="/admin/crm/groups" element={ <Guard perm="crm.groups"> {' '} <GroupsPage />{' '} </Guard> } />
                    <Route path="/admin/crm/insights" element={ <Guard perm="crm.insights"> {' '} <InsightsPage />{' '} </Guard> } />
                    <Route path="/admin/crm/campaigns" element={ <Guard perm="crm.groups"> <CampaignsPage /> </Guard> } />
                    <Route path="/admin/crm/referrals" element={ <Guard perm="crm.groups"> {' '} <ReferralsPage />{' '} </Guard> } />
                    <Route path="/admin/promotions" element={ <Guard perm="promotions"> {' '} <PromotionsPage />{' '} </Guard> } />
                    <Route path="/admin/vouchers" element={ <Guard perm="vouchers"> {' '} <VouchersPage />{' '} </Guard> } />
                    <Route path="/admin/vouchers/voucher-detail" element={ <Guard perm="vouchers"> {' '} <VouchersPage />{' '} </Guard> } />
                    <Route path="/admin/vouchers/voucher-bundles" element={ <Guard perm="vouchers"> {' '} <VouchersPage />{' '} </Guard> } />
                    <Route path="/admin/quests/voucher-templates" element={ <Guard perm="vouchers"> {' '} <CampaignPage />{' '} </Guard> } />
                    <Route path="/admin/vouchers/analytics" element={ <Guard perm="vouchers"> {' '} <VouchersPage />{' '} </Guard> } />
                    <Route path="/admin/promotions/analytics" element={ <Guard perm="promotions.analytics"> {' '} <PromotionsPage />{' '} </Guard> } />
                    <Route path="/admin/campaigns" element={ <Guard perm="promotions"> <CampaignPage /> </Guard> } />
                    <Route path="/admin/campaigns/analytics" element={ <Guard perm="promotions.analytics"> <CampaignPage /> </Guard> } />
                    <Route path="/admin/quests" element={ <Guard perm="vouchers"> <QuestsPage /> </Guard> } />
                    <Route path="/admin/quests/mini-games" element={ <Guard perm="vouchers"> <QuestsPage /> </Guard> } />
                    <Route path="/admin/stats" element={ <Guard perm="stats"> {' '} <StatsPage />{' '} </Guard> } />
                    <Route path="/admin/stats/customers" element={ <Guard perm="stats"> {' '} <CustomerAnalyticsPage />{' '} </Guard> } />
                    <Route path="/admin/staff" element={ <Guard perm="staff"> {' '} <StaffPage />{' '} </Guard> } />
                    <Route path="/admin/users" element={ <Guard perm="users"> {' '} <UsersPage />{' '} </Guard> } />
                    <Route path="/admin/roles" element={ <Guard perm="roles"> {' '} <RolesPage />{' '} </Guard> } />
                  </Route>
                </Route>
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </QueryClientProvider>
      </AntApp>
    </ConfigProvider>
  );
}
