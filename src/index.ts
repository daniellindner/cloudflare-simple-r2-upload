import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

interface Env {
  R2_ACCESS_KEY_ID: string;
  R2_SECRET_ACCESS_KEY: string;
  R2_ACCOUNT_ID: string;
  R2_BUCKET_NAME: string;
  API_KEY: string;
}

/**
 * Hash a string using SHA-256
 */
async function hashUserId(userId: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(userId);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Generate timestamp in format YYYY-MM-DD-HH-MM-SS-MMMM
 */
function generateTimestamp(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  const seconds = String(now.getSeconds()).padStart(2, "0");
  const milliseconds = String(now.getMilliseconds()).padStart(4, "0");
  
  return `${year}-${month}-${day}-${hours}-${minutes}-${seconds}-${milliseconds}`;
}

/**
 * Configure S3 client for Cloudflare R2
 * Uses path-style addressing: https://{account_id}.r2.cloudflarestorage.com/{bucket}/{key}
 * This matches the Cloudflare R2 documentation for AWS SDK usage
 * 
 * Note: We use the S3-compatible API (with credentials) instead of R2 bindings because:
 * - Pre-signed URLs require the S3 API to generate signed URLs
 * - R2 bindings provide direct access but don't support pre-signed URL generation
 * - The bucket_name in wrangler.toml must match the actual bucket name exactly
 */
function configureS3Client(env: Env): S3Client {
  return new S3Client({
    region: "auto",
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    },
    forcePathStyle: true, // Use path-style addressing for R2
  });
}

/**
 * Generate pre-signed upload URL for R2
 */
async function generatePresignedUrl(
  env: Env,
  bucket: string,
  key: string
): Promise<string> {
  const s3Client = configureS3Client(env);
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
  });

  return await getSignedUrl(s3Client, command, { expiresIn: 3600 });
}

/**
 * Validate API key from request headers
 */
function validateApiKey(request: Request, env: Env): boolean {
  const apiKey = request.headers.get("X-API-Key");
  return apiKey !== null && apiKey === env.API_KEY;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Validate API key for all requests
    if (!validateApiKey(request, env)) {
      return new Response(
        JSON.stringify({ error: "Unauthorized: Invalid or missing API key" }),
        {
          status: 401,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Handle root route for health check
    if (url.pathname === "/" && request.method === "GET") {
      return new Response(JSON.stringify({ status: "ok" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Handle GET /upload-url endpoint
    if (url.pathname === "/upload-url" && request.method === "GET") {
      const userId = url.searchParams.get("userId");

      if (!userId) {
        return new Response(
          JSON.stringify({ error: "userId parameter is required" }),
          {
            status: 400,
            headers: { "Content-Type": "application/json" },
          }
        );
      }

      try {
        // Hash the user ID
        const hashedUserId = await hashUserId(userId);

        // Generate timestamp
        const timestamp = generateTimestamp();

        // Create object key: hashed-user-id-timestamp
        const objectKey = `${hashedUserId}-${timestamp}`;

        // Generate pre-signed URL
        const uploadUrl = await generatePresignedUrl(
          env,
          env.R2_BUCKET_NAME,
          objectKey
        );

        return new Response(
          JSON.stringify({
            uploadUrl,
            key: objectKey,
            expiresIn: 3600,
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }
        );
      } catch (error) {
        console.error("Error generating pre-signed URL:", error);
        return new Response(
          JSON.stringify({ error: "Failed to generate upload URL" }),
          {
            status: 500,
            headers: { "Content-Type": "application/json" },
          }
        );
      }
    }

    // 404 for other routes
    return new Response("Not Found", { status: 404 });
  },
};

