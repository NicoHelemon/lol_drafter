# Analysis loading — 1B

The statistical population, weights, rejection sampler, calibration and score formula are unchanged. The histogram now uses fixed `[k/40,(k+1)/40)` bins (0.025 index point); moments, signs and quantiles still use unrounded scores.

## Published format

One optional artifact per immutable snapshot and format version, in the public Supabase Storage bucket `statistics-analysis`:

- `<snapshot>/v1/analysis-<compressed-sha256>.bin.gz`: content-addressed gzip object, one-year cache lifetime.
- `<snapshot>/v1/manifest.json`: descriptor uploaded **after** the data object, 60-second cache lifetime.

The binary is little endian: magic `DRAANA01` (8 bytes), UTF-8 JSON header length (uint32), JSON header, zero padding to the next 8-byte boundary, then two Float64 arrays and two byte arrays. For width `W = number of champions × 5`, each array has `T = W(W−1)/2` entries. The header binds the snapshot ID, complete champion ordering, roles, full source metadata, calibration and role catalogue. There is no eligibility filtering in this file.

Payload layout: `S[T]`, `M[T]`, `S direction masks[T]`, `M direction masks[T]`. The canonical pair has indices `a < b`; its index is `a(2W−a−1)/2 + b−a−1`. Indices are role-major in Top/Jungle/Mid/ADC/Support order, with numeric champion ID order inside each role. Masks preserve each available original direction: bit 0 = a→b, bit 1 = b→a. A zero mask is unknown; a nonzero mask with value zero is known neutral. The matchup value changes sign for reverse lookup; synergy does not.

The generator adjusts each original direction **once**, with the existing `delta2 × n/(n+k)` operation, then uses `(forward+reverse)/2` for S and `(forward−reverse)/2` for M. Original Delta 2 values remain untouched in the database. Float64 values are never quantized or shrunk again by the client. The descriptor includes compressed and decoded SHA-256 hashes and exact lengths. The Worker checks these, dimensions, value bounds, masks and full context agreement before adopting any data.

## Publication and lifecycle

`analysis_artifact.py` builds from the verified local source rows and the exact calibration selected by `publish.py`. The authoritative raw publication transaction finishes first. Artifact generation/upload is an optional post-publication action: a failure emits a warning and records `analysisArtifact.status=unavailable`, while the daily raw publication remains successful. Clients can use the raw fallback during the short interval before the artifact appears. Collection and current room data do not depend on Storage.

`artifact_storage.py` uses server-only credentials. It can use `SUPABASE_SERVICE_ROLE_KEY`; otherwise it obtains the project's server API key using the management credential already configured for daily refresh. The key stays in server memory, outside manifests, artifacts, logs and frontend bundles. The dedicated bucket is public because it contains only aggregate public statistics; no player/profile/room data is added and no user write policy is introduced. No database migration is needed.

After database snapshot maintenance, best-effort object cleanup removes only recognized v1 files whose snapshot row no longer exists. It uses the Storage API, never SQL mutations of `storage.objects`. Live/retained snapshot objects are kept. Cleanup failure is nonfatal and can be retried by the backfill workflow.

`Backfill analysis artifact` is a manual main-only workflow, sharing the refresh concurrency group. It reads one already-ready snapshot, verifies its complete source identity, uses its stored calibration, and uploads the compact file. It never collects Lolalytics, refits calibration, changes `statistics_current`, or modifies rooms. Blank snapshot input means current. This enables the feature immediately without waiting for the next daily collection and supports retained older snapshots.

## Worker, cache and fallback

1. Reuse loaded in-memory data.
2. Restore and validate a cached compact artifact when available.
3. Reuse existing 1A row caches before downloading an unnecessary new file.
4. If rows are still missing, try the compact manifest and object.
5. If absent, unavailable, incompatible or corrupt, keep using the existing raw shard path for the missing rows only.

The existing IndexedDB v1 schema is preserved: compact entries use the reserved row key `<snapshot>/@compact-v1`, which cannot collide with numeric champion–role keys. Older tabs only request their usual row keys, and their pruning also safely removes expired compact entries. No schema upgrade can be blocked by an old tab. The compressed file is persisted only after full verification; corrupt cached files are removed and fetched again. Both raw and compact entries share the existing two-snapshot retention.

