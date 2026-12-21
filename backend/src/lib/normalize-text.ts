export const normalizeText = (text: string): string => {
  return text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u200B\uFEFF]/g, '')
    .replace(/：/g, ':')
    .replace(/．/g, '.')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
}
