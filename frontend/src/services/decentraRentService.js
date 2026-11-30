import { formatEther } from 'ethers'
import { api, ApiError, uploadUrl } from './apiService.js'
import { getReadContract, getWriteContract } from './contractService.js'

const REQUEST_STATUSES = ['Open', 'Accepted', 'Rejected', 'Withdrawn']
const AGREEMENT_STATUSES = ['Pending', 'Active', 'Completed', 'Cancelled']
const CANCEL_REASONS = ['None', 'Not activated', 'Payment default', 'Owner cancelled']
const PAGE_SIZE = 50
const MAX_LISTED_PROPERTIES = 1000

const toText = (value) => String(value)
const toNumber = (value) => Number(value)
const dateString = (seconds) => seconds && Number(seconds) > 0 ? new Date(Number(seconds) * 1000).toISOString() : null

function mapProperty(raw) {
  const id = toText(raw.id)
  return {
    id,
    propertyId: id,
    owner: raw.owner,
    createdAt: toNumber(raw.createdAt),
    version: toNumber(raw.version),
    isAvailable: Boolean(raw.isAvailable),
    monthlyRentWei: toText(raw.monthlyRent),
    monthlyRentEth: formatEther(raw.monthlyRent),
    activeAgreementId: toText(raw.activeAgreementId),
    metadataHash: raw.metadataHash,
    metadataURI: raw.metadataURI,
    title: raw.title,
    location: raw.location,
    city: raw.location,
    area: '',
    description: '',
    amenities: [],
    images: [],
    status: raw.isAvailable ? 'Available' : raw.activeAgreementId !== 0n ? 'Reserved' : 'Unlisted',
    metadataRecordAvailable: false,
    verification: null,
  }
}

function mergeMetadata(property, record) {
  if (!record) return property
  return {
    ...property,
    title: record.title || property.title,
    location: record.location || property.location,
    city: record.location || property.location,
    description: record.description ?? '',
    amenities: record.amenities ?? [],
    images: record.images ?? [],
    metadataRecordAvailable: true,
    metadataStatus: 'not-verified',
  }
}

async function metadataIndex() {
  try {
    const records = []
    let offset = 0
    while (true) {
      const page = await api.listProperties(offset, 100)
      const items = page.items ?? []
      records.push(...items)
      offset += items.length
      if (items.length < 100) break
    }
    return { index: new Map(records.map((record) => [String(record.propertyId), record])), error: null }
  } catch (error) {
    return { index: new Map(), error: error.message }
  }
}

async function decorateProperty(raw, metadata, contract) {
  const property = mergeMetadata(mapProperty(raw), metadata?.index.get(toText(raw.id)))
  if (!property.isAvailable && BigInt(property.activeAgreementId) > 0n) {
    try {
      const agreement = await contract.getRentalAgreement(BigInt(property.activeAgreementId))
      property.status = AGREEMENT_STATUSES[toNumber(agreement.status)] ?? 'Reserved'
      if (property.status === 'Pending') property.status = 'Reserved'
      if (property.status === 'Active') property.status = 'Rented'
    } catch { property.status = 'Reserved' }
  }
  return property
}

export async function loadProperties() {
  const contract = getReadContract()
  const count = Number(await contract.getPropertyCount())
  if (count > MAX_LISTED_PROPERTIES) throw new Error(`The local contract has ${count} properties; this screen currently loads at most ${MAX_LISTED_PROPERTIES}.`)
  const metadata = await metadataIndex()
  const rows = []
  for (let offset = 0; offset < count; offset += PAGE_SIZE) {
    rows.push(...await contract.getProperties(offset, Math.min(PAGE_SIZE, count - offset)))
  }
  const properties = await Promise.all(rows.map((raw) => decorateProperty(raw, metadata, contract)))
  return { properties, backendError: metadata.error }
}

