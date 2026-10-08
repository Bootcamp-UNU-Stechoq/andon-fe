import { utils, writeFile } from 'xlsx'

/**
 * Mengubah baris data menjadi baris lembar kerja sesuai urutan kolom.
 * columns: [{ key: 'name', label: 'Nama', format?: (value, row) => any }]
 * Dipisah dari exportToXlsx agar mudah diuji tanpa menulis berkas.
 */
export function toSheetRows(rows, columns) {
  return rows.map(row => Object.fromEntries(
    columns.map(column => [
      column.label,
      column.format ? column.format(row[column.key], row) : row[column.key]
    ])
  ))
}

/**
 * Mengunduh tabel sebagai berkas .xlsx.
 * Contoh: exportToXlsx(rows, [{ key: 'code', label: 'Kode' }], 'mesin')
 */
export function exportToXlsx(rows, columns, filename) {
  const sheet = utils.json_to_sheet(toSheetRows(rows, columns), {
    header: columns.map(column => column.label)
  })

  const book = utils.book_new()
  utils.book_append_sheet(book, sheet, 'Data')

  const name = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`
  writeFile(book, name)
}
