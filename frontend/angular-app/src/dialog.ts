// In-app replacements for confirm() and prompt(). Text is set with textContent, never as HTML.
function open(message: string, value?: string): Promise<string | null> {
  const d = document.createElement('dialog');
  d.innerHTML = '<form method="dialog"><p></p><input><menu><button value="no" formnovalidate>Batal</button><button value="yes">Ya</button></menu></form>';
  d.querySelector('p')!.textContent = message;
  const input = d.querySelector('input')!;
  if (value === undefined) input.remove(); else input.value = value;
  document.body.append(d); d.showModal();
  return new Promise(resolve => d.addEventListener('close', () => { d.remove(); resolve(d.returnValue === 'yes' ? input.value : null); }));
}
export const ask = async (message: string) => (await open(message)) !== null;
export const askText = (message: string, value = '') => open(message, value);
