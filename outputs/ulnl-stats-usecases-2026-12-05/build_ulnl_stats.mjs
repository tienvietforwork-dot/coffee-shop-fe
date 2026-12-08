import fs from 'node:fs/promises';
import { SpreadsheetFile, Workbook } from '@oai/artifact-tool';

const outDir = 'C:/dev/coffee-shop-fe/outputs/ulnl-stats-usecases-2026-12-05';
const outPath = `${outDir}/ULNL_Usecase_App_Stats.xlsx`;
const additionsOutPath = `${outDir}/ULNL_Usecase_App_Stats_Chi_Phan_Bo_Sung.xlsx`;
const nextAdditionsOutPath = `${outDir}/ULNL_Usecase_App_Stats_Bo_Sung_Tiep.xlsx`;
const previewPath = `${outDir}/preview_usecases.png`;
const previewNotesPath = `${outDir}/preview_notes.png`;
const additionsPreviewPath = `${outDir}/preview_added_usecases.png`;
const nextAdditionsPreviewPath = `${outDir}/preview_added_next_usecases.png`;
const owner = 'Nguyễn Ngọc Doanh';
const headers = [
  'Tên Usecase / Chức năng', 'Actor/Role', 'Read', 'Search', 'Create', 'Update', 'Delete',
  'Độ phức tạp UI', 'Số Bảng DB', 'Job ngầm', '3rd Party API', 'Media/Export',
  'Người Phụ Trách', 'Effort Chốt (Giờ)',
];

const useCases = [];
const addedUseCases = [];
const recentlyAddedUseCases = [];
function add(name, actor, crud, ui, db, extras = {}) {
  const row = [
    name, actor,
    Boolean(crud.includes('R')), Boolean(crud.includes('S')),
    Boolean(crud.includes('C')), Boolean(crud.includes('U')), Boolean(crud.includes('D')),
    ui, db, Boolean(extras.job), Boolean(extras.thirdParty), Boolean(extras.media), owner, null,
  ];
  useCases.push(row);
  if (extras.added && !extras.addedNow) addedUseCases.push(row);
  if (extras.addedNow) recentlyAddedUseCases.push(row);
}

// Store statistics dashboard
add('[Thống kê] Xem KPI tổng quan đơn hoàn tất, doanh thu, giá trị trung bình, khách mua, giảm giá và tỷ lệ hủy; chọn nhanh kỳ 7, 30, 90 hoặc 180 ngày', 'Quản lý', 'R', 'Trung bình', '2-3 Bảng', { added: true, addedNow: true });
add('[Thống kê] Xem xu hướng doanh thu theo ngày, tuần hoặc tháng trong khoảng đã chọn', 'Quản lý', 'RS', 'Trung bình', '2-3 Bảng', { added: true, addedNow: true });
add('[Thống kê] Lọc số liệu đơn hàng theo kênh bán và loại đơn', 'Quản lý', 'RS', 'Trung bình', '2-3 Bảng', { added: true, addedNow: true });
add('[Thống kê] Xem tỷ trọng số đơn và doanh thu theo từng kênh bán', 'Quản lý', 'RS', 'Trung bình', '2-3 Bảng', { added: true, addedNow: true });
add('[Thống kê] Xem số đơn theo giờ để nhận biết khung giờ cao điểm', 'Quản lý', 'RS', 'Trung bình', '2-3 Bảng', { added: true, addedNow: true });
add('[Thống kê] Xem cà phê bán chạy theo danh mục trong khoảng ngày', 'Quản lý', 'RS', 'Trung bình', '2-3 Bảng', { added: true, addedNow: true });
add('[Thống kê] Chọn số lượng món bán chạy cần xem từ Top 10 đến Top 100', 'Quản lý', 'RS', 'Chuẩn', '2-3 Bảng', { added: true, addedNow: true });
add('[Thống kê] Tìm và sắp xếp danh sách cà phê bán chạy theo tên, số ly hoặc doanh thu', 'Quản lý', 'RS', 'Trung bình', '2-3 Bảng', { added: true, addedNow: true });
add('[Thống kê] Xuất báo cáo tổng quan, doanh thu, kênh bán, giờ cao điểm và món bán chạy ra CSV', 'Quản lý', 'R', 'Trung bình', '2-3 Bảng', { media: true, added: true, addedNow: true });

