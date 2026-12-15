import { describe, it, expect } from "vitest";
import { removeFrameBackground } from "./frame-image";
function image(bg: number) {
  const data = new Uint8ClampedArray(9 * 9 * 4);
  for (let i = 0; i < 81; i++) data.set([bg, bg, bg, 255], i * 4);
  // Off-center colored ring with a neutral opening.
  for (let y = 1; y <= 5; y++) for (let x = 2; x <= 6; x++) if (x === 2 || x === 6 || y === 1 || y === 5) data.set([240, 80, 100, 255], (y * 9 + x) * 4);
  return data;
}
describe("gallery frame preparation", () => {
  it.each([255, 0])("removes %i background and preserves colored artwork with centered crop bounds", bg => {
    const data = image(bg), bounds = removeFrameBackground(data, 9, 9);
    expect(bounds).toEqual({ left: 2, top: 1, width: 5, height: 5 });
    expect(data[3]).toBe(0);
    expect(data[(4 * 9 + 4) * 4 + 3]).toBe(0);
    expect(data[(1 * 9 + 2) * 4 + 3]).toBe(255);
  });
  it("rejects a blank image instead of uploading an invisible frame", () => {
    const data = new Uint8ClampedArray(16 * 4).fill(255);
    expect(() => removeFrameBackground(data, 4, 4)).toThrow("imagem ficou vazia");
  });
});
