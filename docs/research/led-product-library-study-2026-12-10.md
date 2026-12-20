# LED product-library study — 2026-12-10

Status: research and evidence-backed implementation in progress. Panel and processor profiles have been updated in small reviewed batches; remaining manufacturers and full release verification are still pending.

## Scope

This study covers the current product library in src/domain/led/, the company reference inventory, and an initial verification pass over official manufacturer websites and download indexes. The new application must not display or embed the company name supplied in the project brief.

Electrical, data-capacity, rigging, wind, and structural values are planning inputs only. They require confirmation against the exact supplied hardware, project conditions, local code, and a competent electrical/structural engineer before construction.

## Current-library audit

### Panel profiles

The current library has nine entries, including eight hardware/product records and one retained measurement-only record. It already stores cabinet dimensions, cabinet pixel dimensions, power basis, maximum/typical power in some records, weight in some records, support notes, review state, and evidence labels.

The main audit finding is evidence quality, not lack of entries. Most panel evidence is represented only by a label such as company-library or a product specification title. The application does not currently retain an authoritative URL, document revision/date, source page, source hash, or the exact manufacturer wording for most values. A value marked confirmed therefore cannot be independently audited from the application data alone.

The model also lacks explicit fields for pitch, refresh rate, brightness, viewing angle, IP rating, operating temperature, scan mode, LED package, module arrangement, connectors, power/data input details, service access, curve/flexible capability, certification, availability, and manufacturer/datasheet URLs.

### Processor profiles

The current library has fourteen processor records across NovaStar, Brompton Technology, Colorlight, Barco, and Megapixel VR. The records are useful for early calculations, but the schema currently combines several different concepts:

- physical RJ45 outputs, optical trunks, downstream logical links, and distribution-unit ports;
- total pixel capacity, per-port capacity, input canvas, and maximum raster dimensions;
- manufacturer-stated specifications and derived planning assumptions.

Processor evidence is currently an evidenceLabel string. There is no structured source URL, page, revision, raw wording, or mode-specific evidence. maximumPixelsPerPort is a single number even though practical capacity can change with refresh rate, bit depth, receiver card, scan configuration, link type, and output mode. These records should not be presented as universally valid cable or processor limits.

### Existing inventory policy

docs/COMPANY-LIBRARY-INVENTORY.md records 118 files in the supplied reference folder: 81 PDFs and 36 CAD/3D/archive files. It correctly says that CAD files are not electrical or structural approval and that filenames alone are not sufficient evidence. That policy should remain the gate for all imports.

## Official web sources inspected

The following observations were made from live official manufacturer domains on 2026-12-10. They establish source locations and catalog structure; they do not, by themselves, validate every value currently stored in the application.

| Manufacturer | Official source | Observed evidence | Library implication |
|---|---|---|---|
| NovaStar | https://www.novastar.tech/ | The site exposes Products & Solutions, Downloads, Processors, and a current catalog link. | Use the official download index and the exact revisioned PDF for each processor profile. |
| NovaStar | https://www.novastar.tech/product/product.html?catid=3 | The processor catalog currently groups Video Controller, AV over IP, Media Server, Video Splicing Processor, Control Processor, Video Processor, VICP, and Software. | Store product category separately from the generic processor label. |
| NovaStar | https://www.novastar.tech/download/download.html?catid=7 | The live download index exposes revisioned specifications and manuals. For example, MX40 Pro is listed with Specification V1.5.1 and V1.5.0 links; the official PDF URL tested returned HTTP 200 and application/pdf. | Capture document revision, URL, retrieval date, page, and hash. Prefer the newest applicable revision, while retaining older conflicting documents as evidence. |
| Absen | https://www.absen.com/products/ | The official product catalog exposes filters for indoor/outdoor, pixel pitch, technology, product type, and screen size. Product cards show pitch, technology, brightness, raster, and product number for current products. | Normalize pitch, technology, brightness, raster, and product number as separate fields; do not infer old D4V/PL4.8W values from current catalog cards. |
| Absen | https://www.absen.com/support/ | The official site exposes support as a separate source area. | Datasheets and installation/support documents should be linked independently from marketing product pages. |
| Unilumin | https://www.unilumin.com/ | The official site separates professional, commercial, DOOH, rental, creative, and A-I-O product families and provides service/support. | Store application family and product lifecycle/source category separately. |
| Unilumin | https://www.unilumin.com/products/ | The official product route is available from the live home page; current featured products are not necessarily the same as the supplied UGMII records. | Search the exact UGMII/UGMII03 family and retain the supplied PDF as a separate evidence source until matched. |
| Brompton Technology | https://www.bromptontech.com/products/ | The current official catalog lists SX40 and S8 under Processors, XD-S/XD-T/QD-S under Distribution Units, and receiver cards separately. | Model processor, distribution unit, and receiver-card dependencies as separate entities; do not treat SX40's downstream capacity as a simple physical-port count. |
| Brompton Technology | https://www.bromptontech.com/support/downloads/ | The official downloads page currently identifies Tessera Processor Software 3.5.2 as the current release and distinguishes archived releases and beta builds. | Store firmware/software revision and supported mode alongside processor evidence; do not mix beta capability with production capability. |
| Colorlight | https://en.colorlightinside.com/ | The official site separates Video Processors, LED Control System, Media Server, Calibration System, and downloads for documents/software/firmware. | Keep processor and calibration/control-system products distinct and capture the exact document revision from the downloads area. |
| Megapixel VR | https://megapixelvr.com/helios/ | The official HELIOS page links a HELIOS brochure and a dedicated support portal. | Use the brochure/support documents for capacity details; the product landing page alone is not sufficient evidence for per-fiber pixel limits. |

