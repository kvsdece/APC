export function initDragAndDrop({
  youtubePaletteEl,
  slidesPaletteEl,
  localPaletteEl,
  canvasEl,
  onAddBlockFromPalette,
  onReorderBlocks
}) {
  if (typeof window.Sortable === 'undefined') {
    console.warn('SortableJS não carregado.');
    return;
  }

  const paletteConfig = {
    group: {
      name: 'culto-blocks',
      pull: 'clone',
      put: false
    },
    sort: false,
    animation: 150
  };

  window.Sortable.create(youtubePaletteEl, paletteConfig);
  window.Sortable.create(slidesPaletteEl, paletteConfig);
  if (localPaletteEl) window.Sortable.create(localPaletteEl, paletteConfig);

  window.Sortable.create(canvasEl, {
    group: {
      name: 'culto-blocks',
      pull: false,
      put: true
    },
    handle: '.block-drag-handle',
    animation: 160,
    ghostClass: 'sortable-ghost',
    chosenClass: 'sortable-chosen',
    onAdd(evt) {
      const blockType = evt.item.dataset.blockType;
      const insertIndex = evt.newIndex;
      // Remove o elemento DOM clonado da paleta para o state renderizar o card real
      evt.item.remove();
      if (blockType) {
        onAddBlockFromPalette(blockType, insertIndex);
      }
    },
    onUpdate(evt) {
      if (evt.oldIndex !== evt.newIndex) {
        onReorderBlocks(evt.oldIndex, evt.newIndex);
      }
    }
  });
}