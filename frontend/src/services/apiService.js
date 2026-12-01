const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3001').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function getApiBaseUrl() {
  return API_BASE_URL
}

export async function apiRequest(path, { signal, body, method, headers } = {}) {
  const requestHeaders = new Headers(headers)
  const options = { method: method ?? (body === undefined ? 'GET' : 'POST'), headers: requestHeaders, signal }
  if (body instanceof FormData) options.body = body
  else if (body !== undefined) {
    requestHeaders.set('content-type', 'application/json')
    options.body = JSON.stringify(body)
  }
  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, options)
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new ApiError(`Backend unavailable at ${API_BASE_URL}. Check that the API and MongoDB are running, then retry.`)
  }
  const payload = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(payload?.error ?? `Backend request failed (${response.status}).`, response.status)
  }
  return payload
}

export const api = {
  listProperties: (offset = 0, limit = 100, signal) => apiRequest(`/api/properties?offset=${offset}&limit=${limit}`, { signal }),
  getProperty: (id, signal) => apiRequest(`/api/properties/${encodeURIComponent(id)}`, { signal }),
  getPropertyNft: (id, signal) => apiRequest(`/api/properties/${encodeURIComponent(id)}/nft`, { signal }),
  verifyProperty: (id, signal) => apiRequest(`/api/properties/${encodeURIComponent(id)}/verify`, { signal }),
  createDraft: (operation, metadata, propertyId) => apiRequest('/api/properties/drafts', { body: { operation, ...(propertyId ? { propertyId: String(propertyId) } : {}), metadata } }),
  confirmDraft: (draftId, transactionHash) => apiRequest(`/api/properties/drafts/${encodeURIComponent(draftId)}/confirm`, { body: { transactionHash } }),
  uploadFile: async (file) => {
    const form = new FormData()
    form.append('file', file)
    return apiRequest('/api/uploads', { body: form })
  },
  uploadImage: async (file) => api.uploadFile(file),
}

export function uploadUrl(storageKey) {
  return `${API_BASE_URL}/uploads/${encodeURIComponent(storageKey)}`
}