The attempted old guessed product URLs for NovaStar and Brompton returned 404s and were not used as evidence. Search snippets and filenames were also not used as product facts.

### Official processor document captured

The official NovaStar download index links the MX40 Pro specification at:

https://oss.novastar.tech/uploads/2025/10/MX40-Pro-LED-Display-Controller-Specifications-V1.5.0.pdf

The URL returned HTTP 200 with application/pdf. The downloaded file is 20 pages and has SHA-256 46697CE37BC9920A5849FA7F6867A13733381D49EE391FF4E9F06BDA31B7B03E. Its PDF metadata records a 2025-10-17 creation date. This is now a valid source candidate for a processor import, but the processor profile should not be updated until the relevant capacity/output tables are transcribed page by page and reconciled with the newer V1.5.1 document listed by the live index.

## Local source evidence captured

The following exact local documents were checked for file identity and PDF metadata on 2026-12-10. Each is one page and was created with Adobe Illustrator/PDF Library 16.00. The hashes make the evidence reproducible even if the source folder is later reorganized.

| Product/document | Local path relative to supplied reference folder | PDF creation date | SHA-256 | Directly observed values |
|---|---|---|---|---|
| UGMII03 3.9, 500x500 | SPEC _ LED - FINAL/UNILUMIN/UNILUMIN UGMII03 3.9MM 500MM X 500MM.pdf | 2023-08-10 | C1AF7CF8037BCA6BA1ABA8EDB553F079CECBFAF8994EEB0D69781627ECE01D1B | 3.9 mm; 3-in-1 SMD; 4,000 cd/m2; 65,536 px/m2; 128x128 px; 500x500x64 mm; 6.4 kg/panel; 150 W max and 50 W typical/panel; 200-240 VAC; 1/16 scan; 3840@60 Hz; 140° horizontal/120° vertical; outdoor; rear maintenance. |
| UGMII03 3.9, 500x1000 | SPEC _ LED - FINAL/UNILUMIN/UNILUMIN UGMII03 3.9MM 500MM X 1000MM.pdf | 2023-08-30 | 8398785042645E880B6C44395089AE02224E6F6E18413289B27CD87E7285DF3C | 3.9 mm; 3-in-1 SMD; 4,000 cd/m2; 65,536 px/m2; 128x256 px; 500x1000x64 mm; 11.4 kg/panel; 300 W max and 100 W typical/panel; 200-240 VAC; 1/16 scan; 3840@60 Hz; 140° horizontal/120° vertical; outdoor; rear maintenance. |
| UGMII 4.8, 500x500 | SPEC _ LED - FINAL/UNILUMIN/UNILUMIN UGMII 4.8(500MMx 500MM).pdf | 2023-02-15 | 17617CE5A4EA25575821842C648F04B678BC82D0D428B992DDD6DFEC2934FBB6 | File identity and metadata captured; field-level extraction still requires transcription review before import. |
| UGMII 4.8 XL, 500x1000 | SPEC _ LED - FINAL/UNILUMIN/UNILUMIN UGMII 4.8(500MM X 1000MM)XL.pdf | 2023-02-15 | 79631E96BE3065C015F2339367B6B6B47B840E74BAD74CF5C4FEDE432196DA89 | File identity and metadata captured; field-level extraction still requires transcription review before import. |
| Absen D4V SMD2525 | SPEC _ LED - FINAL/ABSEN/ABSEN D4V SMD2525.pdf | 2023-02-15 | A2CC744877217E16DCB2DB4B6D9A936D8C53C95BB05D0AFFAADC4337B82776A0 | File identity and metadata captured; field-level extraction still requires transcription review before import. |
| Absen PL4.8W LITE | SPEC _ LED - FINAL/ABSEN/ABSEN PL4.8W LITE.pdf | 2023-02-15 | 248F7EDAA6BEDB155AD74A46A514EDF7949922A5F7481AB4AC0FE29298096AA5 | File identity and metadata captured; field-level extraction still requires transcription review before import. |
| Dicolor UT390, 500x500 | SPEC _ LED - FINAL/DICOLOUR/DICOLOR UT390 500MM X 500MM.pdf | 2023-12-26 | B33B85349CE760C3CFCB171B51BAF17715CE1692CCB072BD8EC48743E8F947BE | File identity and metadata captured; field-level extraction still requires transcription review before import. |
| Dicolor UT390, 1000x500 | SPEC _ LED - FINAL/DICOLOUR/DICOLOR UT390 1000MM X 500MM.pdf | 2023-12-26 | 4A3B1DB778E92570A254F347A9D08399186295015504453BF7374F2CC4F260E6 | File identity and metadata captured; field-level extraction still requires transcription review before import. |
| Gloshine LM 3.9 | SPEC _ LED - FINAL/GLOSHINE/GLOSHINE LM 3.9MM.pdf | 2023-02-15 | 83674F5A2A49221DCC298E5EDC66EEF657A507BB29CA4D68AF1D90F7F6936E36 | File identity and metadata captured; field-level extraction still requires transcription review before import. |
| Gloshine W-Pro 2.6 | SPEC _ LED - FINAL/GLOSHINE/GLOSHINE W-PRO 2.6MM.pdf | 2023-02-15 | 386EF9676AC67D8B5597C8CC9306EC188BB8F788BC148BD595934594CC556A3F | File identity and metadata captured; field-level extraction still requires transcription review before import. |

