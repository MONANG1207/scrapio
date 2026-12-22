# SCRAPIO Mobile App (Android & iOS)

**Tagline:** Factory se Recycler, Seedha.

SCRAPIO is a **B2B industrial scrap marketplace and managed transportation service** connecting factories and manufacturing units with verified industrial buyers, recyclers, and processors.

## Key Product Rules
- **B2B Only**: No household or doorstep kabadi collection.
- **Multi-category**: Supports ferrous, non-ferrous, plastics, industrial electrical/equipment, and recoverable industrial packaging (admin-managed categories).
- **SCRAPIO-Managed Transportation**: SCRAPIO coordinates transport internally; no public tempo-driver marketplace.
- **Native Android & iOS**: Built with React Native + Expo + TypeScript + Expo Router (not a WebView wrapper).

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and populate your Supabase project URL and anon key:
   ```bash
   cp .env.example .env
   ```
3. Verify code quality & tests:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   ```
4. Start Expo dev server for Android / iOS:
   ```bash
   npx expo start
   ```
   - Press `a` for Android Emulator (requires Android Studio / SDK) or scan the QR code in Expo Go.
   - iOS native builds require macOS + Xcode or Expo EAS Build (free tier: 15 Android + 15 iOS builds/month).

## Documentation & Backend Handoff
- [BACKEND_GUIDE.md](./BACKEND_GUIDE.md) — Complete Supabase schema (27 tables), RLS plan, status transition RPC matrix, staged contact privacy, and security checklist for the backend teammate.
- [ARCHITECTURE.md](./ARCHITECTURE.md) — Mobile & planned backend structure.
- [SECURITY.md](./SECURITY.md) — Security model & safeguards.
- [PROJECT_STATUS.md](./PROJECT_STATUS.md) — Current phase status, blockers, and next steps.

## Localization
Scaffolding for **English (`en`)**, **Hindi (`hi`)**, and **Gujarati (`gu`)** is located in `src/lib/i18n/locales/`. Tax, legal, and financial translations require professional human review before production launch.
