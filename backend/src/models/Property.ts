import mongoose from 'mongoose';

const imageSchema = new mongoose.Schema({
  storageKey: { type: String, required: true, match: /^[0-9a-f-]{36}\.(png|jpg|webp)$/i },
  sha256: { type: String, required: true, match: /^[0-9a-f]{64}$/ },
  mimeType: { type: String, required: true, enum: ['image/png', 'image/jpeg', 'image/webp'] },
  sizeBytes: { type: Number, required: true, min: 1, max: 5 * 1024 * 1024 },
}, { _id: false });

const documentSchema = new mongoose.Schema({
  storageKey: { type: String, required: true, match: /^[0-9a-f-]{36}\.pdf$/i },
  sha256: { type: String, required: true, match: /^[0-9a-f]{64}$/ },
  mimeType: { type: String, required: true, enum: ['application/pdf'] },
  sizeBytes: { type: Number, required: true, min: 1, max: 5 * 1024 * 1024 },
}, { _id: false });

const metadataFields = {
  chainId: { type: String, required: true },
  propertyId: { type: String, required: true },
  ownerAddress: { type: String, required: true, lowercase: true },
  title: { type: String, required: true, maxlength: 100 },
  location: { type: String, required: true, maxlength: 100 },
  description: { type: String, required: true, maxlength: 10000 },
  fullAddress: { type: String, default: null, maxlength: 500 },
  monthlyRentWei: { type: String, required: true, match: /^[1-9][0-9]*$/ },
  amenities: { type: [String], default: [] },
  contactNote: { type: String, default: null, maxlength: 2000 },
  images: { type: [imageSchema], default: [] },
  documents: { type: [documentSchema], default: [] },
  metadataHash: { type: String, required: true, match: /^0x[0-9a-f]{64}$/ },
  metadataURI: { type: String, default: '' },
  transactionHash: { type: String, required: true, lowercase: true },
  confirmedAt: { type: Date, required: true },
  archived: { type: Boolean, default: false },
};

const draftSchema = new mongoose.Schema({
  draftId: { type: String, required: true, unique: true },
  operation: { type: String, required: true, enum: ['create', 'update'] },
  chainId: { type: String, required: true },
  targetPropertyId: { type: String, default: null },
  title: metadataFields.title,
  location: metadataFields.location,
  description: metadataFields.description,
  fullAddress: metadataFields.fullAddress,
  monthlyRentWei: metadataFields.monthlyRentWei,
  amenities: metadataFields.amenities,
  contactNote: metadataFields.contactNote,
  images: metadataFields.images,
  documents: metadataFields.documents,
  metadataHash: metadataFields.metadataHash,
  metadataURI: metadataFields.metadataURI,
  status: { type: String, required: true, enum: ['pending', 'confirmed', 'failed'], default: 'pending' },
  propertyId: { type: String, default: null },
  transactionHash: { type: String, default: null, lowercase: true },
  expiresAt: { type: Date, default: () => new Date(Date.now() + 24 * 60 * 60 * 1000) },
}, { timestamps: true, strict: 'throw' });
draftSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const propertySchema = new mongoose.Schema(metadataFields, { timestamps: true, strict: 'throw' });
propertySchema.index({ chainId: 1, propertyId: 1 }, { unique: true });
propertySchema.index({ chainId: 1, archived: 1, updatedAt: -1 });

export const PropertyDraftModel = (mongoose.models.PropertyDraft ?? mongoose.model('PropertyDraft', draftSchema)) as mongoose.Model<any>;
export const PropertyModel = (mongoose.models.Property ?? mongoose.model('Property', propertySchema)) as mongoose.Model<any>;
