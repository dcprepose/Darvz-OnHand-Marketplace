const form = document.querySelector('#listing-form');
const editorStatus = document.querySelector('#editor-status');
const draftList = document.querySelector('#draft-list');
const draftCount = document.querySelector('#draft-count');
const draftEmpty = document.querySelector('#draft-empty');
const formHeading = document.querySelector('#form-heading');
const submitButton = document.querySelector('#submit-item');
const cancelButton = document.querySelector('#cancel-edit');
const downloadButton = document.querySelector('#download-listings');
let draft = [];
let editingIndex = null;
let dirty = false;
let formDirty = false;

function showStatus(message, isError = false) {
  editorStatus.textContent = message;
  editorStatus.classList.toggle('error', isError);
}

function resetForm() {
  form.reset();
  editingIndex = null;
  formDirty = false;
  formHeading.textContent = 'Add an item';
  submitButton.textContent = 'Add to draft';
  cancelButton.hidden = true;
}

function renderDraft() {
  draftList.replaceChildren();
  draftCount.textContent = `${draft.length} ${draft.length === 1 ? 'item' : 'items'}`;
  draftEmpty.hidden = draft.length > 0;
  draft.forEach((item, index) => {
    const row = document.createElement('article');
    row.className = 'draft-item';
    const info = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = item.name;
    const details = document.createElement('p');
    details.textContent = `${pesoFormatter.format(item.priceCents / 100)} · ${item.quantity} in stock · ${listingCategories[item.category]}`;
    info.append(name, details);
    const actions = document.createElement('div');
    actions.className = 'draft-actions';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.textContent = 'Edit';
    edit.setAttribute('aria-label', `Edit ${item.name}`);
    edit.addEventListener('click', () => {
      if (formDirty && !window.confirm('Discard the changes currently in the form?')) return;
      editingIndex = index;
      form.elements.name.value = item.name;
      form.elements.description.value = item.description;
      form.elements.quantity.value = item.quantity;
      form.elements.price.value = (item.priceCents / 100).toFixed(2);
      form.elements.category.value = item.category;
      form.elements.condition.value = item.condition;
      form.elements.imageUrl.value = item.imageUrl;
      formHeading.textContent = 'Edit item';
      submitButton.textContent = 'Update draft';
      cancelButton.hidden = false;
      formDirty = false;
      showStatus('Editing this item. Update the draft when ready.');
      form.elements.name.focus();
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', `Remove ${item.name}`);
    remove.addEventListener('click', () => {
      if (!window.confirm(`Remove "${item.name}" from the draft?`)) return;
      draft.splice(index, 1);
      if (editingIndex === index) resetForm();
      else if (editingIndex !== null && editingIndex > index) editingIndex -= 1;
      dirty = true;
      renderDraft();
      showStatus('Item removed from the draft. Download the file to save your changes.');
    });
    actions.append(edit, remove);
    row.append(info, actions);
    draftList.append(row);
  });
}

try {
  draft = getListings().map((item) => ({ ...item }));
  renderDraft();
} catch (error) {
  showStatus(`Unable to open the editor. ${error.message}`, true);
  form.querySelectorAll('input, textarea, select, button').forEach((input) => { input.disabled = true; });
  downloadButton.disabled = true;
}

form.addEventListener('input', () => { formDirty = true; });
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const imageUrl = data.get('imageUrl').trim();
  if (imageUrl) {
    try {
      if (new URL(imageUrl).protocol !== 'https:') throw new Error('Photo URL must use HTTPS.');
    } catch (error) {
      showStatus('Please enter a valid HTTPS photo URL.', true);
      return;
    }
  }
  const item = {
    name: data.get('name').trim(),
    description: data.get('description').trim(),
    quantity: Number(data.get('quantity')),
    category: data.get('category'),
    condition: data.get('condition'),
    priceCents: Math.round(Number(data.get('price')) * 100),
    imageUrl
  };
  if (!isValidListing(item)) {
    showStatus('Please check the item details and enter a valid name, quantity, category, condition, and price.', true);
    return;
  }
  if (editingIndex === null) draft.push(item);
  else draft[editingIndex] = item;
  dirty = true;
  resetForm();
  renderDraft();
  showStatus('Draft updated. Download the file to save your changes.');
});

cancelButton.addEventListener('click', () => {
  if (formDirty && !window.confirm('Discard the changes currently in the form?')) return;
  resetForm();
  showStatus('Editing cancelled.');
});

downloadButton.addEventListener('click', () => {
  if (formDirty) {
    showStatus('Add or update the item in the form before downloading, or discard the form changes.', true);
    return;
  }
  const json = JSON.stringify(draft, null, 2).replace(/</g, '\\u003c');
  const url = URL.createObjectURL(new Blob([`window.marketplaceListings = ${json};\n`], { type: 'text/javascript;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'listings.js';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showStatus('Downloaded. Replace the existing listings.js in your marketplace folder, then refresh to check your changes.');
});

window.addEventListener('beforeunload', (event) => {
  if (!dirty && !formDirty) return;
  event.preventDefault();
  event.returnValue = '';
});