// Customer analytics
add('[Customer Analytics] Xem tổng quan đơn hoàn tất, doanh thu khách định danh và giá trị trung bình', 'Quản lý', 'RS', 'Trung bình', '> 5 Bảng');
add('[Customer Analytics] Phân tích xu hướng số đơn, khách mua, doanh thu và giá trị đơn theo tháng', 'Quản lý', 'RS', 'Phức tạp', '> 5 Bảng');
add('[Customer Analytics] Xem danh sách tối đa 500 khách có chi tiêu cao nhất', 'Quản lý', 'RS', 'Trung bình', '> 5 Bảng');
add('[Customer Analytics] So sánh số thành viên, khách mua, đơn và doanh thu giữa các nhóm CRM', 'Quản lý', 'RS', 'Phức tạp', '> 5 Bảng');
add('[Customer Analytics] Theo dõi khách đăng ký mới và khách mới đã phát sinh mua theo tháng', 'Quản lý', 'RS', 'Phức tạp', '> 5 Bảng');
add('[Customer Analytics] Lọc báo cáo khách hàng theo khoảng ngày', 'Quản lý', 'RS', 'Chuẩn', '> 5 Bảng');
add('[Customer Analytics] Xuất báo cáo khách hàng theo khoảng ngày ra CSV', 'Quản lý', 'RS', 'Chuẩn', '> 5 Bảng', { media: true });
add('[Customer Analytics] Tìm khách trong danh sách chi tiêu theo tên hoặc số điện thoại', 'Quản lý', 'RS', 'Chuẩn', '> 5 Bảng');
add('[Customer Analytics] Tìm nhóm CRM theo tên nhóm', 'Quản lý', 'RS', 'Chuẩn', '> 5 Bảng');
add('[Customer Analytics] Chọn nhanh khoảng thống kê 7, 30, 90 hoặc 180 ngày', 'Quản lý', 'RS', 'Chuẩn', '> 5 Bảng', { added: true });
add('[Customer Analytics] Chọn số khách chi tiêu cao cần hiển thị', 'Quản lý', 'RS', 'Chuẩn', '> 5 Bảng', { added: true });
add('[Customer Analytics] Sắp xếp khách theo tên, đơn, tổng chi, chi tiêu trung bình và ngày mua gần nhất', 'Quản lý', 'RS', 'Chuẩn', '> 5 Bảng', { added: true });
add('[Customer Analytics] Sắp xếp nhóm CRM theo thành viên, khách mua, đơn, doanh thu và giá trị trung bình', 'Quản lý', 'RS', 'Chuẩn', '> 5 Bảng', { added: true });
add('[Customer Analytics] Sắp xếp bảng xu hướng và tăng trưởng theo tháng hoặc chỉ số', 'Quản lý', 'RS', 'Chuẩn', '> 5 Bảng', { added: true });
add('[Customer Analytics] So sánh KPI khách hàng với kỳ liền trước có cùng số ngày', 'Quản lý', 'RS', 'Trung bình', '> 5 Bảng', { added: true, addedNow: true });
add('[Customer Analytics] Lọc danh sách khách chi tiêu theo số đơn tối thiểu', 'Quản lý', 'RS', 'Trung bình', '> 5 Bảng', { added: true, addedNow: true });
add('[Customer Analytics] Lọc danh sách khách theo khoảng tổng chi tiêu', 'Quản lý', 'RS', 'Trung bình', '> 5 Bảng', { added: true, addedNow: true });
add('[Customer Analytics] Lọc khách có lần mua gần nhất trong 7, 30 hoặc 90 ngày cuối của kỳ', 'Quản lý', 'RS', 'Trung bình', '> 5 Bảng', { added: true, addedNow: true });
add('[Customer Analytics] Chọn chỉ số doanh thu, số đơn, thành viên hoặc khách mua để so sánh nhóm CRM', 'Quản lý', 'RS', 'Trung bình', '> 5 Bảng', { added: true, addedNow: true });
add('[Customer Analytics] Xem tỷ lệ khách đăng ký mới đã phát sinh mua theo tháng', 'Quản lý', 'RS', 'Trung bình', '> 5 Bảng', { added: true, addedNow: true });
add('[Customer Analytics] Xuất danh sách khách theo kết quả tìm kiếm và bộ lọc đang áp dụng', 'Quản lý', 'R', 'Trung bình', '> 5 Bảng', { media: true, added: true, addedNow: true });

