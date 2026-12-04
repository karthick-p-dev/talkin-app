# Cloudflare R2 setup for photos

The backend keeps photos on local disk by default. Follow these steps to switch to R2.

1. Make a bucket. Cloudflare dashboard -> R2 -> Create bucket (for example `talkin-media`). Note your Account ID (R2 overview page, right side).
2. Make an API token. R2 -> Manage API tokens -> Create API token.
   - Permission: Object Read & Write.
   - Scope: Apply to specific buckets only -> pick `talkin-media`.
   - Copy the Access Key ID and Secret Access Key. The secret shows once.
3. Put the values in `~/.kiro/crew/.env` (never in git):

   ```
   TALKIN_MEDIA_STORE=r2
   TALKIN_R2_ACCOUNT_ID=<account id>
   TALKIN_R2_ACCESS_KEY_ID=<access key id>
   TALKIN_R2_SECRET_ACCESS_KEY=<secret access key>
   TALKIN_R2_BUCKET=talkin-media
   ```

4. Optional, a public address so phones load photos straight from Cloudflare:
   - Custom domain: bucket -> Settings -> Custom Domains -> add `media.example.com`. Or enable the `r2.dev` URL (fine for testing, rate limited).
   - Add `TALKIN_R2_PUBLIC_BASE_URL=https://media.example.com` (no trailing slash needed).
   - With it set, uploads return `url = <base>/<id>.jpg` and `GET /api/media/{id}` answers 302 to it.
   - Without it, the backend streams each photo from R2.
5. Restart the backend. If a variable is missing, startup stops and names the missing variables.

Objects are saved as `<id>.jpg` with `Content-Type: image/jpeg` and `Cache-Control: public, max-age=31536000, immutable`.

Old photos on local disk are not copied. Upload them to the bucket as `<id>.jpg` if you need them.