The manifest request has a 5-second bound; the larger data download has a 60-second bound. A failed compact attempt is not repeated for every edit in the same minute. Cancellation and stale-result guards cover fetch, decompression, checksums, preparation and sampling. Missing raw fragments still require checking that their snapshot exists: a purged snapshot cannot become invented neutral statistics.

A cached compact file covers all champion–role combinations, including arbitrary exotic allies, so composition, seed and ban changes need no additional pair downloads. Older snapshots without an artifact retain the 1A behavior. Format, calibration or champion ordering disagreements use the fallback rather than interpreting incompatible bytes.

## Validation and measurement

The Python producer is invoked by TypeScript tests to check the real cross-language format. Tests cover score/coverage equivalence, known zero versus unknown, both orientations, cancellation, corrupt files/cache, wrong context, unavailable files, retained raw caches and optional publication failure. Lifecycle tests ensure only deleted snapshots' known Storage files are pruned.

On real snapshot `b293f5acadc2129e9b5696ec5690aa9f41ad8e9c01b431d853c36b8c9902b773`, the complete artifact covers **865 champion–roles** and **794,967 raw directional records**. Size: **3,416,502 compressed bytes**, **6,801,640 decoded bytes**; generation: **4.28 seconds** on the Cloud machine. The 1A eligible-only acquisition used 350 fragments and 71,359,445 decoded JSON bytes. Decoded JSON size is not the same as compressed network transfer size.

A comparison with a frozen checkout of 1A (`9e52a5b`) checked **747,360 relation/pair combinations** with identical values and direction counts. Eight 100,000-scenario runs (two seeds each for the reference, Renata jungle, Karma top and an unusual-role composition) had **zero score difference**, identical coverage, moments, quantiles and signs. Histogram grouping intentionally differs because the bin width changed.

### Browser measurements on the live snapshot

Measured in Chromium on the same Cloud machine, using frozen 1A Worker `9e52a5b` and 1B Worker `c3ca966`, the reference composition, seed `20261216`, and 100,000 accepted enemy teams. A fresh browser context was used for each version. Context metadata was supplied identically; the common snapshot, metadata, calibration and catalogue requests are excluded and unchanged.

| Measurement | 1A | 1B |
|---|---:|---:|
| Cold interaction GET responses | 18 (350 rows in batches) | 2 (manifest + artifact, all 865 roles) |
| Decoded data bytes | 71,359,445 | 6,801,640 |
| Observed cold GET response wire bytes | 4,341,903 | 3,421,483 |
| Cold interaction loading | 8,062.5 ms | 1,298.9 ms |
| Cold preparation / sampling / statistics | 33.6 / 217.1 / 29.4 ms | 29.5 / 197.9 / 33.3 ms |
| Cold total Worker time | 8,342.6 ms | 1,559.6 ms |
| Next analysis, memory, total Worker | 284.5 ms | 242.4 ms |
| New Worker, IndexedDB, loading / total | 169.1 / 452.1 ms | 293.5 / 551.2 ms |
| Subsequent Renata jungle, additional GETs / total Worker | 1 / 549.3 ms | 0 / 220.4 ms |

The decoded data reduction is **90.5%**; the observed GET wire reduction is **21.2%**, because the old JSON already used HTTP gzip. Cold loading is **83.9%** faster in this measurement. The disk-cache restart is about 0.10 seconds slower overall while validating/decompressing all 865 roles; memory reuse remains fast and neither cache path downloads interactions. These are point measurements, not averaged benchmarks; differences in sampling time do not imply a scoring algorithm change.

Wire bytes come from DevTools `Network.loadingFinished.encodedDataLength` for GET responses, including HTTP headers as reported by Chromium. Upload/request bytes, possible CORS preflights and TLS framing are not measured. Browser caches were cold; the server CDN was not purged. Decoded file size is not a measurement of peak JS heap. The four browser runs had identical score/team SHA-256 hashes and identical statistics across versions.

The backfill workflow successfully published the real artifact using existing GitHub secrets, without a database migration or pointer change. Daily generation reuses already-collected source rows, adds approximately 4.28 seconds of local generation plus upload, and stores 3,416,502 bytes plus a 391-byte manifest per snapshot. Thirty snapshots of this size would use about 102.5 MB; actual size and retention depend on the data/database maintenance.

The deployed Netlify page was also verified with real data: compact network/memory/disk paths, no additional downloads for Renata jungle, the 0.025 histogram, desktop/mobile rendering and no room reads or mutations. Complete CI passed Python, unit, build and browser checks.