// Merchandising analytics
add('[Merchandising Analytics] Xem số đơn hoàn tất, doanh thu đơn hoàn tất và AOV', 'Quản lý', 'RS', 'Trung bình', '> 5 Bảng');
add('[Merchandising Analytics] Phân tích sản phẩm theo số lượng bán, số đơn và doanh thu dòng sản phẩm', 'Quản lý', 'RS', 'Phức tạp', '> 5 Bảng');
add('[Merchandising Analytics] Phân tích combo theo số lượng bán và doanh thu', 'Quản lý', 'RS', 'Trung bình', '> 5 Bảng');
add('[Merchandising Analytics] Phân tích gợi ý sản phẩm theo lượt hiển thị, lượt khách chọn và tỷ lệ chọn', 'Quản lý', 'RS', 'Trung bình', '> 5 Bảng');
add('[Merchandising Analytics] Phân tích recommendation theo lượt hiển thị, click, thêm giỏ và CTR', 'Quản lý', 'RS', 'Trung bình', '> 5 Bảng');
add('[Merchandising Analytics] Lọc báo cáo merchandising theo khoảng ngày', 'Quản lý', 'RS', 'Chuẩn', '> 5 Bảng');
add('[Merchandising Analytics] Xuất báo cáo merchandising ra CSV', 'Quản lý', 'RS', 'Chuẩn', '> 5 Bảng', { media: true });
add('[Merchandising Analytics] Tìm trong báo cáo sản phẩm, combo và gợi ý sản phẩm', 'Quản lý', 'RS', 'Chuẩn', '> 5 Bảng');
add('[Merchandising Analytics] Chọn nhanh khoảng thống kê 7, 30, 90 hoặc 180 ngày', 'Quản lý', 'RS', 'Chuẩn', '> 5 Bảng', { added: true });
add('[Merchandising Analytics] Sắp xếp sản phẩm, combo và quy tắc gợi ý theo tên hoặc chỉ số', 'Quản lý', 'RS', 'Chuẩn', '> 5 Bảng', { added: true });
add('[Merchandising Analytics] Chọn số dòng hiển thị trong các bảng báo cáo', 'Quản lý', 'RS', 'Chuẩn', '> 5 Bảng', { added: true });
add('[Merchandising Analytics] So sánh đơn hoàn tất, doanh thu và AOV với kỳ liền trước cùng độ dài', 'Quản lý', 'RS', 'Trung bình', '> 5 Bảng', { added: true, addedNow: true });
add('[Merchandising Analytics] Lọc sản phẩm và combo theo số lượng bán tối thiểu', 'Quản lý', 'RS', 'Trung bình', '> 5 Bảng', { added: true, addedNow: true });
add('[Merchandising Analytics] Lọc quy tắc gợi ý theo lượt hiển thị tối thiểu', 'Quản lý', 'RS', 'Trung bình', '> 5 Bảng', { addedNow: true });
add('[Merchandising Analytics] Lọc quy tắc gợi ý theo lượt khách chọn hoặc click tối thiểu', 'Quản lý', 'RS', 'Trung bình', '> 5 Bảng', { addedNow: true });
add('[Merchandising Analytics] Chọn lượt hiển thị, lượt click hoặc lượt thêm giỏ để xem biểu đồ quy tắc recommendation', 'Quản lý', 'RS', 'Trung bình', '> 5 Bảng', { added: true, addedNow: true });
add('[Merchandising Analytics] Xuất riêng các dòng báo cáo khớp với tìm kiếm và bộ lọc hiện tại', 'Quản lý', 'R', 'Trung bình', '> 5 Bảng', { media: true, added: true, addedNow: true });

// Product placement
add('[Trưng bày sản phẩm] Xem danh sách cấu hình, khu vực, thứ tự và trạng thái hiển thị', 'Quản lý', 'R', 'Trung bình', '2-3 Bảng');
add('[Trưng bày sản phẩm] Tải danh sách sản phẩm và danh mục để cấu hình vị trí trưng bày', 'Quản lý', 'RS', 'Chuẩn', '2-3 Bảng');
add('[Trưng bày sản phẩm] Xem gợi ý trưng bày theo khu vực từ dữ liệu sản phẩm bán chạy/mới', 'Quản lý', 'RS', 'Trung bình', '2-3 Bảng');
add('[Trưng bày sản phẩm] Tạo cấu hình sản phẩm, khu vực, danh mục, tiêu đề, thứ tự và trạng thái bật/tắt', 'Quản lý', 'RC', 'Trung bình', '2-3 Bảng');
add('[Trưng bày sản phẩm] Chỉnh sửa cấu hình trưng bày khi chưa công bố', 'Quản lý', 'RU', 'Trung bình', '2-3 Bảng');
add('[Trưng bày sản phẩm] Công bố cấu hình sản phẩm ra thực đơn khách hàng', 'Quản lý', 'RU', 'Chuẩn', '2-3 Bảng');
add('[Trưng bày sản phẩm] Thu hồi cấu hình đã công bố', 'Quản lý', 'RU', 'Chuẩn', '2-3 Bảng');
add('[Trưng bày sản phẩm] Xóa cấu hình trưng bày', 'Quản lý', 'RD', 'Chuẩn', '2-3 Bảng');
add('[Trưng bày sản phẩm] Khách xem các sản phẩm đang được công bố theo khu vực trên thực đơn', 'Khách hàng', 'R', 'Trung bình', '2-3 Bảng');
add('[Trưng bày sản phẩm] Tìm và lọc cấu hình theo sản phẩm, danh mục, khu vực và trạng thái', 'Quản lý', 'RS', 'Trung bình', '2-3 Bảng');

// Merchandising schedule
add('[Lịch trưng bày] Xem danh sách lịch, trạng thái và thông tin áp dụng', 'Quản lý', 'R', 'Trung bình', '2-3 Bảng');
add('[Lịch trưng bày] Tạo lịch cho sản phẩm/combo theo khu vực, khung giờ, thời gian và ngày áp dụng; kiểm tra xung đột', 'Quản lý', 'RC', 'Phức tạp', '2-3 Bảng');
add('[Lịch trưng bày] Chỉnh sửa lịch chưa công bố và kiểm tra lại xung đột', 'Quản lý', 'RU', 'Phức tạp', '2-3 Bảng');
add('[Lịch trưng bày] Xem trước nội dung lịch trưng bày', 'Quản lý', 'R', 'Trung bình', '2-3 Bảng');
add('[Lịch trưng bày] Công bố lịch trưng bày', 'Quản lý', 'RU', 'Chuẩn', '2-3 Bảng');
add('[Lịch trưng bày] Thu hồi lịch đã công bố', 'Quản lý', 'RU', 'Chuẩn', '2-3 Bảng');
add('[Lịch trưng bày] Xóa lịch chưa công bố', 'Quản lý', 'RD', 'Chuẩn', '2-3 Bảng');
add('[Lịch trưng bày] Khách xem sản phẩm/combo đang áp dụng theo lịch hiện tại', 'Khách hàng', 'R', 'Trung bình', '2-3 Bảng');
add('[Lịch trưng bày] Tìm và lọc lịch theo tên, sản phẩm/combo, loại đối tượng và trạng thái', 'Quản lý', 'RS', 'Trung bình', '2-3 Bảng');

