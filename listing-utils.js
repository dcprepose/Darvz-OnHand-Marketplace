const listingCategories = {
  electronics: 'Electronics',
  clothing: 'Clothing',
  'home-living': 'Home & Living',
  accessories: 'Accessories',
  others: 'Others'
};
const listingConditions = ['New', 'Used - Like New', 'Used - Good', 'Used - Fair'];
const pesoFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

function isValidListing(item) {
  if (!item || typeof item !== 'object') return false;
  const imageIsValid = typeof item.imageUrl === 'string' &&
    (item.imageUrl === '' || /^https:\/\//i.test(item.imageUrl) ||
      /^images\/[\w-]+\.jpg$/.test(item.imageUrl) ||
      /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(item.imageUrl));
  return typeof item.name === 'string' && item.name.trim().length > 0 && item.name.length <= 100 &&
    typeof item.description === 'string' && item.description.length <= 1000 &&
    Object.prototype.hasOwnProperty.call(listingCategories, item.category) &&
    listingConditions.includes(item.condition) &&
    Number.isInteger(item.quantity) && item.quantity >= 0 && item.quantity <= 1000000 &&
    Number.isSafeInteger(item.priceCents) && item.priceCents >= 1 && item.priceCents <= 10000000000 &&
    imageIsValid;
}

function getListings() {
  if (!Array.isArray(window.marketplaceListings) || !window.marketplaceListings.every(isValidListing)) {
    throw new Error('The listings file is missing or contains invalid entries.');
  }
  return window.marketplaceListings;
}

function createListingCard(item) {
  const card = document.createElement('article');
  card.className = 'listing-card';
  if (item.imageUrl) {
    const image = document.createElement('img');
    image.className = 'listing-image';
    image.src = item.imageUrl;
    image.alt = item.name;
    image.loading = 'lazy';
    card.append(image);
  }
  const body = document.createElement('div');
  body.className = 'listing-body';
  const category = document.createElement('p');
  category.className = 'listing-category';
  category.textContent = listingCategories[item.category];
  const name = document.createElement('h3');
  name.textContent = item.name;
  const price = document.createElement('p');
  price.className = 'listing-price';
  price.textContent = pesoFormatter.format(item.priceCents / 100);
  const details = document.createElement('p');
  details.className = 'listing-details';
  details.textContent = `${item.condition} · ${item.quantity === 0 ? 'Out of stock' : `${item.quantity} available`}`;
  body.append(category, name, price, details);
  if (item.description) {
    const description = document.createElement('p');
    description.className = 'listing-description';
    description.textContent = item.description;
    body.append(description);
  }
  card.append(body);
  return card;
}