The two UGMII03 sheets provide a useful internal consistency check: the 500x1000 profile is exactly double the 500x500 profile in cabinet height, pixel height, area, and stated maximum/typical panel power, while pixel pitch, pixel density, brightness, voltage, scan, and refresh values remain the same. This supports a geometry-aware normalization rule, but it does not authorize copying any field to a different product family.

Additional visual transcription checks from the same one-page local sheets:

- Absen D4V SMD2525: 4.8 mm pitch; 500x500x100 mm; 104x104 px; 9.5 kg; 4,500 nit; 1,920 Hz; 14-bit grey scale; 4,500:1 contrast; 140/110 viewing angle; 1/7 driving; 100-240 V; 750/250 W/m2 maximum/average; IP65/IP54; front/rear module maintenance; rear PSU maintenance; rigging/stacking; stated vertical rigging quantity 20.
- Absen PL4.8W LITE SMD 1921: 4.8 mm pitch; 500x500x88 mm; 104x104 px; 7.8 kg; 4,500 nit; 3,840 Hz; 14-bit grey scale; 4,000:1 contrast; 140/120 viewing angle; 1/7 driving; 100-240 V; 570/190 W/m2 maximum/average; IP65/IP54; front/rear module maintenance; rear PSU maintenance; rigging/stacking; stated maximum rigging quantity 20.
- Dicolor UT390 500x500: the sheet states a non-square pixel pitch of 3.96 mm x 7.81 mm for the module, 128x32 module resolution, 500x500x85 mm cabinet, 128x128 cabinet resolution, 4.5 kg, 160/540 W/m2 average/maximum, 675 W/m2 input power, 3,500 nits, 4,000:1 contrast, 14-bit, 50/60 Hz, 110-220 V AC, 140/120 viewing angle, IP65/IP54, refresh >=3,840 Hz, 50% transparency, back maintenance, and 3/6/9/90 degree curve options. This is not safely represented by a simple square P3.9 pitch field.
- Gloshine LM3.91 indoor: 3.91 mm pitch; SMD2020 black; 65,536 pixels/m2; 800-1,100 nits; 1/16 scan; 500x500x75 mm; 128x128 px; 8 kg; maximum/average <=650/<=325 W/m2; H160/V140 viewing angle; 1,920 Hz; 14-16 bit grey scale; IP30; -20 to +40 C operating temperature; 20 pieces maximum stacking and hanging. The local sheet therefore supports the existing 650/325 power figures but shows that the profile needs an 8 kg weight and indoor/IP30 context.

