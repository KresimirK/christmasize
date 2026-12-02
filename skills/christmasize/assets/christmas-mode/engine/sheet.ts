/**
 * Adds a few CSS rules to the page from code. The engine then needs no stylesheet file of
 * its own (so it works with any bundler and any framework), and, where the browser allows
 * it, no inline <style> element either. Returns the function that takes the rules away.
 */
export function addRules(css: string): () => void {
  if (typeof CSSStyleSheet !== 'undefined' && 'adoptedStyleSheets' in Document.prototype) {
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      return () => {
        document.adoptedStyleSheets = document.adoptedStyleSheets.filter(other => other !== sheet);
      };
    } catch {
      // An older browser: the <style> element below does the same.
    }
  }
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
  return () => style.remove();
}
