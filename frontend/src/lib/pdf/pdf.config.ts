export const PDF_CONFIG = {
  maxFileSize: 10 * 1024 * 1024,

  maxPages: 100,

  maxCharacters: 50000,

  defaultColumns: 1,

  lineTolerance: 3,

  wordGap: 1.5,

  ocrRenderScale: 2.5,

  ocrMaxRenderPixels: 4_000_000,

  ocrLowConfidenceThreshold: 75,

  ocrMinUsableChars: 25,

  ocrDefaultLangPath: 'https://tessdata.projectnaptha.com/4.0.0',
} as const
