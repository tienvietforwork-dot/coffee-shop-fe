import fs from 'node:fs/promises';
import { FileBlob, SpreadsheetFile } from '@oai/artifact-tool';

const dir = 'C:/dev/coffee-shop-fe/outputs/ulnl-stats-usecases-2026-12-05';
const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(`${dir}/ULNL_Usecase_App_Stats.xlsx`));
const overview = await workbook.inspect({ kind: 'workbook,sheet', maxChars: 4000 });
const firstRows = await workbook.inspect({ kind: 'region', sheetId: 'Dán vào ULNL', range: 'A1:N7', maxChars: 5000 });
const planSummary = await workbook.inspect({ kind: 'region', sheetId: 'Kế hoạch 480 giờ', range: 'B5:E21', maxChars: 5000 });
console.log('WORKBOOK OVERVIEW\n' + overview.ndjson);
console.log('FIRST ROWS\n' + firstRows.ndjson);
console.log('PLAN SUMMARY\n' + planSummary.ndjson);
for (const [sheetName, range, name] of [
  ['Dán vào ULNL', 'A1:N18', 'preview_final_usecases.png'],
  ['Ghi chú', 'A1:B18', 'preview_final_notes.png'],
  ['Kế hoạch 480 giờ', 'B2:E24', 'preview_480h_plan.png'],
]) {
  const preview = await workbook.render({ sheetName, range, scale: 1, format: 'png' });
  await fs.writeFile(`${dir}/${name}`, new Uint8Array(await preview.arrayBuffer()));
}
