const STORAGE_KEY = 'chayu.clip.exportEndCard';

export function bindEndCardPreference(input, initial) {
  try {
    input.checked = localStorage.getItem(STORAGE_KEY) !== '0';
  } catch {
    input.checked = true;
  }
  if (initial != null) input.checked = initial;

  const save = () => {
    try {
      localStorage.setItem(STORAGE_KEY, input.checked ? '1' : '0');
    } catch {}
  };
  input.addEventListener('change', save);
  return save;
}
