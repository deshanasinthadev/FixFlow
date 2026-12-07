import { fail } from './operations-store.mjs'

const maxBytes = 2 * 1024 * 1024
const maxBase64Length = Math.ceil(maxBytes / 3) * 4
export const maxUploadBody = maxBase64Length + 1024
const signatures = {
  'application/pdf': Buffer.from('%PDF-'),
  'image/png': Buffer.from('89504e470d0a1a0a', 'hex'),
  'image/jpeg': Buffer.from('ffd8ff', 'hex'),
}

export function parseUpload({ fileName, contentType, base64 }, types) {
  if (typeof fileName !== 'string' || !fileName.trim() || fileName.length > 120) {
    throw fail(400, 'Use a filename of up to 120 characters.')
  }
  if (typeof base64 !== 'string' || base64.length > maxBase64Length) throw fail(413, 'Files must be at most 2 MB.')
  const bytes = Buffer.from(base64, 'base64')
  const signature = types.includes(contentType) ? signatures[contentType] : null
  if (bytes.length > maxBytes) throw fail(413, 'Files must be at most 2 MB.')
  if (!signature || !bytes.subarray(0, signature.length).equals(signature) || bytes.toString('base64') !== base64) {
    throw fail(415, 'File type or contents did not match the allowed formats.')
  }
  return { fileName: fileName.replace(/[/\\\x00-\x1f\x7f]/g, '_').trim(), contentType, bytes }
}
