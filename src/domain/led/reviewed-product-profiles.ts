import type { HardwareProfile } from './profile-types'

export const reviewedProductProfiles: HardwareProfile[] = [
  {
    id: 'gloshine-lm3-91', manufacturer: 'Gloshine', model: 'LM3.91', geometry: 'rectangular', cabinetWidthM: 0.5, cabinetHeightM: 0.5, cabinetPixelWidth: 128, cabinetPixelHeight: 128,
    display: { pitchHorizontalMm: 3.91, pitchVerticalMm: 3.91, ledPackage: 'SMD2020 black', brightnessNits: 1100, refreshRateHz: 1920, viewingAngleHorizontalDeg: 160, viewingAngleVerticalDeg: 140, scanMethod: '1/16', grayscaleBits: 16, ipRatingFront: 'IP30', ipRatingRear: 'IP30', operatingTemperatureMinC: -20, operatingTemperatureMaxC: 40, serviceAccess: 'unknown' },
    power: { basis: 'watts-per-square-metre', maximumWatts: 650, typicalWatts: 325, reviewState: 'confirmed', evidence: [{ sourceId: 'company-library', label: 'Gloshine LM3.91 specification', path: 'SPEC _ LED - FINAL/GLOSHINE/GLOSHINE LM 3.9MM.pdf', page: '1', sha256: '83674F5A2A49221DCC298E5EDC66EEF657A507BB29CA4D68AF1D90F7F6936E36', rawValue: 'Max Power Consumption ≤650 W/m2; Avg Power Consumption ≤325 W/m2', field: 'power' }] },
    evidence: [{ sourceId: 'company-library', label: 'Gloshine LM3.91 specification', path: 'SPEC _ LED - FINAL/GLOSHINE/GLOSHINE LM 3.9MM.pdf', page: '1', sha256: '83674F5A2A49221DCC298E5EDC66EEF657A507BB29CA4D68AF1D90F7F6936E36', rawValue: 'LM3.91 (Indoor); 500×500×75 mm; 128×128 pixel; 8 kg/panel' }],
  },
  {
    id: 'unilumin-ugmii03-3-9', manufacturer: 'Unilumin', model: 'UGMII03 3.9', geometry: 'rectangular', cabinetWidthM: 0.5, cabinetHeightM: 0.5, cabinetPixelWidth: 128, cabinetPixelHeight: 128,
    display: { pitchHorizontalMm: 3.9, pitchVerticalMm: 3.9, ledPackage: '3-in-1 SMD', brightnessNits: 4000, refreshRateHz: 3840, viewingAngleHorizontalDeg: 140, viewingAngleVerticalDeg: 120, scanMethod: '1/16', serviceAccess: 'rear' },
    power: { basis: 'watts-per-panel', maximumWatts: 150, typicalWatts: 50, reviewState: 'confirmed', evidence: [{ sourceId: 'company-library', label: 'Unilumin UGMII03 specification', path: 'SPEC _ LED - FINAL/UNILUMIN/UNILUMIN UGMII03 3.9MM 500MM X 500MM.pdf', page: '1', sha256: 'C1AF7CF8037BCA6BA1ABA8EDB553F079CECBFAF8994EEB0D69781627ECE01D1B', rawValue: 'INPUT POWER <MAX> 150W/PANEL; INPUT POWER <TYPICAL> 50W/PANEL', field: 'power' }] },
    evidence: [{ sourceId: 'company-library', label: 'Unilumin UGMII03 specification', path: 'SPEC _ LED - FINAL/UNILUMIN/UNILUMIN UGMII03 3.9MM 500MM X 500MM.pdf', page: '1', sha256: 'C1AF7CF8037BCA6BA1ABA8EDB553F079CECBFAF8994EEB0D69781627ECE01D1B', rawValue: '3.9MM; 128×128 pixels; W500MM×H500MM×D64MM; 6.4 KG/PANEL' }],
  },
  {
    id: 'user-supplied-2025-measurement', manufacturer: 'User-supplied data', model: '2025 measurement', geometry: 'custom', power: { basis: 'unknown', reviewState: 'unverified', evidence: [{ sourceId: 'user-supplied', label: 'LED screen electric load measurement data - 2025' }] }, evidence: [{ sourceId: 'user-supplied', label: 'LED screen electric load measurement data - 2025' }],
  },
  {
    id: 'absen-d4v-4-8-500', manufacturer: 'Absen', model: 'D4V SMD2525', geometry: 'rectangular', cabinetWidthM: 0.5, cabinetHeightM: 0.5, cabinetDepthM: 0.1, cabinetPixelWidth: 104, cabinetPixelHeight: 104,
    display: { pitchHorizontalMm: 4.8, pitchVerticalMm: 4.8, ledPackage: 'SMD 2525', brightnessNits: 4500, refreshRateHz: 1920, viewingAngleHorizontalDeg: 140, viewingAngleVerticalDeg: 110, scanMethod: '1/7', grayscaleBits: 14, ipRatingFront: 'IP65', ipRatingRear: 'IP54', serviceAccess: 'front-rear' },
    power: { basis: 'watts-per-square-metre', maximumWatts: 750, typicalWatts: 250, reviewState: 'confirmed', evidence: [{ sourceId: 'company-library', label: 'Absen D4V specification', path: 'SPEC _ LED - FINAL/ABSEN/ABSEN D4V SMD2525.pdf', page: '1', sha256: 'A2CC744877217E16DCB2DB4B6D9A936D8C53C95BB05D0AFFAADC4337B82776A0', rawValue: 'Power Consumption (Max./Avg.) (W/m2) 750/250', field: 'power' }] },
    support: { panelWeightKg: 9.5, supportNotes: 'Rigging/stacking; vertical rigging quantity listed as 20 pcs.', reviewState: 'confirmed', evidence: [{ sourceId: 'company-library', label: 'Absen D4V specification' }] },
    evidence: [{ sourceId: 'company-library', label: 'Absen D4V specification', path: 'SPEC _ LED - FINAL/ABSEN/ABSEN D4V SMD2525.pdf', page: '1', sha256: 'A2CC744877217E16DCB2DB4B6D9A936D8C53C95BB05D0AFFAADC4337B82776A0', rawValue: '500×500×100 mm; 104×104 px; 9.5 kg/panel; 4,500 nit; 1,920 Hz; IP65/IP54' }],
  },
  {
    id: 'absen-pl4-8w-lite-500', manufacturer: 'Absen', model: 'PL4.8W LITE', geometry: 'rectangular', cabinetWidthM: 0.5, cabinetHeightM: 0.5, cabinetDepthM: 0.088, cabinetPixelWidth: 104, cabinetPixelHeight: 104,
    display: { pitchHorizontalMm: 4.8, pitchVerticalMm: 4.8, ledPackage: 'SMD 3 in 1 1921', brightnessNits: 4500, refreshRateHz: 3840, viewingAngleHorizontalDeg: 140, viewingAngleVerticalDeg: 120, scanMethod: '1/7', grayscaleBits: 14, ipRatingFront: 'IP65', ipRatingRear: 'IP54', serviceAccess: 'front-rear' },
    power: { basis: 'watts-per-square-metre', maximumWatts: 570, typicalWatts: 190, reviewState: 'confirmed', evidence: [{ sourceId: 'company-library', label: 'Absen PL4.8W LITE specification', path: 'SPEC _ LED - FINAL/ABSEN/ABSEN PL4.8W LITE.pdf', page: '1', sha256: '248F7EDAA6BEDB155AD74A46A514EDF7949922A5F7481AB4AC0FE29298096AA5', rawValue: 'Power Consumption (Max./Avg.) (W/m2) 570/190', field: 'power' }] },
    support: { panelWeightKg: 7.8, supportNotes: 'Rigging/stacking; maximum rigging quantity listed as 20.', reviewState: 'confirmed', evidence: [{ sourceId: 'company-library', label: 'Absen PL4.8W LITE specification' }] },
    evidence: [{ sourceId: 'company-library', label: 'Absen PL4.8W LITE specification', path: 'SPEC _ LED - FINAL/ABSEN/ABSEN PL4.8W LITE.pdf', page: '1', sha256: '248F7EDAA6BEDB155AD74A46A514EDF7949922A5F7481AB4AC0FE29298096AA5', rawValue: '500×500×88 mm; 104×104 px; 7.8 kg/panel; 4,500 nit; 3,840 Hz; IP65/IP54' }],
  },
  {
    id: 'dicolor-ut390-500', manufacturer: 'Dicolor', model: 'UT390 500×500', geometry: 'transparent-mesh', cabinetWidthM: 0.5, cabinetHeightM: 0.5, cabinetDepthM: 0.085, cabinetPixelWidth: 128, cabinetPixelHeight: 128,
    display: { pitchHorizontalMm: 3.96, pitchVerticalMm: 7.81, ledPackage: 'SMD1921 3-in-1', refreshRateHz: 3840, viewingAngleHorizontalDeg: 140, viewingAngleVerticalDeg: 120, scanMethod: '1/8', ipRatingFront: 'IP65', ipRatingRear: 'IP54', serviceAccess: 'rear', transparencyPercent: 50 },
    power: { basis: 'watts-per-square-metre', maximumWatts: 540, typicalWatts: 160, reviewState: 'confirmed', evidence: [{ sourceId: 'company-library', label: 'Dicolor UT390 500×500 specification', path: 'SPEC _ LED - FINAL/DICOLOUR/DICOLOR UT390 500MM X 500MM.pdf', page: '1', sha256: 'B33B85349CE760C3CFCB171B51BAF17715CE1692CCB072BD8EC48743E8F947BE', rawValue: 'AVG / MAX POWER CONSUMPTION 160 W/SQM / 540 W/SQM; TRANSPARENCY 50%', field: 'power' }] },
    support: { panelWeightKg: 4.5, supportNotes: 'Die-cast aluminium; curved configurations are listed in the source document.', reviewState: 'confirmed', evidence: [{ sourceId: 'company-library', label: 'Dicolor UT390 500×500 specification' }] },
    evidence: [{ sourceId: 'company-library', label: 'Dicolor UT390 500×500 specification', path: 'SPEC _ LED - FINAL/DICOLOUR/DICOLOR UT390 500MM X 500MM.pdf', page: '1', sha256: 'B33B85349CE760C3CFCB171B51BAF17715CE1692CCB072BD8EC48743E8F947BE', rawValue: '500×500×85 mm; 128×128 px; 4.5 kg/panel; 50% transparency; rectangular module pitch 3.96×7.81 mm' }],
  },
  {
    id: 'dicolor-ut390-1000x500', manufacturer: 'Dicolor', model: 'UT390 1000×500', geometry: 'transparent-mesh', cabinetWidthM: 1, cabinetHeightM: 0.5, cabinetDepthM: 0.085, cabinetPixelWidth: 256, cabinetPixelHeight: 128,
    display: { pitchHorizontalMm: 3.96, pitchVerticalMm: 7.81, ledPackage: 'SMD1921 3-in-1', refreshRateHz: 3840, viewingAngleHorizontalDeg: 140, viewingAngleVerticalDeg: 120, scanMethod: '1/8', ipRatingFront: 'IP65', ipRatingRear: 'IP54', serviceAccess: 'rear', transparencyPercent: 50 },
    power: { basis: 'watts-per-square-metre', maximumWatts: 540, typicalWatts: 160, reviewState: 'confirmed', evidence: [{ sourceId: 'company-library', label: 'Dicolor UT390 1000×500 specification', path: 'SPEC _ LED - FINAL/DICOLOUR/DICOLOR UT390 1000MM X 500MM.pdf', page: '1', sha256: '4A3B1DB778E92570A254F347A9D08399186295015504453BF7374F2CC4F260E6', rawValue: '1000 mm(W) × 500 mm(H) × 85 mm(T); Resolution 256×128; Pixel Quantity 16384; AVG / MAX POWER CONSUMPTION 160 W/SQM / 540 W/SQM; Transparency 50%', field: 'panel' }] },
    support: { panelWeightKg: 6.5, supportNotes: 'Die-cast aluminium; back maintenance; curved configurations listed as 3°, 6°, 9°, and 90°.', reviewState: 'confirmed', evidence: [{ sourceId: 'company-library', label: 'Dicolor UT390 1000×500 specification', path: 'SPEC _ LED - FINAL/DICOLOUR/DICOLOR UT390 1000MM X 500MM.pdf', page: '1', sha256: '4A3B1DB778E92570A254F347A9D08399186295015504453BF7374F2CC4F260E6', rawValue: 'Weight 6.5 KGS/PCS; Maintenance Type BACK; Curve 3°, 6°, 9°, and 90°' }] },
    evidence: [{ sourceId: 'company-library', label: 'Dicolor UT390 1000×500 specification', path: 'SPEC _ LED - FINAL/DICOLOUR/DICOLOR UT390 1000MM X 500MM.pdf', page: '1', sha256: '4A3B1DB778E92570A254F347A9D08399186295015504453BF7374F2CC4F260E6', rawValue: 'UT390 1000MM X 500MM; rectangular module pitch 3.96×7.81 mm; 256×128 px; 50% transparency' }],
  },
  {
    id: 'unilumin-ugmii-4-8-500', manufacturer: 'Unilumin', model: 'UGMII 4.8', geometry: 'rectangular', cabinetWidthM: 0.5, cabinetHeightM: 0.5, cabinetDepthM: 0.064, cabinetPixelWidth: 104, cabinetPixelHeight: 104,
    display: { pitchHorizontalMm: 4.8, pitchVerticalMm: 4.8, ledPackage: 'SMD1921', brightnessNits: 3500, refreshRateHz: 3840, viewingAngleHorizontalDeg: 140, viewingAngleVerticalDeg: 120, scanMethod: '1/13', grayscaleBits: 14, ipRatingFront: 'IP65', ipRatingRear: 'IP54', operatingTemperatureMinC: -20, operatingTemperatureMaxC: 50, serviceAccess: 'rear' },
    power: { basis: 'watts-per-panel', maximumWatts: 200, reviewState: 'confirmed', evidence: [{ sourceId: 'company-library', label: 'Unilumin UGMII 4.8 500×500 specification', path: 'SPEC _ LED - FINAL/UNILUMIN/UNILUMIN UGMII 4.8(500MMx 500MM).pdf', page: '1', sha256: '17617CE5A4EA25575821842C648F04B678BC82D0D428B992DDD6DFEC2934FBB6', rawValue: 'Pixels Per Panel 104×104; Panel Size 500 mm × 500 mm × 64 mm; Weight 6.4 Kg/panel; Input Power <Max> 200 W/panel', field: 'panel' }] },
    support: { panelWeightKg: 6.4, supportNotes: 'Hanging/stacking; source lists maximum hanging and stacking capacity as 10 m.', reviewState: 'confirmed', evidence: [{ sourceId: 'company-library', label: 'Unilumin UGMII 4.8 500×500 specification' }] },
    evidence: [{ sourceId: 'company-library', label: 'Unilumin UGMII 4.8 500×500 specification', path: 'SPEC _ LED - FINAL/UNILUMIN/UNILUMIN UGMII 4.8(500MMx 500MM).pdf', page: '1', sha256: '17617CE5A4EA25575821842C648F04B678BC82D0D428B992DDD6DFEC2934FBB6', rawValue: '4.8 mm; SMD1921; 3,500 cd/m2; 104×104 pixels; IP65/IP54; rear maintenance' }],
  },
  {
    id: 'unilumin-ugmii-4-8-xl-500x1000', manufacturer: 'Unilumin', model: 'UGMII 4.8 XL', geometry: 'rectangular', cabinetWidthM: 0.5, cabinetHeightM: 1, cabinetDepthM: 0.064, cabinetPixelWidth: 104, cabinetPixelHeight: 208,
    display: { pitchHorizontalMm: 4.8, pitchVerticalMm: 4.8, ledPackage: 'SMD1921', brightnessNits: 3500, refreshRateHz: 3840, viewingAngleHorizontalDeg: 140, viewingAngleVerticalDeg: 120, scanMethod: '1/13', grayscaleBits: 14, ipRatingFront: 'IP65', ipRatingRear: 'IP54', operatingTemperatureMinC: -20, operatingTemperatureMaxC: 50, serviceAccess: 'rear' },
    power: { basis: 'watts-per-panel', maximumWatts: 400, reviewState: 'confirmed', evidence: [{ sourceId: 'company-library', label: 'Unilumin UGMII 4.8 XL specification', path: 'SPEC _ LED - FINAL/UNILUMIN/UNILUMIN UGMII 4.8(500MM X 1000MM)XL.pdf', page: '1', sha256: '79631E96BE3065C015F2339367B6B6B47B840E74BAD74CF5C4FEDE432196DA89', rawValue: 'Pixels Per Panel 104×208; Panel Size 500 mm × 1000 mm × 64 mm; Weight 11.4 Kg/panel; Input Power <Max> 400 W/panel', field: 'panel' }] },
    support: { panelWeightKg: 11.4, supportNotes: 'Hanging/stacking; source lists maximum hanging and stacking capacity as 10 m.', reviewState: 'confirmed', evidence: [{ sourceId: 'company-library', label: 'Unilumin UGMII 4.8 XL specification' }] },
    evidence: [{ sourceId: 'company-library', label: 'Unilumin UGMII 4.8 XL specification', path: 'SPEC _ LED - FINAL/UNILUMIN/UNILUMIN UGMII 4.8(500MM X 1000MM)XL.pdf', page: '1', sha256: '79631E96BE3065C015F2339367B6B6B47B840E74BAD74CF5C4FEDE432196DA89', rawValue: '4.8 mm; SMD1921; 3,500 cd/m2; 104×208 pixels; IP65/IP54; rear maintenance' }],
  },
  {
    id: 'unilumin-ugmii03-3-9-xl-500x1000', manufacturer: 'Unilumin', model: 'UGMII03 3.9 XL', geometry: 'rectangular', cabinetWidthM: 0.5, cabinetHeightM: 1, cabinetDepthM: 0.064, cabinetPixelWidth: 128, cabinetPixelHeight: 256,
    power: { basis: 'watts-per-panel', maximumWatts: 300, typicalWatts: 100, reviewState: 'confirmed', evidence: [{ sourceId: 'company-library', label: 'Unilumin UGMII03 3.9 500×1000 specification', rawValue: '128x256 px; 11.4 kg/panel; 300/100 W/panel max/typical' }] },
    support: { panelWeightKg: 11.4, supportNotes: 'Hanging/stacking configuration.', reviewState: 'confirmed', evidence: [{ sourceId: 'company-library', label: 'Unilumin UGMII03 3.9 500×1000 specification' }] },
    evidence: [{ sourceId: 'company-library', label: 'Unilumin UGMII03 3.9 500×1000 specification' }],
  },
]

export function getReviewedProfile(id: string): HardwareProfile | undefined { return reviewedProductProfiles.find((profile) => profile.id === id) }