These transcriptions are local-source evidence, not manufacturer-web verification. The application should preserve the local path and hash and label the review state accordingly until the exact current manufacturer revision is matched.

The second local batch is now represented in the application with structured evidence:

- Unilumin UGMII 4.8 500x500: 104x104 px; 500x500x64 mm; 6.4 kg; 3,500 cd/m2; 3,840 Hz; 1/13 scan; IP65/IP54; 200 W/panel maximum. SHA-256: 17617CE5A4EA25575821842C648F04B678BC82D0D428B992DDD6DFEC2934FBB6.
- Unilumin UGMII 4.8 XL 500x1000: 104x208 px; 500x1000x64 mm; 11.4 kg; 3,500 cd/m2; 3,840 Hz; 1/13 scan; IP65/IP54; 400 W/panel maximum. SHA-256: 79631E96BE3065C015F2339367B6B6B47B840E74BAD74CF5C4FEDE432196DA89.
- Dicolor UT390 1000x500: 256x128 px; 1000x500x85 mm; 6.5 kg; 160/540 W/m2 average/maximum; 3,500 nits; 50% transparency; IP65/IP54; back maintenance; rectangular module pitch 3.96x7.81 mm. SHA-256: 4A3B1DB778E92570A254F347A9D08399186295015504453BF7374F2CC4F260E6.

The focused typecheck and profile regression suite passes after this batch: 3 test files and 7 tests passed.

## Processor evidence batch 1: NovaStar MX40 Pro

The current official download index lists the MX40 Pro specification V1.5.1. The PDF was retrieved from the official linked URL on 2026-12-10; it is 21 pages, created 2026-04-29, and has SHA-256 47B979E0A345BD74D200F49167815CEECBE5CD254BB1331A84A25517E33B7562.

Page 9 states: 20 Gigabit Ethernet output ports, maximum device load capacity 9 million pixels, and 4 x 10G optical ports. Page 15 gives mode-dependent maximum load capacity per Ethernet port. For the A10s Pro/A8s Pro receiving-card table at 60 Hz, the values are 659,722 pixels at 8-bit, 494,792 at 10-bit, and 329,861 at 12-bit. The same page gives a different 10/12-bit table for other Armor-series receiving cards.

The MX40 Pro profile now stores the official URL, revision, retrieval date, page references, hash, raw wording, physical copper/fiber port counts, receiver-card dependency, and three explicit 60 Hz capacity modes. The existing generic calculation fields remain for compatibility, but the UI/calculation layer must use the mode-specific values when the user selects bit depth and receiving-card family.

Focused verification after this processor batch: typecheck passed; 2 test files and 6 tests passed.

### Catalog lifecycle observation

The live NovaStar processor download index currently presents NovaPro UHD Jr, VX400 Pro, VX600 Pro, VX1000 Pro, VX2000 Pro, MG Series, and other current families. This differs from several legacy names in the application, such as VX1000 without the Pro suffix and MCTRL660. The difference is not enough to rename or delete an existing profile: exact model identity and compatibility must be confirmed from the supplied hardware or a matching document. The library should therefore add an explicit lifecycle/status field and keep legacy profiles as needs-reconciliation until a current replacement or discontinuation document is captured.

## Processor evidence batch 2: NovaStar VX1000 Pro

The current official download index links the VX1000 Pro specification V1.4.0. The retrieved PDF is 21 pages, created 2026-08-03, and has SHA-256 2AC2D54395293827033F055D564AC213633CA5770DB5992039F729A4F7C985F3.

Page 2 identifies 10 Gigabit Ethernet output ports, a 6.5 million pixel maximum device load, and a maximum output width/height of 8,192 pixels. Page 12 identifies two 10G optical output ports. The document does not, in the reviewed pages, provide a universal per-port limit independent of receiving-card and mode. The application therefore adds VX1000 Pro as a separate current profile, keeps the core device limits source-backed, and marks the overall profile inferred because its generic 650,000-pixel planning baseline still requires mode-specific confirmation.

Focused processor tests now cover both MX40 Pro mode-specific capacity and separation of current VX1000 Pro from the legacy VX1000 record.

## Processor evidence batch 3: Brompton Tessera SX40

