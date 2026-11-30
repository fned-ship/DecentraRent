import { useState } from 'react'
import { formatEther } from 'ethers'
import Button from '../ui/Button.jsx'
import TransactionFeedback from '../ui/TransactionFeedback.jsx'
import { api, uploadUrl } from '../../services/apiService.js'
import { submitPropertyDraft } from '../../services/decentraRentService.js'
import { ethToWei } from '../../utils/format.js'

const inputClass = 'mt-1 block w-full rounded-lg border-0 bg-white px-3 py-2 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-600 focus:outline-none'

export default function PropertyForm({ property, onClose, onSaved }) {
  const isUpdate = Boolean(property)
  const [form, setForm] = useState({
    title: property?.title ?? '',
    location: property?.location ?? '',
    description: property?.description ?? '',
    monthlyRent: property ? formatEther(BigInt(property.monthlyRentWei)) : '',
    amenities: (property?.amenities ?? []).join(', '),
  })
  const [images, setImages] = useState(property?.images ?? [])
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [txState, setTxState] = useState({ status: 'idle', hash: '', error: '' })
  const [savedMessage, setSavedMessage] = useState('')
  const [completed, setCompleted] = useState(false)

  const setField = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }))

  async function addImage(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (images.length >= 10) { setUploadError('A property can reference at most 10 images.'); return }
    setUploading(true)
    setUploadError('')
    try {
      const uploaded = await api.uploadImage(file)
      setImages((current) => [...current, { storageKey: uploaded.storageKey, sha256: uploaded.sha256, mimeType: uploaded.mimeType, sizeBytes: uploaded.sizeBytes }])
    } catch (error) { setUploadError(error.message) }
    finally { setUploading(false) }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setSavedMessage('')
    setTxState({ status: 'signing', hash: '', error: '' })
    try {
      const rentWei = ethToWei(form.monthlyRent)
      if (rentWei <= 0n) throw new Error('Monthly rent must be greater than zero.')
      const metadata = {
        title: form.title.trim(),
        location: form.location.trim(),
        description: form.description.trim(),
        monthlyRentWei: rentWei.toString(),
        amenities: form.amenities.split(',').map((item) => item.trim()).filter(Boolean),
        images,
      }
      const result = await submitPropertyDraft({
        operation: isUpdate ? 'update' : 'create',
        propertyId: property?.id,
        metadata,
        onSubmitted: (hash) => setTxState({ status: 'pending', hash, error: '' }),
      })
      setCompleted(true)
      setTxState({ status: 'confirmed', hash: result.txHash, error: '' })
      if (!result.synced) {
        setSavedMessage(`Blockchain transaction confirmed for property #${result.propertyId ?? property?.id}, but metadata confirmation failed: ${result.syncError}. Keep transaction ${result.txHash} and retry confirmation when the backend is available.`)
      } else {
        setSavedMessage(`Property #${result.propertyId} saved. NFT token ID ${result.propertyId} was minted in the same transaction.`)
      }
      await onSaved?.(result)
    } catch (error) {
      setTxState((current) => ({ status: 'failed', hash: current.hash, error: error.message }))
    } finally { setSubmitting(false) }
  }

  return (
    <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{isUpdate ? `Update property #${property.id}` : 'Register a property'}</h2>
          <p className="mt-1 text-sm text-slate-500">Metadata is hashed by the backend; MetaMask signs the property transaction. Registration also mints its NFT.</p>
        </div>
        {onClose && <Button variant="secondary" size="sm" onClick={onClose}>Close</Button>}
      </div>

      <form onSubmit={handleSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">Title<input name="title" value={form.title} onChange={setField} className={inputClass} maxLength="100" required /></label>
        <label className="text-sm font-medium text-slate-700">Location<input name="location" value={form.location} onChange={setField} className={inputClass} maxLength="100" required /></label>
        <label className="text-sm font-medium text-slate-700">Monthly rent (local test ETH)<input name="monthlyRent" type="number" min="0.000000000000000001" step="any" value={form.monthlyRent} onChange={setField} className={inputClass} required /></label>
        <label className="text-sm font-medium text-slate-700">Amenities, separated by commas<input name="amenities" value={form.amenities} onChange={setField} className={inputClass} /></label>
        <label className="text-sm font-medium text-slate-700 sm:col-span-2">Description<textarea name="description" value={form.description} onChange={setField} className={inputClass} maxLength="10000" rows="4" required /></label>
        <div className="sm:col-span-2">
          <label className="text-sm font-medium text-slate-700">Property images (PNG, JPEG, WebP; 5 MiB max each)
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={addImage} disabled={uploading || images.length >= 10} className="mt-2 block w-full text-sm" />
          </label>
          <p className="mt-1 text-xs text-slate-500">Document upload is not supported by the current backend. Images are uploaded and hashed before metadata is anchored.</p>
          {uploadError && <p className="mt-2 text-sm text-red-700" role="alert">{uploadError}</p>}
          {uploading && <p className="mt-2 text-sm text-slate-600" role="status">Uploading and hashing image…</p>}
          {images.length > 0 && <ul className="mt-3 flex flex-wrap gap-3">{images.map((image, index) => <li key={image.storageKey} className="flex items-center gap-2 rounded-lg bg-slate-50 p-2 text-xs"><img src={uploadUrl(image.storageKey)} alt="" className="h-10 w-10 rounded object-cover" /><span>SHA-256 {image.sha256.slice(0, 12)}…</span><button type="button" className="text-red-700 underline" onClick={() => setImages((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button></li>)}</ul>}
        </div>
        <div className="flex gap-3 sm:col-span-2">
          <Button type="submit" disabled={submitting || uploading || completed}>{submitting ? 'Submitting…' : completed ? 'Transaction complete' : isUpdate ? 'Stage metadata and update' : 'Stage metadata and register'}</Button>
        </div>
      </form>
      {savedMessage && <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{savedMessage}</p>}
      <TransactionFeedback {...txState} />
    </div>
  )
}
