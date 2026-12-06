interface CatalogIdentity {
  id: string;
  tallyGivenName?: string;
  description?: string;
}

export function findExistingTallyProduct<T extends CatalogIdentity>(
  products: T[],
  currentId: string,
  legacyId: string,
  itemName: string
): T | undefined {
  const exact = products.find(product => product.id === currentId)
    || products.find(product => product.id === legacyId);
  if (exact) return exact;

  const matches = products.filter(product =>
    product.tallyGivenName === itemName ||
    product.description?.split("Tally name: ")[1]?.split(". MRP: ")[0] === itemName
  );
  if (matches.length > 1) {
    throw new Error("Tally catalog contains a product that matches more than one existing record.");
  }
  return matches[0];
}
