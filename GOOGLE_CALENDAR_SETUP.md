# Enable Google Calendar connection

If you see **"Unsupported provider: provider is not enabled"** or **"Google sign-in is not enabled"**, enable the Google provider in Supabase and add the redirect URI in Google Cloud.

---

## 1. Supabase Dashboard – enable Google provider

1. Open [Supabase Dashboard](https://supabase.com/dashboard) → your project.
2. Go to **Authentication** → **Providers**.
3. Find **Google** and turn it **ON**.
4. Enter:
   - **Client ID**: same as `GOOGLE_CLIENT_ID` in your `.env.local`
   - **Client Secret**: same as `GOOGLE_CLIENT_SECRET` in your `.env.local`
5. Save.

---

## 2. Google Cloud Console – add redirect URI

1. Open [Google Cloud Console](https://console.cloud.google.com/) → your project.
2. Go to **APIs & Services** → **Credentials**.
3. Open your **OAuth 2.0 Client ID** (Web application).
4. Under **Authorized redirect URIs**, add:
   ```
   https://yhkkmnoqffpfoxtnctrc.supabase.co/auth/v1/callback
   ```
   (If your Supabase project URL is different, use `https://<your-project-ref>.supabase.co/auth/v1/callback`.)
5. For local dev, you can also add:
   ```
   http://localhost:3000/auth/callback
   ```
6. Save.

---

## 3. Try again

In the app, open the **Tasks** panel and click **Connect Google Calendar**. You should be sent to Google to sign in and allow calendar access. After redirect, your calendar will be connected and new tasks will create events.
