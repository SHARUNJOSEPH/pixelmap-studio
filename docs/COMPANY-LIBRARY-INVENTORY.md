# Company LED library inventory

Source folder reviewed: C:\\Users\\user\\Downloads\\OneDrive_2026-12-08

The source folder currently contains 118 files: 81 PDF files and 36 CAD/3D/archive files. The inventory is intentionally separate from the application bundle; the app stores reviewed profile data and source evidence, not the full proprietary document collection.

## Ingested and evidence-backed

The following profiles are represented in src/domain/led/reviewed-product-profiles.ts with extracted values and source paths:

- Gloshine LM3.91
- Unilumin UGMII03 3.9 500x500
- Unilumin UGMII03 3.9 XL 500x1000
- Absen D4V SMD2525
- Absen PL4.8W LITE
- Dicolor UT390 500x500
- Unilumin UGMII 4.8 500x500
- Unilumin UGMII 4.8 XL 500x1000
- User-supplied 2025 measurement - retained as unverified and unknown basis

## High-value remaining PDF groups

- Absen: C-30, D3V, PL2.5 Pro, S3, TS3, and other variants
- Gloshine: 2.6 mm, 4.81 mm, 5.9 mm, 7 mm, 8.33 mm, mesh, flexible, and sphere products
- Unilumin: UGMII 2.6, UGMII 2.9, UGMII2 batch variants, ULS, UGC, and certificates
- JR Visual: flexible, sphere, and specialty geometry products
- Infiled, CLT, Dicolor, Create LED, UNIVEIW, and Other product groups

## CAD and 3D assets

CAD/3D assets include DWG, STP/STEP, and ZIP packages for cabinet drawings, mounting holes, spheres, curved cabinets, and assembly geometry. These must not be treated as electrical or structural approval. The next ingestion step should attach an asset reference to a reviewed profile and record which dimensions were manually confirmed from the drawing.

## Review states

- confirmed: values transcribed from a readable manufacturer/company specification.
- inferred: derived from a confirmed value with the derivation recorded.
- unverified: source exists but the value is incomplete, ambiguous, or measurement-only.
- installer-confirmed: verified against the actual supplied hardware or installer documentation.

## Import rule

Do not add a profile merely because a filename contains a pitch or cabinet size. Every imported value must have a source path, raw source wording, and a review state. Contradictory documents remain separate evidence until a human reviewer resolves the conflict.