// Product bundles
add('[Combo] Xem danh sách combo, giá lẻ tổng, giá combo, mức tiết kiệm, lịch và trạng thái', 'Quản lý', 'R', 'Trung bình', '2-3 Bảng');
add('[Combo] Tạo combo với 2–5 loại cà phê khác nhau, số lượng và giá bán hợp lệ', 'Quản lý', 'RC', 'Phức tạp', '2-3 Bảng');
add('[Combo] Chỉnh sửa thông tin combo và nhập lại giá phù hợp với thành phần hiện tại', 'Quản lý', 'RU', 'Phức tạp', '2-3 Bảng');
add('[Combo] Thêm cà phê vào combo', 'Quản lý', 'RC', 'Trung bình', '2-3 Bảng');
add('[Combo] Sửa sản phẩm hoặc số lượng trong một thành phần combo', 'Quản lý', 'RU', 'Trung bình', '2-3 Bảng');
add('[Combo] Xóa thành phần khỏi combo', 'Quản lý', 'RD', 'Chuẩn', '2-3 Bảng');
add('[Combo] Xem giá lẻ thành phần, giá combo và số tiền/tỷ lệ tiết kiệm trong biểu mẫu', 'Quản lý', 'R', 'Trung bình', '2-3 Bảng');
add('[Combo] Kích hoạt combo', 'Quản lý', 'RU', 'Chuẩn', '2-3 Bảng');
add('[Combo] Tạm dừng combo', 'Quản lý', 'RU', 'Chuẩn', '2-3 Bảng');
add('[Combo] Xóa combo', 'Quản lý', 'RD', 'Chuẩn', '2-3 Bảng');
add('[Combo] Khách xem combo đang bán, thành phần, giá và mức tiết kiệm', 'Khách hàng', 'R', 'Trung bình', '2-3 Bảng');
add('[Combo] Khách thêm combo vào giỏ hàng', 'Khách hàng', 'RC', 'Trung bình', '2-3 Bảng');
add('[Combo] Tìm combo theo tên hoặc cà phê thành phần và lọc theo trạng thái', 'Quản lý', 'RS', 'Chuẩn', '2-3 Bảng');

// Product suggestions (legacy API name: upsell)
add('[Gợi ý sản phẩm] Xem danh sách quy tắc gợi ý sản phẩm', 'Quản lý', 'R', 'Trung bình', '4-5 Bảng');
add('[Gợi ý sản phẩm] Tạo quy tắc từ sản phẩm khách đang xem đến sản phẩm được gợi ý', 'Quản lý', 'RC', 'Phức tạp', '4-5 Bảng');
add('[Gợi ý sản phẩm] Chỉnh sửa quy tắc đang tạm dừng', 'Quản lý', 'RU', 'Trung bình', '4-5 Bảng');
add('[Gợi ý sản phẩm] Kích hoạt quy tắc gợi ý', 'Quản lý', 'RU', 'Chuẩn', '4-5 Bảng');
add('[Gợi ý sản phẩm] Tạm dừng quy tắc gợi ý', 'Quản lý', 'RU', 'Chuẩn', '4-5 Bảng');
add('[Gợi ý sản phẩm] Xóa quy tắc đang tạm dừng', 'Quản lý', 'RD', 'Chuẩn', '4-5 Bảng');
add('[Gợi ý sản phẩm] Khách xem sản phẩm được gợi ý và hệ thống ghi nhận lượt hiển thị', 'Khách hàng', 'RC', 'Trung bình', '4-5 Bảng');
add('[Gợi ý sản phẩm] Khách chọn sản phẩm gợi ý và hệ thống ghi nhận lượt chấp nhận', 'Khách hàng', 'C', 'Trung bình', '4-5 Bảng');
add('[Gợi ý sản phẩm] Tìm quy tắc theo tên hoặc sản phẩm và lọc theo trạng thái', 'Quản lý', 'RS', 'Chuẩn', '4-5 Bảng');