The official SX40 data sheet was retrieved from Brompton Technology on 2026-12-10. It is a four-page PDF created 2025-02-27 with SHA-256 `6A01E409DFFE2CD36AF48B25D9FA71C57DE766D562C417FE1CB583D8117DFE9F`. The source is `https://www.bromptontech.com/wp-content/uploads/2025/07/Brompton-SX40-Data-Sheet-Feb2025-EN.pdf`.

The source documents 9 million pixels total output capacity, four 10GBASE-T copper output ports, four 10GBASE-LR Tessera XD fibre output ports, automatic copper/fibre selection per 10G output, 4K canvas operation up to 60 Hz and 12-bit colour depth, and up to ten independent 1G fixture connections per 10G trunk when Tessera XD distribution units are used. It also documents closed-loop and processor redundancy, HDMI 2.0b and 12G-SDI inputs, Cat6A/Cat5e copper distance guidance, and single-mode fibre operation up to 2 km with suitable optics.

The library correction is important: the SX40 is represented as four physical 10G trunks, with four copper and four fibre media endpoints that are alternate paths, not eight simultaneous trunks. The potential forty 1G fixture connections are stored as logical downstream links supplied by the XD distribution topology, not as forty physical processor ports. The existing 525,000-pixel per-link number remains only as an explicitly labelled planning baseline because the reviewed data sheet does not establish it as a universal receiver-card-independent limit. The profile is therefore marked inferred, with the receiver-card and XD dependency retained.

Focused regression verification after this batch: the processor calculation suite passed 5 tests, and TypeScript typecheck passed.

## Processor evidence batch 4: Brompton Tessera S8

The current S8 product page links the official March 2025 data sheet at `https://www.bromptontech.com/wp-content/uploads/2025/07/Brompton-S8-Data-Sheet-Mar2025-EN.pdf`. The downloaded PDF has SHA-256 `F2C9C7E34767093895C225D1D990B3CC213F264F139167D670F618FE084390C0`. The live official comparison page was also inspected on 2026-12-10.

The official comparison confirms eight 1G Ethernet output ports, no fibre outputs, 4.5 million nominal pixel capacity, a 4096×2160 default canvas, non-standard canvas support, up to 2,000 fixtures, closed-loop redundancy, two management ports, 12-bit internal 4:4:4 processing, and 2-frame latency reducible to 1 frame in low-latency mode. The current product page also states HFR+ support up to 250 Hz.

The S8 profile now stores eight physical copper output ports and eight logical downstream links. It is marked inferred rather than universally confirmed for per-link capacity: the 525,000-pixel value remains a clearly labelled compatibility/planning baseline, while the source-backed total capacity and output topology are kept separate from receiver-card and mode-specific limits.

## Processor evidence batch 5: Megapixel HELIOS

The official HELIOS landing page links the 2025 brochure at `https://megapixelvr.com/wp-content/uploads/2025/02/HELIOS-Brochure.pdf`. The downloaded 14-page PDF was created 2025-02-28 and has SHA-256 `71B79B0843C50EBF7C087C770FDB0E9BADC9C90FF9AE86F54A2317941FED5008`.

Page 10 documents the 8K pre-configured kit: resolution up to 8K (`7680×4320` or `8192×4320`), higher frame rates at reduced resolution depending on the video standard, and `8 × 10Gb Fiber SFP+` outputs. The page also lists the available input-kit combinations and four 12G-SDI input cards in the kit components. The source does not establish the legacy `8,500,000 pixels per 10G port` value as a universal limit.

The HELIOS profile now records eight physical fibre outputs, eight logical downstream links, the source-backed 8K raster capacity, and the brochure evidence. It is marked inferred because per-link capacity still depends on the exact HELIOS kit, optical modules, video standard, receiver-card family, and downstream topology. The old per-port value is retained only as a compatibility/planning baseline and is explicitly labelled non-universal.

## Colorlight current-catalog review

The current official Colorlight catalog was inspected at `https://en.colorlightinside.com/` and the S20/S20F product page at `https://en.colorlightinside.com/product/special/345`. The catalog now separates video processors, LED senders, receiving cards, calibration systems, and media servers. Current processor families shown include the Universe Series, X100 Pro, Z8t, Z6 PRO-G2, Z5/Z4 Pro, Z3, VX20, VX10/VX6, and several X-series multimedia processors.

