# Publishing Emberwood Run to the Google Play Store

Emberwood Run is configured as a Play Store–ready Progressive Web App (PWA) for **Trusted Web Activity (TWA)** packaging with offline service-worker caching, fullscreen landscape/portrait support, Android hardware back-button handling, maskable icons, Digital Asset Links, and a privacy policy at `/privacy.html`.

## Option A: Package with PWABuilder (Easiest, No Local Android SDK Needed)
1. Publish/deploy this app to its public HTTPS URL.
2. Open [pwabuilder.com](https://www.pwabuilder.com/) and enter your deployed HTTPS URL.
3. Click **Package For Stores → Android (Google Play)**, set package ID `com.emberwoodrun.game`, choose **Display Mode: Fullscreen**, and download the signed `.aab` bundle and `assetlinks.json`.
4. Copy the generated SHA-256 fingerprint into `public/.well-known/assetlinks.json` and redeploy so the Chrome address bar is hidden on launch.

## Option B: Package Locally with Google Bubblewrap CLI
1. Install Bubblewrap: `npm i -g @bubblewrap/cli`
2. Update `host` and URLs in `twa-manifest.json` if you use a custom domain.
3. Run `bubblewrap build` to generate `app-release-bundle.aab` and your signing key fingerprint.
4. Paste your Play Console **App Signing SHA-256 certificate fingerprint** into `public/.well-known/assetlinks.json` and redeploy.

## Google Play Console Checklist
- **App Bundle**: Upload `app-release-bundle.aab`.
- **Privacy Policy URL**: `https://<your-domain>/privacy.html` (zero data collection, local storage only, no ads).
- **Content Rating**: Family-friendly / Everyone (no violence/gore, no user data sharing, no ads).
- **Digital Asset Links**: Verify `https://<your-domain>/.well-known/assetlinks.json` returns HTTP 200 JSON with your Play Console SHA-256 fingerprint.
