/**
 * Amazon Creators API adapter (replaces Product Advertising API 5).
 *
 * Gate, as documented in Dec 2026: an approved Associates account AND at least
 * 10 qualifying sales in the trailing 30 days. Below that threshold the API
 * answers 403 AssociateNotEligible.
 *
 * This is the ONLY source from which a price may be displayed on a public page.
 * Until it is available, mark every run as `observed`.
 *
 * Required env:
 *   AMAZON_CREATORS_CLIENT_ID
 *   AMAZON_CREATORS_CLIENT_SECRET
 *   AMAZON_PARTNER_TAG
 */

const ENDPOINT = 'https://creatorsapi.amazon/catalog/v1/getItems';

export function isConfigured() {
  return Boolean(
    process.env.AMAZON_CREATORS_CLIENT_ID &&
      process.env.AMAZON_CREATORS_CLIENT_SECRET &&
      process.env.AMAZON_PARTNER_TAG
  );
}

export async function getItems(asins, { marketplace = 'www.amazon.com' } = {}) {
  if (!isConfigured()) {
    throw new Error(
      'Creators API is not configured. Set AMAZON_CREATORS_CLIENT_ID, AMAZON_CREATORS_CLIENT_SECRET and AMAZON_PARTNER_TAG. Until the account holds 10 qualifying sales in the trailing 30 days, expect 403 AssociateNotEligible.'
    );
  }

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': process.env.AMAZON_CREATORS_CLIENT_ID,
    },
    body: JSON.stringify({
      clientId: process.env.AMAZON_CREATORS_CLIENT_ID,
      clientSecret: process.env.AMAZON_CREATORS_CLIENT_SECRET,
      partnerTag: process.env.AMAZON_PARTNER_TAG,
      marketplace,
      itemIds: asins,
      resources: ['ItemInfo.Title', 'Offers.Listings.Price', 'Offers.Listings.SavingBasis'],
    }),
  });

  if (res.status === 403) {
    throw new Error(
      '403 from Creators API. This is almost always AssociateNotEligible: the account has not produced 10 qualifying sales in the trailing 30 days, or the account is not yet approved.'
    );
  }
  if (!res.ok) throw new Error(`Creators API responded ${res.status}`);

  const json = await res.json();
  const observedAt = new Date().toISOString();
  return (json.itemsResult?.items ?? [])
    .map((item) => {
      const listing = item.offers?.listings?.[0];
      if (!listing?.price?.amount) return null;
      return {
        asin: item.asin,
        title: item.itemInfo?.title?.displayValue,
        price: listing.price.amount,
        currency: listing.price.currency,
        basis: listing.savingBasis?.amount ?? null,
        observedAt,
        source: 'creators',
      };
    })
    .filter(Boolean);
}
