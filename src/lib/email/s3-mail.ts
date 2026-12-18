import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";

/**
 * Reads a received email's raw MIME from the S3 bucket SES stores it in
 * (the receipt rule's S3 action). Uses the same AWS keys as sending, which
 * need s3:GetObject on that bucket.
 */
let client: S3Client | null = null;
function s3(): S3Client {
  client ??= new S3Client({
    region: process.env.AWS_SES_REGION,
    credentials: {
      accessKeyId: process.env.AWS_SES_ACCESS_KEY_ID!,
      secretAccessKey: process.env.AWS_SES_SECRET_ACCESS_KEY!,
    },
  });
  return client;
}

export async function readRawEmail(bucket: string, key: string): Promise<Buffer> {
  const res = await s3().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!res.Body) throw new Error("Empty email object");
  return Buffer.from(await res.Body.transformToByteArray());
}