// Recommendation rules
add('[Recommendation] Xem danh sách quy tắc gợi ý theo sản phẩm, danh mục và độ tương tự', 'Quản lý', 'R', 'Trung bình', '4-5 Bảng');
add('[Recommendation] Tạo quy tắc gợi ý sản phẩm, cùng danh mục hoặc sản phẩm tương tự', 'Quản lý', 'RC', 'Phức tạp', '4-5 Bảng');
add('[Recommendation] Chỉnh sửa quy tắc recommendation khi chưa kích hoạt', 'Quản lý', 'RU', 'Trung bình', '4-5 Bảng');
add('[Recommendation] Kích hoạt quy tắc recommendation', 'Quản lý', 'RU', 'Chuẩn', '4-5 Bảng');
add('[Recommendation] Tạm dừng quy tắc recommendation', 'Quản lý', 'RU', 'Chuẩn', '4-5 Bảng');
add('[Recommendation] Xóa quy tắc recommendation đang tạm dừng', 'Quản lý', 'RD', 'Chuẩn', '4-5 Bảng');
add('[Recommendation] Xem trước sản phẩm được một quy tắc đề xuất', 'Quản lý', 'R', 'Trung bình', '4-5 Bảng');
add('[Recommendation] Xem hiệu quả từng quy tắc: hiển thị, click, thêm giỏ và CTR', 'Quản lý', 'R', 'Trung bình', '4-5 Bảng');
add('[Recommendation] Khách xem sản phẩm đề xuất và hệ thống ghi nhận lượt hiển thị', 'Khách hàng', 'RC', 'Trung bình', '4-5 Bảng');
add('[Recommendation] Khách chọn sản phẩm đề xuất; hệ thống ghi nhận click và thêm giỏ', 'Khách hàng', 'C', 'Trung bình', '4-5 Bảng');
add('[Recommendation] Tìm quy tắc theo tên hoặc sản phẩm và lọc theo loại, trạng thái', 'Quản lý', 'RS', 'Chuẩn', '4-5 Bảng');

if (useCases.length !== 99) throw new Error(`Expected 99 active use cases; got ${useCases.length}`);
if (addedUseCases.length !== 8) throw new Error(`Expected 8 additions from the previous round; got ${addedUseCases.length}`);
if (recentlyAddedUseCases.length !== 22) throw new Error(`Expected 22 additions in this round; got ${recentlyAddedUseCases.length}`);

const workbook = Workbook.create();
const sheet = workbook.worksheets.add('Dán vào ULNL');
const notes = workbook.worksheets.add('Ghi chú');
const plan = workbook.worksheets.add('Kế hoạch 480 giờ');
sheet.showGridLines = false;
notes.showGridLines = false;
plan.showGridLines = false;

sheet.getRange(`A1:N${useCases.length + 1}`).values = [headers, ...useCases];
sheet.getRange('A1:N1').format = {
  fill: '#24577B',
  font: { name: 'Arial', size: 10, bold: true, color: '#FFFFFF' },
  horizontalAlignment: 'center',
  verticalAlignment: 'middle',
  wrapText: true,
  rowHeight: 38,
};
sheet.getRange(`A2:N${useCases.length + 1}`).format = {
  font: { name: 'Arial', size: 10, color: '#1F1F1F' },
  verticalAlignment: 'middle',
  wrapText: true,
};
sheet.getRange(`C2:G${useCases.length + 1}`).format.horizontalAlignment = 'center';
sheet.getRange(`J2:L${useCases.length + 1}`).format.horizontalAlignment = 'center';
sheet.getRange(`N2:N${useCases.length + 1}`).format.fill = '#FFF0D7';
sheet.getRange('A:A').format.columnWidth = 78;
sheet.getRange('B:B').format.columnWidth = 17;
sheet.getRange('C:G').format.columnWidth = 9;
sheet.getRange('H:H').format.columnWidth = 18;
sheet.getRange('I:I').format.columnWidth = 15;
sheet.getRange('J:L').format.columnWidth = 15;
sheet.getRange('M:M').format.columnWidth = 24;
sheet.getRange('N:N').format.columnWidth = 18;
sheet.getRange(`A2:N${useCases.length + 1}`).format.rowHeight = 30;
sheet.freezePanes.freezeRows(1);

