/* @inline shared/diagram-strokes.js */
let cachedInk, cachedInkBox;
function renderDiagramInk() {
  if (cachedInk === doc.diagramInk) return;
  cachedInk = doc.diagramInk;
  const strokes = Array.isArray(cachedInk) ? cachedInk.filter(validInkStroke) : [];
  cachedInkBox = strokes.length ? inkBounds(strokes) : null;
  $('#diagram-ink').innerHTML = diagramStrokesSVG(strokes);
}
function diagramInkBoxes() {
  renderDiagramInk();
  return cachedInkBox ? [cachedInkBox] : [];
}

// Review the model suggestion before converting. The same dialog also permits
// manual transcription on devices without a recognition provider.
function reviewHandwriting(parent, selected, onAccept) {
  const reader = nativeApp && window.Capacitor.Plugins?.Handwriting;
  const dialog = document.createElement('dialog');
  dialog.className = 'ink-review';
  dialog.innerHTML = `<form>
    <strong>Handwriting to text</strong>
    <p aria-live="polite"></p>
    <input type="text" aria-label="Recognised text" placeholder="Enter or correct the text" required>
    <label><input type="checkbox"> Keep original ink</label>
    <div><button class="tb" type="button">Cancel</button>
    <button type="submit" class="tb primary">Add diagram note</button></div>
  </form>`;
  parent.append(dialog);
  const field = dialog.querySelector('input'), message = dialog.querySelector('p');
  const keep = dialog.querySelector('[type=checkbox]');
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.querySelector('form').onsubmit = e => {
    e.preventDefault();
    const text = field.value.trim();
    if (!text) return;
    dialog.close();
    onAccept(text, keep.checked);
  };
  dialog.onclose = () => dialog.remove();
  dialog.showModal();
  if (!reader) {
    message.textContent = 'Enter the selected handwriting below. Automatic recognition is available in the Android app.';
    return;
  }
  message.textContent = 'Reading English handwriting… First use downloads the model (about 20 MB).';
  reader.recognize(inkRecognitionInput(selected)).then(result => {
    if (!dialog.open) return;
    if (!field.value) field.value = result.text;
    message.textContent = 'Check the text before adding it to the diagram.';
  }).catch(err => { message.textContent = err.message + ' You can also enter the text manually.'; });
}

function inkRecognitionInput(selected) {
  const bounds = inkBounds(selected);
  return {strokes:selected.map(s => s.points.map(([x,y]) => [x-bounds.x,y-bounds.y]))};
}
