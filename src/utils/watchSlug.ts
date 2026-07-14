export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function watchSlug(brand: string, model: string, reference: string): string {
  const refDigits = reference.replace(/\D/g, '') || 'unknown';
  return `${slugify(brand)}-${slugify(model)}-${refDigits}`;
}