export async function loadPropertyDetails(propertyId) {
  const contract = getReadContract()
  const raw = await contract.getProperty(BigInt(propertyId))
  const [property, metadataResult] = await Promise.all([
    decorateProperty(raw, { index: new Map() }, contract),
    api.getProperty(propertyId).then((value) => ({ value, error: null })).catch((error) => ({ value: null, error })),
  ])
  if (metadataResult.value) {
    Object.assign(property, mergeMetadata(property, metadataResult.value), {
      verification: metadataResult.value.verification ?? null,
      onChain: metadataResult.value.onChain ?? null,
      metadataRecordAvailable: true,
      metadataStatus: metadataResult.value.verification?.verified ? 'verified' : 'mismatch',
    })
  }
  return {
    property,
    backendError: metadataResult.error && !(metadataResult.error instanceof ApiError && metadataResult.error.status === 404)
      ? metadataResult.error.message
      : null,
    metadataMissing: !metadataResult.value,
  }
}

export async function loadOwnerDashboard(address) {
  const contract = getReadContract()
  const [rawProperties, rawRequests, rawAgreements, withdrawable, billingPeriod, gracePeriod, metadata] = await Promise.all([
    contract.getPropertiesByOwner(address),
    contract.getRentalRequestsByOwner(address),
    contract.getRentalAgreementsByOwner(address),
    contract.pendingWithdrawals(address),
    contract.BILLING_PERIOD(),
    contract.GRACE_PERIOD(),
    metadataIndex(),
  ])
  const properties = await Promise.all(rawProperties.map((raw) => decorateProperty(raw, metadata, contract)))
  const propertyIds = new Set(properties.map((property) => property.id))
  const missingIds = [...new Set(rawRequests.map((request) => toText(request.propertyId)).filter((id) => !propertyIds.has(id)))]
  const otherProperties = await Promise.all(missingIds.map((id) => contract.getProperty(BigInt(id)).then(mapProperty)))
  const propertyMap = new Map([...properties, ...otherProperties].map((property) => [property.id, property]))
  return {
    properties,
    requests: rawRequests.map((raw) => mapRequest(raw, propertyMap.get(toText(raw.propertyId)))),
    agreements: await Promise.all(rawAgreements.map((raw) => mapAgreement(raw, contract, propertyMap.get(toText(raw.propertyId))))),
    withdrawableWei: toText(withdrawable),
    billingPeriodSeconds: toNumber(billingPeriod),
    gracePeriodSeconds: toNumber(gracePeriod),
    backendError: metadata.error,
  }
}

export async function loadTenantDashboard(address) {
  const contract = getReadContract()
  const [rawRequests, rawAgreements, withdrawable, billingPeriod, gracePeriod, metadata] = await Promise.all([
    contract.getRentalRequestsByTenant(address),
    contract.getRentalAgreementsByTenant(address),
    contract.pendingWithdrawals(address),
    contract.BILLING_PERIOD(),
    contract.GRACE_PERIOD(),
    metadataIndex(),
  ])
  const propertyIds = [...new Set([
    ...rawRequests.map((request) => toText(request.propertyId)),
    ...rawAgreements.map((agreement) => toText(agreement.propertyId)),
  ])]
  const rawProperties = await Promise.all(propertyIds.map((id) => contract.getProperty(BigInt(id))))
  const properties = await Promise.all(rawProperties.map((raw) => decorateProperty(raw, metadata, contract)))
  const propertyMap = new Map(properties.map((property) => [property.id, property]))
  return {
    requests: rawRequests.map((raw) => mapRequest(raw, propertyMap.get(toText(raw.propertyId)))),
    agreements: await Promise.all(rawAgreements.map((raw) => mapAgreement(raw, contract, propertyMap.get(toText(raw.propertyId))))),
    withdrawableWei: toText(withdrawable),
    billingPeriodSeconds: toNumber(billingPeriod),
    gracePeriodSeconds: toNumber(gracePeriod),
    backendError: metadata.error,
  }
}

