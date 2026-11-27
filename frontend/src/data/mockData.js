// Sample data for the Phase 2 preview. Replaced by on-chain data in Phase 6.
// The owner and tenant addresses are Hardhat's public test accounts #0 and #1.
export const OWNER_ADDRESS = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'
export const TENANT_ADDRESS = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8'
const OTHER_OWNER = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC'

// Rents are in test ETH. Status values match the Phase 1 specification.
export const properties = [
  {
    id: 1,
    title: 'Bright 2-bedroom near the old town',
    city: 'Lisbon',
    area: 'Alfama',
    type: 'Apartment',
    monthlyRentEth: 0.9,
    bedrooms: 2,
    bathrooms: 1,
    areaM2: 74,
    status: 'Available',
    owner: OWNER_ADDRESS,
    description:
      'A sunny second-floor apartment with high ceilings, original tiles and a quiet inner courtyard. Five minutes on foot from the tram and the river.',
    amenities: ['Wi-Fi', 'Washing machine', 'Heating', 'Courtyard'],
  },
  {
    id: 2,
    title: 'Modern studio with balcony',
    city: 'Berlin',
    area: 'Kreuzberg',
    type: 'Studio',
    monthlyRentEth: 0.55,
    bedrooms: 0,
    bathrooms: 1,
    areaM2: 32,
    status: 'Rented',
    owner: OWNER_ADDRESS,
    description:
      'Compact, fully furnished studio on the fourth floor with a south-facing balcony, a built-in kitchen and a fast fibre connection.',
    amenities: ['Furnished', 'Balcony', 'Wi-Fi', 'Elevator'],
  },
  {
    id: 3,
    title: 'Family house with garden',
    city: 'Porto',
    area: 'Boavista',
    type: 'House',
    monthlyRentEth: 1.6,
    bedrooms: 4,
    bathrooms: 3,
    areaM2: 180,
    status: 'Reserved',
    owner: OWNER_ADDRESS,
    description:
      'Spacious detached house with a private garden, a garage and a fitted kitchen. Close to schools, a park and the metro line.',
    amenities: ['Garden', 'Garage', 'Heating', 'Dishwasher', 'Pets allowed'],
  },
  {
    id: 4,
    title: 'Loft in a converted warehouse',
    city: 'Barcelona',
    area: 'Poblenou',
    type: 'Loft',
    monthlyRentEth: 1.25,
    bedrooms: 1,
    bathrooms: 1,
    areaM2: 95,
    status: 'Available',
    owner: OWNER_ADDRESS,
    description:
      'Open-plan loft with exposed brick, five-metre ceilings and large industrial windows. Ten minutes from the beach.',
    amenities: ['Air conditioning', 'Wi-Fi', 'Washing machine', 'Elevator'],
  },
  {
    id: 5,
    title: 'Quiet 1-bedroom by the canal',
    city: 'Amsterdam',
    area: 'Jordaan',
    type: 'Apartment',
    monthlyRentEth: 1.1,
    bedrooms: 1,
    bathrooms: 1,
    areaM2: 52,
    status: 'Available',
    owner: OTHER_OWNER,
    description:
      'Renovated one-bedroom apartment overlooking a canal, with a separate kitchen and plenty of storage. Bicycle shed in the building.',
    amenities: ['Wi-Fi', 'Heating', 'Bike storage', 'Dishwasher'],
  },
  {
    id: 6,
    title: 'Penthouse with city views',
    city: 'Vienna',
    area: 'Innere Stadt',
    type: 'Apartment',
    monthlyRentEth: 1.9,
    bedrooms: 3,
    bathrooms: 2,
    areaM2: 130,
    status: 'Available',
    owner: OTHER_OWNER,
    description:
      'Top-floor penthouse with a wraparound terrace, two bathrooms and views over the historic centre. Concierge and underground parking included.',
    amenities: ['Terrace', 'Parking', 'Elevator', 'Air conditioning', 'Concierge'],
  },
  {
    id: 7,
    title: 'Cozy attic apartment',
    city: 'Prague',
    area: 'Vinohrady',
    type: 'Apartment',
    monthlyRentEth: 0.7,
    bedrooms: 1,
    bathrooms: 1,
    areaM2: 45,
    status: 'Available',
    owner: OTHER_OWNER,
    description:
      'Charming attic flat with wooden beams and skylights, in a lively neighbourhood full of cafes and parks.',
    amenities: ['Wi-Fi', 'Heating', 'Washing machine'],
  },
  {
    id: 8,
    title: 'Renovated townhouse',
    city: 'Rotterdam',
    area: 'Kralingen',
    type: 'House',
    monthlyRentEth: 1.4,
    bedrooms: 3,
    bathrooms: 2,
    areaM2: 140,
    status: 'Available',
    owner: OTHER_OWNER,
    description:
      'Three-storey townhouse with a roof terrace, a modern kitchen and a small back garden. Tram stop at the end of the street.',
    amenities: ['Roof terrace', 'Garden', 'Heating', 'Dishwasher', 'Bike storage'],
  },
]

// Request statuses: Open, Accepted, Rejected, Withdrawn
export const requests = [
  { id: 1, propertyId: 1, tenant: TENANT_ADDRESS, durationMonths: 6, status: 'Open', createdAt: '2026-11-20' },
  { id: 2, propertyId: 1, tenant: '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC', durationMonths: 12, status: 'Open', createdAt: '2026-11-22' },
  { id: 3, propertyId: 4, tenant: '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC', durationMonths: 3, status: 'Open', createdAt: '2026-11-24' },
  { id: 4, propertyId: 3, tenant: TENANT_ADDRESS, durationMonths: 12, status: 'Accepted', createdAt: '2026-11-18' },
  { id: 5, propertyId: 6, tenant: TENANT_ADDRESS, durationMonths: 6, status: 'Rejected', createdAt: '2026-10-30' },
]

// Agreement statuses: Pending, Active, Completed, Cancelled
export const agreements = [
  {
    id: 1,
    propertyId: 2,
    owner: OWNER_ADDRESS,
    tenant: TENANT_ADDRESS,
    monthlyRentEth: 0.55,
    depositEth: 0.55,
    durationMonths: 6,
    status: 'Active',
    paidPeriods: 3,
    startDate: '2026-09-01',
    endDate: '2027-02-28',
    activationDeadline: null,
  },
  {
    id: 2,
    propertyId: 3,
    owner: OWNER_ADDRESS,
    tenant: TENANT_ADDRESS,
    monthlyRentEth: 1.6,
    depositEth: 1.6,
    durationMonths: 12,
    status: 'Pending',
    paidPeriods: 0,
    startDate: null,
    endDate: null,
    activationDeadline: '2026-11-30',
  },
  {
    id: 3,
    propertyId: 7,
    owner: OTHER_OWNER,
    tenant: TENANT_ADDRESS,
    monthlyRentEth: 0.7,
    depositEth: 0.7,
    durationMonths: 6,
    status: 'Completed',
    paidPeriods: 6,
    startDate: '2026-01-01',
    endDate: '2026-06-30',
    activationDeadline: null,
  },
]

export function getPropertyById(id) {
  return properties.find((property) => property.id === Number(id))
}