const form = document.querySelector('#listing-form');
const editorStatus = document.querySelector('#editor-status');
const draftList = document.querySelector('#draft-list');
const draftCount = document.querySelector('#draft-count');
const draftEmpty = document.querySelector('#draft-empty');
const formHeading = document.querySelector('#form-heading');
const submitButton = document.querySelector('#submit-item');
const cancelButton = document.querySelector('#cancel-edit');
const downloadButton = document.querySelector('#download-listings');
const publishButton = document.querySelector('#publish-listings');
const publishStatus = document.querySelector('#publish-status');
const tokenInput = document.querySelector('#github-token');
const photoPreview = document.querySelector('#photo-preview');
const editorLayout = document.querySelector('.editor-layout');
const repository = 'dcprepose/Darvz-OnHand-Marketplace';
let draft = [];
let published = [];
let photo = '';
let photoRequest = 0;
let photoLoading = false;
let editingIndex = null;
let dirty = false;
let formDirty = false;

function showStatus(message, isError = false) {
  editorStatus.textContent = message;
  editorStatus.classList.toggle('error', isError);
}

function setPhoto(value) {
  photo = value;
  photoRequest += 1;
  photoLoading = false;
  const showable = /^(https:\/\/|data:|images\/)/i.test(value);
  photoPreview.hidden = !showable;
  const image = photoPreview.querySelector('img');
  if (!showable) image.removeAttribute('src');
  // Freshly published photos may not exist locally or on the site yet.
  else image.src = value.startsWith('images/') ? `https://raw.githubusercontent.com/${repository}/main/${value}` : value;
}

async function resizePhoto(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.82);
}

async function github(path, token, { method = 'GET', body, raw = false } = {}) {
  const headers = { Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`https://api.github.com/repos/${repository}/${path}`, {
    method, headers, cache: 'no-store', body: body && JSON.stringify(body)
  });
  if (!response.ok) {
    const reasons = {
      401: 'The token is invalid or expired.',
      403: 'GitHub refused the request. Check that the token has Contents: Read and write.',
      404: 'Not found. Check that the token includes this repository.',
      422: 'GitHub rejected the change. Reload the page and try again.'
    };
    throw new Error(reasons[response.status] || `GitHub returned error ${response.status}.`);
  }
  return raw ? response.text() : response.json();
}

async function fetchPublished(ref, token) {
  const text = await github(`contents/listings.js?ref=${ref}`, token, { raw: true });
  const match = text.trim().match(/^window\.marketplaceListings\s*=\s*([\s\S]*?);?$/);
  const items = match && JSON.parse(match[1]);
  if (!Array.isArray(items) || !items.every(isValidListing)) {
    throw new Error('The published listings file contains invalid entries.');
  }
  return items;
}

function listingsFile(items) {
  return `window.marketplaceListings = ${JSON.stringify(items, null, 2).replace(/</g, '\\u003c')};\n`;
}

async function publish(token) {
  const head = (await github('git/ref/heads/main', token)).object.sha;
  if (JSON.stringify(await fetchPublished(head, token)) !== JSON.stringify(published)) {
    throw new Error('The published list changed since this page was opened. Download a backup, then reload.');
  }
  const baseTree = (await github(`git/commits/${head}`, token)).tree.sha;
  const tree = [];
  const items = [];
  for (const item of draft) {
    if (!item.imageUrl.startsWith('data:')) {
      items.push(item);
      continue;
    }
    const { sha } = await github('git/blobs', token, {
      method: 'POST', body: { content: item.imageUrl.split(',')[1], encoding: 'base64' }
    });
    const path = `images/item-${sha.slice(0, 16)}.jpg`;
    if (!tree.some((entry) => entry.path === path)) tree.push({ path, mode: '100644', type: 'blob', sha });
    items.push({ ...item, imageUrl: path });
  }
  tree.push({ path: 'listings.js', mode: '100644', type: 'blob', content: listingsFile(items) });
  const newTree = await github('git/trees', token, { method: 'POST', body: { base_tree: baseTree, tree } });
  const commit = await github('git/commits', token, {
    method: 'POST', body: { message: 'Update marketplace listings', tree: newTree.sha, parents: [head] }
  });
  await github('git/refs/heads/main', token, { method: 'PATCH', body: { sha: commit.sha, force: false } });
  return items;
}

