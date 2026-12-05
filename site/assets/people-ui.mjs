const entities = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => entities[char]);

export function displayName(name) {
  if (!name) return 'Nombre sin identificar';
  if (name !== name.toLocaleUpperCase('es-AR')) return name;
  return name.split(',').map(part => part.trim().toLocaleLowerCase('es-AR')
    .replace(/(^|\s)\p{L}/gu, char => char.toLocaleUpperCase('es-AR'))).join(', ');
}

export function blockBadge(name, color = 'var(--muted)') {
  return `<span class="group-badge" style="--group:${escape(color)}"><i aria-hidden="true"></i>${escape(name || 'Bloque sin identificar')}</span>`;
}
