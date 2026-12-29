const statusMessage = document.querySelector('#catalog-status');

loadListings().then((listings) => {
  const allItemsGrid = document.querySelector('#listing-grid');
  if (allItemsGrid) {
    statusMessage.textContent = listings.length ? '' : 'No items listed yet. Please check back soon.';
    listings.forEach((item) => allItemsGrid.append(createListingCard(item)));
  } else {
    statusMessage.textContent = '';
    document.querySelectorAll('[data-category]').forEach((section) => {
      const items = listings.filter((item) => item.category === section.dataset.category);
      section.querySelector('.empty-label').textContent = `${items.length} ${items.length === 1 ? 'item' : 'items'}`;
      const grid = section.querySelector('.category-items');
      items.forEach((item) => grid.append(createListingCard(item)));
    });
    document.querySelectorAll('[data-category-count]').forEach((countElement) => {
      const count = listings.filter((item) => item.category === countElement.dataset.categoryCount).length;
      countElement.textContent = `${count} ${count === 1 ? 'item' : 'items'}`;
    });
  }
}).catch((error) => {
  if (statusMessage) statusMessage.textContent = `Unable to load listings. ${error.message}`;
  document.querySelectorAll('.category-row .empty-label').forEach((label) => {
    label.textContent = 'Unavailable';
  });
  document.querySelectorAll('[data-category-count]').forEach((countElement) => {
    countElement.textContent = 'Unavailable';
  });
});
