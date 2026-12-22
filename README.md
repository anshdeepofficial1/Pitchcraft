# AniDash • Streamyfin Android preview

An Android source port in TypeScript and Expo. The legacy gallery is preserved on [archive/pitchcraft-047c464](https://github.com/anshdeepofficial1/Pitchcraft/tree/archive/pitchcraft-047c464).

## Run locally

Use Node 24, Bun 1.5, Android Studio, a compatible JDK and Android SDK. Clone recursively to include the complete [Streamyfin source](https://github.com/streamyfin/streamyfin/tree/7933b6783f8f8ff34e752f754ab7cc3f9b6d72ac) at upstream/streamyfin. The build uses the checked-in components and module at the root, so the upstream checkout is optional.

```sh
git clone --recurse-submodules https://github.com/anshdeepofficial1/Pitchcraft.git
cd Pitchcraft
bun install --frozen-lockfile
bun run check
bun test tests
bun run android
```

Use an Android native development build. Expo Go cannot load the native carousel or account and notification modules. Debug builds use com.anidash.anime.preview. Avoid having two apps that claim the same OAuth callback installed during sign-in tests. Release builds use com.anidash.anime and version code 5000001. Export ANIDASH_KEY_PROPERTIES pointing at a private external properties file with storeFile (absolute path recommended), storePassword, keyAlias and keyPassword. No release key is bundled. Do not replace an existing installation until backup, signature and migration checks pass.

## What is implemented

- Native Streamyfin Compose hero carousel, adapted poster, overview, progress bar and blur components. New Android screens use an anime catalog instead of a Jellyfin login. This is a partial visual port.
- AniList trending, airing, popular, upcoming, top lists, title details, related titles, characters, trailers and local airing reminders. Search AniList and MyAnimeList. Jikan episode labels and filler flags degrade to episode numbers on failure. Five series have curated AniDash arc ranges.
- Local, AniList and MAL profiles. Use More to sign in, Library to refresh. Each tracker has its own list and pending edits. Change rating/status or mark an episode watched to write to that service. Switch by signing out. No automatic merging between different accounts. Reads and writes preserve the AniDash shx checkpoint in notes. A newer conflicting cloud edit blocks upload. Discard the pending edit to refresh from the server.
- Import videos or play direct HTTPS links you control. Save direct MP4 files, use native controls and choose preferred embedded track languages. Progress updates on pause, background and completion. No bundled streaming providers.
- MangaDex search, chapters, reader, history, bookmarks, offline chapters. Public JSON extension catalog browsing and language filtering only.
- Local startup lock, list export and local missing-item import, AniDash Go pairing by code, news, feedback, owner-only statistics, issue listing, broadcast confirmation, notification inbox and optional OneSignal. Network actions use existing services. Do not submit feedback, pair or broadcast against production during development.
- AniCORE intentionally excluded.

## Configuration

Only public OAuth client IDs are used. EXPO_PUBLIC_ANILIST_CLIENT_ID and EXPO_PUBLIC_MAL_CLIENT_ID default to the original Android application registrations. Their callbacks must be shonenx://callback and anidash://mal-auth respectively. Configure authorized registrations before distribution. Set EXPO_PUBLIC_ONESIGNAL_APP_ID to enable OneSignal on an authorized build. Never add client secrets, REST keys, admin PINs, account tokens or signing material to this repository.

## Verification and remaining gaps

The test suite uses isolated tracker transports. It does not sign in to real accounts or modify lists. Recheck production login, restoration, conflict resolution, push, pairing, admin access and offline playback on a physical Android device. Exporting a Metro bundle does not compile the Android binary.

Remaining work includes the native Aniyomi/Mangayomi runtime, automatic provider selection and Hindi availability, background/HLS downloads, full language catalogs, rich subtitle and player controls, complete historical database import, complete device and issue administration, tracker deletion and multi-account workflows, the remaining original settings and full Android UI/feature parity. No OneSignal ID, production credentials, APK or deployment is included.

## Attribution

[Streamyfin](https://github.com/streamyfin/streamyfin) at 7933b6783f8f8ff34e752f754ab7cc3f9b6d72ac supplies modules/hero-carousel, PlatformBlurView and the basis for Poster, OverviewText and ProgressBar. The root client is provided under MPL-2.0 (LICENSE.txt) except as separately noted. The original [AniDash](https://github.com/anshdeepofficial1/AniDash/tree/10a587bb414513ab87f5b9ef918c8ca50ffa8da8) icon, translated progress logic, episode grouping data and API integration adaptations are credited to Anshdeep Singh under the accompanying Apache 2.0 notice (ANIDASH-LICENSE.md). Changes include native presentation adapters, TypeScript models, sync queue and Android-specific app configuration. Third-party names and services belong to their respective owners.
