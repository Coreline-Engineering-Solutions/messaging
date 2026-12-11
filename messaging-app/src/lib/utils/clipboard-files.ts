/** Files copied onto the clipboard, including screenshots and documents. */
export function filesFromClipboard(event: ClipboardEvent): File[] {
  const data = event.clipboardData;
  if (!data) return [];
  const picked: File[] = [];
  if (data.files && data.files.length > 0) {
    picked.push(...Array.from(data.files));
  } else if (data.items) {
    for (const item of Array.from(data.items)) {
      if (item.kind !== 'file') continue;
      const file = item.getAsFile();
      if (file) picked.push(file);
    }
  }
  return picked.map(nameClipboardFile);
}

export function dragHasFiles(event: DragEvent): boolean {
  const types = event.dataTransfer?.types;
  if (!types) return false;
  return Array.from(types).includes('Files');
}

/** Screenshots arrive as image.png. Give each paste its own name. */
function nameClipboardFile(file: File): File {
  const generic = !file.name || file.name === 'image.png' || file.name === 'blob';
  if (!generic) return file;
  const subtype = (file.type.split('/')[1] || 'bin').split('+')[0].replace('jpeg', 'jpg');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  return new File([file], `clipboard-${stamp}.${subtype}`, {
    type: file.type || 'application/octet-stream',
    lastModified: Date.now(),
  });
}
