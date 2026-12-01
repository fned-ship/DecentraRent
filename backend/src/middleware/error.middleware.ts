import type { ErrorRequestHandler } from 'express';
import multer from 'multer';
import { HttpError } from '../services/property.service.js';

export const errorMiddleware: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error instanceof HttpError) {
    response.status(error.statusCode).json({ error: error.message });
    return;
  }
  if (error instanceof multer.MulterError) {
    response.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'Image exceeds the 5 MiB upload limit.' : 'Invalid image upload.' });
    return;
  }
  if (error instanceof Error && (error.message.startsWith('Only PNG, JPEG, and WebP') || error.message.startsWith('Only valid PDF'))) {
    response.status(400).json({ error: error.message });
    return;
  }
  if (typeof error === 'object' && error !== null && 'status' in error && Number((error as { status: unknown }).status) === 404) {
    response.status(404).json({ error: 'File not found.' });
    return;
  }
  if (error?.name === 'ValidationError' || error?.name === 'CastError') {
    response.status(400).json({ error: 'Request data failed validation.' });
    return;
  }
  if (error?.name?.startsWith('Mongo') || error?.name?.startsWith('Mongoose') || (error instanceof Error && error.message.includes('buffering timed out'))) {
    response.status(503).json({ error: 'Property metadata database is unavailable. Start the configured local MongoDB service and retry.' });
    return;
  }
  const message = error instanceof Error ? error.message : 'Unexpected server error.';
  response.status(500).json({ error: process.env.NODE_ENV === 'production' ? 'Unexpected server error.' : message });
};
