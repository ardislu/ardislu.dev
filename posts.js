export const sheetId = '1pfGF8yBu3D0GPTezygLuzu3Cif8SkjhtG98nL-czlhc';
export const sheetUrl = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/B3:I`;
export const documentsUrl = 'https://docs.googleapis.com/v1/documents/';

export function parsePost([title, description, id, linkText, path, created, updated, tags = '']) {
  return {
    title, description, id, linkText, path,
    createdDate: new Date(created),
    updatedDate: new Date(updated),
    tags: tags.split(',').map(tag => tag.trim()).filter(Boolean)
  };
}