function showPublishStatus(message, isError = false) {
  publishStatus.textContent = message;
  publishStatus.classList.toggle('error', isError);
}

function resetForm() {
  form.reset();
  setPhoto('');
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
      form.elements.imageUrl.value = item.imageUrl.startsWith('https:') ? item.imageUrl : '';
      form.elements.photo.value = '';
      setPhoto(item.imageUrl);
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
      showStatus('Item removed from the draft. Publish to save your changes.');
    });
    actions.append(edit, remove);
    row.append(info, actions);
    draftList.append(row);
  });
}

async function openEditor() {
  editorLayout.inert = true;
  if (sheetCsvUrl) {
    editorLayout.hidden = true;
    document.querySelector('.page-heading p:last-child').textContent = 'Your items now come from your Google Sheet.';
    const link = document.createElement('a');
    link.href = 'https://docs.google.com/spreadsheets/';
    link.textContent = 'Open Google Sheets';
    const help = document.createElement('p');
    help.textContent = 'Add, edit, or remove rows in your sheet. The site usually shows changes after a few minutes.';
    document.querySelector('.editor-notice').replaceChildren(help, link);
    return;
  }
  showStatus('Loading your published items...');
  try {
    let items;
    try {
      items = await fetchPublished('main');
      showStatus('');
    } catch (error) {
      items = getListings();
      showStatus('Could not reach GitHub, so this shows the local copy.', true);
    }
    published = items;
    draft = items.map((item) => ({ ...item }));
    renderDraft();
    editorLayout.inert = false;
  } catch (error) {
    showStatus(`Unable to open the editor. ${error.message}`, true);
  }
}

openEditor();

form.addEventListener('input', () => { formDirty = true; });
form.elements.imageUrl.addEventListener('input', () => {
  form.elements.photo.value = '';
  setPhoto(form.elements.imageUrl.value.trim());
});
form.elements.photo.addEventListener('change', async () => {
  const [file] = form.elements.photo.files;
  if (!file) return;
  form.elements.imageUrl.value = '';
  setPhoto('');
  const request = photoRequest;
  photoLoading = true;
  showStatus('Preparing photo...');
  try {
    const result = await resizePhoto(file);
    if (request !== photoRequest) return;
    setPhoto(result);
    showStatus('Photo ready.');
  } catch (error) {
    if (request !== photoRequest) return;
    photoLoading = false;
    form.elements.photo.value = '';
    showStatus('That photo could not be read. Please use a JPG or PNG.', true);
  }
});
document.querySelector('#remove-photo').addEventListener('click', () => {
  form.elements.photo.value = '';
  form.elements.imageUrl.value = '';
  setPhoto('');
  formDirty = true;
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (photoLoading) {
    showStatus('Please wait for the photo to finish preparing.', true);
    return;
  }
  const data = new FormData(form);
  const imageUrl = photo;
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
  showStatus('Draft updated. Publish to save your changes.');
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
  const url = URL.createObjectURL(new Blob([listingsFile(draft)], { type: 'text/javascript;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'listings.js';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showPublishStatus('Backup downloaded.');
});

publishButton.addEventListener('click', async () => {
  const token = tokenInput.value.trim();
  if (formDirty) return showPublishStatus('Add or update the item in the form first, or discard the form changes.', true);
  if (!dirty) return showPublishStatus('There are no changes to publish.');
  if (!token) return showPublishStatus('Paste your GitHub access token first.', true);
  editorLayout.inert = true;
  showPublishStatus('Publishing...');
  try {
    const items = await publish(token);
    published = items;
    draft = items.map((item) => ({ ...item }));
    dirty = false;
    tokenInput.value = '';
    resetForm();
    renderDraft();
    showStatus('');
    showPublishStatus('Published. The live site will update in a few minutes.');
  } catch (error) {
    showPublishStatus(`Not published. ${error.message}`, true);
  } finally {
    editorLayout.inert = false;
  }
});

window.addEventListener('beforeunload', (event) => {
  if (!dirty && !formDirty) return;
  event.preventDefault();
  event.returnValue = '';
});
