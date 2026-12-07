import { Storage } from '@google-cloud/storage'

export function configureCloudStorage(bucketName) {
  if (!bucketName) return null
  const bucket = new Storage().bucket(bucketName)

  // The API account uses Application Default Credentials and the bucket's IAM policy.
  return {
    async upload(key, bytes, contentType) {
      await bucket.file(key).save(bytes, {
        metadata: { contentType },
        preconditionOpts: { ifGenerationMatch: 0 },
        resumable: false,
      })
    },
    async download(key) {
      const [bytes] = await bucket.file(key).download()
      return bytes
    },
    async remove(key) {
      await bucket.file(key).delete({ ignoreNotFound: true })
    },
  }
}
