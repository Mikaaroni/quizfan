import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler } from '../lib/asyncHandler.js';
import { getSupabase, STORAGE_BUCKET } from '../lib/supabase.js';

interface DetectedMedia {
  mime: string;
  ext: string;
  mediaType: 'IMAGE' | 'VIDEO';
}

/**
 * Inspect file magic bytes rather than trusting client-provided filename/Content-Type.
 */
function detectMediaFromMagicBytes(buf: Buffer): DetectedMedia | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg', mediaType: 'IMAGE' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: '.png', mediaType: 'IMAGE' };
  }
  // GIF: GIF87a or GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return { mime: 'image/gif', ext: '.gif', mediaType: 'IMAGE' };
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: '.webp', mediaType: 'IMAGE' };
  }
  // MP4 / ISO Base Media: bytes 4..8 == 'ftyp'
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    return { mime: 'video/mp4', ext: '.mp4', mediaType: 'VIDEO' };
  }
  // WEBM / Matroska: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { mime: 'video/webm', ext: '.webm', mediaType: 'VIDEO' };
  }

  return null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB
});

export const mediaRouter = Router();

mediaRouter.post(
  '/upload',
  requireAuth,
  upload.single('file'),
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    if (!req.file || !req.file.buffer) {
      res.status(400).json({ error: 'No file uploaded' });
      return;
    }

    const detected = detectMediaFromMagicBytes(req.file.buffer);
    if (!detected) {
      res.status(400).json({
        error: 'Unsupported or corrupted media file. Allowed: JPEG, PNG, GIF, WEBP, MP4, WEBM.',
      });
      return;
    }

    const filename = `${req.user!.userId}/${crypto.randomUUID()}${detected.ext}`;
    const supabase = getSupabase();

    const { error: uploadErr } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(filename, req.file.buffer, {
        contentType: detected.mime,
        cacheControl: '31536000',
        upsert: false,
      });

    if (uploadErr) {
      throw new Error(`Storage upload failed: ${uploadErr.message}`);
    }

    const { data: pub } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filename);

    res.status(201).json({
      url: pub.publicUrl,
      mediaType: detected.mediaType,
      filename,
    });
  })
);
