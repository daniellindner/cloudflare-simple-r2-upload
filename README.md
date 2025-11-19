# Cloudflare R2 Upload API

A minimal Cloudflare Worker that provides an API endpoint to generate pre-signed upload URLs for Cloudflare R2 storage. Designed for uploading encoded video files from video game recordings.

## Features

- Generate pre-signed upload URLs for Cloudflare R2 storage
- API key authentication for secure access
- User ID-based file organization (hashed for privacy)
- Timestamp-based unique file paths to support multiple uploads per user
- Simple GET API endpoint
- Health check endpoint

## Prerequisites

- Node.js 18+ and npm
- Cloudflare account with R2 storage enabled
- R2 bucket created
- R2 API tokens (Access Key ID and Secret Access Key)

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Create a `.dev.vars` file in the project root (this file is gitignored):

```bash
cp .dev.vars.example .dev.vars
```

Edit `.dev.vars` with your R2 credentials and API key:

```
R2_ACCESS_KEY_ID=your_access_key_id_here
R2_SECRET_ACCESS_KEY=your_secret_access_key_here
R2_ACCOUNT_ID=your_account_id_here
R2_BUCKET_NAME=your_bucket_name_here
API_KEY=your_api_key_here
```

### 3. Update wrangler.toml

Edit `wrangler.toml` and set your bucket name:

```toml
[[r2_buckets]]
binding = "R2_BUCKET"
bucket_name = "your-actual-bucket-name"
```

### 4. Deploy Secrets (for production)

For production deployment, set secrets using Wrangler:

```bash
wrangler secret put R2_ACCESS_KEY_ID
wrangler secret put R2_SECRET_ACCESS_KEY
wrangler secret put R2_ACCOUNT_ID
wrangler secret put R2_BUCKET_NAME
wrangler secret put API_KEY
```

## Development

Run the worker locally:

```bash
npm run dev
```

The worker will be available at `http://localhost:8787`

## API Usage

### Health Check

**Endpoint:** `GET /`

**Response:** `{"status": "ok"}`

### Generate Upload URL

**Endpoint:** `GET /upload-url`

**Headers:**
- `X-API-Key` (required) - API key for authentication

**Query Parameters:**
- `userId` (required) - User identifier

**Example Request:**

```bash
curl "http://localhost:8787/upload-url?userId=user123" \
  --header "X-API-Key: your_api_key_here"
```

**Example Response:**

```json
{
  "uploadUrl": "https://your-account-id.r2.cloudflarestorage.com/your-bucket/hashed-user-id-2024-01-15-14-30-45-0123?X-Amz-Algorithm=...",
  "key": "a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3-2024-01-15-14-30-45-0123",
  "expiresIn": 3600
}
```

### Upload File

Use the `uploadUrl` from the response to upload your file:

```bash
curl -X PUT "$UPLOAD_URL" \
  --data-binary @your-video-file.mp4 \
  --header "Content-Type: video/mp4"
```

## R2 Bindings vs S3 API

This project uses the **S3-compatible API** with credentials rather than R2 bindings. Here's why:

### R2 Bindings
- **What they are**: Direct access to R2 buckets from Workers without credentials
- **How to use**: Access via `env.BINDING_NAME` (e.g., `env.R2_BUCKET`)
- **When to use**: Direct read/write operations from your Worker code
- **Limitation**: Cannot generate pre-signed URLs

### S3-Compatible API (What we use)
- **What it is**: AWS S3-compatible API that requires credentials
- **How to use**: AWS SDK with Access Key ID and Secret Access Key
- **When to use**: Generating pre-signed URLs for client-side uploads
- **Why we use it**: Pre-signed URLs require the S3 API to sign the URLs

**Note**: The `bucket_name` in `wrangler.toml` must match your actual bucket name exactly (case-sensitive, hyphens vs underscores matter). The `binding` name is just a variable name and can be anything.

## File Storage

Files are stored in R2 with the following naming convention:
- Format: `{hashed-user-id}-{timestamp}`
- Hash: SHA-256 of the user ID
- Timestamp: `YYYY-MM-DD-HH-MM-SS-MMMM` (4-digit milliseconds)

This ensures:
- User privacy (user IDs are hashed)
- Unique file paths for multiple uploads from the same user
- No file extensions (encoded video format)

## Deployment

Deploy to Cloudflare Workers:

```bash
npm run deploy
```

## Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `R2_ACCESS_KEY_ID` | R2 API Access Key ID | Yes |
| `R2_SECRET_ACCESS_KEY` | R2 API Secret Access Key | Yes |
| `R2_ACCOUNT_ID` | Cloudflare Account ID | Yes |
| `R2_BUCKET_NAME` | R2 Bucket Name | Yes |
| `API_KEY` | API key for authenticating requests | Yes |

## Project Structure

```
.
├── src/
│   └── index.ts          # Worker entry point
├── wrangler.toml         # Cloudflare Worker configuration
├── tsconfig.json         # TypeScript configuration
├── package.json          # Dependencies and scripts
├── .dev.vars.example     # Example environment variables
└── README.md             # This file
```

## License

ISC
