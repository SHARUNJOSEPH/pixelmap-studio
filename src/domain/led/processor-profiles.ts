import type { ProfileReviewState, SourceEvidence } from './profile-types'

export type ProcessorCapacityMode = {
  label: string
  refreshRateHz?: number
  bitDepth?: number
  maximumPixels?: number
  maximumPixelsPerLink?: number
  linkType?: 'copper-1g' | 'fiber-10g' | 'fiber' | 'unknown'
  receiverDependency?: string
  evidence?: SourceEvidence[]
}

export type LedProcessorProfile = {
  id: string
  manufacturer: string
  model: string
  category: string
  maximumPixels: number
  maximumPixelsPerPort: number
  bitDepthNote: string
  outputPorts: number
  portSummary: string
  fiberPorts?: number
  sparePortsRecommended: number
  canvasCapacity: string
  maxWidthPx: number
  maxHeightPx: number
  minWidthPx?: number
  minHeightPx?: number
  inputsSummary: string
  redundancySupport: string
  reviewState: ProfileReviewState
  notes: string
  evidenceLabel: string
  evidence?: SourceEvidence[]
  capacityModes?: ProcessorCapacityMode[]
  physicalCopperOutputPorts?: number
  physicalFiberOutputPorts?: number
  logicalDownstreamLinks?: number
  receiverCardDependency?: string
  firmwareRevision?: string
}

export const DEFAULT_PROCESSOR_ID = 'novastar-mctrl4k'