const noteRows = [
  ['HƯỚNG DẪN DÁN VÀO ULNL', ''],
  ['Phạm vi', '99 use case thuộc app-stats và các màn hình merchandising đang có luồng giao diện/API trong code. Các chức năng bổ sung lần này gồm dashboard doanh thu và bộ lọc/phân tích cho báo cáo. Tìm kiếm và lọc khách hàng chạy trên dữ liệu báo cáo đã tải.'],
  ['Cách dán', 'Ở tab “Dán vào ULNL”, bôi đen dữ liệu từ A2:N100 (không lấy hàng tiêu đề), copy và dán vào cột B của dòng trống đầu tiên trên tab Phân Công. Cột A (STT) của ULNL được để riêng.'],
  ['Read/Search/Create/Update/Delete', 'Các ô TRUE/FALSE là giá trị checkbox tương ứng. Khi dán vào Google Sheets có checkbox, kiểm tra các cột D–H của dòng đầu tiên sau khi dán.'],
  ['Effort Chốt (Giờ)', 'Để trống vì chưa có xác nhận ước lượng giờ cho từng use case; nhập theo cách tính effort hiện tại của ULNL.'],
  ['Độ phức tạp UI và Số Bảng DB', 'Là phân loại sơ bộ dựa trên màn hình, controller, service và entity trong code; kiểm tra lại theo quy ước chấm của nhóm. Số bảng là dải ước lượng, không phải đếm chính xác SQL cho mọi truy vấn.'],
  ['Job ngầm', 'Để FALSE cho các chức năng có trong danh sách: luồng hiển thị lịch/quy tắc được truy vấn theo trạng thái và thời điểm; không thấy job nền được gọi từ các use case này.'],
  ['3rd Party API', 'Để FALSE: trong các luồng app-stats đang nối với FE không có tích hợp dịch vụ bên thứ ba.'],
  ['Media/Export', 'Đánh dấu TRUE ở ba use case xuất CSV; các ảnh sản phẩm/combo hiện dùng ảnh có sẵn, không phải luồng upload media thuộc các use case này.'],
  ['', ''],
  ['KHÔNG ĐƯA VÀO BẢNG DÁN CHÍNH', 'Lý do'],
  ['Quy kết doanh thu theo chiến lược trưng bày/gợi ý', 'Chưa có tracking xuyên suốt từ lượt xem/nhấn đến đơn hoàn tất nên báo cáo không khẳng định uplift hay doanh thu phát sinh do một chiến lược.'],
  ['Cross-sell', 'Route quản trị chuyển hướng về trang chủ và widget khách hàng không được mount; bỏ khỏi danh sách dù còn controller/service trong code.'],
  ['Analytics riêng cho từng combo và preview/analytics riêng của gợi ý sản phẩm cũ', 'Backend có một số endpoint nhưng màn hình quản trị hiện tại không gọi các endpoint đó. Báo cáo combo tổng hợp và analytics recommendation đang được gọi thì vẫn có trong bảng chính.'],
  ['API cập nhật ẩn/hiện cà phê và ưu tiên danh mục ở trang trưng bày', 'Helper API có tồn tại nhưng không tìm thấy nút/luồng UI gọi chúng trong màn hình đang dùng.'],
  ['Lịch mùa vụ/loại lịch legacy', 'Tùy chọn mùa vụ và theo khoảng thời gian đã bị vô hiệu hóa/ẩn khỏi lựa chọn hiện tại nên không tạo use case riêng.'],
  ['', ''],
  ['Nguồn đối chiếu', 'Rà soát giao diện Stats/merchandising, API và service liên quan ngày 05/12/2026. Danh sách phản ánh chức năng trong code; cần chạy ứng dụng với DB để xác nhận dữ liệu thực tế.'],
];
notes.getRange(`A1:B${noteRows.length}`).values = noteRows;
notes.getRange('A1:B1').merge();
notes.getRange('A11:B11').merge();
notes.getRange(`A2:B${noteRows.length}`).format = {
  font: { name: 'Arial', size: 10, color: '#1F1F1F' },
  verticalAlignment: 'top',
  wrapText: true,
};
notes.getRange('A2:A9').format.font = { name: 'Arial', size: 10, bold: true, color: '#24577B' };
notes.getRange('A12:A16').format.font = { name: 'Arial', size: 10, bold: true, color: '#8A3C24' };
notes.getRange('A:A').format.columnWidth = 38;
notes.getRange('B:B').format.columnWidth = 110;
notes.getRange(`A2:B${noteRows.length}`).format.rowHeight = 44;
notes.getRange('A3:B3').format.rowHeight = 58;
notes.getRange('A12:B16').format.rowHeight = 58;
for (const row of ['A1:B1', 'A11:B11']) {
  notes.getRange(row).format = {
    fill: '#24577B',
    font: { name: 'Arial', size: 11, bold: true, color: '#FFFFFF' },
    verticalAlignment: 'middle',
  };
}
notes.freezePanes.freezeRows(1);

