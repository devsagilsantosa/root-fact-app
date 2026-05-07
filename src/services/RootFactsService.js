import { pipeline } from '@huggingface/transformers';
import { TONE_CONFIG } from '../utils/config.js';

export class RootFactsService {
  constructor() {
    this.generator = null; // Pipeline Transformers.js yang sudah dimuat
    this.isModelLoaded = false; // Flag apakah model sudah siap
    this.isGenerating = false; // Flag apakah sedang generate (mencegah double call)
    this.config = null; // Konfigurasi model
    this.currentBackend = null; // Backend yang digunakan (webgpu/webgl/wasm)
    this.currentTone = TONE_CONFIG.defaultTone; // Tone aktif saat ini
  }

  // [Basic + Advanced] Memuat model bahasa untuk generate fun fact
  // onProgress = callback untuk melaporkan status loading ke UI
  async loadModel(onProgress) {
    // === [Advanced] Adaptive Backend untuk Transformers.js ===
    // Sama seperti DetectionService, kita cek GPU dulu
    let device = 'webgl'; // Default fallback
    if (navigator.gpu) {
      try {
        // Coba akses GPU — jika berhasil, gunakan WebGPU
        await navigator.gpu.requestAdapter();
        device = 'webgpu';
        console.log('✅ Transformers.js menggunakan: WebGPU');
      } catch (e) {
        console.warn('⚠️ WebGPU tidak tersedia, fallback ke WebGL');
        device = 'webgl';
      }
    }
    this.currentBackend = device;

    // Laporkan status awal ke UI
    if (onProgress) onProgress('Menginisialisasi model bahasa...');

    // === Load Pipeline Transformers.js ===
    // 'text2text-generation' = model yang menerima teks dan menghasilkan teks
    // Model: Xenova/LaMini-Flan-T5-248M → model ringan untuk browser
    // dtype: 'q4' → kuantisasi 4-bit, ukuran download jauh lebih kecil
    this.generator = await pipeline(
      'text2text-generation',
      'Xenova/LaMini-Flan-T5-248M',
      {
        dtype: 'q4', // [Tips] Gunakan q4 agar tidak download versi full
        device: device, // Backend adaptif dari pengecekan di atas
        progress_callback: (progress) => {
          // Transformers.js melaporkan progress download model
          if (progress.status === 'downloading') {
            const pct = progress.progress ? Math.round(progress.progress) : 0;
            if (onProgress) onProgress(`Mengunduh model... ${pct}%`);
          } else if (progress.status === 'loading') {
            if (onProgress) onProgress('Memuat model ke memori...');
          }
        },
      },
    );

    this.isModelLoaded = true;
    console.log('✅ RootFactsService siap dengan backend:', device);
    return this.generator;
  }

  // [Advanced] Mengubah tone/gaya bahasa untuk fun fact yang dihasilkan
  setTone(tone) {
    // Validasi: pastikan tone yang dipilih ada di daftar yang tersedia
    const validTones = TONE_CONFIG.availableTones.map((t) => t.value);
    if (validTones.includes(tone)) {
      this.currentTone = tone;
      console.log('🎭 Tone diubah ke:', tone);
    }
  }

  // [Basic + Skilled + Advanced] Generate fun fact berdasarkan nama sayuran
  async generateFacts(vegetableName) {
    // Jangan jalankan jika model belum siap atau sedang generate
    if (!this.generator || this.isGenerating) return null;

    this.isGenerating = true;

    try {
      // === [Advanced] Persona Dinamis — Prompt berubah sesuai tone ===
      // [Tips] Gunakan bahasa Inggris agar model bekerja lebih baik
      const toneInstructions = {
        normal: 'Write a clear and informative fun fact',
        funny: 'Write a funny and humorous fun fact with a joke or pun',
        professional:
          'Write a formal and scientific fun fact with technical details',
        casual:
          'Write a relaxed and friendly fun fact like talking to a friend',
      };

      // Ambil instruksi sesuai tone aktif, fallback ke 'normal' jika tidak ada
      const instruction =
        toneInstructions[this.currentTone] || toneInstructions.normal;

      // Bangun prompt lengkap yang dikirim ke model
      const prompt = `${instruction} about ${vegetableName} vegetable. Keep it short and engaging.`;

      console.log('📝 Prompt:', prompt);

      // === [Skilled] Parameter Generasi ===
      // Parameter ini mengontrol kualitas dan kecepatan generasi teks
      const result = await this.generator(prompt, {
        max_new_tokens: 150, // [Tips] Maksimal 150 agar browser tidak freeze
        temperature: 0.9, // Kreativitas: 0 = deterministik, 1 = sangat kreatif
        top_p: 0.95, // Nucleus sampling: hanya ambil token dengan prob kumulatif 95%
        do_sample: true, // Aktifkan sampling acak (butuh temperature & top_p)
      });

      // result adalah array, ambil teks dari elemen pertama
      const generatedText = result[0]?.generated_text || '';

      console.log('✅ Fun fact dihasilkan:', generatedText);
      return generatedText;
    } finally {
      // Selalu reset flag ini, bahkan jika terjadi error
      // 'finally' dijalankan baik try berhasil maupun gagal
      this.isGenerating = false;
    }
  }

  // [Basic] Mengecek apakah model sudah siap digunakan
  isReady() {
    return this.isModelLoaded && this.generator !== null;
  }
}
