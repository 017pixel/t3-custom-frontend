import { env, InferenceSession, Tensor } from "onnxruntime-web/wasm";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";

const size = 320;
const pixels = size * size;

async function cutout(file: Blob) {
  env.wasm.numThreads = 1;
  env.wasm.wasmPaths = { wasm: new URL(wasmUrl, self.location.href).href };
  const image = await createImageBitmap(file);
  const mask = new OffscreenCanvas(size, size);
  const ctx = mask.getContext("2d")!;
  ctx.drawImage(image, 0, 0, size, size);
  const frame = ctx.getImageData(0, 0, size, size);
  const input = new Float32Array(3 * pixels);
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  for (let i = 0; i < pixels; i++) {
    for (let c = 0; c < 3; c++) {
      input[c * pixels + i] = (frame.data[4 * i + c]! / 255 - mean[c]!) / std[c]!;
    }
  }
  const session = await InferenceSession.create("/atelier/u2netp.onnx", {
    executionProviders: ["wasm"],
  });
  const result = await session.run(
    { [session.inputNames[0]!]: new Tensor("float32", input, [1, 3, size, size]) },
    [session.outputNames[0]!],
  );
  const weights = result[session.outputNames[0]!]!.data as Float32Array;
  let low = 1,
    high = 0;
  for (const w of weights) {
    low = Math.min(low, w);
    high = Math.max(high, w);
  }
  if (high - low < 0.08) return null;
  let left = size,
    top = size,
    right = 0,
    bottom = 0;
  for (let i = 0; i < pixels; i++) {
    const a = (weights[i]! - low) / (high - low);
    frame.data[4 * i + 3] = (255 * (a - 0.05)) / 0.9;
    if (a > 0.1) {
      left = Math.min(left, i % size);
      right = Math.max(right, i % size);
      top = Math.min(top, Math.floor(i / size));
      bottom = Math.max(bottom, Math.floor(i / size));
    }
  }
  ctx.putImageData(frame, 0, 0);
  const sx = image.width / size,
    sy = image.height / size;
  const output = new OffscreenCanvas(
    Math.ceil((right - left + 5) * sx),
    Math.ceil((bottom - top + 5) * sy),
  );
  const paint = output.getContext("2d")!;
  paint.translate((2 - left) * sx, (2 - top) * sy);
  paint.drawImage(image, 0, 0);
  paint.globalCompositeOperation = "destination-in";
  paint.imageSmoothingQuality = "high";
  paint.drawImage(mask, 0, 0, image.width, image.height);
  return output.convertToBlob({ type: "image/webp", quality: 0.93 });
}

self.onmessage = async (event: MessageEvent<Blob>) => {
  self.postMessage(await cutout(event.data).catch(() => null), {});
};