const backlog = [
  ['Hoàn thiện API tổng quan Stats đang được giao diện gọi', 'Đồng bộ endpoint tổng quan, doanh thu, món bán chạy, kênh bán và doanh thu theo giờ với backend.', 30, 'Đề xuất, chưa làm'],
  ['So sánh hai khoảng thời gian', 'Đối chiếu KPI và xu hướng với khoảng liền trước có cùng độ dài.', 12, 'Đề xuất, chưa làm'],
  ['Lọc báo cáo theo chi nhánh/khu vực', 'Thêm bộ lọc và tổng hợp theo điểm bán khi dữ liệu đơn hàng có định danh chi nhánh.', 16, 'Đề xuất, phụ thuộc dữ liệu'],
  ['Xem xu hướng bán theo ngày và giờ', 'Drill-down từ biểu đồ tháng sang ngày/giờ và danh sách mặt hàng tương ứng.', 18, 'Đề xuất, chưa làm'],
  ['Báo cáo lãi gộp theo món', 'Tính doanh thu trừ giá vốn từ công thức và giá nguyên liệu có hiệu lực tại thời điểm bán.', 24, 'Đề xuất, cần dữ liệu giá vốn'],
  ['Phân tích khách quay lại và giữ chân', 'Nhóm khách theo lần mua, khoảng quay lại và cohort tháng đăng ký/mua đầu.', 20, 'Đề xuất, chưa làm'],
  ['Phễu trưng bày sản phẩm', 'Nối lượt hiển thị, mở chi tiết, thêm giỏ và đơn hoàn tất theo cấu hình trưng bày.', 22, 'Đề xuất, cần bổ sung tracking'],
  ['Hiệu quả combo theo thành phần', 'Đối chiếu số combo bán, sản phẩm thành phần, khoảng thời gian và đơn hoàn tất.', 12, 'Đề xuất, chưa làm'],
  ['Gắn lượt chấp nhận gợi ý với đơn hoàn tất', 'Theo dõi doanh thu và số đơn phát sinh sau khi khách chọn gợi ý.', 20, 'Đề xuất, cần bổ sung attribution'],
  ['Lưu bộ lọc báo cáo cá nhân', 'Lưu, đổi tên, chọn mặc định và xóa bộ lọc ngày/phạm vi hay dùng.', 13, 'Đề xuất, chưa làm'],
  ['Gửi báo cáo định kỳ', 'Thiết lập lịch gửi báo cáo qua email và ghi nhận trạng thái gửi.', 8, 'Đề xuất, cần tích hợp email'],
];
const planHeaders = ['Chức năng dự kiến', 'Phạm vi', 'Effort dự kiến (giờ)', 'Trạng thái'];
const planRows = backlog.map(row => [row[0], row[1], row[2], row[3]]);
plan.getRange('B2').values = [['KẾ HOẠCH BỔ SUNG PHẠM VI STATS']];
plan.getRange('B3').values = [['Kế hoạch 480 giờ']];
plan.getRange('B2:E2').format = { font: { name: 'Arial', size: 14, bold: true, color: '#24577B' }, verticalAlignment: 'middle' };
plan.getRange('B2:E2').format.borders = { bottom: { style: 'thin', color: '#9AB5C8' } };
plan.getRange('B3:E3').format.font = { name: 'Arial', size: 10, color: '#666666' };
plan.getRange('B5:C8').values = [
  ['Effort hiện có theo ảnh ULNL (giờ)', 336.2],
  ['22 use case mới (ước tính: 21×6.6h + 1×5.5h)', 144.1],
  ['Ước tính vượt mục tiêu 480 giờ', null],
  ['Tổng dự kiến nếu làm hết backlog', null],
];
plan.getRange('C7').formulas = [['=C5+C6-480']];
plan.getRange('C8').formulas = [['=C5+C6+SUM(D11:D21)']];
plan.getRange('B5:B8').format.font = { name: 'Arial', size: 10, bold: true, color: '#24577B' };
plan.getRange('C5:C8').format = { font: { name: 'Arial', size: 10, bold: true, color: '#1F1F1F' }, numberFormat: '0.0' };
plan.getRange('C6').format.fill = '#FFF0D7';
plan.getRange('C7').format.fill = '#E8F0F6';
plan.getRange('C8').format = { fill: '#DDEBDD', font: { name: 'Arial', size: 10, bold: true, color: '#1F1F1F' }, numberFormat: '0.0' };
plan.getRange('B10:E10').values = [planHeaders];
plan.getRange('B10:E10').format = { fill: '#24577B', font: { name: 'Arial', size: 10, bold: true, color: '#FFFFFF' }, verticalAlignment: 'middle', horizontalAlignment: 'center', wrapText: true };
plan.getRange(`B11:E${10 + planRows.length}`).values = planRows;
plan.getRange(`B11:E${10 + planRows.length}`).format = { font: { name: 'Arial', size: 10, color: '#1F1F1F' }, verticalAlignment: 'middle', wrapText: true };
plan.getRange(`D11:D${10 + planRows.length}`).format = { fill: '#FFF0D7', numberFormat: '0', horizontalAlignment: 'right' };
plan.getRange(`E11:E${10 + planRows.length}`).format.horizontalAlignment = 'center';
plan.getRange('B:B').format.columnWidth = 42;
plan.getRange('C:C').format.columnWidth = 82;
plan.getRange('D:D').format.columnWidth = 20;
plan.getRange('E:E').format.columnWidth = 30;
plan.getRange('A:A').format.columnWidth = 2.71484375;
plan.getRange(`B11:E${10 + planRows.length}`).format.rowHeight = 38;
plan.getRange('B24').values = [['Effort backlog là ước tính sơ bộ để lập kế hoạch, không phải giờ đã làm hoặc effort đã được ULNL chốt. Chỉ ghi vào bảng use case chính sau khi triển khai và được nhóm xác nhận.']];
plan.getRange('B24:E24').format = { font: { name: 'Arial', size: 10, italic: true, color: '#6B4F2A' }, fill: '#FFF8EA', wrapText: true, verticalAlignment: 'middle' };
plan.getRange('B24:E24').format.rowHeight = 60;
plan.freezePanes.freezeRows(10);

workbook.recalculate();
const preview = await workbook.render({ sheetName: 'Dán vào ULNL', range: 'A1:N18', scale: 1, format: 'png' });
await fs.writeFile(previewPath, new Uint8Array(await preview.arrayBuffer()));
const notesPreview = await workbook.render({ sheetName: 'Ghi chú', range: 'A1:B18', scale: 1, format: 'png' });
await fs.writeFile(previewNotesPath, new Uint8Array(await notesPreview.arrayBuffer()));
const planPreview = await workbook.render({ sheetName: 'Kế hoạch 480 giờ', range: 'B2:E24', scale: 1, format: 'png' });
await fs.writeFile(`${outDir}/preview_480h_plan.png`, new Uint8Array(await planPreview.arrayBuffer()));
const xlsx = await SpreadsheetFile.exportXlsx(workbook);
await xlsx.save(outPath);