The S20/S20F page confirms, in visible official product text, HDMI 2.0 and DP 1.2 inputs with each input supporting up to `4096×2160@60Hz`. Its detailed specification is delivered as an official image rather than accessible text, and the current page does not provide enough independently extractable output-capacity detail to replace the library's existing S20 numeric fields safely. The existing Colorlight records therefore remain legacy planning records pending a revisioned specification download and field transcription; no new Colorlight pixel or port limit is promoted from the catalog alone.

## Recommended normalized data model

### Panel record

Add the following groups without removing the current calculation-compatible fields:

1. Identity: manufacturer, model, exact variant/SKU, product family, lifecycle status, indoor/outdoor/rental/application category.
2. Geometry: cabinet width/height/depth, module count, module dimensions, flat/curved/flexible/mesh, service access, cabinet mass, tolerances.
3. Pixel/display: pitch in millimetres, cabinet pixel width/height, scan mode, refresh rate, brightness minimum/typical/maximum with test condition, viewing angle, contrast, grayscale/color depth, calibration, LED package.
4. Environment: IP rating front/rear, operating/storage temperature, humidity, operating altitude if specified.
5. Electrical: input voltage/frequency, maximum and typical watts per cabinet and per square metre, maximum/typical current, power connector, maximum daisy-chain count, test condition and power-factor assumptions.
6. Data: data connector, receiver-card family, maximum recommended chain length, redundancy, calibration/data topology.
7. Structural: hanging/stacking limits, wind statement, allowable orientation, connection hardware, and a warning that these are not a structural design approval.
8. Evidence: structured sources with URL/path, document title, revision/date, page, retrieval date, SHA-256, raw wording, extracted value, unit, transformation, reviewer, and review state.

### Processor record

Replace the single capacity interpretation with mode-aware capabilities:

- physical input connectors and accepted formats;
- physical copper output ports;
- physical optical/fiber ports;
- distribution-unit or receiver-card dependency;
- logical downstream links;
- total output pixel capacity by refresh rate, bit depth, color mode, and output topology;
- per-link capacity by the same mode dimensions;
- maximum raster width/height and whether those are input or output limits;
- HDR/10-bit/12-bit support and restrictions;
- redundancy topology and required hardware;
- firmware/software revision;
- power supply and environmental data;
- structured source evidence.

The calculation engine should expose the assumption used, for example: 8-bit / 60 Hz / receiver card X / copper 1G / no redundancy. A processor card should never imply that a nominal per-port number is valid for every mode.

## Import and review workflow

1. Inventory the exact local PDF and CAD files; do not infer identity from filename alone.
2. Extract the page image/text and record the exact source wording.
3. Match the local document to an official product page or official download where possible.
4. Hash the local source file and store the official URL, revision/date, page, and retrieval date.
5. Normalize units while preserving the raw value and transformation.
6. Mark each individual field as confirmed, inferred, unverified, or installer-confirmed. A profile should not be globally confirmed if critical fields remain unsupported.
7. Record conflicts as separate evidence; do not silently choose the most convenient number.
8. Run calculation regression tests for panel count, raster, power, weight, processor capacity, and spare-port policy.
9. Import in small batches: first supplied panel families, then processors with current official PDFs, then adjacent products.
10. Require a human review checkpoint before a profile becomes selectable for a construction/export workflow.

## Do not import yet

- Do not promote the existing processor maximumPixelsPerPort values to verified values without mode-specific source evidence.
- Do not add new panel products from search results, marketing cards, or filenames alone.
- Do not treat CAD dimensions as wind, rigging, electrical, or structural approval.
- Do not calculate mains breaker, cable size, or structural support as a final design from nominal product-library values.
- Do not delete the existing profiles or modify the legacy application while the new library is being reconciled.

## Proposed next batch

The highest-value next batch is the supplied exact variants already represented in the application: the two UGMII03 3.9 cabinet formats, the two UGMII 4.8 formats, Absen D4V, Absen PL4.8W LITE, Dicolor UT390, and Gloshine LM3.91. For each, reconcile the local PDF against an official product source, add structured evidence, and resolve pitch/power/weight conflicts before changing the profile review state.

The next processor batch is Brompton S8, then Colorlight and Megapixel HELIOS. MCTRL4K, legacy VX1000, and MCTRL660 still require exact revisioned source reconciliation before their existing generic capacity values can be promoted to mode-specific evidence.

## Conclusion

The current library is a workable calculation prototype, not yet a defensible manufacturer-data library. The correct next implementation step is schema/evidence normalization plus a small, source-backed import batch. Existing profile values should remain available for continuity, but their UI must distinguish verified manufacturer data from inferred planning values until the evidence fields are complete.