export async function loadMyAgreements(address) {
  const contract = getReadContract()
  const [ownerAgreements, tenantAgreements, withdrawable, billingPeriod, gracePeriod, metadata] = await Promise.all([
    contract.getRentalAgreementsByOwner(address),
    contract.getRentalAgreementsByTenant(address),
    contract.pendingWithdrawals(address),
    contract.BILLING_PERIOD(),
    contract.GRACE_PERIOD(),
    metadataIndex(),
  ])
  const unique = new Map([...ownerAgreements, ...tenantAgreements].map((agreement) => [toText(agreement.id), agreement]))
  const rows = [...unique.values()]
  const ids = [...new Set(rows.map((agreement) => toText(agreement.propertyId)))]
  const rawProperties = await Promise.all(ids.map((id) => contract.getProperty(BigInt(id))))
  const properties = await Promise.all(rawProperties.map((raw) => decorateProperty(raw, metadata, contract)))
  const propertyMap = new Map(properties.map((property) => [property.id, property]))
  return {
    agreements: await Promise.all(rows.map((raw) => mapAgreement(raw, contract, propertyMap.get(toText(raw.propertyId))))),
    withdrawableWei: toText(withdrawable),
    billingPeriodSeconds: toNumber(billingPeriod),
    gracePeriodSeconds: toNumber(gracePeriod),
    backendError: metadata.error,
  }
}

function mapRequest(raw, property) {
  return {
    id: toText(raw.id),
    propertyId: toText(raw.propertyId),
    propertyTitle: property?.title ?? `Property #${raw.propertyId}`,
    location: property?.location ?? '',
    tenant: raw.tenant,
    durationMonths: toNumber(raw.durationMonths),
    status: REQUEST_STATUSES[toNumber(raw.status)] ?? 'Open',
    createdAt: dateString(raw.createdAt),
    propertyVersion: toNumber(raw.propertyVersion),
  }
}

export async function mapAgreement(raw, contract = getReadContract(), property) {
  const payments = await contract.getPaymentHistory(BigInt(raw.id))
  return {
    id: toText(raw.id),
    propertyId: toText(raw.propertyId),
    propertyTitle: property?.title ?? `Property #${raw.propertyId}`,
    location: property?.location ?? '',
    requestId: toText(raw.requestId),
    owner: raw.owner,
    tenant: raw.tenant,
    monthlyRentWei: toText(raw.monthlyRent),
    depositWei: toText(raw.deposit),
    durationMonths: toNumber(raw.durationMonths),
    createdAt: dateString(raw.createdAt),
    activationDeadline: dateString(raw.activationDeadline),
    startDate: dateString(raw.startDate),
    endDate: dateString(raw.endDate),
    activationDeadlineTimestamp: toNumber(raw.activationDeadline),
    startDateTimestamp: toNumber(raw.startDate),
    endDateTimestamp: toNumber(raw.endDate),
    paidPeriods: toNumber(raw.paidPeriods),
    status: AGREEMENT_STATUSES[toNumber(raw.status)] ?? 'Pending',
    cancelReason: CANCEL_REASONS[toNumber(raw.cancelReason)] ?? 'None',
    payments: payments.map((payment) => ({
      periodIndex: toNumber(payment.periodIndex),
      amountWei: toText(payment.amount),
      tenant: payment.tenant,
      timestamp: dateString(payment.timestamp),
      late: Boolean(payment.late),
    })),
  }
}

export async function sendTransaction(method, args = [], overrides) {
  const contract = await getWriteContract()
  return overrides === undefined ? contract[method](...args) : contract[method](...args, overrides)
}

export async function submitPropertyDraft({ operation, propertyId, metadata, onSubmitted }) {
  const draft = await api.createDraft(operation, metadata, propertyId)
  const input = draft.propertyInput
  const args = [{
    title: input.title,
    location: input.location,
    monthlyRent: BigInt(input.monthlyRent),
    metadataHash: input.metadataHash,
    metadataURI: input.metadataURI,
  }]
  const tx = await sendTransaction(operation === 'create' ? 'registerProperty' : 'updateProperty', operation === 'create' ? args : [BigInt(propertyId), ...args])
  onSubmitted?.(tx.hash, draft)
  const receipt = await tx.wait()
  if (receipt.status !== 1) throw new Error(`Blockchain transaction failed: ${tx.hash}`)
  try {
    const confirmation = await api.confirmDraft(draft.draftId, tx.hash)
    return { draft, propertyId: confirmation.propertyId, txHash: tx.hash, synced: true }
  } catch (error) {
    return { draft, propertyId, txHash: tx.hash, synced: false, syncError: error.message }
  }
}

export function getPropertyImageUrl(property) {
  const image = property?.images?.[0]
  return image?.storageKey ? uploadUrl(image.storageKey) : null
}
