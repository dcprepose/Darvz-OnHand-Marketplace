// Paste the Google Sheet's "Publish to web" CSV link here. While empty, listings.js is used.
const sheetCsvUrl = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTUadbebSPRQca_fj5sRCutW1Q198OPVHBLWr-uK9ohi75VJ5ZFs7rUdPE1sRtAUpakhRF5KKvWBzPW/pub?output=csv';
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

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n') {
      rows.push([...row, cell]);
      row = [];
      cell = '';
    } else if (char !== '\r') cell += char;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

function sheetPhotoUrl(link) {
  // Drive sharing links open a viewer page, so request the image itself.
  const drive = link.match(/^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]+)/);
  return drive ? `https://drive.google.com/thumbnail?id=${drive[1]}&sz=w1200` : link;
}

function sheetToListings(text) {
  const [header = [], ...rows] = parseCsv(text.replace(/^\uFEFF/, ''));
  const columns = header.map((title) => title.trim().toLowerCase());
  if (!['name', 'category', 'price'].every((title) => columns.includes(title))) {
    throw new Error('The Google Sheet needs Name, Category and Price columns.');
  }
  return rows.flatMap((row, index) => {
    const value = (title) => (row[columns.indexOf(title)] || '').trim();
    if (row.every((cell) => !cell.trim())) return [];
    const category = value('category').toLowerCase();
    const condition = (value('condition') || 'New').toLowerCase();
    const quantity = value('quantity').replace(/,/g, '');
    const item = {
      name: value('name'),
      description: value('description'),
      category: Object.keys(listingCategories).find((key) =>
        key === category || listingCategories[key].toLowerCase() === category),
      condition: listingConditions.find((option) => option.toLowerCase() === condition),
      quantity: quantity === '' ? 1 : Number(quantity),
      priceCents: Math.round(Number(value('price').replace(/₱|PHP|,|\s/gi, '')) * 100),
      imageUrl: sheetPhotoUrl(value('photo'))
    };
    // A bad photo link should not hide an otherwise good item.
    if (!isValidListing({ ...item, imageUrl: '' })) {
      console.warn(`Skipped sheet row ${index + 2}: check its name, category, condition, quantity and price.`);
      return [];
    }
    if (!isValidListing(item)) item.imageUrl = '';
    return [item];
  });
}

async function loadListings() {
  if (!sheetCsvUrl) return getListings();
  const response = await fetch(sheetCsvUrl, { cache: 'no-store' });
  if (!response.ok) throw new Error('The Google Sheet could not be read.');
  return sheetToListings(await response.text());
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
