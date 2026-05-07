export class CameraService {
  constructor() {
    this.stream = null; // Menyimpan stream kamera yang sedang aktif
    this.video = null; // Referensi ke elemen <video> di DOM
    this.canvas = null; // Referensi ke elemen <canvas> di DOM
    this.config = null; // Menyimpan daftar kamera yang tersedia
    this.fps = 30; // Default FPS untuk throttling deteksi
  }

  // Dipanggil dari CameraSection.jsx untuk menghubungkan elemen <video>
  setVideoElement(videoElement) {
    this.video = videoElement;
  }

  // Dipanggil dari CameraSection.jsx untuk menghubungkan elemen <canvas>
  setCanvasElement(canvasElement) {
    this.canvas = canvasElement;
  }

  // [Basic] Meminta daftar perangkat kamera yang tersedia di device pengguna
  async loadCameras() {
    // enumerateDevices() mengembalikan semua perangkat media (kamera, mikrofon, speaker)
    // Kita filter hanya yang bertipe 'videoinput' (kamera)
    const devices = await navigator.mediaDevices.enumerateDevices();
    const cameras = devices.filter((device) => device.kind === 'videoinput');

    // Simpan ke this.config agar bisa diakses method lain
    this.config = cameras;
    return cameras;
  }

  // [Basic] Menyalakan kamera berdasarkan pilihan pengguna (depan/belakang)
  // selectedCameraId bisa berupa string 'front' atau 'default'
  async startCamera(selectedCameraId) {
    // Kalau ada kamera yang sedang aktif, matikan dulu agar tidak bentrok
    if (this.stream) {
      this.stopCamera();
    }

    // Tentukan arah kamera berdasarkan pilihan di UI
    // 'front' = kamera depan, selain itu = kamera belakang
    let facingMode = 'environment'; // 'environment' = kamera belakang
    if (selectedCameraId === 'front') {
      facingMode = 'user'; // 'user' = kamera depan (selfie)
    }

    // constraints = "syarat" yang kita minta ke browser soal kamera
    const constraints = {
      video: {
        facingMode: facingMode,
        width: { ideal: 640 },
        height: { ideal: 480 },
      },
      audio: false, // Kita tidak butuh mikrofon
    };

    // Minta izin akses kamera ke browser
    // Jika pengguna menolak izin, ini akan throw error
    this.stream = await navigator.mediaDevices.getUserMedia(constraints);

    // Hubungkan stream kamera ke elemen <video> di halaman
    if (this.video) {
      this.video.srcObject = this.stream;

      // Tunggu video benar-benar siap diputar sebelum lanjut
      await new Promise((resolve) => {
        this.video.onloadedmetadata = () => resolve();
      });
    }

    return this.stream;
  }

  // [Basic] Mematikan kamera dan membebaskan resource
  stopCamera() {
    if (this.stream) {
      // Hentikan setiap track (jalur video) yang aktif
      // Ini penting agar lampu kamera di device benar-benar mati
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }

    // Lepaskan referensi stream dari elemen video juga
    if (this.video) {
      this.video.srcObject = null;
    }
  }

  // [Skilled] Menyimpan nilai FPS untuk digunakan saat loop deteksi
  // FPS (Frames Per Second) mengontrol seberapa sering kita jalankan prediksi AI
  // Makin tinggi FPS = makin responsif, tapi makin berat di browser
  setFPS(fps) {
    this.fps = fps;
  }

  // [Basic] Mengecek apakah kamera sedang aktif
  isActive() {
    return !!(this.stream && this.stream.active);
  }

  // [Basic] Mengecek apakah elemen <video> sudah siap menampilkan gambar
  // readyState >= 2 artinya video sudah punya data frame yang bisa dibaca
  isReady() {
    return !!(this.video && this.video.readyState >= 2);
  }
}
