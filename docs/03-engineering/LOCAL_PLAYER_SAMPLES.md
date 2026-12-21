# Local Player Samples

Development-only media used to exercise PG-004 playback controls. These files are not catalog entries, licensed HANA content, or production fixtures. Never publish them through a production route.

## Folder layout

| Folder | Contents | Tracked |
| --- | --- | --- |
| `apps/web/features/playback/fixtures/` | Five-second synthetic MP4 and synthetic Portuguese captions | Yes; small, authored test fixture |
| `.local/media/samples/sintel/` | Optional long-form Sintel MP4 | No; ignored by Git |

The `/dev/player` screen remains development-only. Its Sintel option is available only when the local file exists. The API route uses an explicit asset allowlist and supports byte ranges so the browser can seek through the long video.

## Sintel attribution and provenance

- Title: *Sintel* (2010), Blender Foundation / Durian Open Movie Project.
- Duration: approximately 15 minutes.
- License: Creative Commons Attribution 3.0 (CC BY 3.0). Required credit: “Sintel © copyright Blender Foundation | durian.blender.org”. Keep this attribution with any permitted copy or public use, and review the license and sharing guidance before redistribution.
- Source page: <https://durian.blender.org/download/>. The download page links to mirrors; the local copy used for development came from <https://peach.themazzone.com/durian/movies/sintel-1024-surround.mp4>.
- Local file: `.local/media/samples/sintel/Sintel-1024-surround.mp4` (1024-pixel version, 129,241,752 bytes).
- SHA-256 of the local copy: `1dc6f2ca9762dfcc7d1b1843129a3e4f351d1fe935dea2241c7b359c11ebc1d8`.
- License details: <https://durian.blender.org/about/> and <https://durian.blender.org/sharing/>.

The media file is intentionally not committed because it is approximately 129 MB. A developer may download it from the source above into the ignored path. No YouTube download or third-party streaming request is part of the player test flow.
