        // Elemen-elemen DOM
        const loadingState = document.getElementById('loading-state');
        const dataState = document.getElementById('data-state');
        const prayerGrid = document.getElementById('prayer-times-grid');
        const countdownTimerEl = document.getElementById('countdown-timer');
        const countdownContainer = document.getElementById('countdown-container');
        const modal = document.getElementById('notification-modal');
        const modalTitle = document.getElementById('modal-title');
        const modalMessage = document.getElementById('modal-message');
        const modalCloseBtn = document.getElementById('modal-close-btn');

        let countdownInterval = null;
        let prayerAlerts = {}; // Untuk melacak notifikasi yang sudah muncul
        let synth; // Untuk suara notifikasi

        const prayerOrder = [
            { key: 'subuh', name: 'Subuh' }, { key: 'terbit', name: 'Terbit' }, { key: 'zuhur', name: 'Zuhur' },
            { key: 'ashar', name: 'Ashar' }, { key: 'maghrib', name: 'Maghrib' }, { key: 'isya', name: 'Isya' }
        ];

        // --- Fungsi Modal & Suara ---
        
        async function initializeAudio() {
            // FIX: Gunakan window.isAudioReady
            if (window.isAudioReady || typeof Tone === 'undefined') return;
            try {
                await Tone.start();
                synth = new Tone.Synth({
                    oscillator: { type: 'sine' },
                    envelope: { attack: 0.005, decay: 0.1, sustain: 0.3, release: 1 }
                }).toDestination();
                // FIX: Gunakan window.isAudioReady
                window.isAudioReady = true;
                console.log('Audio context berhasil dimulai oleh pengguna.');
            } catch (e) {
                console.error("Gagal memulai audio context:", e);
            }
        }

        function showModal(title, message) {
            modalTitle.textContent = title;
            modalMessage.textContent = message;
            modal.classList.remove('hidden');
            setTimeout(() => { // Tunda untuk animasi
                modal.classList.remove('opacity-0');
                modal.querySelector('.modal-content').classList.remove('scale-95');
            }, 10);
            playNotificationSound();
        }

        function hideModal() {
            modal.classList.add('opacity-0');
            modal.querySelector('.modal-content').classList.add('scale-95');
            setTimeout(() => modal.classList.add('hidden'), 300);
        }
        
        function playNotificationSound() {
             // Inisialisasi Tone.js harus dipicu oleh interaksi pengguna pertama kali
            if (!synth) {
                if (typeof Tone !== 'undefined') {
                   synth = new Tone.Synth({
                        oscillator: { type: 'sine' },
                        envelope: { attack: 0.005, decay: 0.1, sustain: 0.3, release: 1 }
                    }).toDestination();
                } else {
                    console.warn("Tone.js tidak termuat.");
                    return;
                }
            }
            // Memulai konteks audio jika belum dimulai
            if (Tone.context.state !== 'running') {
                Tone.start();
            }
            synth.triggerAttackRelease("C5", "8n"); // Mainkan nada C5
        }

        modalCloseBtn.addEventListener('click', hideModal);
        modal.addEventListener('click', (e) => { if (e.target === modal) hideModal(); });
        document.body.addEventListener('click', initializeAudio, { once: true });
        document.body.addEventListener('touchend', initializeAudio, { once: true });


        // --- Fungsi Logika Aplikasi ---
        function resetAlertFlags() {
            prayerOrder.forEach(p => { prayerAlerts[p.key] = false; });
        }

        const fetchPrayerTimes = async (params = {}) => {
            try {
                if (!params.date) params.date = new Date().toISOString().split('T')[0];
                const targetBaseUrl = 'https://khgt.muhammadiyah.or.id/prayer';
                const queryString = new URLSearchParams(params).toString();
                const fullTargetUrl = `${targetBaseUrl}?${queryString}`;
                const proxyUrl = `https://api.codetabs.com/v1/proxy/?quest=${encodeURIComponent(fullTargetUrl)}`;
                const response = await fetch(proxyUrl);
                if (!response.ok) throw new Error(`Gagal mengambil data (Status: ${response.status})`);
                const data = await response.json();
                if (!data.times || !data.detail) throw new Error("Format data dari API tidak sesuai.");
                updatePrayerUI(data.times, data.detail);
            } catch (error) {
                console.error("Error fetching prayer times:", error);
                const errorMessage = document.getElementById('error-message');
                errorMessage.textContent = error.message || "Tidak dapat memuat data.";
            }
        };

        function updatePrayerUI(times, detail) {
            resetAlertFlags();
            const location = detail.location?.city || detail.location?.county || detail.location || '-';
            const latNumber = parseFloat(detail.latitude);
            const longNumber = parseFloat(detail.longitude);

            document.getElementById('location-name').textContent = location;
            document.getElementById('location-lat').textContent = !isNaN(latNumber) ? latNumber.toFixed(5) : '-';
            document.getElementById('location-long').textContent = !isNaN(longNumber) ? longNumber.toFixed(5) : '-';

            prayerGrid.innerHTML = '';
            prayerOrder.forEach(prayer => {
                if (times[prayer.key]) {
                    const time = times[prayer.key];
                    const box = document.createElement('div');
                    box.id = `prayer-box-${prayer.key}`;
                    box.className = 'prayer-box rounded-lg p-4';
                    box.innerHTML = `<p class="text-sm font-medium text-gray-300 uppercase tracking-wider">${prayer.name}</p><p class="text-3xl md:text-4xl font-bold text-white mt-1">${time}</p>`;
                    prayerGrid.appendChild(box);
                }
            });
            
            loadingState.classList.add('hidden');
            dataState.classList.remove('hidden');
            setupAndStartCountdown(times);
        }

        function setupAndStartCountdown(times) {
            if (countdownInterval) clearInterval(countdownInterval);

            const prayerDateObjects = prayerOrder
                .map(prayer => {
                    if (!times[prayer.key]) return null;
                    const [hour, minute] = times[prayer.key].split(':');
                    const date = new Date();
                    date.setHours(parseInt(hour), parseInt(minute), 0, 0);
                    return { key: prayer.key, name: prayer.name, date: date };
                })
                .filter(p => p !== null);

            countdownInterval = setInterval(() => {
                const now = new Date();
                let nextPrayer = prayerDateObjects.find(p => p.date > now);
                if (!nextPrayer) {
                    const subuhTime = prayerDateObjects[0];
                    if (subuhTime) {
                         const tomorrow = new Date();
                         tomorrow.setDate(now.getDate() + 1);
                         tomorrow.setHours(subuhTime.date.getHours(), subuhTime.date.getMinutes(), 0, 0);
                         nextPrayer = { ...subuhTime, date: tomorrow };
                    }
                }

                if (!nextPrayer) {
                    countdownTimerEl.textContent = "Selesai";
                    return;
                }

                const diff = nextPrayer.date.getTime() - now.getTime();
                const fiveMinutes = 5 * 60 * 1000;

                // Cek untuk notifikasi
                if (diff > 0 && diff <= fiveMinutes && !prayerAlerts[nextPrayer.key]) {
                    prayerAlerts[nextPrayer.key] = true; // Tandai notifikasi sudah muncul
                    showModal('Waktu Salat Tiba Waktu', `${nextPrayer.name} kurang 5 menit lagi.`);
                }

                const hours = Math.floor(diff / (1000 * 60 * 60));
                const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                const seconds = Math.floor((diff % (1000 * 60)) / 1000);
                countdownTimerEl.textContent = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
                countdownContainer.querySelector('p:first-child').textContent = `Menuju waktu ${nextPrayer.name}`;

                document.querySelectorAll('.prayer-box').forEach(box => box.classList.remove('next-prayer-highlight'));
                const nextPrayerBox = document.getElementById(`prayer-box-${nextPrayer.key}`);
                if (nextPrayerBox) nextPrayerBox.classList.add('next-prayer-highlight');
            }, 1000);
        }
        
        const initializeApp = () => {
             if (!navigator.geolocation) {
                document.getElementById('loading-message').textContent = "Browser tidak mendukung Geolocation. Menampilkan jadwal default.";
                fetchPrayerTimes();
                return;
            }
            navigator.geolocation.getCurrentPosition(
                (position) => fetchPrayerTimes({ lat: position.coords.latitude, long: position.coords.longitude }),
                () => {
                    document.getElementById('loading-message').textContent = "Gagal mendapatkan lokasi. Menampilkan jadwal default...";
                    fetchPrayerTimes();
                },
                { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
            );
        };
        
        window.addEventListener('load', initializeApp);