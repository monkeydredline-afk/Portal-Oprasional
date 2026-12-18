/* ==========================================================================
   Teknisi Portal - forms.js (Modul Form Handler & ERP Data Writer)
   ========================================================================== */
import { db, ref, set, push, update, registerAuthUser } from './firebase-config.js';
import { formatDateForInput } from './utils.js';

function isPermitted(val) {
    return val === true || val === 'true';
}

function rentalDaysBetween(startValue, endValue) {
    if (!startValue || !endValue) return 0;
    const start = new Date(`${startValue}T00:00:00`);
    const end = new Date(`${endValue}T00:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return 0;
    return Math.max(1, Math.round((end - start) / 86400000));
}

function rentalDuration(days, satuan) {
    if (!days) return 0;
    if (satuan === 'Bulan') return Math.max(1, Math.ceil(days / 30));
    if (satuan === 'Tahun') return Math.max(1, Math.ceil(days / 365));
    return days;
}

// ==========================================================================
// PENGENDALI PENDAFTARAN DATA BARU (FORM UTAMA)
// ==========================================================================
function handleSubmit(e) {
    e.preventDefault();
    if (!db) return;

    const formData = new FormData(e.target);
    const currentData = window.globalDataCloud[window.currentTab] || [];
    
    const d = new Date();
    const tanggalHariIni = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

    const btnSubmit = e.target.querySelector('button[type="submit"]');
    let originalText = '';
    if (btnSubmit) {
        originalText = btnSubmit.innerHTML;
        btnSubmit.innerHTML = `<i class="fa-solid fa-circle-notch animate-spin"></i> Menyinkronkan...`;
        btnSubmit.disabled = true;
    }

    // --- DELEGASI KHUSUS UNTUK FORM MASTER JASA BARU ---
    if (window.currentTab === 'master_jasa') {
        if (window.submitMasterJasa) {
            window.submitMasterJasa(formData, btnSubmit, originalText, e.target);
        } else {
            alert("Gagal memproses: Modul Master Jasa belum sepenuhnya siap.");
            if (btnSubmit) {
                btnSubmit.innerHTML = originalText;
                btnSubmit.disabled = false;
            }
        }
        return;
    }

    // --- DELEGASI KHUSUS UNTUK FORM KATALOG PRODUK BARU ---
    if (window.currentTab === 'katalog_produk') {
        if (window.submitKatalogProduk) {
            window.submitKatalogProduk(formData, btnSubmit, originalText, e.target);
        } else {
            alert("Gagal memproses: Modul Katalog Produk belum sepenuhnya siap.");
            if (btnSubmit) {
                btnSubmit.innerHTML = originalText;
                btnSubmit.disabled = false;
            }
        }
        return;
    }

    // --- DELEGASI KHUSUS UNTUK FORM LOG PENJUALAN BARU ---
    if (window.currentTab === 'log_penjualan') {
        if (window.submitLogPenjualan) {
            window.submitLogPenjualan(formData, btnSubmit, originalText, e.target, window.selectedPenjualanItems || []);
        } else {
            alert("Gagal memproses: Modul Log Penjualan belum sepenuhnya siap.");
            if (btnSubmit) {
                btnSubmit.innerHTML = originalText;
                btnSubmit.disabled = false;
            }
        }
        return;
    }

    if (window.currentTab === 'penyewaan') {
        const tglMulai = new Date(formData.get('tgl_mulai'));
        const tglSelesai = new Date(formData.get('tgl_selesai'));
        if (tglSelesai < tglMulai) {
            alert("Galat: Tanggal selesai sewa tidak boleh lebih awal daripada tanggal mulai!");
            if (btnSubmit) {
                btnSubmit.innerHTML = originalText;
                btnSubmit.disabled = false;
            }
            return;
        }
    }

    if (window.currentTab === 'user_management') {
        const name = formData.get('name');
        const email = formData.get('email');
        const password = formData.get('password');
        const branch = formData.get('branch');
        const selectedRole = formData.get('role') || 'Teknisi';

        if (password.length < 6) {
            alert("Gagal: Password akun minimal harus terdiri dari 6 karakter!");
            if (btnSubmit) {
                btnSubmit.innerHTML = originalText;
                btnSubmit.disabled = false;
            }
            return;
        }

        registerAuthUser(email, password)
            .then((uid) => {
                const permissions = {
                    dashboard: formData.get('perm_dashboard') === 'true',
                    services: formData.get('perm_services') === 'true',
                    penyewaan: formData.get('perm_penyewaan') === 'true',
                    cctv: formData.get('perm_cctv') === 'true',
                    list_akun_cctv: formData.get('perm_list_akun_cctv') === 'true',
                    list_laptop: formData.get('perm_list_laptop') === 'true',
                    laptop_display: formData.get('perm_laptop_display') === 'true',
                    inventaris: formData.get('perm_inventaris') === 'true', 
                    master_jasa: formData.get('perm_master_jasa') === 'true',
                    katalog_produk: formData.get('perm_katalog_produk') === 'true',
                    log_penjualan: formData.get('perm_log_penjualan') === 'true',
                    list_office: formData.get('perm_list_office') === 'true',
                    user_management: formData.get('perm_user_management') === 'true',
                    activity_logs: formData.get('perm_activity_logs') === 'true',
                    backup_database: formData.get('perm_backup_database') === 'true', 
                    export_excel: formData.get('perm_export_excel') === 'true',
                    import_excel: formData.get('perm_import_excel') === 'true',
                    edit_data: formData.get('perm_edit_data') === 'true',
                    delete_data: formData.get('perm_delete_data') === 'true',
                    cetak_nota: formData.get('perm_cetak_nota') === 'true',
                    unduh_laporan: formData.get('perm_unduh_laporan') === 'true'
                };

                const nextId = currentData.length === 0 ? 1 : Math.max(...currentData.map(d => Number(d.id) || 0)) + 1;
                
                const newUserProfile = {
                    id: nextId,
                    uid: uid,
                    name: name,
                    email: email,
                    password: password,
                    role: selectedRole,
                    branch: branch,
                    permissions: permissions
                };

                const userRef = ref(db, `user_management/${uid}`);
                return set(userRef, newUserProfile);
            })
            .then(() => {
                if (window.logActivity) window.logActivity('Tambah', 'user_management', `Mendaftarkan user baru dengan Nama: ${name} (Email: ${email}) posisi: ${selectedRole}.`);
                if (window.showToast) window.showToast("Akun Pengguna & Hak Akses berhasil didaftarkan secara online!");
                e.target.reset();
            })
            .catch((err) => {
                if (window.showToast) window.showToast("Gagal mendaftarkan akun: " + err.message, "error");
            })
            .finally(() => {
                if (btnSubmit) {
                    btnSubmit.innerHTML = originalText;
                    btnSubmit.disabled = false;
                }
            });
        
        return; 
    }

    const nextId = currentData.length === 0 ? 1 : Math.max(...currentData.map(d => Number(d.id) || 0)) + 1;
    const newDataItem = { id: nextId };

    const submittedCabang = formData.get('cabang');
    newDataItem.cabang = submittedCabang || window.currentUser.branch || 'Head Office';

    let inputTgl = formData.get('tanggal');
    if (!inputTgl) {
        inputTgl = tanggalHariIni;
    } else if (inputTgl.includes('-')) {
        const parts = inputTgl.split('-');
        inputTgl = `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    newDataItem.tanggal = inputTgl;

    let laptopKeysToUpdate = [];
    let logDetail = '';

    if (window.currentTab === 'penyewaan') {
        if (window.selectedLaptopKeys.length === 0) {
            alert("Silakan pilih minimal 1 laptop / printer!");
            if (btnSubmit) {
                btnSubmit.innerHTML = originalText;
                btnSubmit.disabled = false;
            }
            return;
        }

        let listUnitSewa = [];
        let unitItems = [];
        const masterLaptop = window.globalDataCloud['list_laptop'] || [];
        const customPricesMap = window.selectedLaptopCustomPrices || {};
        const rentalSettings = window.selectedLaptopRentalSettings || {};
        const days = rentalDaysBetween(formData.get('tgl_mulai'), formData.get('tgl_selesai'));
        let calculatedTotal = 0;
        
        window.selectedLaptopKeys.forEach(key => {
            const targetLap = masterLaptop.find(l => l._firebaseKey === key);
            if (targetLap) {
                const rawCustomPrice = customPricesMap[key] !== undefined 
                    ? customPricesMap[key] 
                    : (Number(targetLap.harga_sewa) || 0);
                const hargaSatuan = Number(String(rawCustomPrice).replace(/\D/g, '')) || 0;
                const satuanSewa = rentalSettings[key]?.satuan_sewa || targetLap.satuan_sewa || 'Hari';
                const durasiSewa = rentalDuration(days, satuanSewa);
                const subtotal = hargaSatuan * durasiSewa;
                calculatedTotal += subtotal;
                const namaUnit = `${targetLap.merk || ''} ${targetLap.tipe || ''}`.trim();
                const hargaLabel = hargaSatuan > 0 ? ` [Rp ${hargaSatuan.toLocaleString('id-ID')}/${satuanSewa}]` : '';

                listUnitSewa.push(`• ${namaUnit} [SN: ${targetLap.sn || 'Tanpa SN'}] [Kode: ${targetLap.kode_toko || '-'}]${hargaLabel}`);
                unitItems.push({
                    key: key,
                    nama: namaUnit,
                    jenis_unit: targetLap.jenis_unit || 'Laptop',
                    sn: targetLap.sn || 'Tanpa SN',
                    kode_toko: targetLap.kode_toko || '-',
                    satuan_sewa: satuanSewa,
                    harga_satuan: hargaSatuan,
                    durasi_sewa: durasiSewa,
                    subtotal: subtotal
                });
                laptopKeysToUpdate.push(key);
            }
        });

        newDataItem.penyewa = formData.get('penyewa');
        newDataItem.no_wa = formData.get('no_wa');
        newDataItem.tgl_mulai = formData.get('tgl_mulai');
        newDataItem.tgl_selesai = formData.get('tgl_selesai');
        newDataItem.total_biaya = String(formData.get('total_biaya') || '').replace(/\D/g, '') || String(calculatedTotal);
        newDataItem.status = 'Proses';
        newDataItem.unit = listUnitSewa.join(', ');
        newDataItem.unit_items = unitItems;
        newDataItem._linkedLaptopKeys = laptopKeysToUpdate;
        newDataItem.riwayat_perpanjangan = [];
        logDetail = `Penyewa: ${newDataItem.penyewa} dengan unit sewa: ${newDataItem.unit} di cabang ${newDataItem.cabang}`;
    } else if (window.currentTab === 'list_laptop') {
        const jenisUnit = formData.get('jenis_unit') || 'Laptop';
        newDataItem.jenis_unit = jenisUnit;

        newDataItem.merk = formData.get('merk');
        newDataItem.tipe = formData.get('tipe');
        newDataItem.sn = formData.get('sn');
        newDataItem.kode_toko = formData.get('kode_toko');
        newDataItem.harga_aset = String(formData.get('harga_aset') || '').replace(/\D/g, '') || '0';
        newDataItem.harga_sewa = String(formData.get('harga_sewa') || '').replace(/\D/g, '') || '0';
        newDataItem.satuan_sewa = formData.get('satuan_sewa') || 'Hari';
        newDataItem.status = formData.get('status');
        newDataItem.catatan = formData.get('catatan') || '';

        if (jenisUnit === 'Printer') {
            newDataItem.spek = formData.get('spec_printer_manual') || '-';
        } else {
            const proc = formData.get('spec_proc') || '-';
            const ram = formData.get('spec_ram') || '-';
            const storage = formData.get('spec_storage') || '-';
            const vga = formData.get('spec_vga') || '-';
            const screen = formData.get('spec_screen') || 'Non-Touch';
            newDataItem.spek = `CPU: ${proc}\nRAM: ${ram}\nSSD/HDD: ${storage}\nVGA/Layar: ${vga} (${screen})`;
        }
        logDetail = `[${jenisUnit}] ${newDataItem.merk} ${newDataItem.tipe} (SN: ${newDataItem.sn}) di cabang ${newDataItem.cabang}`;
    } else if (window.currentTab === 'laptop_display') {
        const proc = formData.get('spec_proc');
        const ram = formData.get('spec_ram');
        const storage = formData.get('spec_storage');
        const vga = formData.get('spec_vga');
        const screen = formData.get('spec_screen');

        // Mengambil input tanggal selesai cek & konversi format YYYY-MM-DD -> DD/MM/YYYY
        let inputTglCek = formData.get('tgl_selesai_cek');
        if (inputTglCek && inputTglCek.includes('-')) {
            const parts = inputTglCek.split('-');
            inputTglCek = `${parts[2]}/${parts[1]}/${parts[0]}`;
        }

        // Mengambil kode dan memastikan tanda #
        let inputKode = (formData.get('kode') || '').trim();
        if (!inputKode) {
            inputKode = window.generateNextDisplayCode ? window.generateNextDisplayCode() : '#1';
        } else if (!inputKode.startsWith('#')) {
            inputKode = `#${inputKode}`;
        }

        newDataItem.kode = inputKode;
        newDataItem.tgl_selesai_cek = inputTglCek || '-';
        newDataItem.teknisi = formData.get('teknisi');
        newDataItem.merk = formData.get('merk');
        newDataItem.tipe = formData.get('tipe');
        newDataItem.sn = formData.get('sn');
        
        newDataItem.harga_jual = String(formData.get('harga_jual') || '').replace(/\D/g, '');
        
        newDataItem.status = formData.get('status');
        newDataItem.catatan = formData.get('catatan') || '';
        newDataItem.spek_singkat = `CPU: ${proc}\nRAM: ${ram}\nSSD/HDD: ${storage}\nVGA/Layar: ${vga} (${screen})`;
        logDetail = `[${newDataItem.kode}] ${newDataItem.merk} ${newDataItem.tipe} (SN: ${newDataItem.sn}) di etalase cabang ${newDataItem.cabang}`;
    } else if (window.currentTab === 'inventaris') { 
        newDataItem.nama_barang = formData.get('nama_barang');
        newDataItem.kategori = formData.get('kategori');
        newDataItem.stok = Number(formData.get('stok')) || 0;
        newDataItem.satuan = formData.get('satuan');
        newDataItem.lokasi_rak = formData.get('lokasi_rak') || '';
        newDataItem.kondisi = formData.get('kondisi');
        newDataItem.catatan = formData.get('catatan') || '';
        newDataItem.kode_barang = window.generateInventarisSku ? window.generateInventarisSku(newDataItem.kategori, inputTgl) : 'SKU-ERR';
        logDetail = `Barang: ${newDataItem.nama_barang} (Stok: ${newDataItem.stok} ${newDataItem.satuan}) di Rak ${newDataItem.lokasi_rak} cabang ${newDataItem.cabang}`;
    } else if (window.currentTab === 'services') {
        const activeName = window.currentUser.name || window.currentUser.email.split('@')[0];
        
        let roleDisplay = 'Sales Counter';
        if (window.currentUser.role === 'admin') {
            roleDisplay = 'Admin';
        } else if (window.currentUser.role === 'teknisi') {
            roleDisplay = 'Teknisi';
        } else if (window.currentUser.role) {
            roleDisplay = window.currentUser.role.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
        }
        
        const rawKeluhan = formData.get('kerusakan') || '';

        const today = new Date();
        let refYear = today.getFullYear();
        let refMonth = String(today.getMonth() + 1).padStart(2, '0');

        const rawTgl = formData.get('tanggal');
        if (rawTgl && rawTgl.includes('-')) {
            const tParts = rawTgl.split('-');
            if (tParts[0] && tParts[0].length === 4) {
                refYear = tParts[0];
                refMonth = tParts[1].padStart(2, '0');
            }
        }

        const paddedId = String(nextId).padStart(5, '0');
        newDataItem.no_ref = `SRV/${refYear}/${refMonth}/${paddedId}`;

        newDataItem.pelanggan = formData.get('pelanggan');
        newDataItem.no_wa = formData.get('no_wa');
        newDataItem.perangkat = formData.get('perangkat');
        newDataItem.biaya = "0";
        newDataItem.status = formData.get('status') || 'Antrean';
        newDataItem.teknisi = 'Belum Ditentukan';
        newDataItem.tindakan_teknisi = '';
        newDataItem.tgl_selesai = ''; 
        newDataItem.items_terpakai = [];
        
        newDataItem.kerusakan = `Penerima: ${activeName} (${roleDisplay})\n${rawKeluhan}`;
        logDetail = `Pelanggan: ${newDataItem.pelanggan} - Unit: ${newDataItem.perangkat} - Ref: ${newDataItem.no_ref} cabang ${newDataItem.cabang}`;
    } else if (window.currentTab === 'cctv') {
        newDataItem.tanggal = formData.get('tanggal') || '';
        newDataItem.klien = formData.get('klien');
        newDataItem.lokasi = formData.get('lokasi'); 
        newDataItem.jumlah_cctv = formData.get('jumlah_cctv');
        newDataItem.tim_teknisi = formData.get('tim_teknisi') || '';
        newDataItem.progres = '';
        newDataItem.status = formData.get('status') || 'Survei';
        newDataItem.tanggal_selesai = '';
        logDetail = `Klien: ${newDataItem.klien} - Lokasi: ${newDataItem.lokasi} (${newDataItem.jumlah_cctv} Kamera) cabang ${newDataItem.cabang}`;
    } else if (window.currentTab === 'list_akun_cctv') {
        newDataItem.nama_pelanggan = formData.get('nama_pelanggan') || '';
        newDataItem.lokasi = formData.get('lokasi') || '';
        newDataItem.perangkat = formData.get('perangkat') || '';
        newDataItem.username = formData.get('username') || '';
        newDataItem.password = formData.get('password') || '';
        newDataItem.email = formData.get('email') || formData.get('email_online') || '';
        newDataItem.password_email = formData.get('password_email') || formData.get('passwordOnline') || '';
        newDataItem.pola = formData.get('pola') || '';
        newDataItem.catatan = formData.get('catatan') || '';

        if (!newDataItem.nama_pelanggan || !newDataItem.lokasi || !newDataItem.perangkat || !newDataItem.username || !newDataItem.password) {
            alert('Semua field wajib diisi untuk akun CCTV.');
            if (btnSubmit) {
                btnSubmit.innerHTML = originalText;
                btnSubmit.disabled = false;
            }
            return;
        }

        logDetail = `Pelanggan: ${newDataItem.nama_pelanggan} - Perangkat: ${newDataItem.perangkat} - Lokasi: ${newDataItem.lokasi} cabang ${newDataItem.cabang}`;
    } else if (window.currentTab === 'list_office') {
        newDataItem.nama_user = formData.get('nama_user');
        newDataItem.akun = formData.get('akun');
        newDataItem.password = formData.get('password');
        newDataItem.pemulihan = formData.get('pemulihan');
        newDataItem.tipe_akun = formData.get('tipe_akun') || 'Anggota'; 
        newDataItem.office = formData.get('office');
        newDataItem.server_utama = formData.get('server_utama') || '';
        newDataItem.name = formData.get('name');
        const masaAktifValue = formData.get('masa_aktif') || '';
        newDataItem.masa_aktif = masaAktifValue;
        newDataItem.workspace_expired = masaAktifValue;
        newDataItem.status = formData.get('status');
        logDetail = `User: ${newDataItem.nama_user} - Akun Office: ${newDataItem.akun} cabang ${newDataItem.cabang}`;
    }

    const targetRef = ref(db, window.currentTab);
    const newPostRef = push(targetRef);
    const createUpdates = { [`${window.currentTab}/${newPostRef.key}`]: newDataItem };
    if (window.currentTab === 'penyewaan') {
        laptopKeysToUpdate.forEach(laptopKey => { createUpdates[`list_laptop/${laptopKey}/status`] = 'Disewa'; });
    }
    const savePromise = window.currentTab === 'penyewaan' ? update(ref(db), createUpdates) : set(newPostRef, newDataItem);
    savePromise
        .then(() => {
            if (window.currentTab === 'inventaris') {
                if (window.refreshInventarisFieldOptions) window.refreshInventarisFieldOptions();
            }

            if (window.logActivity) window.logActivity('Tambah', window.currentTab, `Menambahkan data baru pada modul ${window.currentTab}: ${logDetail}.`);
            if (window.showToast) window.showToast("Data berhasil disimpan secara real-time!");
            e.target.reset();

            // Setel ulang tanggal default
            const dateInput = document.querySelector('#form-fields input[name="tanggal"]');
            if (dateInput) {
                const today = new Date();
                const yyyy = today.getFullYear();
                const mm = String(today.getMonth() + 1).padStart(2, '0');
                const dd = String(today.getDate()).padStart(2, '0');
                dateInput.value = `${yyyy}-${mm}-${dd}`;
            }

            // Memperbarui nomor kode berikutnya di form display setelah submit
            if (window.currentTab === 'laptop_display' && window.applyDisplayCodeFieldRules) {
                window.applyDisplayCodeFieldRules();
            }

            window.selectedLaptopKeys = []; 
            window.selectedLaptopCustomPrices = {};
            window.selectedLaptopRentalSettings = {};
            if(window.currentTab === 'penyewaan' && window.populateLaptopCheckboxes) window.populateLaptopCheckboxes();
            if(window.currentTab === 'penyewaan' && window.recalculatePenyewaanTotal) window.recalculatePenyewaanTotal();
        })
        .catch((error) => {
            const message = error && error.message ? error.message : String(error);
            if (window.showToast) {
                if (/permission_denied/i.test(message)) {
                    window.showToast("Gagal menyimpan data: Firebase menolak akses. Cek rules database untuk node " + window.currentTab + ".", "error");
                } else {
                    window.showToast("Gagal menyimpan data: " + message, "error");
                }
            }
        })
        .finally(() => {
            if (btnSubmit) {
                btnSubmit.innerHTML = originalText;
                btnSubmit.disabled = false;
            }
        });
}

// ==========================================================================
// PENGENDALI SIMPAN EDIT / UPDATE DATA ONLINE REAL-TIME
// ==========================================================================
function handleUpdateSubmit(e) {
    e.preventDefault();
    const firebaseKey = document.getElementById('edit-firebase-key').value;
    if(!firebaseKey || !db) return;

    let updatedData = {};
    let itemDescription = '';
    const rentalStatusUpdates = {};

    const btnUpdate = e.target.querySelector('button[type="submit"]');
    let originalText = '';
    if (btnUpdate) {
        originalText = btnUpdate.innerHTML;
        btnUpdate.innerHTML = `<i class="fa-solid fa-circle-notch animate-spin"></i> Memperbarui...`;
        btnUpdate.disabled = true;
    }

    const currentDataList = window.globalDataCloud[window.currentTab] || [];
    const targetItem = currentDataList.find(item => item._firebaseKey === firebaseKey);

    if (window.currentTab === 'master_jasa') {
        if (window.updateMasterJasa) {
            const compiledJasaData = {
                nama_jasa: document.getElementById('edit-nama_jasa').value,
                biaya_jasa: String(document.getElementById('edit-biaya_jasa').value || '').replace(/\D/g, '')
            };
            window.updateMasterJasa(firebaseKey, compiledJasaData, targetItem, btnUpdate, originalText);
        } else {
            alert("Sistem modul Master Jasa belum siap.");
            if (btnUpdate) {
                btnUpdate.innerHTML = originalText;
                btnUpdate.disabled = false;
            }
        }
        return;
    }

    if (window.currentTab === 'katalog_produk') {
        if (window.updateKatalogProduk) {
            const compiledKatalogData = {
                nama_barang: document.getElementById('edit-nama_barang').value,
                kategori: document.getElementById('edit-kategori').value,
                stok: Number(document.getElementById('edit-stok').value) || 0,
                satuan: document.getElementById('edit-satuan').value,
                harga_modal: String(document.getElementById('edit-harga_modal').value || '').replace(/\D/g, ''),
                harga_jual: String(document.getElementById('edit-harga_jual').value || '').replace(/\D/g, ''),
                catatan: document.getElementById('edit-catatan').value,
                cabang: document.getElementById('edit-cabang')?.value || targetItem.cabang || 'Head Office',
                tanggal: targetItem.tanggal || ''
            };
            window.updateKatalogProduk(firebaseKey, compiledKatalogData, targetItem, btnUpdate, originalText);
        } else {
            alert("Sistem modul Katalog Produk belum siap.");
            if (btnUpdate) {
                btnUpdate.innerHTML = originalText;
                btnUpdate.disabled = false;
            }
        }
        return;
    }

    if (window.currentTab === 'log_penjualan') {
        if (window.updateLogPenjualan) {
            let totalBayar = 0;
            const itemsTerjual = (window.editSelectedPenjualanItems || []).map(it => {
                const subtotal = (Number(it.qty) || 1) * (Number(it.price) || 0);
                totalBayar += subtotal;
                return {
                    _itemKey: it._itemKey || it._productKey || it._displayKey || it.itemKey || it.productKey,
                    _productKey: it._productKey || (!it.isDisplay ? (it._itemKey || it.itemKey) : null),
                    _displayKey: it._displayKey || (it.isDisplay ? (it._itemKey || it.itemKey) : null),
                    isDisplay: it.isDisplay === true || !!it.sn,
                    name: it.name,
                    kode: it.kode || '',
                    sn: it.sn || '',
                    qty: Number(it.qty) || 1,
                    price: Number(it.price) || 0,
                    subtotal: subtotal
                };
            });
            const compiledPenjualanData = {
                nama_pembeli: document.getElementById('edit-nama_pembeli').value,
                no_wa: document.getElementById('edit-no_wa').value,
                cabang: document.getElementById('edit-cabang')?.value || targetItem.cabang || 'Head Office',
                tanggal: targetItem.tanggal || '',
                no_ref: targetItem.no_ref || '',
                total_bayar: totalBayar,
                items_terjual: itemsTerjual,
                catatan: document.getElementById('edit-catatan_penjualan')?.value || ''
            };
            window.updateLogPenjualan(firebaseKey, compiledPenjualanData, targetItem, btnUpdate, originalText);
        } else {
            alert("Sistem modul Log Penjualan belum siap.");
            if (btnUpdate) {
                btnUpdate.innerHTML = originalText;
                btnUpdate.disabled = false;
            }
        }
        return;
    }

    if (window.currentTab === 'services') {
        let editTgl = document.getElementById('edit-tanggal')?.value;
        if (editTgl && editTgl.includes('-')) {
            const parts = editTgl.split('-');
            updatedData.tanggal = `${parts[2]}/${parts[1]}/${parts[0]}`;
        } else {
            updatedData.tanggal = targetItem?.tanggal || '';
        }
        updatedData.pelanggan = document.getElementById('edit-pelanggan').value;
        updatedData.no_wa = document.getElementById('edit-no_wa').value;
        updatedData.perangkat = document.getElementById('edit-perangkat').value;
        updatedData.biaya = targetItem?.biaya || "0";
        updatedData.items_terpakai = targetItem?.items_terpakai || [];
        
        const oldStatus = targetItem?.status || '';
        const newStatus = document.getElementById('edit-status').value;
        
        if (newStatus === 'Cancel' && oldStatus !== 'Cancel') {
            if (window.syncServiceMaterialStock) {
                window.syncServiceMaterialStock(targetItem.items_terpakai || [], [], true);
            }
        } else if (newStatus !== 'Cancel' && oldStatus === 'Cancel') {
            if (window.syncServiceMaterialStock) {
                window.syncServiceMaterialStock([], targetItem.items_terpakai || [], false);
            }
        }

        updatedData.status = newStatus;
        updatedData.kerusakan = document.getElementById('edit-kerusakan').value;
        updatedData.teknisi = document.getElementById('edit-teknisi').value;
        updatedData.tindakan_teknisi = document.getElementById('edit-tindakan_teknisi').value || '';
        updatedData.cabang = document.getElementById('edit-cabang')?.value || targetItem?.cabang || window.currentUser.branch || 'Head Office'; 

        updatedData.no_ref = targetItem?.no_ref || `SRV/Legacy/#${targetItem?.id}`;
        updatedData.tgl_selesai = document.getElementById('edit-tgl-selesai')?.value || '';

        itemDescription = `${updatedData.pelanggan} (${updatedData.perangkat}) - Teknisi: ${updatedData.teknisi} (Status: ${newStatus})`;
    } else if (window.currentTab === 'cctv') {
        updatedData.tanggal = document.getElementById('edit-tanggal')?.value || targetItem?.tanggal || '';
        updatedData.klien = document.getElementById('edit-klien').value;
        updatedData.lokasi = document.getElementById('edit-lokasi').value;
        updatedData.jumlah_cctv = document.getElementById('edit-jumlah_cctv').value;
        updatedData.tim_teknisi = document.getElementById('edit-tim_teknisi')?.value || '';
        updatedData.progres = document.getElementById('edit-progres')?.value || targetItem?.progres || '';
        updatedData.status = document.getElementById('edit-status').value;
        updatedData.tanggal_selesai = document.getElementById('edit-tgl-selesai')?.value || '';
        updatedData.cabang = document.getElementById('edit-cabang')?.value || targetItem?.cabang || window.currentUser.branch || 'Head Office'; 
        itemDescription = `${updatedData.klien} - ${updatedData.lokasi}`;
    } else if (window.currentTab === 'list_akun_cctv') {
        const namaPelanggan = document.getElementById('edit-nama_pelanggan')?.value?.trim();
        const lokasi = document.getElementById('edit-lokasi')?.value?.trim();
        const perangkat = document.getElementById('edit-perangkat')?.value?.trim();
        const username = document.getElementById('edit-username')?.value?.trim();
        const password = document.getElementById('edit-password')?.value?.trim();

        if (!namaPelanggan || !lokasi || !perangkat || !username || !password) {
            alert('Semua field utama akun CCTV wajib diisi.');
            if (btnUpdate) {
                btnUpdate.innerHTML = originalText;
                btnUpdate.disabled = false;
            }
            return;
        }

        const polaField = document.getElementById('edit-pola') || document.querySelector('#edit-modal input[name="pola"]');
        updatedData.cabang = document.getElementById('edit-cabang')?.value || targetItem?.cabang || 'Head Office';
        updatedData.nama_pelanggan = namaPelanggan;
        updatedData.lokasi = lokasi;
        updatedData.perangkat = perangkat;
        updatedData.username = username;
        updatedData.password = password;
        updatedData.email = document.getElementById('edit-email')?.value || '';
        updatedData.password_email = document.getElementById('edit-password_email')?.value || '';
        updatedData.pola = polaField ? (polaField.value || targetItem?.pola || '') : (targetItem?.pola || '');
        updatedData.catatan = document.getElementById('edit-catatan')?.value || '';
        itemDescription = `${updatedData.nama_pelanggan} - ${updatedData.perangkat} (${updatedData.cabang})`;
    } else if (window.currentTab === 'list_laptop') {
        let editTgl = document.getElementById('edit-tanggal').value;
        if (editTgl && editTgl.includes('-')) {
            const parts = editTgl.split('-');
            updatedData.tanggal = `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
        const editJenisSelect = document.getElementById('edit-jenis_unit');
        updatedData.jenis_unit = editJenisSelect ? editJenisSelect.value : (targetItem?.jenis_unit || 'Laptop');

        updatedData.cabang = document.getElementById('edit-cabang').value;
        updatedData.kode_toko = document.getElementById('edit-kode_toko').value;
        updatedData.merk = document.getElementById('edit-merk').value;
        updatedData.tipe = document.getElementById('edit-tipe').value;
        updatedData.sn = document.getElementById('edit-sn').value;
        updatedData.harga_aset = String(document.getElementById('edit-harga_aset')?.value || '').replace(/\D/g, '') || '0';
        updatedData.harga_sewa = String(document.getElementById('edit-harga_sewa')?.value || '').replace(/\D/g, '') || '0';
        updatedData.satuan_sewa = document.getElementById('edit-satuan_sewa')?.value || 'Hari';
        updatedData.spek = document.getElementById('edit-spek').value;
        updatedData.status = document.getElementById('edit-status').value;
        updatedData.catatan = document.getElementById('edit-catatan').value;
        itemDescription = `[${updatedData.jenis_unit}] ${updatedData.merk} ${updatedData.tipe} (SN: ${updatedData.sn})`;
    } else if (window.currentTab === 'laptop_display') { 
        let editTgl = document.getElementById('edit-tanggal').value;
        if (editTgl && editTgl.includes('-')) {
            const parts = editTgl.split('-');
            updatedData.tanggal = `${parts[2]}/${parts[1]}/${parts[0]}`;
        }

        // Mengambil dan mengonversi tanggal selesai cek dari form edit
        let editTglCek = document.getElementById('edit-tgl_selesai_cek')?.value;
        if (editTglCek && editTglCek.includes('-')) {
            const parts = editTglCek.split('-');
            updatedData.tgl_selesai_cek = `${parts[2]}/${parts[1]}/${parts[0]}`;
        } else {
            updatedData.tgl_selesai_cek = editTglCek || targetItem.tgl_selesai_cek || '-';
        }

        // Membaca kode yang diubah di modal edit
        let editKode = (document.getElementById('edit-kode')?.value || '').trim();
        if (editKode && !editKode.startsWith('#')) {
            editKode = `#${editKode}`;
        }

        updatedData.kode = editKode || targetItem.kode || '#1';
        updatedData.cabang = document.getElementById('edit-cabang').value;
        updatedData.teknisi = document.getElementById('edit-teknisi').value;
        updatedData.merk = document.getElementById('edit-merk').value;
        updatedData.tipe = document.getElementById('edit-tipe').value;
        updatedData.sn = document.getElementById('edit-sn').value;
        
        updatedData.harga_jual = String(document.getElementById('edit-harga_jual').value || '').replace(/\D/g, '');
        
        updatedData.spek_singkat = document.getElementById('edit-spek_singkat').value;
        updatedData.status = document.getElementById('edit-status').value;
        updatedData.catatan = document.getElementById('edit-catatan').value;
        itemDescription = `[${updatedData.kode}] ${updatedData.merk} ${updatedData.tipe} (SN: ${updatedData.sn})`;
    } else if (window.currentTab === 'inventaris') {
        let editTgl = document.getElementById('edit-tanggal').value;
        if (editTgl && editTgl.includes('-')) {
            const parts = editTgl.split('-');
            updatedData.tanggal = `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
        updatedData.cabang = document.getElementById('edit-cabang').value;
        updatedData.nama_barang = document.getElementById('edit-nama_barang').value;
        updatedData.kategori = document.getElementById('edit-kategori').value;
        updatedData.stok = Number(document.getElementById('edit-stok').value) || 0;
        updatedData.satuan = document.getElementById('edit-satuan').value;
        updatedData.lokasi_rak = document.getElementById('edit-lokasi_rak').value || '';
        updatedData.kondisi = document.getElementById('edit-kondisi').value;
        updatedData.catatan = document.getElementById('edit-catatan').value;
        updatedData.kode_barang = targetItem?.kode_barang || (window.generateInventarisSku ? window.generateInventarisSku(updatedData.kategori, editTgl) : 'SKU-ERR');
        itemDescription = `Barang: ${updatedData.nama_barang} (Stok: ${updatedData.stok} ${updatedData.satuan})`;
    } else if (window.currentTab === 'penyewaan') {
        const tglMulaiVal = document.getElementById('edit-tgl_mulai').value;
        const tglSelesaiVal = document.getElementById('edit-tgl_selesai').value;
        if (new Date(tglSelesaiVal) < new Date(tglMulaiVal)) {
            alert("Galat: Tanggal selesai sewa tidak boleh lebih awal daripada tanggal mulai!");
            if (btnUpdate) {
                btnUpdate.innerHTML = originalText;
                btnUpdate.disabled = false;
            }
            return;
        }

        let newStatus = document.getElementById('edit-status').value;
        const oldTglSelesai = targetItem?.tgl_selesai;
        const isPerpanjangan = (newStatus !== 'Dibatalkan' && newStatus !== 'Selesai' && oldTglSelesai && new Date(tglSelesaiVal) > new Date(oldTglSelesai));

        if (isPerpanjangan) {
            newStatus = 'Perpanjangan';
        }

        const biayaPerpanjangan = isPerpanjangan 
            ? (Number(String(document.getElementById('edit-biaya-perpanjangan')?.value || '').replace(/\D/g, '')) || 0)
            : 0;

        updatedData.penyewa = document.getElementById('edit-penyewa').value;
        updatedData.no_wa = document.getElementById('edit-no_wa').value;
        updatedData.tgl_mulai = tglMulaiVal;
        updatedData.tgl_selesai = tglSelesaiVal;
        updatedData.tgl_perpanjangan = isPerpanjangan ? oldTglSelesai : (targetItem?.tgl_perpanjangan || '');
        updatedData.total_biaya = String(document.getElementById('edit-total_biaya').value || '').replace(/\D/g, '') || '0';
        updatedData.status = newStatus;
        updatedData.cabang = document.getElementById('edit-cabang')?.value || targetItem?.cabang || window.currentUser.branch || 'Head Office'; 

        const existingHistory = Array.isArray(targetItem?.riwayat_perpanjangan) ? [...targetItem.riwayat_perpanjangan] : [];
        if (isPerpanjangan) {
            const now = new Date();
            const tglProses = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
            existingHistory.push({
                tanggal_proses: tglProses,
                dari_tgl: oldTglSelesai,
                sampai_tgl: tglSelesaiVal,
                biaya_perpanjangan: biayaPerpanjangan
            });
        }
        updatedData.riwayat_perpanjangan = existingHistory;

        if (!window.editSelectedLaptopKeys || window.editSelectedLaptopKeys.length === 0) {
            alert("Silakan centang minimal 1 unit laptop / printer!");
            if (btnUpdate) {
                btnUpdate.innerHTML = originalText;
                btnUpdate.disabled = false;
            }
            return;
        }

        const masterLaptop = window.globalDataCloud['list_laptop'] || [];
        const editCustomMap = window.editSelectedLaptopCustomPrices || {};
        const editRentalSettings = window.editSelectedLaptopRentalSettings || {};
        const days = rentalDaysBetween(tglMulaiVal, tglSelesaiVal);
        let calculatedTotal = 0;
        let listUnitSewa = [];
        let unitItems = [];

        window.editSelectedLaptopKeys.forEach(key => {
            const targetLap = masterLaptop.find(l => l._firebaseKey === key);
            if (targetLap) {
                const rawCustomPrice = editCustomMap[key] !== undefined 
                    ? editCustomMap[key] 
                    : (Number(targetLap.harga_sewa) || 0);
                const hargaSatuan = Number(String(rawCustomPrice).replace(/\D/g, '')) || 0;
                const satuanSewa = editRentalSettings[key]?.satuan_sewa || targetLap.satuan_sewa || targetItem?.paket_sewa || 'Hari';
                const durasiSewa = rentalDuration(days, satuanSewa);
                const subtotal = hargaSatuan * durasiSewa;
                calculatedTotal += subtotal;
                const namaUnit = `${targetLap.merk || ''} ${targetLap.tipe || ''}`.trim();
                const hargaLabel = hargaSatuan > 0 ? ` [Rp ${hargaSatuan.toLocaleString('id-ID')}/${satuanSewa}]` : '';

                listUnitSewa.push(`• ${namaUnit} [SN: ${targetLap.sn || 'Tanpa SN'}] [Kode: ${targetLap.kode_toko || '-'}]${hargaLabel}`);
                unitItems.push({
                    key: key,
                    nama: namaUnit,
                    jenis_unit: targetLap.jenis_unit || 'Laptop',
                    sn: targetLap.sn || 'Tanpa SN',
                    kode_toko: targetLap.kode_toko || '-',
                    satuan_sewa: satuanSewa,
                    harga_satuan: hargaSatuan,
                    durasi_sewa: durasiSewa,
                    subtotal: subtotal
                });
            }
        });
        updatedData.unit = listUnitSewa.join(', ');
        updatedData.unit_items = unitItems;
        updatedData._linkedLaptopKeys = window.editSelectedLaptopKeys;
        if (!isPerpanjangan && !document.getElementById('edit-total_biaya').value) updatedData.total_biaya = String(calculatedTotal);
        itemDescription = `Penyewa: ${updatedData.penyewa} (${updatedData.unit})${isPerpanjangan ? ` [Perpanjangan s/d ${tglSelesaiVal}: +Rp ${biayaPerpanjangan.toLocaleString('id-ID')}]` : ''}`;

        const sewaItem = (window.globalDataCloud['penyewaan'] || []).find(item => item._firebaseKey === firebaseKey);
        const oldKeys = [...(sewaItem?._linkedLaptopKeys || (Array.isArray(sewaItem?.unit_items) ? sewaItem.unit_items.map(it => it.key).filter(Boolean) : []))];
        if (oldKeys.length === 0 && sewaItem?.unit) {
            (window.globalDataCloud['list_laptop'] || []).forEach(lap => {
                if (lap.sn && String(sewaItem.unit).toLowerCase().includes(`[sn: ${String(lap.sn).toLowerCase()}]`)) oldKeys.push(lap._firebaseKey);
            });
        }
        const newKeys = window.editSelectedLaptopKeys;

        if (newStatus === 'Dibatalkan' || newStatus === 'Selesai') {
            const allKeys = new Set([...oldKeys, ...newKeys]);
            allKeys.forEach(key => {
                rentalStatusUpdates[`list_laptop/${key}/status`] = 'Tersedia';
            });
        } else {
            oldKeys.forEach(key => {
                if (!newKeys.includes(key)) {
                    rentalStatusUpdates[`list_laptop/${key}/status`] = 'Tersedia';
                }
            });
            
            newKeys.forEach(key => {
                rentalStatusUpdates[`list_laptop/${key}/status`] = 'Disewa';
            });
        }
    } else if (window.currentTab === 'list_office') {
        let editTgl = document.getElementById('edit-tanggal').value;
        if (editTgl && editTgl.includes('-')) {
            const parts = editTgl.split('-');
            updatedData.tanggal = `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
        updatedData.nama_user = document.getElementById('edit-nama_user').value;
        updatedData.akun = document.getElementById('edit-akun').value;
        updatedData.password = document.getElementById('edit-password').value;
        updatedData.pemulihan = document.getElementById('edit-pemulihan').value;
        updatedData.tipe_akun = document.getElementById('edit-tipe_akun').value; 
        const editOfficeEl = document.getElementById('edit-office-select');
        updatedData.office = editOfficeEl ? editOfficeEl.value : '';
        const editServerEl = document.getElementById('edit-server_utama');
        updatedData.server_utama = editServerEl ? (editServerEl.value || '') : '';
        updatedData.name = document.getElementById('edit-name').value;
        const masaAktifValue = document.getElementById('edit-masa_aktif')?.value || '';
        updatedData.masa_aktif = masaAktifValue;
        updatedData.workspace_expired = masaAktifValue;
        updatedData.status = document.getElementById('edit-status').value;
        updatedData.cabang = targetItem?.cabang || window.currentUser.branch || 'Head Office'; 
        itemDescription = `User: ${updatedData.nama_user} - Akun: ${updatedData.akun}`;
    } else if (window.currentTab === 'user_management') {
        updatedData.name = document.getElementById('edit-name-user')?.value || '';
        updatedData.email = document.getElementById('edit-email-user')?.value || '';
        updatedData.branch = document.getElementById('edit-branch-user')?.value || 'Head Office';
        updatedData.role = document.getElementById('edit-role-user')?.value || 'Teknisi';
        updatedData.permissions = {
            dashboard: document.getElementById('edit-perm-dashboard')?.checked || false,
            services: document.getElementById('edit-perm-services')?.checked || false,
            penyewaan: document.getElementById('edit-perm-penyewaan')?.checked || false,
            cctv: document.getElementById('edit-perm-cctv')?.checked || false,
            list_laptop: document.getElementById('edit-perm-list_laptop')?.checked || false,
            laptop_display: document.getElementById('edit-perm-laptop_display')?.checked || false,
            inventaris: document.getElementById('edit-perm-inventaris')?.checked || false, 
            master_jasa: document.getElementById('edit-perm-master_jasa')?.checked || false,
            katalog_produk: document.getElementById('edit-perm-katalog_produk')?.checked || false,
            log_penjualan: document.getElementById('edit-perm-log_penjualan')?.checked || false,
            list_office: document.getElementById('edit-perm-list_office')?.checked || false,
            user_management: document.getElementById('edit-perm-user_management')?.checked || false,
            activity_logs: document.getElementById('edit-perm-activity_logs')?.checked || false,
            backup_database: document.getElementById('edit-perm-backup')?.checked || false, 
            export_excel: document.getElementById('edit-perm-export')?.checked || false,
            import_excel: document.getElementById('edit-perm-import')?.checked || false,
            edit_data: document.getElementById('edit-perm-edit')?.checked || false,
            delete_data: document.getElementById('edit-perm-delete')?.checked || false,
            cetak_nota: document.getElementById('edit-perm-cetak')?.checked || false,
            unduh_laporan: document.getElementById('edit-perm-unduh_laporan')?.checked || false
        };

        const newPass = document.getElementById('edit-password-user')?.value;
        if (newPass && newPass.trim().length >= 6) {
            updatedData.password = newPass.trim();
        } else {
            updatedData.password = targetItem.password || '';
        }
        itemDescription = `User: ${updatedData.name} (${updatedData.email}) - Posisi: ${updatedData.role}`;
    }

    const updatePromise = window.currentTab === 'penyewaan'
        ? update(ref(db), { [`${window.currentTab}/${firebaseKey}`]: updatedData, ...rentalStatusUpdates })
        : update(ref(db, `${window.currentTab}/${firebaseKey}`), updatedData);
    updatePromise
        .then(() => {
            if (window.logActivity) window.logActivity('Ubah', window.currentTab, `Mengubah data pada ID: ${targetItem.id || '-'} (${itemDescription}).`);
            if (window.showToast) window.showToast("Data berhasil diperbarui secara real-time!");
            if (window.closeEditModal) window.closeEditModal();
        })
        .catch(err => {
            alert("Gagal memperbarui data: " + err.message);
        })
        .finally(() => {
            if (btnUpdate) {
                btnUpdate.innerHTML = originalText;
                btnUpdate.disabled = false;
            }
        });
}

// Bind ke global window
window.handleSubmit = handleSubmit;
window.handleUpdateSubmit = handleUpdateSubmit;
