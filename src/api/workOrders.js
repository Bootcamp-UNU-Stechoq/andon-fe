import client, { unwrap, unwrapList } from './client'

/**
 * Daftar work order. Untuk Operator, BE hanya mengirim WO mesin yang dipegangnya.
 * Contoh: await list({ status: 'APPROVED' })
 */
export async function list(params) {
  return unwrapList(await client.get('/work-orders', { params }))
}

export async function get(id) {
  return unwrap(await client.get(`/work-orders/${id}`))
}

export async function create(workOrder) {
  return unwrap(await client.post('/work-orders', workOrder))
}

export async function update(id, workOrder) {
  return unwrap(await client.patch(`/work-orders/${id}`, workOrder))
}

export async function approve(id) {
  return unwrap(await client.patch(`/work-orders/${id}`, { status: 'APPROVED' }))
}

export async function remove(id) {
  return unwrap(await client.delete(`/work-orders/${id}`))
}
