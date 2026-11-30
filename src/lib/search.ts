/** bỏ dấu + chữ thường: "Cà phê Đá" → "ca phe da" */
export const fold = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase()

/** tìm không dấu trên nhiều trường; từ khóa rỗng = khớp hết */
export function matches(keyword: string, ...fields: (string | number | null | undefined)[]) {
  const q = fold(keyword.trim())
  return !q || fold(fields.filter((v) => v != null && v !== '').join(' ')).includes(q)
}
