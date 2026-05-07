import * as tf from '@tensorflow/tfjs';

export class DetectionService {
  constructor() {
    this.model = null;
    this.labels = [];
    this.config = null;
  }

  async loadModel(onProgress) {
    // === [Advanced] Adaptive Backend ===
    if (navigator.gpu) {
      try {
        await import('@tensorflow/tfjs-backend-webgpu');
        await tf.setBackend('webgpu');
        await tf.ready();
        console.log('✅ Menggunakan backend: WebGPU');
      } catch (e) {
        console.warn('⚠️ WebGPU gagal, beralih ke WebGL:', e.message);
        await tf.setBackend('webgl');
        await tf.ready();
        console.log('✅ Menggunakan backend: WebGL (fallback)');
      }
    } else {
      await tf.setBackend('webgl');
      await tf.ready();
      console.log('✅ Menggunakan backend: WebGL');
    }

    if (onProgress) onProgress(10);

    // === Load metadata.json ===
    const metaResponse = await fetch('/model/metadata.json');
    const metadata = await metaResponse.json();
    this.labels = metadata.labels;
    this.config = metadata;

    if (onProgress) onProgress(30);

    // === PERBAIKAN: Gunakan loadLayersModel, bukan loadGraphModel ===
    // Model Teachable Machine menggunakan format Layers Model (Sequential)
    // loadGraphModel hanya untuk model yang di-export dari TF SavedModel/TFLite
    this.model = await tf.loadLayersModel('/model/model.json', {
      onProgress: (fraction) => {
        const percent = 30 + Math.round(fraction * 70);
        if (onProgress) onProgress(percent);
      },
    });

    console.log('✅ Model berhasil dimuat. Labels:', this.labels);
    return this.model;
  }

  async predict(imageElement) {
    if (!this.model || !imageElement) return null;

    // === [Advanced] Manajemen Memori dengan tf.tidy() ===
    const predictions = tf.tidy(() => {
      const rawTensor = tf.browser.fromPixels(imageElement);

      const resized = tf.image.resizeBilinear(rawTensor, [
        this.config.imageSize,
        this.config.imageSize,
      ]);

      // Normalisasi: Teachable Machine butuh nilai [-1, 1], bukan [0, 1]
      // Rumus: (pixel / 127.5) - 1
      const normalized = resized.div(127.5).sub(1);

      const batched = normalized.expandDims(0);

      const output = this.model.predict(batched);

      return output.arraySync()[0];
    });

    const maxIndex = predictions.indexOf(Math.max(...predictions));
    const confidence = Math.round(predictions[maxIndex] * 100);
    const label = this.labels[maxIndex];

    return {
      label,
      confidence,
      isValid: true,
      allPredictions: this.labels.map((l, i) => ({
        label: l,
        confidence: Math.round(predictions[i] * 100),
      })),
    };
  }

  isLoaded() {
    return this.model !== null;
  }
}