export const ledProcessorProfiles: LedProcessorProfile[] = [
  {
    id: 'novastar-mctrl4k',
    manufacturer: 'NovaStar',
    model: 'NovaStar MCTRL4K',
    category: '4K Independent LED Controller',
    maximumPixels: 8_800_000,
    maximumPixelsPerPort: 650_000,
    bitDepthNote: '650,000 px/port @ 8-bit · 320,000 px/port @ 10/12-bit',
    outputPorts: 16,
    portSummary: '16 × Neutrik 1G RJ45 + 4 × 10G optical fiber',
    fiberPorts: 4,
    sparePortsRecommended: 0,
    canvasCapacity: '8,800,000 px (4096×2160@60Hz DP 1.2 / HDMI 2.0 · 8.3M Dual-Link DVI)',
    maxWidthPx: 7680,
    maxHeightPx: 7680,
    minWidthPx: 640,
    minHeightPx: 480,
    inputsSummary: '1× DP 1.2, 1× HDMI 2.0, 2× Dual-Link DVI',
    redundancySupport: 'Controller hot backup, Ethernet port loop & fiber redundancy',
    reviewState: 'confirmed',
    notes: 'Default 4K rental controller; custom ultra-wide/tall rasters up to 7680×1080 or 1080×7680@60Hz (DP min 640×480, HDMI min 800×600).',
    evidenceLabel: 'NovaStar MCTRL4K Specification',
  },
  {
    id: 'novastar-mx40-pro',
    manufacturer: 'NovaStar',
    model: 'NovaStar MX40 Pro',
    category: 'COEX 4K Flagship All-in-One Controller',
    maximumPixels: 9_000_000,
    maximumPixelsPerPort: 659_722,
    bitDepthNote: '650,000 px @ 8-bit · 480,000 px @ 10-bit (A10s Pro) · 325,000 px @ 10/12-bit',
    outputPorts: 20,
    portSummary: '20 × 1G RJ45 + 4 × 10G optical fiber (OPT)',
    fiberPorts: 4,
    sparePortsRecommended: 0,
    canvasCapacity: '9,000,000 px COEX VMP 4K@60Hz canvas',
    maxWidthPx: 16384,
    maxHeightPx: 16384,
    minWidthPx: 800,
    minHeightPx: 600,
    inputsSummary: '2× HDMI 2.0, 1× DP 1.2, 1× 12G-SDI',
    redundancySupport: 'Ethernet loop backup, fiber redundancy & VMP unit failover',
    reviewState: 'confirmed',
    notes: 'COEX platform with built-in scaling & color management; bandwidth ceiling keeps port count scaling cleanly across 20 GbE outputs.',
    evidenceLabel: 'NovaStar MX40 Pro Datasheet',
    physicalCopperOutputPorts: 20,
    physicalFiberOutputPorts: 4,
    logicalDownstreamLinks: 20,
    receiverCardDependency: 'Capacity depends on the receiving-card family; official V1.5.1 tables distinguish A10s Pro/A8s Pro and other Armor-series cards.',
    firmwareRevision: 'Specification V1.5.1 (2026-04-30)',
    evidence: [{ sourceId: 'novastar-mx40-pro-v1-5-1', label: 'NovaStar MX40 Pro LED Display Controller Specifications V1.5.1', url: 'https://en-website001.oss-accelerate.aliyuncs.com/Specification/MX40%20Pro%20LED%20Display%20Controller%20Specifications-V1.5.1.pdf', page: '2, 9, 15', documentTitle: 'MX40 Pro LED Display Controller Specifications', revision: 'V1.5.1', sourceDate: '2026-04-30', retrievedAt: '2026-12-10', sha256: '47B979E0A345BD74D200F49167815CEECBE5CD254BB1331A84A25517E33B7562', rawValue: '20× Gigabit Ethernet output ports; max device load capacity 9 million pixels; 4× 10G optical ports; max load capacity per Ethernet port at 60 Hz is 659,722 px at 8-bit, 494,792 px at 10-bit, and 329,861 px at 12-bit for A10s Pro/A8s Pro receiving cards.', field: 'processor-capacity', notes: 'Values are mode- and receiver-card-dependent. Do not use the nominal per-port value without selecting refresh rate, bit depth, and receiving-card family.' }],
    capacityModes: [
      { label: 'A10s Pro/A8s Pro · 60 Hz · 8-bit', refreshRateHz: 60, bitDepth: 8, maximumPixelsPerLink: 659_722, linkType: 'copper-1g', receiverDependency: 'A10s Pro/A8s Pro', evidence: [{ sourceId: 'novastar-mx40-pro-v1-5-1', label: 'MX40 Pro V1.5.1, p.15', page: '15', rawValue: '60 Hz / 8bit: 659,722 pixels per Ethernet port' }] },
      { label: 'A10s Pro/A8s Pro · 60 Hz · 10-bit', refreshRateHz: 60, bitDepth: 10, maximumPixelsPerLink: 494_792, linkType: 'copper-1g', receiverDependency: 'A10s Pro/A8s Pro', evidence: [{ sourceId: 'novastar-mx40-pro-v1-5-1', label: 'MX40 Pro V1.5.1, p.15', page: '15', rawValue: '60 Hz / 10bit: 494,792 pixels per Ethernet port' }] },
      { label: 'A10s Pro/A8s Pro · 60 Hz · 12-bit', refreshRateHz: 60, bitDepth: 12, maximumPixelsPerLink: 329_861, linkType: 'copper-1g', receiverDependency: 'A10s Pro/A8s Pro', evidence: [{ sourceId: 'novastar-mx40-pro-v1-5-1', label: 'MX40 Pro V1.5.1, p.15', page: '15', rawValue: '60 Hz / 12bit: 329,861 pixels per Ethernet port' }] },
    ],
  },
  {
    id: 'novastar-vx1000',
    manufacturer: 'NovaStar',
    model: 'NovaStar VX1000',
    category: 'All-in-One Video Controller',
    maximumPixels: 6_500_000,
    maximumPixelsPerPort: 650_000,
    bitDepthNote: '650,000 px/port @ 8-bit · 320,000 px/port @ 10/12-bit',
    outputPorts: 10,
    portSummary: '10 × 1G RJ45 + 2 × 10G optical fiber',
    fiberPorts: 2,
    sparePortsRecommended: 0,
    canvasCapacity: '6,500,000 px (3840×2160@60Hz max input, 3 layers)',
    maxWidthPx: 10240,
    maxHeightPx: 8192,
    minWidthPx: 800,
    minHeightPx: 600,
    inputsSummary: '2× HDMI 1.4, 1× HDMI 1.3, 1× DVI, 1× 3G-SDI, 1× 10G OPT',
    redundancySupport: 'Ethernet port backup & controller hot backup',
    reviewState: 'confirmed',
    notes: 'Mid-to-large all-in-one scaler + controller supporting wide/tall banners up to 10,240 px width or 8,192 px height.',
    evidenceLabel: 'NovaStar VX1000 Specification',
  },
  {
    id: 'novastar-vx1000-pro',
    manufacturer: 'NovaStar',
    model: 'NovaStar VX1000 Pro',
    category: 'Current All-in-One LED Controller',
    maximumPixels: 6_500_000,
    maximumPixelsPerPort: 650_000,
    bitDepthNote: 'Per-port capacity requires receiver-card and mode selection; 650,000 px/port retained only as a planning baseline.',
    outputPorts: 10,
    portSummary: '10 × Gigabit Ethernet output ports + 2 × 10G optical ports',
    fiberPorts: 2,
    sparePortsRecommended: 0,
    canvasCapacity: '6,500,000 px device load capacity',
    maxWidthPx: 8192,
    maxHeightPx: 8192,
    minWidthPx: 800,
    minHeightPx: 600,
    inputsSummary: '1× HDMI 2.0, 2× HDMI 1.3, 1× 3G-SDI, 1× USB 3.0, 1× USB 2.0',
    redundancySupport: 'Backup between devices, input sources, Ethernet ports, optical outputs, and dual receiving cards',
    reviewState: 'inferred',
    notes: 'Current official VX1000 Pro specification. Core device load, output count, optical count, and raster limits are manufacturer-stated; the generic per-port baseline is not a substitute for a receiving-card/mode-specific limit.',
    evidenceLabel: 'NovaStar VX1000 Pro Specifications V1.4.0',
    physicalCopperOutputPorts: 10,
    physicalFiberOutputPorts: 2,
    logicalDownstreamLinks: 10,
    receiverCardDependency: 'Per-port limit must be confirmed against the receiving-card family and selected refresh/bit-depth mode.',
    firmwareRevision: 'Specification V1.4.0 (2026-08-03)',
    evidence: [{ sourceId: 'novastar-vx1000-pro-v1-4-0', label: 'NovaStar VX1000 Pro All-in-One Controller Specifications V1.4.0', url: 'https://en-website001.oss-us-east-1.aliyuncs.com/Specification/VX1000%20Pro%20All-in-One%20Controller%20Specifications-V1.4.0.pdf', page: '2, 12', documentTitle: 'VX1000 Pro All-in-One Controller Specifications', revision: 'V1.4.0', sourceDate: '2026-08-03', retrievedAt: '2026-12-10', sha256: '2AC2D54395293827033F055D564AC213633CA5770DB5992039F729A4F7C985F3', rawValue: '10× Gigabit Ethernet ports; max device load capacity 6.5 million pixels; max output width and height 8192 pixels; 2× 10G optical ports.', field: 'processor-capacity' }],
  },
  {
    id: 'novastar-mctrl660',
    manufacturer: 'NovaStar',
    model: 'NovaStar MCTRL660',
    category: 'Compact Sending Controller',
    maximumPixels: 2_600_000,
    maximumPixelsPerPort: 650_000,
    bitDepthNote: '650,000 px/port @ 8-bit · 320,000 px/port @ 10/12-bit',
    outputPorts: 4,
    portSummary: '4 × 1G RJ45 Ethernet ports',
    sparePortsRecommended: 0,
    canvasCapacity: '2,600,000 px (1920×1200@60Hz standard)',
    maxWidthPx: 3840,
    maxHeightPx: 2560,
    minWidthPx: 800,
    minHeightPx: 600,
    inputsSummary: '1× HDMI 1.3, 1× Single-Link DVI, 1× SDI (MCTRL660 Pro)',
    redundancySupport: 'UART primary/backup dual controller linking',
    reviewState: 'confirmed',
    notes: 'Compact 1U independent sender ideal for HD/banner walls within 4 RJ45 outputs (e.g., 3840×600 or 800×2560).',
    evidenceLabel: 'NovaStar MCTRL660 Specification',
  },
  {
    id: 'brompton-tessera-sx40',
    manufacturer: 'Brompton Technology',
    model: 'Brompton Tessera SX40',
    category: 'Flagship 4K 12-bit LED Processor',
    maximumPixels: 9_000_000,
    maximumPixelsPerPort: 525_000,
    bitDepthNote: '525,000 px nominal planning baseline per 1G XD fixture link @ 8-bit 60Hz; confirm against the selected receiver-card and mode',
    outputPorts: 4,
    portSummary: '4 × 10G trunks, each selectable as copper or fibre; up to 10 logical 1G fixture links per trunk with XD distribution',
    fiberPorts: 4,
    sparePortsRecommended: 0,
    canvasCapacity: '9,000,000 px within 4096×2160 @ 60Hz 12-bit canvas',
    maxWidthPx: 4096,
    maxHeightPx: 2160,
    inputsSummary: '1× HDMI 2.0b, 1× 12G-SDI, sync and dual management Ethernet',
    redundancySupport: 'Closed-loop cabling & dual-processor failover',
    reviewState: 'inferred',
    notes: 'The SX40 has four physical 10G output trunks with automatic copper/fibre selection. XD distribution units can expose up to ten independent 1G fixture connections per 10G trunk; this is not forty physical processor ports.',
    evidenceLabel: 'Brompton Tessera SX40 Datasheet',
    physicalCopperOutputPorts: 4,
    physicalFiberOutputPorts: 4,
    logicalDownstreamLinks: 40,
    receiverCardDependency: 'Downstream capacity depends on the Tessera XD distribution unit, fixture topology, receiver card, refresh rate, and bit depth.',
    firmwareRevision: 'SX40 Data Sheet February 2025; Tessera Processor Software 3.5.2 listed on official downloads page',
    evidence: [{ sourceId: 'brompton-sx40-datasheet-feb2025', label: 'Brompton SX40 Data Sheet February 2025', url: 'https://www.bromptontech.com/wp-content/uploads/2025/07/Brompton-SX40-Data-Sheet-Feb2025-EN.pdf', page: '2-4', documentTitle: 'Brompton SX40 Data Sheet', revision: 'February 2025', sourceDate: '2025-02-27', retrievedAt: '2026-12-10', sha256: '6A01E409DFFE2CD36AF48B25D9FA71C57DE766D562C417FE1CB583D8117DFE9F', rawValue: '4 × 10GBASE-T copper output ports; 4 × 10GBASE-LR Tessera XD fibre output ports; each 10G output can auto-switch between fibre and copper; with XD distribution units, each 10G trunk supports up to ten independent 1G fixture connections subject to system capacity; total output capacity 9 million pixels.', field: 'processor-ports-and-capacity', notes: 'Copper and fibre are alternate physical media for the four 10G trunks, not eight simultaneous 10G trunks. The ten-per-trunk fixture count is a distribution-unit topology limit, not a processor RJ45 port count.' }],
    capacityModes: [{ label: 'XD downstream fixture link · 8-bit · 60 Hz planning baseline', refreshRateHz: 60, bitDepth: 8, maximumPixelsPerLink: 525_000, linkType: 'copper-1g', receiverDependency: 'Tessera XD distribution unit and selected receiver card', evidence: [{ sourceId: 'brompton-sx40-datasheet-feb2025', label: 'SX40 Data Sheet, output topology', page: '2', rawValue: 'Up to ten independent 1G fixture connections per 10G trunk with XD distribution; per-link pixel planning value is not stated as a universal receiver-independent limit.', notes: '525,000 pixels is retained as a planning baseline inherited from the existing library and must not be treated as an official universal SX40 limit.' }] }],
  },
  {
    id: 'brompton-tessera-s8',
    manufacturer: 'Brompton Technology',
    model: 'Brompton Tessera S8',
    category: 'Mid-Range 8-Port LED Processor',
    maximumPixels: 4_500_000,
    maximumPixelsPerPort: 525_000,
    bitDepthNote: 'Per-link capacity is mode- and receiver-dependent; 525,000 px/port is retained only as a planning baseline.',
    outputPorts: 8,
    portSummary: '8 × 1G RJ45 Ethernet ports (copper)',
    sparePortsRecommended: 0,
    canvasCapacity: '4,500,000 px within 4096×2160 canvas',
    maxWidthPx: 4096,
    maxHeightPx: 2160,
    inputsSummary: '1× HDMI 2.0, 1× DP 1.2, 1× 12G-SDI',
    redundancySupport: 'Closed-loop rear port redundancy & processor backup',
    reviewState: 'inferred',
    notes: 'Current Brompton comparison data confirms eight 1G Ethernet outputs, 4.5 million nominal pixel capacity, 4096×2160 default canvas, and no fibre outputs. A universal per-port pixel limit is not promoted without the selected receiver-card and mode.',
    evidenceLabel: 'Brompton Tessera S8 Datasheet',
    physicalCopperOutputPorts: 8,
    physicalFiberOutputPorts: 0,
    logicalDownstreamLinks: 8,
    receiverCardDependency: 'Per-link capacity depends on the selected Brompton receiver card, refresh rate, bit depth, fixture configuration, and Tessera software mode.',
    firmwareRevision: 'S8 Data Sheet March 2025; Tessera Processor Software 3.5.2 listed on official downloads page',
    evidence: [
      { sourceId: 'brompton-s8-product-comparison-2026', label: 'Brompton Tessera Processor Comparison', url: 'https://www.bromptontech.com/compare/', retrievedAt: '2026-12-10', rawValue: 'S8: 8 × 1Gb output ports; 1G Ethernet output type; no fibre outputs; 4.5 million nominal pixel capacity; 4096×2160 default canvas; up to 2000 fixtures; closed-loop redundancy; 2-frame latency, 1-frame low-latency mode.', field: 'processor-ports-and-capacity' },
      { sourceId: 'brompton-s8-datasheet-mar2025', label: 'Brompton S8 Data Sheet March 2025', url: 'https://www.bromptontech.com/wp-content/uploads/2025/07/Brompton-S8-Data-Sheet-Mar2025-EN.pdf', documentTitle: 'Brompton S8 Data Sheet', revision: 'March 2025', sourceDate: '2025-03', retrievedAt: '2026-12-10', sha256: 'F2C9C7E34767093895C225D1D990B3CC213F264F139167D670F618FE084390C0', field: 'processor-specification', notes: 'Official data sheet downloaded from the current S8 product page. Use the mode-specific capacity calculator and receiver-card documentation for per-link limits.' },
    ],
    capacityModes: [{ label: '1G Ethernet fixture link · planning baseline only', refreshRateHz: 60, bitDepth: 8, maximumPixelsPerLink: 525_000, linkType: 'copper-1g', receiverDependency: 'Brompton receiver card and Tessera mode', evidence: [{ sourceId: 'brompton-s8-product-comparison-2026', label: 'S8 comparison data', rawValue: 'The official comparison confirms 8 × 1Gb outputs and 4.5M nominal total capacity but does not establish a universal receiver-independent per-link pixel limit.', notes: '525,000 pixels is not a manufacturer-universal limit; it is retained as a planning baseline for compatibility.' }] }],
  },
  {
    id: 'brompton-tessera-m2',
    manufacturer: 'Brompton Technology',
    model: 'Brompton Tessera M2',
    category: 'HD LED Processor',
    maximumPixels: 2_100_000,
    maximumPixelsPerPort: 525_000,
    bitDepthNote: '525,000 px nominal per 1G port @ 8-bit 60Hz',
    outputPorts: 4,
    portSummary: '4 × 1G RJ45 Ethernet ports',
    sparePortsRecommended: 0,
    canvasCapacity: '2,100,000 px (1920×1080 standard HD canvas)',
    maxWidthPx: 1920,
    maxHeightPx: 1080,
    inputsSummary: '1× HDMI 1.4, 1× DVI-D, 1× 3G-SDI',
    redundancySupport: 'Closed-loop fixture redundancy',
    reviewState: 'confirmed',
    notes: 'Standard HD canvas 1920×1080 (up to ~2880 px layout bounds depending on configuration) over 4 Gigabit ports.',
    evidenceLabel: 'Brompton Tessera M2 Datasheet',
  },
  {
    id: 'colorlight-x16e',
    manufacturer: 'Colorlight',
    model: 'Colorlight X16E',
    category: '16-Port 4K Video Controller',
    maximumPixels: 10_480_000,
    maximumPixelsPerPort: 650_000,
    bitDepthNote: '650,000 px/port @ 8-bit',
    outputPorts: 16,
    portSummary: '16 × 1G RJ45 Ethernet ports',
    sparePortsRecommended: 0,
    canvasCapacity: '10,480,000 px (4096×2160@60Hz input)',
    maxWidthPx: 16384,
    maxHeightPx: 8192,
    inputsSummary: '1× DP 1.2, 1× HDMI 2.0, 2× HDMI 1.4, 2× DVI',
    redundancySupport: 'Device hot backup & Ethernet port loop redundancy',
    reviewState: 'confirmed',
    notes: 'High-pixel 16-port controller with wide ultra-banner support up to 16,384 px wide or 8,192 px high.',
    evidenceLabel: 'Colorlight X16E Specification',
  },
  {
    id: 'colorlight-s20',
    manufacturer: 'Colorlight',
    model: 'Colorlight S20',
    category: '20-Port 4K Sending Box',
    maximumPixels: 8_850_000,
    maximumPixelsPerPort: 650_000,
    bitDepthNote: '650,000 px/port (single port max 4096 px width/height)',
    outputPorts: 20,
    portSummary: '20 × 1G RJ45 Ethernet ports (S20F: 4 × 10G Fiber)',
    sparePortsRecommended: 0,
    canvasCapacity: '8,850,000 px (4096×2160@60Hz input)',
    maxWidthPx: 8192,
    maxHeightPx: 8192,
    inputsSummary: '1× DP 1.2, 1× HDMI 2.0',
    redundancySupport: 'Multi-unit cascade genlock & loop redundancy',
    reviewState: 'confirmed',
    notes: 'Single port supports up to 4096 px width or height (capacity drops if port height exceeds 1280 px).',
    evidenceLabel: 'Colorlight S20 Specification',
  },
  {
    id: 'colorlight-x8e',
    manufacturer: 'Colorlight',
    model: 'Colorlight X8E',
    category: '8-Port Video Controller',
    maximumPixels: 5_240_000,
    maximumPixelsPerPort: 650_000,
    bitDepthNote: '650,000 px/port @ 8-bit',
    outputPorts: 8,
    portSummary: '8 × 1G RJ45 Ethernet ports',
    sparePortsRecommended: 0,
    canvasCapacity: '5,240,000 px (up to 4096×2160@60Hz input)',
    maxWidthPx: 16384,
    maxHeightPx: 8192,
    inputsSummary: '1× DP 1.2, 1× HDMI 2.0, 2× HDMI 1.4, 2× DVI',
    redundancySupport: 'Port loop backup & multi-controller cascade',
    reviewState: 'confirmed',
    notes: 'Flexible 8-port controller handling 5.24M px and ultra-wide custom aspect ratios.',
    evidenceLabel: 'Colorlight X8E Specification',
  },
  {
    id: 'colorlight-z6-pro',
    manufacturer: 'Colorlight',
    model: 'Colorlight Z6 Pro',
    category: '4 × 10G Fiber Super Controller',
    maximumPixels: 8_847_360,
    maximumPixelsPerPort: 650_000,
    bitDepthNote: '650,000 px per downstream 1G link (via 4 × 10G fiber converters)',
    outputPorts: 16,
    portSummary: '4 × 10G Optical Fiber (2 active + 2 backup; ~16 × 1G links)',
    fiberPorts: 4,
    sparePortsRecommended: 0,
    canvasCapacity: '8,847,360 px (8-bit 2D mode, 4K@60Hz input boards)',
    maxWidthPx: 8192,
    maxHeightPx: 4096,
    inputsSummary: '4 modular 4K slots (HDMI 2.0, DP 1.2, 4× DVI, 4× SDI)',
    redundancySupport: '2 active + 2 backup 10G optical trunks',
    reviewState: 'confirmed',
    notes: 'Pro tour controller using modular input cards and redundant 10G optical trunks driving remote fiber converters.',
    evidenceLabel: 'Colorlight Z6 Pro Specification',
  },
  {
    id: 'barco-infinipix-inp100',
    manufacturer: 'Barco',
    model: 'Barco Infinipix Gen2 (INP-100)',
    category: '8K Fiber Modular LED Processor',
    maximumPixels: 8_847_360,
    maximumPixelsPerPort: 1_105_920,
    bitDepthNote: 'Modular 8 × SFP+ OM3 fiber wall outputs (per-port pixel limit depends on panel/refresh license)',
    outputPorts: 8,
    portSummary: '8 × SFP+ OM3 optical fiber + 1 × GbE control link',
    fiberPorts: 8,
    sparePortsRecommended: 0,
    canvasCapacity: 'HDMI 2.0 4096×2160@60Hz · DP 1.4 up to 7680×4320@30Hz',
    maxWidthPx: 7680,
    maxHeightPx: 4320,
    inputsSummary: 'HDMI 2.0, DisplayPort 1.4',
    redundancySupport: '4-way inter-tile data failover & fiber redundancy',
    reviewState: 'inferred',
    notes: 'Pairs with Barco Infinipix Manager; per-port figure is evenly split across 8 SFP+ outputs for 4K60 baseline planning.',
    evidenceLabel: 'Barco Infinipix INP-100 Specification',
  },
  {
    id: 'megapixel-helios',
    manufacturer: 'Megapixel VR',
    model: 'Megapixel VR HELIOS',
    category: '8K SFP+ Fiber LED Processor',
    maximumPixels: 35_389_440,
    maximumPixelsPerPort: 8_500_000,
    bitDepthNote: 'Per-fibre-link pixel capacity is not established as a universal value in the reviewed brochure; 8,500,000 px/link is retained only as a planning baseline.',
    outputPorts: 8,
    portSummary: 'HELIOS 8K: 8 × 10G SFP+ Fiber (HELIOS 4K: 3 × 10G SFP+ · Jr: 8 × 1G SFP)',
    fiberPorts: 8,
    sparePortsRecommended: 0,
    canvasCapacity: '35,389,440 px native 8K canvas (8192×4320@60Hz · ~2.12 Gpx/s)',
    maxWidthPx: 8192,
    maxHeightPx: 4320,
    inputsSummary: 'DP 1.4, HDMI 2.0, up to 4× 12G-SDI, optional SMPTE ST 2110',
    redundancySupport: 'Dual redundant PSUs & fiber SFP+ redundancy',
    reviewState: 'inferred',
    notes: 'The official 2025 brochure confirms the 8K pre-configured kit has 8 × 10Gb fibre SFP+ outputs and supports up to 8K (7680×4320 or 8192×4320, depending on video standard). The per-link pixel baseline remains receiver/topology dependent and is not treated as a universal manufacturer limit.',
    evidenceLabel: 'Megapixel VR HELIOS Datasheet',
    physicalCopperOutputPorts: 0,
    physicalFiberOutputPorts: 8,
    logicalDownstreamLinks: 8,
    receiverCardDependency: 'Downstream capacity depends on the HELIOS configuration, selected SFP+/fibre modules, receiver card, video standard, and LED topology.',
    firmwareRevision: 'HELIOS Brochure 2025',
    evidence: [{ sourceId: 'megapixel-helios-brochure-2025', label: 'Megapixel HELIOS Brochure 2025', url: 'https://megapixelvr.com/wp-content/uploads/2025/02/HELIOS-Brochure.pdf', page: '10', documentTitle: 'HELIOS Brochure 2025', revision: '2025', sourceDate: '2025-02-28', retrievedAt: '2026-12-10', sha256: '71B79B0843C50EBF7C087C770FDB0E9BADC9C90FF9AE86F54A2317941FED5008', rawValue: '8K Pre-Configured Kits: resolution up to 8K (7680 × 4320 or 8192 × 4320); outputs 8 × 10Gb Fiber SFP+; higher frame rates at reduced resolution and resolution/frame rates depend on video standard.', field: 'processor-outputs-and-raster', notes: 'The brochure does not state a universal 8,500,000-pixel per-fibre-link limit. That legacy value is retained only for compatibility and planning.' }],
    capacityModes: [{ label: '8K fibre output · total raster source-backed; per-link limit requires configuration review', maximumPixels: 35_389_440, linkType: 'fiber-10g', receiverDependency: 'HELIOS configuration, SFP+ modules, receiver card, and video standard', evidence: [{ sourceId: 'megapixel-helios-brochure-2025', label: 'HELIOS Brochure 2025, p.10', page: '10', rawValue: 'Up to 8K (7680 × 4320 or 8192 × 4320); 8 × 10Gb Fiber SFP+ outputs.' }] }],
  },
]

