let known: boolean | null = null;

/** Asked once: making a context is slow and browsers limit how many can exist. */
export function hasWebGL(): boolean {
  if (known !== null) return known;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    known = !!gl;
  } catch {
    known = false;
  }
  return known;
}
