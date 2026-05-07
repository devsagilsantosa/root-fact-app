import { useRef, useEffect, useState, useCallback } from 'react';
import Header from './components/Header';
import CameraSection from './components/CameraSection';
import InfoPanel from './components/InfoPanel';
import { useAppState } from './hooks/useAppState';
import { CameraService } from './services/CameraService';
import { DetectionService } from './services/DetectionService';
import { RootFactsService } from './services/RootFactsService';
import { APP_CONFIG, isValidDetection } from './utils/config';

function App() {
  const { state, actions } = useAppState();

  // useRef dipakai untuk menyimpan nilai yang TIDAK memicu re-render saat berubah
  // Berbeda dengan useState yang memicu re-render
  const detectionCleanupRef = useRef(null); // Fungsi untuk stop loop deteksi
  const isRunningRef = useRef(false); // Salinan isRunning yang bisa dibaca di dalam loop

  const [currentTone, setCurrentTone] = useState('normal');

  // ============================================================
  // [Basic] INISIALISASI SEMUA SERVICE saat aplikasi pertama dimuat
  // useEffect dengan [] artinya hanya dijalankan SEKALI saat mount
  // ============================================================
  useEffect(() => {
    const initServices = async () => {
      try {
        // Buat instance semua service
        const camera = new CameraService();
        const detector = new DetectionService();
        const generator = new RootFactsService();

        // Simpan ke state agar bisa diakses komponen lain (CameraSection, dll)
        actions.setServices({ camera, detector, generator });

        // Update status di Header → "Memuat Model AI... 0%"
        actions.setModelStatus('Memuat Model AI... 0%');

        // Load model TensorFlow.js (DetectionService)
        // onProgress dipanggil setiap ada update persentase
        await detector.loadModel((percent) => {
          actions.setModelStatus(`Memuat Model AI... ${percent}%`);
        });

        // Load model Transformers.js (RootFactsService)
        // onProgress dipanggil dengan string status
        actions.setModelStatus('Memuat Model Bahasa...');
        await generator.loadModel((statusText) => {
          actions.setModelStatus(statusText);
        });

        // Semua model siap!
        actions.setModelStatus('Model AI Siap');
        console.log('✅ Semua service berhasil diinisialisasi');
      } catch (err) {
        console.error('❌ Gagal inisialisasi service:', err);
        actions.setError('Gagal memuat model AI: ' + err.message);
        actions.setModelStatus('Gagal Memuat Model');
      }
    };

    initServices();

    // [Basic] Cleanup: matikan kamera saat komponen di-unmount (pindah halaman, dll)
    return () => {
      if (state.services.camera) {
        state.services.camera.stopCamera();
      }
      // Hentikan loop deteksi jika sedang berjalan
      if (detectionCleanupRef.current) {
        detectionCleanupRef.current();
      }
    };
  }, []); // [] = hanya sekali saat mount

  // ============================================================
  // [Basic] LOOP DETEKSI — inti dari aplikasi ini
  // Fungsi ini dipanggil terus-menerus selama kamera aktif
  // useCallback mencegah fungsi ini dibuat ulang setiap render
  // ============================================================
  const startDetectionLoop = useCallback(
    (camera, detector, generator) => {
      let timeoutId = null; // ID timeout untuk bisa di-cancel
      let isLooping = true; // Flag untuk menghentikan loop dari luar

      // Hitung interval antar prediksi berdasarkan FPS
      // Contoh: 30 FPS → interval = 1000ms / 30 = ~33ms
      const getInterval = () => 1000 / (camera.fps || 30);

      const loop = async () => {
        // Hentikan loop jika flag diubah atau kamera tidak aktif
        if (!isLooping || !isRunningRef.current) return;

        // Jalankan prediksi hanya jika kamera dan video siap
        if (camera.isActive() && camera.isReady()) {
          try {
            // Ambil prediksi dari frame video saat ini
            const result = await detector.predict(camera.video);

            // Validasi: apakah confidence >= threshold (70%)?
            if (isValidDetection(result)) {
              // === Sayuran terdeteksi dengan confidence cukup tinggi ===

              // Ubah UI ke mode "analyzing"
              actions.setAppState('analyzing');

              // Tunggu sebentar (2 detik) agar pengguna bisa lihat sayuran terdeteksi
              await new Promise((r) =>
                setTimeout(r, APP_CONFIG.analyzingDelay),
              );

              // Pastikan kamera masih aktif setelah delay
              if (!isRunningRef.current) return;

              // Siapkan data deteksi dalam format yang diharapkan InfoPanel
              // InfoPanel butuh: { className, score }
              const detectionData = {
                className: result.label, // "Carrot"
                score: result.confidence / 100, // 85 → 0.85
              };

              // Tampilkan hasil deteksi ke UI, fun fact masih null (loading)
              actions.setDetectionResult(detectionData);
              actions.setFunFactData(null); // null = tampilkan spinner loading
              actions.setAppState('result');

              // === Generate Fun Fact ===
              try {
                const fact = await generator.generateFacts(result.label);
                // Isi fun fact yang sudah digenerate ke UI
                actions.setFunFactData(fact || 'Fakta tidak tersedia.');
              } catch (factErr) {
                console.warn('Fun fact gagal:', factErr);
                actions.setFunFactData('error'); // 'error' = tampilkan pesan error di UI
              }

              // Tunggu sebelum deteksi berikutnya (2 detik)
              await new Promise((r) =>
                setTimeout(r, APP_CONFIG.factsGenerationDelay),
              );
            }
          } catch (err) {
            console.warn('Error prediksi:', err.message);
          }
        }

        // Jadwalkan iterasi berikutnya dengan interval sesuai FPS
        if (isLooping && isRunningRef.current) {
          timeoutId = setTimeout(loop, getInterval());
        }
      };

      // Mulai loop pertama kali
      loop();

      // Kembalikan fungsi cleanup untuk menghentikan loop dari luar
      return () => {
        isLooping = false;
        if (timeoutId) clearTimeout(timeoutId);
      };
    },
    [actions],
  );

  // ============================================================
  // [Basic] TOGGLE KAMERA — start/stop kamera dan loop deteksi
  // ============================================================
  const handleToggleCamera = useCallback(async () => {
    const { camera, detector, generator } = state.services;

    // Pastikan semua service sudah siap sebelum melanjutkan
    if (!camera || !detector || !generator) return;
    if (!detector.isLoaded()) {
      actions.setError('Model belum siap, tunggu sebentar.');
      return;
    }

    if (!state.isRunning) {
      // === MODE START ===
      try {
        actions.setError(null);

        // Muat daftar kamera yang tersedia
        await camera.loadCameras();

        // Nyalakan kamera (defaultnya kamera belakang)
        await camera.startCamera('default');

        // Update state: kamera aktif
        isRunningRef.current = true;
        actions.setRunning(true);
        actions.resetResults(); // Reset UI ke kondisi awal

        // Mulai loop deteksi dan simpan fungsi cleanupnya
        const cleanup = startDetectionLoop(camera, detector, generator);
        detectionCleanupRef.current = cleanup;
      } catch (err) {
        console.error('Gagal memulai kamera:', err);
        actions.setError('Gagal akses kamera: ' + err.message);
        isRunningRef.current = false;
        actions.setRunning(false);
      }
    } else {
      // === MODE STOP ===

      // Hentikan loop deteksi lebih dulu
      if (detectionCleanupRef.current) {
        detectionCleanupRef.current();
        detectionCleanupRef.current = null;
      }

      // Matikan kamera
      camera.stopCamera();

      // Update state: kamera tidak aktif
      isRunningRef.current = false;
      actions.setRunning(false);
      actions.resetResults(); // Kembali ke layar idle
    }
  }, [state.services, state.isRunning, actions, startDetectionLoop]);

  // ============================================================
  // [Advanced] GANTI TONE — ubah gaya bahasa fun fact
  // ============================================================
  const handleToneChange = useCallback(
    (newTone) => {
      setCurrentTone(newTone);
      // Beritahu RootFactsService agar prompt berubah sesuai tone baru
      if (state.services.generator) {
        state.services.generator.setTone(newTone);
      }
    },
    [state.services.generator],
  );

  // ============================================================
  // [Skilled] COPY TO CLIPBOARD — salin fun fact ke clipboard
  // ============================================================
  const handleCopyFact = useCallback(async () => {
    if (!state.funFactData || state.funFactData === 'error') return;

    try {
      // API clipboard modern — butuh HTTPS atau localhost
      await navigator.clipboard.writeText(state.funFactData);
      console.log('✅ Fun fact disalin ke clipboard');

      // Feedback visual singkat ke pengguna (ganti status sebentar)
      const originalStatus = state.modelStatus;
      actions.setModelStatus('✅ Disalin ke clipboard!');
      setTimeout(() => {
        actions.setModelStatus(originalStatus);
      }, 2000);
    } catch (err) {
      console.warn('Clipboard gagal:', err);
      actions.setError('Gagal menyalin teks.');
    }
  }, [state.funFactData, state.modelStatus, actions]);

  // ============================================================
  // RENDER — tampilkan UI
  // ============================================================
  return (
    <div className="app-container">
      <Header modelStatus={state.modelStatus} />

      <main className="main-content">
        <CameraSection
          isRunning={state.isRunning}
          onToggleCamera={handleToggleCamera}
          onToneChange={handleToneChange}
          services={state.services}
          modelStatus={state.modelStatus}
          error={state.error}
          currentTone={currentTone}
        />

        <InfoPanel
          appState={state.appState}
          detectionResult={state.detectionResult}
          funFactData={state.funFactData}
          error={state.error}
          onCopyFact={handleCopyFact}
        />
      </main>

      <footer className="footer">
        <p>Powered by TensorFlow.js & Transformers.js</p>
      </footer>

      {/* Toast error di pojok bawah layar */}
      {state.error && (
        <div
          style={{
            position: 'fixed',
            bottom: '1rem',
            left: '50%',
            transform: 'translateX(-50%)',
            maxWidth: '380px',
            padding: '0.875rem 1rem',
            background: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: 'var(--radius-md)',
            color: '#991b1b',
            fontSize: '0.8125rem',
            boxShadow: 'var(--shadow-lg)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            zIndex: 1000,
          }}
        >
          <strong>Error:</strong> {state.error}
          <button
            onClick={() => actions.setError(null)}
            style={{
              marginLeft: 'auto',
              background: 'transparent',
              border: 'none',
              fontSize: '1.25rem',
              cursor: 'pointer',
              color: '#991b1b',
              padding: 0,
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