export function getProcessorProfile(id: string): LedProcessorProfile | undefined {
  return ledProcessorProfiles.find((item) => item.id === id)
}

export function getDefaultProcessorProfile(): LedProcessorProfile {
  return ledProcessorProfiles[0]
}

export function findProcessorProfileByModel(model?: string): LedProcessorProfile | undefined {
  if (!model) return undefined
  const normalized = model.trim().toLowerCase()
  return ledProcessorProfiles.find(
    (item) => item.model.toLowerCase() === normalized || item.id.toLowerCase() === normalized,
  )
}

export type RefreshRateHz = 50 | 60 | 120 | 144 | 240
export type ColorBitDepth = 8 | 10 | 12

export const REFRESH_RATE_OPTIONS: Array<{ value: RefreshRateHz; label: string }> = [
  { value: 50, label: '50 Hz (PAL · +20% port cap)' },
  { value: 60, label: '60 Hz (Standard · 100%)' },
  { value: 120, label: '120 Hz (HFR · 50% port cap)' },
  { value: 144, label: '144 Hz (XR · 42% port cap)' },
  { value: 240, label: '240 Hz (Ultra HFR · 25% cap)' },
]

export const BIT_DEPTH_OPTIONS: Array<{ value: ColorBitDepth; label: string }> = [
  { value: 8, label: '8-bit (SDR)' },
  { value: 10, label: '10-bit (HDR · 50% port cap)' },
  { value: 12, label: '12-bit (Studio · 50% port cap)' },
]

export function computeEffectiveProcessorSpecs(input: {
  baseMaximumPixels: number
  basePixelsPerPort: number
  outputPorts: number
  refreshRateHz: number
  bitDepth: ColorBitDepth
}): { effectiveMaximumPixels: number; effectivePixelsPerPort: number; rateFactor: number } {
  const hz = Math.max(1, input.refreshRateHz || 60)
  const rateFactor = 60 / hz
  const bitFactor = input.bitDepth === 8 ? 1 : 0.5
  if (input.baseMaximumPixels <= 0 || input.basePixelsPerPort <= 0 || input.outputPorts <= 0) {
    return { effectiveMaximumPixels: 0, effectivePixelsPerPort: 0, rateFactor }
  }
  const effectivePixelsPerPort = Math.max(1, Math.floor(input.basePixelsPerPort * rateFactor * bitFactor))
  const pipelineCap = Math.floor(input.baseMaximumPixels * Math.min(1, rateFactor))
  const effectiveMaximumPixels = Math.max(1, Math.min(pipelineCap, input.outputPorts * effectivePixelsPerPort))
  return { effectiveMaximumPixels, effectivePixelsPerPort, rateFactor }
}
