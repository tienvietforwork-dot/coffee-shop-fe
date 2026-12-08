import fs from 'node:fs/promises';
import { SpreadsheetFile, Workbook } from '@oai/artifact-tool';

const outDir = 'C:/dev/coffee-shop-fe/outputs/ulnl-stats-usecases-2026-12-05';
const outPath = `${outDir}/ULNL_Usecase_App_Stats_Bo_Sung_Cuoi.xlsx`;
const previewPath = `${outDir}/preview_added_final_usecases.png`;
const headers = [
  'Tên Usecase / Chức năng', 'Actor/Role', 'Read', 'Search', 'Create', 'Update', 'Delete',
  'Độ phức tạp UI', 'Số Bảng DB', 'Job ngầm', '3rd Party API', 'Media/Export',
  'Người Phụ Trách', 'Effort Chốt (Giờ)',
];
const owner = 'Nguyễn Ngọc Doanh';
const row = (name, crud, ui, tables, job = false) => [
  `[Stats] ${name}`,
  'Quản lý',
  crud.includes('R'), crud.includes('S'), crud.includes('C'), crud.includes('U'), crud.includes('D'),
  ui, tables, job, false, false, owner, null,
];

const additions = [
  row('Xem, tìm kiếm và chọn bộ lọc báo cáo đã lưu theo tài khoản quản lý', 'RS', 'Trung bình', '1 Bảng'),
  row('Lưu bộ lọc báo cáo hiện tại gồm khoảng ngày, nhóm thời gian, kênh, loại đơn, danh mục và giới hạn Top', 'RC', 'Trung bình', '2-3 Bảng'),
  row('Chỉnh sửa tên và điều kiện của bộ lọc báo cáo đã lưu', 'RU', 'Trung bình', '2-3 Bảng'),
  row('Xóa mềm bộ lọc báo cáo đã lưu của tài khoản hiện tại', 'RD', 'Chuẩn', '1 Bảng'),
  row('Áp dụng bộ lọc đã lưu vào dashboard doanh thu và sản phẩm bán chạy', 'R', 'Chuẩn', '2-3 Bảng'),
  row('Job nền tổng hợp và ghi đè snapshot KPI của ngày trước vào 00:10 giờ Việt Nam', 'RCU', 'Trung bình', '2-3 Bảng', true),
  row('Xem, tìm kiếm và lọc lịch sử snapshot KPI theo khoảng ngày', 'RS', 'Trung bình', '1 Bảng'),
  row('Quản lý tạo lại snapshot KPI hôm qua để cập nhật số liệu đã tổng hợp', 'RCU', 'Trung bình', '2-3 Bảng'),
];

const workbook = Workbook.create();
const sheet = workbook.worksheets.add('Use case mới');
sheet.showGridLines = false;
sheet.getRange(`A1:N${additions.length + 1}`).values = [headers, ...additions];
sheet.getRange('A1:N1').format = {
  fill: '#24577B',
  font: { name: 'Helvetica Neue', size: 10, bold: true, color: '#FFFFFF' },
  horizontalAlignment: 'center',
  verticalAlignment: 'middle',
  wrapText: true,
  rowHeight: 38,
};
sheet.getRange(`A2:N${additions.length + 1}`).format = {
  font: { name: 'Helvetica Neue', size: 10, color: '#1F1F1F' },
  verticalAlignment: 'middle',
  wrapText: true,
  rowHeight: 42,
};
sheet.getRange(`C2:G${additions.length + 1}`).format.horizontalAlignment = 'center';
sheet.getRange(`J2:L${additions.length + 1}`).format.horizontalAlignment = 'center';
sheet.getRange(`N2:N${additions.length + 1}`).format.fill = '#FFF0D7';
sheet.getRange('A:A').format.columnWidth = 76;
sheet.getRange('B:B').format.columnWidth = 17;
sheet.getRange('C:G').format.columnWidth = 9;
sheet.getRange('H:H').format.columnWidth = 18;
sheet.getRange('I:I').format.columnWidth = 15;
sheet.getRange('J:L').format.columnWidth = 15;
sheet.getRange('M:M').format.columnWidth = 24;
sheet.getRange('N:N').format.columnWidth = 18;
sheet.freezePanes.freezeRows(1);

const preview = await workbook.render({ sheetName: 'Use case mới', range: `A1:N${additions.length + 1}`, scale: 1, format: 'png' });
await fs.writeFile(previewPath, new Uint8Array(await preview.arrayBuffer()));
const xlsx = await SpreadsheetFile.exportXlsx(workbook);
await xlsx.save(outPath);
console.log(JSON.stringify({ outPath, previewPath, addedUseCaseCount: additions.length }, null, 2));
