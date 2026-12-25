import test from "node:test";
import assert from "node:assert/strict";
import { finishBackground } from "../src/lib/finish-background";
import { buildMetadataPrompt, parseMouldingMetadata } from "../src/lib/prompt-templates";

test("finish dots accept two colours and preserve legacy solids", () => {
  const rail = { name: "Black and Gold", accentHex: "#242220" };
  const result = parseMouldingMetadata(JSON.stringify({ ...rail, secondaryAccentHex: "#B88C42" }));
  assert.ok(result.ok);
  assert.deepEqual(result.ignored, []);
  assert.equal(finishBackground(result.value), "linear-gradient(135deg, #242220 50%, #B88C42 50%)");
  for (const secondaryAccentHex of [null, undefined]) {
    const single = parseMouldingMetadata(JSON.stringify({ ...rail, secondaryAccentHex }));
    assert.ok(single.ok);
    assert.equal(single.value.secondaryAccentHex, secondaryAccentHex);
    assert.equal(finishBackground(single.value), rail.accentHex);
  }
  assert.equal(parseMouldingMetadata(JSON.stringify({ ...rail, secondaryAccentHex: "gold" })).ok, false);
});

test("both metadata prompts include a parseable single-colour example", () => {
  for (const prompt of [buildMetadataPrompt([]), buildMetadataPrompt([], { name: "Scroll" })]) {
    const result = parseMouldingMetadata(prompt.slice(prompt.lastIndexOf("{")));
    assert.ok(result.ok);
    assert.equal(result.value.secondaryAccentHex, null);
  }
});