const additionsWorkbook = Workbook.create();
const additionsSheet = additionsWorkbook.worksheets.add('Use case bổ sung');
additionsSheet.showGridLines = false;
additionsSheet.getRange(`A1:N${addedUseCases.length + 1}`).values = [headers, ...addedUseCases];
additionsSheet.getRange('A1:N1').format = {
  fill: '#24577B',
  font: { name: 'Helvetica Neue', size: 10, bold: true, color: '#FFFFFF' },
  horizontalAlignment: 'center',
  verticalAlignment: 'middle',
  wrapText: true,
  rowHeight: 38,
};
additionsSheet.getRange(`A2:N${addedUseCases.length + 1}`).format = {
  font: { name: 'Helvetica Neue', size: 10, color: '#1F1F1F' },
  verticalAlignment: 'middle',
  wrapText: true,
  rowHeight: 36,
};
additionsSheet.getRange(`C2:G${addedUseCases.length + 1}`).format.horizontalAlignment = 'center';
additionsSheet.getRange(`J2:L${addedUseCases.length + 1}`).format.horizontalAlignment = 'center';
additionsSheet.getRange(`N2:N${addedUseCases.length + 1}`).format.fill = '#FFF0D7';
additionsSheet.getRange('A:A').format.columnWidth = 68;
additionsSheet.getRange('B:B').format.columnWidth = 17;
additionsSheet.getRange('C:G').format.columnWidth = 9;
additionsSheet.getRange('H:H').format.columnWidth = 18;
additionsSheet.getRange('I:I').format.columnWidth = 15;
additionsSheet.getRange('J:L').format.columnWidth = 15;
additionsSheet.getRange('M:M').format.columnWidth = 24;
additionsSheet.getRange('N:N').format.columnWidth = 18;
additionsSheet.freezePanes.freezeRows(1);
const additionsPreview = await additionsWorkbook.render({ sheetName: 'Use case bổ sung', range: `A1:N${addedUseCases.length + 1}`, scale: 1, format: 'png' });
await fs.writeFile(additionsPreviewPath, new Uint8Array(await additionsPreview.arrayBuffer()));
const additionsXlsx = await SpreadsheetFile.exportXlsx(additionsWorkbook);
await additionsXlsx.save(additionsOutPath);

const nextAdditionsWorkbook = Workbook.create();
const nextAdditionsSheet = nextAdditionsWorkbook.worksheets.add('Use case bổ sung tiếp');
nextAdditionsSheet.showGridLines = false;
nextAdditionsSheet.getRange(`A1:N${recentlyAddedUseCases.length + 1}`).values = [headers, ...recentlyAddedUseCases];
nextAdditionsSheet.getRange('A1:N1').format = {
  fill: '#24577B',
  font: { name: 'Helvetica Neue', size: 10, bold: true, color: '#FFFFFF' },
  horizontalAlignment: 'center',
  verticalAlignment: 'middle',
  wrapText: true,
  rowHeight: 38,
};
nextAdditionsSheet.getRange(`A2:N${recentlyAddedUseCases.length + 1}`).format = {
  font: { name: 'Helvetica Neue', size: 10, color: '#1F1F1F' },
  verticalAlignment: 'middle',
  wrapText: true,
  rowHeight: 36,
};
nextAdditionsSheet.getRange(`C2:G${recentlyAddedUseCases.length + 1}`).format.horizontalAlignment = 'center';
nextAdditionsSheet.getRange(`J2:L${recentlyAddedUseCases.length + 1}`).format.horizontalAlignment = 'center';
nextAdditionsSheet.getRange(`N2:N${recentlyAddedUseCases.length + 1}`).format.fill = '#FFF0D7';
nextAdditionsSheet.getRange('A:A').format.columnWidth = 68;
nextAdditionsSheet.getRange('B:B').format.columnWidth = 17;
nextAdditionsSheet.getRange('C:G').format.columnWidth = 9;
nextAdditionsSheet.getRange('H:H').format.columnWidth = 18;
nextAdditionsSheet.getRange('I:I').format.columnWidth = 15;
nextAdditionsSheet.getRange('J:L').format.columnWidth = 15;
nextAdditionsSheet.getRange('M:M').format.columnWidth = 24;
nextAdditionsSheet.getRange('N:N').format.columnWidth = 18;
nextAdditionsSheet.freezePanes.freezeRows(1);
const nextAdditionsPreview = await nextAdditionsWorkbook.render({ sheetName: 'Use case bổ sung tiếp', range: `A1:N${recentlyAddedUseCases.length + 1}`, scale: 1, format: 'png' });
await fs.writeFile(nextAdditionsPreviewPath, new Uint8Array(await nextAdditionsPreview.arrayBuffer()));
const nextAdditionsXlsx = await SpreadsheetFile.exportXlsx(nextAdditionsWorkbook);
await nextAdditionsXlsx.save(nextAdditionsOutPath);
console.log(JSON.stringify({ outPath, additionsOutPath, nextAdditionsOutPath, useCaseCount: useCases.length, previousAdditionsCount: addedUseCases.length, addedThisRoundCount: recentlyAddedUseCases.length, plannedBacklogHours: backlog.reduce((sum, row) => sum + row[2], 0), previewPath, previewNotesPath, additionsPreviewPath, nextAdditionsPreviewPath }, null, 2));
