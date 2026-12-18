/* ==========================================================================
   Teknisi Portal - templates.js (Template Input Form & Struktur Tabel)
   ========================================================================== */

export const fieldsTemplate = {
    services: `
        <div id="cabang-input-container">
            <label class="block text-sm font-medium text-gray-700 mb-1">Cabang Toko</label>
            <select name="cabang" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                <option value="Monumen Emmy Saelan">Monumen Emmy Saelan</option>
                <option value="Perintis">Perintis</option>
            </select>
        </div>
        <div id="services-tanggal-container" class="hidden">
            <label class="block text-sm font-medium text-gray-700 mb-1">Tanggal Masuk Servis (Manual)</label>
            <input type="date" name="tanggal" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Nama Pelanggan</label>
            <input type="text" name="pelanggan" list="list-pelanggan" autocomplete="off" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">No. WhatsApp Pelanggan</label>
            <input type="tel" name="no_wa" pattern="[0-9]*" oninput="this.value = this.value.replace(/[^0-9]/g, '')" placeholder="Contoh: 08123456789" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Perangkat (Laptop/PC/dll)</label>
            <input type="text" name="perangkat" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div class="md:col-span-2">
            <label class="block text-sm font-medium text-gray-700 mb-1">Gejala / Kerusakan & Kelengkapan</label>
            <textarea name="kerusakan" rows="4" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">Detail Unit: &#10;kelengkapan: &#10;keluhan: </textarea>
        </div>
        
        <!-- Status otomatis tersembunyi dengan nilai Antrean -->
        <input type="hidden" name="status" value="Antrean">
    `,
    penyewaan: `
        <div id="cabang-input-container">
            <label class="block text-sm font-medium text-gray-700 mb-1">Cabang Toko</label>
            <select name="cabang" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                <option value="Monumen Emmy Saelan">Monumen Emmy Saelan</option>
                <option value="Perintis">Perintis</option>
            </select>
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Nama Penyewa</label>
            <input type="text" name="penyewa" list="list-penyewa" autocomplete="off" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">No. WhatsApp Penyewa</label>
            <input type="tel" name="no_wa" pattern="[0-9]*" oninput="this.value = this.value.replace(/[^0-9]/g, '')" placeholder="Contoh: 08123456789" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div class="grid grid-cols-2 gap-2">
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Tgl Mulai Sewa</label>
                <input type="date" id="penyewaan-tgl-mulai" name="tgl_mulai" onchange="window.recalculatePenyewaanTotal()" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
            </div>
            <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Tgl Selesai Sewa</label>
                <input type="date" id="penyewaan-tgl-selesai" name="tgl_selesai" onchange="window.recalculatePenyewaanTotal()" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
            </div>
        </div>
        <div class="md:col-span-2 space-y-1.5">
            <label class="block text-sm font-medium text-gray-700">Pilih Unit (Laptop / Printer) yang Tersedia (Bisa Centang Banyak)</label>
            <div class="relative">
                <i class="fa-solid fa-magnifying-glass absolute left-3 top-3 text-gray-400 text-xs"></i>
                <input type="text" id="search-form-laptop" oninput="populateLaptopCheckboxes()" placeholder="Ketik Merk, Tipe, SN, atau Kode Toko..." class="w-full pl-8 pr-4 py-1.5 border border-gray-300 rounded-lg text-xs focus:ring-1 focus:ring-cyan-500 focus:outline-none bg-slate-50">
            </div>
            <div id="checkbox-laptop-container" class="border border-gray-300 rounded-xl p-3 max-h-52 overflow-y-auto bg-white space-y-2"></div>
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Total Biaya Sewa (Rp)</label>
            <input type="text" id="penyewaan-total-biaya" name="total_biaya" oninput="this.value = window.formatCurrencyInput(this.value)" placeholder="Contoh: 150.000" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
            <p class="text-[11px] text-slate-400 mt-1">*Total otomatis dijumlahkan dari subtotal setiap unit (tetap bisa diedit manual).</p>
        </div>
    `,
    cctv: `
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Tanggal Masuk / Survei</label>
            <input type="date" name="tanggal" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
        </div>
        <div id="cabang-input-container">
            <label class="block text-sm font-medium text-gray-700 mb-1">Cabang Toko</label>
            <select name="cabang" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                <option value="Monumen Emmy Saelan">Monumen Emmy Saelan</option>
                <option value="Perintis">Perintis</option>
            </select>
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Nama Klien / Instansi</label>
            <input type="text" name="klien" list="list-klien" autocomplete="off" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Lokasi Pemasangan</label>
            <input type="text" name="lokasi" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Jumlah Kamera CCTV</label>
            <input type="number" name="jumlah_cctv" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Tim Teknisi</label>
            <input type="text" name="tim_teknisi" placeholder="Contoh: Resky, Padli" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <input type="hidden" name="status" value="Survei">
    `,
    list_akun_cctv: `
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Cabang</label>
            <select name="cabang" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                <option value="Head Office">Head Office</option>
                <option value="Monumen Emmy Saelan">Monumen Emmy Saelan</option>
                <option value="Perintis">Perintis</option>
            </select>
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Nama Pelanggan</label>
            <input type="text" name="nama_pelanggan" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Lokasi</label>
            <input type="text" name="lokasi" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Perangkat</label>
            <input type="text" name="perangkat" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Username</label>
            <input type="text" name="username" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input type="text" name="password" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Email Akun Online</label>
            <input type="email" name="email" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Password Email</label>
            <input type="text" name="password_email" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Pola Unlock</label>
            <div data-pattern-root class="space-y-2">
                <input type="hidden" name="pola" value="">
                <div class="grid grid-cols-3 gap-2 w-40 mx-auto">
                    <button type="button" data-pattern-cell="1" onclick="window.toggleCctvPatternNode(this)" class="w-12 h-12 rounded-xl border text-sm font-bold transition bg-slate-100 text-slate-600 border-slate-200 hover:bg-cyan-50 hover:border-cyan-300">1</button>
                    <button type="button" data-pattern-cell="2" onclick="window.toggleCctvPatternNode(this)" class="w-12 h-12 rounded-xl border text-sm font-bold transition bg-slate-100 text-slate-600 border-slate-200 hover:bg-cyan-50 hover:border-cyan-300">2</button>
                    <button type="button" data-pattern-cell="3" onclick="window.toggleCctvPatternNode(this)" class="w-12 h-12 rounded-xl border text-sm font-bold transition bg-slate-100 text-slate-600 border-slate-200 hover:bg-cyan-50 hover:border-cyan-300">3</button>
                    <button type="button" data-pattern-cell="4" onclick="window.toggleCctvPatternNode(this)" class="w-12 h-12 rounded-xl border text-sm font-bold transition bg-slate-100 text-slate-600 border-slate-200 hover:bg-cyan-50 hover:border-cyan-300">4</button>
                    <button type="button" data-pattern-cell="5" onclick="window.toggleCctvPatternNode(this)" class="w-12 h-12 rounded-xl border text-sm font-bold transition bg-slate-100 text-slate-600 border-slate-200 hover:bg-cyan-50 hover:border-cyan-300">5</button>
                    <button type="button" data-pattern-cell="6" onclick="window.toggleCctvPatternNode(this)" class="w-12 h-12 rounded-xl border text-sm font-bold transition bg-slate-100 text-slate-600 border-slate-200 hover:bg-cyan-50 hover:border-cyan-300">6</button>
                    <button type="button" data-pattern-cell="7" onclick="window.toggleCctvPatternNode(this)" class="w-12 h-12 rounded-xl border text-sm font-bold transition bg-slate-100 text-slate-600 border-slate-200 hover:bg-cyan-50 hover:border-cyan-300">7</button>
                    <button type="button" data-pattern-cell="8" onclick="window.toggleCctvPatternNode(this)" class="w-12 h-12 rounded-xl border text-sm font-bold transition bg-slate-100 text-slate-600 border-slate-200 hover:bg-cyan-50 hover:border-cyan-300">8</button>
                    <button type="button" data-pattern-cell="9" onclick="window.toggleCctvPatternNode(this)" class="w-12 h-12 rounded-xl border text-sm font-bold transition bg-slate-100 text-slate-600 border-slate-200 hover:bg-cyan-50 hover:border-cyan-300">9</button>
                </div>
                <div data-pattern-display class="text-center text-[11px] text-slate-500">Pilih urutan pola unlock</div>
                <div class="text-center">
                    <button type="button" onclick="window.resetCctvPattern(this)" class="text-[11px] text-slate-500 underline underline-offset-2">Reset pola</button>
                </div>
            </div>
        </div>
        <div class="md:col-span-2">
            <label class="block text-sm font-medium text-gray-700 mb-1">Catatan</label>
            <textarea name="catatan" rows="3" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none"></textarea>
        </div>
    `,

    list_laptop: `
        <input type="hidden" name="jenis_unit" id="input-jenis-unit" value="Laptop">

        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Tanggal Input Master</label>
            <input type="date" name="tanggal" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Cabang Toko</label>
            <input type="text" name="cabang" list="list-cabang" autocomplete="off" placeholder="Pilih / ketik cabang baru..." required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Kode Toko / Aset</label>
            <input type="text" name="kode_toko" placeholder="Contoh: LT-01 / PR-01" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Brand / Merk Unit</label>
            <input type="text" name="merk" list="list-merk" autocomplete="off" placeholder="Epson, Canon, Asus, Lenovo, dll." required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Tipe / Model Unit</label>
            <input type="text" name="tipe" list="list-tipe" autocomplete="off" onchange="autoFillSpecsByTipe(event)" placeholder="L3110, ThinkPad T480, dll." required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Serial Number (SN) Unit</label>
            <input type="text" name="sn" placeholder="Masukkan nomor SN unik" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Status Ketersediaan</label>
            <select name="status" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                <option value="Tersedia">Ready / Tersedia</option>
                <option value="Disewa">Sedang Disewa</option>
                <option value="Hilang">Hilang / Disesuaikan</option>
                <option value="Maintenance">Perbaikan / Rusak</option>
                <option value="Terjual">Sudah Terjual</option>
                <option value="Staf">Digunakan Oleh Staf</option>
            </select>
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Harga Aset / Unit (Rp)</label>
            <input type="text" name="harga_aset" oninput="this.value = window.formatCurrencyInput(this.value)" placeholder="Contoh: 3.500.000" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Harga Sewa Default (Rp)</label>
            <input type="text" name="harga_sewa" oninput="this.value = window.formatCurrencyInput(this.value)" placeholder="Contoh: 150.000" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Satuan Tarif Sewa</label>
            <select name="satuan_sewa" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                <option value="Hari">Per Hari</option>
                <option value="Bulan">Per Bulan</option>
                <option value="Tahun">Per Tahun</option>
            </select>
        </div>

        <!-- FORM SPESIFIKASI KHUSUS LAPTOP -->
        <div id="spec-laptop-container" class="md:col-span-2 bg-slate-50 p-4 border border-dashed rounded-xl grid grid-cols-2 gap-3">
            <span class="col-span-2 text-xs font-bold text-slate-500 uppercase tracking-wide"><i class="fa-solid fa-laptop mr-1"></i> Detail Spesifikasi Laptop</span>
            <div>
                <label class="block text-xs font-medium text-gray-600 mb-0.5">Processor</label>
                <input type="text" name="spec_proc" list="list-proc" autocomplete="off" placeholder="Core i5-8250U / Ryzen 5" class="w-full border border-gray-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
            </div>
            <div>
                <label class="block text-xs font-medium text-gray-600 mb-0.5">Kapasitas RAM</label>
                <input type="text" name="spec_ram" list="list-ram" autocomplete="off" placeholder="8GB DDR4 / 16GB" class="w-full border border-gray-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
            </div>
            <div>
                <label class="block text-xs font-medium text-gray-600 mb-0.5">Penyimpanan (Storage)</label>
                <input type="text" name="spec_storage" list="list-storage" autocomplete="off" placeholder="SSD 256GB NVMe / HDD 1TB" class="w-full border border-gray-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
            </div>
            <div>
                <label class="block text-xs font-medium text-gray-600 mb-0.5">VGA / Layar</label>
                <input type="text" name="spec_vga" list="list-vga" autocomplete="off" placeholder="Intel UHD / Nvidia GTX / 14 Inch" class="w-full border border-gray-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
            </div>
            <div class="col-span-2">
                <label class="block text-xs font-medium text-gray-600 mb-0.5">Fitur Layar</label>
                <select name="spec_screen" class="w-full border border-gray-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                    <option value="Non-Touch">Non-Touch</option>
                    <option value="Touchscreen">Touchscreen</option>
                </select>
            </div>
        </div>

        <!-- FORM SPESIFIKASI KHUSUS PRINTER (KETIK MANUAL) -->
        <div id="spec-printer-container" class="md:col-span-2 bg-slate-50 p-4 border border-dashed border-cyan-300 rounded-xl space-y-2 hidden">
            <span class="block text-xs font-bold text-cyan-700 uppercase tracking-wide"><i class="fa-solid fa-print mr-1"></i> Detail Spesifikasi Printer (Ketik Manual)</span>
            <textarea name="spec_printer_manual" rows="3" placeholder="Ketik bebas spesifikasi printer di sini...&#10;Contoh: Inkjet Tank | Print, Scan, Copy | USB & Wi-Fi | A4 / F4" class="w-full border border-gray-300 rounded-lg p-2.5 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none font-mono bg-white"></textarea>
            <p class="text-[11px] text-slate-400 italic">*Anda bebas mengelompokkan spesifikasi printer dengan pemisah tanda (|) atau baris baru.</p>
        </div>

        <div class="md:col-span-2">
            <label class="block text-sm font-medium text-gray-700 mb-1">Catatan Tambahan (Opsional)</label>
            <input type="text" name="catatan" placeholder="Contoh: Kondisi Head 100% / Tinta Penuh" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
    `,
    laptop_display: `
        <div id="kode-display-container">
            <label class="block text-sm font-medium text-gray-700 mb-1">Kode Unit Display</label>
            <input type="text" name="kode" id="input-display-kode" placeholder="Contoh: #1" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm font-mono font-bold focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Tanggal Masuk Etalase</label>
            <input type="date" name="tanggal" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Tanggal Selesai Cek (Opsional)</label>
            <input type="date" name="tgl_selesai_cek" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Cabang Toko</label>
            <input type="text" name="cabang" list="list-cabang" autocomplete="off" placeholder="Pilih / ketik cabang baru..." required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Nama Teknisi</label>
            <input type="text" name="teknisi" list="list-teknisi" autocomplete="off" placeholder="Pilih / ketik nama teknisi..." required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Brand / Merk Laptop</label>
            <input type="text" name="merk" list="list-merk" autocomplete="off" placeholder="Pilih / ketik manual..." required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Tipe / Model Laptop</label>
            <input type="text" name="tipe" list="list-tipe" autocomplete="off" onchange="autoFillSpecsByTipe(event)" placeholder="Pilih / ketik manual..." required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Nomor Seri (SN) / Identitas</label>
            <input type="text" name="sn" placeholder="Masukkan SN unit pajangan" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Harga Jual Display (Rp)</label>
            <input type="text" name="harga_jual" oninput="this.value = window.formatCurrencyInput(this.value)" placeholder="Contoh: 4.500.000" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Status Pajangan</label>
            <select name="status" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                <option value="Ready">Ready di Etalase</option>
                <option value="Terjual">Sudah Terjual</option>
                <option value="Gudang">Ditarik ke Gudang (Off)</option>
            </select>
        </div>
        <div class="md:col-span-2 bg-slate-50 p-4 border border-dashed rounded-xl grid grid-cols-2 gap-3">
            <span class="col-span-2 text-xs font-bold text-slate-500 uppercase tracking-wide"><i class="fa-solid fa-microchip mr-1"></i> Detail Spesifikasi Pajangan Toko</span>
            <div>
                <label class="block text-xs font-medium text-gray-600 mb-0.5">Processor</label>
                <input type="text" name="spec_proc" list="list-proc" autocomplete="off" placeholder="Core i5-8250U / Ryzen 5" required class="w-full border border-gray-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
            </div>
            <div>
                <label class="block text-xs font-medium text-gray-600 mb-0.5">Kapasitas RAM</label>
                <input type="text" name="spec_ram" list="list-ram" autocomplete="off" placeholder="8GB DDR4 / 16GB" required class="w-full border border-gray-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
            </div>
            <div>
                <label class="block text-xs font-medium text-gray-600 mb-0.5">Penyimpanan (Storage)</label>
                <input type="text" name="spec_storage" list="list-storage" autocomplete="off" placeholder="SSD 256GB NVMe / HDD 1TB" required class="w-full border border-gray-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
            </div>
            <div>
                <label class="block text-xs font-medium text-gray-600 mb-0.5">VGA / Layar</label>
                <input type="text" name="spec_vga" list="list-vga" autocomplete="off" placeholder="Intel UHD / 13.3 Inch" required class="w-full border border-gray-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
            </div>
            <div class="col-span-2">
                <label class="block text-xs font-medium text-gray-600 mb-0.5">Fitur Layar</label>
                <select name="spec_screen" class="w-full border border-gray-300 rounded-lg p-2 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                    <option value="Non-Touch">Non-Touch</option>
                    <option value="Touchscreen">Touchscreen</option>
                </select>
            </div>
        </div>
        <div class="md:col-span-2">
            <label class="block text-sm font-medium text-gray-700 mb-1">Catatan Etalase</label>
            <input type="text" name="catatan" placeholder="Contoh: Posisi Rak Atas Depan" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
    `,
    inventaris: `
        <div id="cabang-input-container">
            <label class="block text-sm font-medium text-gray-700 mb-1">Cabang Toko</label>
            <select name="cabang" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                <option value="Monumen Emmy Saelan">Monumen Emmy Saelan</option>
                <option value="Perintis">Perintis</option>
            </select>
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Tanggal Input</label>
            <input type="date" name="tanggal" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Nama Barang / Part</label>
            <input type="text" name="nama_barang" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Kategori</label>
            <input type="text" name="kategori" list="list-kategori-inventaris" placeholder="Contoh: Alat Kerja / Sparepart Laptop" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
            <datalist id="list-kategori-inventaris"></datalist>
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Stok Fisik</label>
            <input type="number" name="stok" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Satuan</label>
            <select id="inventaris-satuan-select" name="satuan" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                <option value="">Pilih satuan</option>
                <option value="Pcs">Pcs</option>
                <option value="Unit">Unit</option>
                <option value="Meter">Meter</option>
                <option value="Box">Box</option>
                <option value="Pack">Pack</option>
                <option value="Set">Set</option>
                <option value="Lembar">Lembar</option>
                <option value="Roll">Roll</option>
                <option value="Buah">Buah</option>
                <option value="Liter">Liter</option>
                <option value="Kg">Kg</option>
                <option value="Dus">Dus</option>
            </select>
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Lokasi Penyimpanan (Rak)</label>
            <input type="text" name="lokasi_rak" placeholder="Opsional" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Kondisi</label>
            <select name="kondisi" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                <option value="Baik">Baik / Layak</option>
                <option value="Rusak">Rusak / Tidak Layak</option>
            </select>
        </div>
        <div class="md:col-span-2">
            <label class="block text-sm font-medium text-gray-700 mb-1">Catatan Tambahan (Opsional)</label>
            <input type="text" name="catatan" placeholder="Contoh: Pembelian baru / Mutasi" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
    `,
    riwayat_opname: `
        <div class="md:col-span-2 p-4 bg-slate-50 rounded-lg border text-center text-slate-500 italic text-sm">
            <i class="fa-solid fa-clipboard-check text-cyan-600 text-lg mr-1"></i>
            Halaman ini menampilkan Rekapitulasi Matriks Monitoring Stok Opname Mingguan. Lakukan audit fisik melalui menu <strong>Alat & Utilitas ➔ Mulai Stok Opname</strong>.
        </div>
    `,
    list_office: `
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Tanggal Invite</label>
            <input type="date" name="tanggal" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Nama User</label>
            <input type="text" name="nama_user" placeholder="Nama Pelanggan / User" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Akun Gmail dan Office</label>
            <input type="email" name="akun" placeholder="contoh@gmail.com" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <div class="relative">
                <input type="password" id="input-password" name="password" required class="w-full border border-gray-300 rounded-lg p-2.5 pr-10 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
                <button type="button" onclick="window.togglePassword('input-password', 'input-eye')" class="absolute right-3 top-2.5 text-gray-400 hover:text-cyan-600 focus:outline-none transition">
                    <i id="input-eye" class="fa-solid fa-eye"></i>
                </button>
            </div>
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Info Pemulihan</label>
            <input type="text" name="pemulihan" placeholder="Nomor HP / Email Pemulihan" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Tipe Akun Office</label>
            <select name="tipe_akun" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                <option value="Anggota">Anggota (Member)</option>
                <option value="Utama">Utama (Server / Host)</option>
                <option value="Personal">Personal</option>
            </select>
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Jenis Office</label>
            <select id="select-office" name="office" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                <option value="">Pilih Jenis Office</option>
                <option value="365 Family">365 Family</option>
                <option value="365 Personal">365 Personal</option>
                <option value="Home & Student 2016">Home & Student 2016</option>
                <option value="Home & Student 2019">Home & Student 2019</option>
                <option value="Home & Student 2021">Home & Student 2021</option>
                <option value="Home 2024">Home 2024</option>
            </select>
        </div>
        <div id="server-link-container" class="hidden">
            <label class="block text-sm font-medium text-gray-700 mb-1">Kaitkan ke Server Utama</label>
            <select id="server-utama-select" name="server_utama" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                <option value="">Memuat daftar server...</option>
            </select>
            <p class="text-xs text-gray-400 mt-1">Pilihan server hanya memuat server yang memiliki sisa slot kosong.</p>
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Name (Device / Identitas)</label>
            <input type="text" name="name" placeholder="Nama PC / Perangkat" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div id="masa-aktif-container">
            <label class="block text-sm font-medium text-gray-700 mb-1">Masa Aktif</label>
            <input type="text" name="masa_aktif" placeholder="Contoh: 1 Tahun / 25-12-2026" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Status Lisensi</label>
            <select name="status" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                <option value="Aktif">Aktif</option>
                <option value="Tidak Aktif">Tidak Aktif</option>
                <option value="Permanen">Permanen</option>
            </select>
        </div>  
        <div class="font-medium text-gray-700 mb-1">
            <label class="block text-sm font-medium text-gray-700 mb-1">Link Redemption</label>
            <a href="http://redeem.astrindo-starvision.com/" target="_blank" class="text-cyan-600 hover:underline"><i class="fa-solid fa-file-invoice"></i> Redemption Office</a>
        </div>
    `,
    user_management: `
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Nama Lengkap</label>
            <input id="user-name" name="name" type="text" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none" placeholder="Masukkan nama" required>
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Email Akun (Login)</label>
            <input id="user-email" name="email" type="email" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none" placeholder="Masukkan email" required>
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Password Account (Min. 6 Karakter)</label>
            <div class="relative">
                <input id="user-password" name="password" type="password" class="w-full border border-gray-300 rounded-lg p-2.5 pr-10 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none" placeholder="Minimal 6 karakter" required>
                <button type="button" onclick="window.togglePassword('user-password', 'user-eye')" class="absolute right-3 top-2.5 text-gray-400 hover:text-cyan-600 focus:outline-none transition">
                    <i id="user-eye" class="fa-solid fa-eye"></i>
                </button>
            </div>
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Wilayah Cabang (Branch)</label>
            <select id="user-branch" name="branch" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                <option value="Head Office">Head Office (Semua)</option>
                <option value="Monumen Emmy Saelan">Monumen Emmy Saelan</option>
                <option value="Perintis">Perintis</option>
            </select>
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Posisi Struktural (Alur Visual)</label>
            <select id="user-role" name="role" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white" required>
                <option value="Sales Counter">Sales Counter</option>
                <option value="Teknisi">Teknisi</option>
                <option value="Customer Service">Customer Service</option>
                <option value="Admin">Admin</option>
            </select>
        </div>
        <div class="md:col-span-2 border-t pt-3 mt-2">
            <span class="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-2"><i class="fa-solid fa-key mr-1"></i> Hak Akses Menu & Aksi</span>
            <div class="border border-gray-200 rounded-xl p-3 max-h-40 overflow-y-auto bg-slate-50 custom-table-scrollbar">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_dashboard" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>Dashboard</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_services" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>Log Service</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_penyewaan" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>Penyewaan</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_cctv" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>CCTV</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_list_akun_cctv" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>List Akun CCTV</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_list_laptop" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>Unit Penyewaan</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_laptop_display" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>Laptop Display</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_inventaris" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>Inventaris Suku Cadang & Alat</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_master_jasa" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>Master Jasa</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_katalog_produk" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>Katalog Produk</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_log_penjualan" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>Log Penjualan</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_list_office" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>List Office</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_user_management" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>User Management</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_activity_logs" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>Riwayat Aktivitas</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_backup_database" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>Backup Database</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_export_excel" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>Export Excel</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_import_excel" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>Import Excel</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_edit_data" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>Edit Data</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_delete_data" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>Hapus Data</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_cetak_nota" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>Cetak Nota</span>
                    </label>
                    <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                        <input type="checkbox" name="perm_unduh_laporan" value="true" class="rounded text-cyan-600 border-gray-300 focus:ring-cyan-500">
                        <span>Pusat Unduh Laporan</span>
                    </label>
                </div>
            </div>
        </div>
    `,
    master_jasa: `
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Nama Tindakan Jasa</label>
            <input type="text" name="nama_jasa" required placeholder="Contoh: Jasa Pasang Keyboard, Instalasi OS" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Biaya Standar Jasa (Rp)</label>
            <input type="text" name="biaya_jasa" oninput="this.value = window.formatCurrencyInput(this.value)" placeholder="Contoh: 50.000" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
    `,
    katalog_produk: `
        <div id="cabang-input-container">
            <label class="block text-sm font-medium text-gray-700 mb-1">Cabang Toko</label>
            <select name="cabang" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                <option value="Monumen Emmy Saelan">Monumen Emmy Saelan</option>
                <option value="Perintis">Perintis</option>
            </select>
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Nama Barang / Aksesoris</label>
            <input type="text" name="nama_barang" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Kategori</label>
            <input type="text" name="kategori" placeholder="Contoh: Tinta Printer, SSD, Mouse Wireless" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Stok Awal</label>
            <input type="number" name="stok" min="0" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Satuan</label>
            <input type="text" name="satuan" placeholder="Pcs, Unit, Dus, dll." required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Harga Modal / Beli (Rp)</label>
            <input type="text" name="harga_modal" oninput="this.value = window.formatCurrencyInput(this.value)" placeholder="Contoh: 100.000" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Harga Jual Konsumen (Rp)</label>
            <input type="text" name="harga_jual" oninput="this.value = window.formatCurrencyInput(this.value)" placeholder="Contoh: 150.000" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div class="md:col-span-2">
            <label class="block text-sm font-medium text-gray-700 mb-1">Catatan Tambahan (Opsional)</label>
            <input type="text" name="catatan" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
    `,
    log_penjualan: `
        <div id="cabang-input-container">
            <label class="block text-sm font-medium text-gray-700 mb-1">Cabang Transaksi</label>
            <select name="cabang" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white">
                <option value="Monumen Emmy Saelan">Monumen Emmy Saelan</option>
                <option value="Perintis">Perintis</option>
            </select>
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Tanggal Transaksi</label>
            <input type="date" name="tanggal" required class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Nama Pembeli</label>
            <input type="text" name="nama_pembeli" placeholder="Walk-in Customer" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">No. WhatsApp Pembeli</label>
            <input type="tel" name="no_wa" pattern="[0-9]*" oninput="this.value = this.value.replace(/[^0-9]/g, '')" placeholder="Contoh: 08123456789" class="w-full border border-gray-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none">
        </div>
        <div class="md:col-span-2 border-t pt-4 mt-2">
            <span class="block text-sm font-bold text-slate-700 mb-2"><i class="fa-solid fa-basket-shopping text-cyan-600"></i> Pilih Keranjang Belanja Produk</span>
            <div class="relative mb-2">
                <i class="fa-solid fa-magnifying-glass absolute left-3 top-2.5 text-gray-400 text-xs"></i>
                <input type="text" id="search-katalog-produk" oninput="window.populatePenjualanCart()" placeholder="Cari barang di katalog..." class="w-full pl-8 pr-4 py-1.5 border border-gray-300 rounded-lg text-xs focus:ring-1 focus:ring-cyan-500 focus:outline-none bg-slate-50">
            </div>
            <div id="keranjang-penjualan-container" class="border border-gray-300 rounded-xl p-3 max-h-60 overflow-y-auto bg-white space-y-2 custom-table-scrollbar">
                <p class="text-xs text-slate-400 italic text-center py-4">Memuat katalog produk...</p>
            </div>
        </div>
    `,
    activity_logs: `
        <div class="md:col-span-2 p-4 bg-slate-50 rounded-lg border text-center text-slate-500 italic text-sm">
            <i class="fa-solid fa-circle-info text-cyan-600 text-lg mr-1"></i>
            Riwayat Aktivitas dicatat secara otomatis oleh sistem Cloud. Tidak diperlukan input manual pada modul ini.
        </div>
    `
};

export const tableHeaders = {
    services: ['ID', 'No. Referensi', 'Tanggal', 'Cabang', 'Pelanggan', 'No. WhatsApp', 'Perangkat', 'Teknisi', 'Status', 'Aksi'],
    penyewaan: ['ID', 'Tanggal', 'Cabang', 'Penyewa', 'No. WhatsApp', 'Unit & SN', 'Tanggal Sewa', 'Tanggal Perpanjangan', 'Total Unit', 'Total Biaya', 'Status', 'Aksi'],
    cctv: ['ID', 'Tanggal Input', 'Tanggal Selesai', 'Cabang', 'Klien', 'Lokasi', 'Kamera', 'Tim Teknisi', 'Progres', 'Status', 'Aksi'],
    list_akun_cctv: ['ID', 'Cabang', 'Nama Pelanggan', 'Lokasi', 'Perangkat', 'Username', 'Password', 'Email', 'Password Email', 'Pola', 'Catatan', 'Aksi'],
    list_laptop: ['ID', 'Jenis Unit', 'Tanggal Input', 'Cabang', 'Kode Toko', 'Merk', 'Tipe', 'Serial Number (SN)', 'Spesifikasi Teknik', 'Harga Aset', 'Harga Sewa', 'Total Sewa', 'Status', 'Catatan', 'Aksi'],
    laptop_display: ['ID', 'Kode', 'Tanggal Masuk', 'Tgl Selesai Cek', 'Cabang', 'Teknisi', 'Merk', 'Tipe Model', 'Serial Number (SN)', 'Spesifikasi Ringkas', 'Harga Jual', 'Status Display', 'Catatan', 'Aksi'],
    inventaris: ['ID', 'Tanggal', 'Cabang', 'Nama Barang', 'Kode SKU', 'Kategori', 'Stok', 'Satuan', 'Lokasi Rak', 'Kondisi', 'Catatan', 'Aksi'],
    riwayat_opname: ['No', 'Kode', 'Unit Laptop & SN', 'Spesifikasi', 'Minggu 1 (Tgl 01–07)', 'Minggu 2 (Tgl 08–14)', 'Minggu 3 (Tgl 15–21)', 'Minggu 4 (Tgl 22–28)', 'Minggu 5 (Tgl 29–31)'],
    master_jasa: ['ID', 'Nama Jasa', 'Biaya Jasa', 'Aksi'],
    katalog_produk: ['ID', 'Cabang', 'Nama Barang', 'Kategori', 'Identitas / SN', 'Stok / Status', 'Spesifikasi / Detail', 'Harga Beli', 'Harga Jual', 'Aksi'],
    log_penjualan: ['ID', 'No. Referensi', 'Tanggal', 'Cabang', 'Pembeli', 'No. WA', 'Item Terjual', 'Total Bayar', 'Aksi'],
    list_office: ['ID', 'Tanggal', 'Nama User', 'Akun', 'Office', 'Tipe Akun', 'Server Utama', 'Masa Aktif', 'Status', 'Aksi'],
    user_management: ['ID', 'Nama Lengkap', 'Email Akun', 'Sandi Terdaftar', 'Hak Akses Menu', 'Cabang / Branch', 'Aksi'],
    activity_logs: ['Waktu Log', 'Operator (User)', 'Aksi', 'Modul', 'Detail Aktivitas', 'Aksi']
};

export const dataKeysMapping = {
    services: ['id', 'no_ref', 'tanggal', 'cabang', 'pelanggan', 'no_wa', 'perangkat', 'teknisi', 'status'],
    penyewaan: ['id', 'tanggal', 'cabang', 'penyewa', 'no_wa', 'unit', 'tgl_mulai', 'tgl_perpanjangan', 'total_unit', 'total_biaya', 'status'],
    cctv: ['id', 'tanggal', 'tanggal_selesai', 'cabang', 'klien', 'lokasi', 'jumlah_cctv', 'tim_teknisi', 'progres', 'status'],
    list_akun_cctv: ['id', 'cabang', 'nama_pelanggan', 'lokasi', 'perangkat', 'username', 'password', 'email', 'password_email', 'pola', 'catatan'],
    list_laptop: ['id', 'jenis_unit', 'tanggal', 'cabang', 'kode_toko', 'merk', 'tipe', 'sn', 'spek', 'harga_aset', 'harga_sewa', 'jumlah_transaksi', 'status', 'catatan'],
    laptop_display: ['id', 'kode', 'tanggal', 'tgl_selesai_cek', 'cabang', 'teknisi', 'merk', 'tipe', 'sn', 'spek_singkat', 'harga_jual', 'status', 'catatan'],
    inventaris: ['id', 'tanggal', 'cabang', 'nama_barang', 'kode_barang', 'kategori', 'stok', 'satuan', 'lokasi_rak', 'kondisi', 'catatan'],
    riwayat_opname: ['no', 'kode', 'unit_laptop', 'spek', 'minggu_1', 'minggu_2', 'minggu_3', 'minggu_4', 'minggu_5'],
    master_jasa: ['id', 'nama_jasa', 'biaya_jasa'],
    katalog_produk: ['id', 'cabang', 'display_name', 'display_kategori', 'display_identitas', 'display_stok', 'display_detail', 'display_harga_modal', 'display_harga_jual'],
    log_penjualan: ['id', 'no_ref', 'tanggal', 'cabang', 'nama_pembeli', 'no_wa', 'items_terjual', 'total_bayar'],
    list_office: ['id', 'tanggal', 'nama_user', 'akun', 'office', 'tipe_akun', 'server_utama', 'masa_aktif', 'status'],
    user_management: ['id', 'name', 'email', 'password', 'permissions', 'branch'],
    activity_logs: ['tanggal_jam', 'user', 'action', 'menu_display', 'details']
};

export const filterOptionsTemplate = {
    services: ['Antrean', 'Proses', 'Oper Vendor', 'Tunggu Konfirmasi', 'Selesai', 'Cancel'],
    penyewaan: ['Proses', 'Perpanjangan', 'Selesai', 'Dibatalkan'],
    cctv: ['Survei', 'Pengerjaan', 'Selesai'],
    list_akun_cctv: [],
    list_laptop: ['Tersedia', 'Disewa', 'Maintenance', 'Terjual', 'Staf'],
    laptop_display: ['Ready', 'Terjual', 'Gudang'],
    inventaris: ['Baik', 'Rusak'],
    riwayat_opname: ['Semua Temuan', 'Bermasalah', 'Hilang', 'Normal'],
    master_jasa: [],
    katalog_produk: [],
    log_penjualan: [],
    list_office: ['Aktif', 'Tidak Aktif', 'Permanen'],
    user_management: ['Head Office', 'Monumen Emmy Saelan', 'Perintis'],
    activity_logs: ['Tambah', 'Ubah', 'Hapus', 'Kosongkan', 'Impor']
};

export const importTemplatesHeaders = {
    services: ['Tanggal', 'Cabang', 'Pelanggan', 'No. WhatsApp', 'Perangkat', 'Gejala / Kerusakan', 'Status'],
    penyewaan: ['Tanggal', 'Cabang', 'Penyewa', 'No. WhatsApp', 'Tanggal Mulai', 'Tanggal Selesai', 'Total Biaya', 'Status', 'Unit & SN'],
    cctv: ['Tanggal', 'Tanggal Selesai', 'Cabang', 'Klien / Instansi', 'Lokasi Pemasangan', 'Jumlah Kamera', 'Tim Teknisi', 'Progres', 'Status Proyek'],
    list_laptop: ['Jenis Unit', 'Tanggal Input', 'Cabang', 'Kode Toko', 'Merk', 'Tipe', 'Serial Number (SN)', 'Spesifikasi Teknik', 'Harga Aset', 'Harga Sewa', 'Satuan Sewa', 'Status', 'Catatan'],
    laptop_display: ['Kode', 'Tanggal Masuk', 'Tanggal Selesai Cek', 'Cabang', 'Nama Teknisi', 'Merk', 'Tipe Model', 'Serial Number (SN)', 'Harga Jual', 'Status Display', 'Catatan', 'Spesifikasi Ringkas'],
    list_office: ['Tanggal', 'Nama User', 'Akun', 'Password', 'Pemulihan', 'Tipe Akun', 'Lisensi', 'Server Utama', 'Name', 'Masa Aktif', 'Status'],
    master_jasa: ['Nama Jasa', 'Biaya Jasa'],
    katalog_produk: ['Cabang', 'Nama Barang', 'Kategori', 'Stok', 'Satuan', 'Harga Beli', 'Harga Jual', 'Catatan'],
    log_penjualan: ['Tanggal', 'Cabang', 'Pembeli', 'No. WA', 'Total Bayar']
};

export const importTemplatesKeys = {
    services: ['tanggal', 'cabang', 'pelanggan', 'no_wa', 'perangkat', 'kerusakan', 'status'],
    penyewaan: ['tanggal', 'cabang', 'penyewa', 'no_wa', 'tgl_mulai', 'tgl_selesai', 'total_biaya', 'status', 'unit'],
    cctv: ['tanggal', 'tanggal_selesai', 'cabang', 'klien', 'lokasi', 'jumlah_cctv', 'tim_teknisi', 'progres', 'status'],
    list_laptop: ['jenis_unit', 'tanggal', 'cabang', 'kode_toko', 'merk', 'tipe', 'sn', 'spek', 'harga_aset', 'harga_sewa', 'satuan_sewa', 'status', 'catatan'],
    laptop_display: ['kode', 'tanggal', 'tgl_selesai_cek', 'cabang', 'teknisi', 'merk', 'tipe', 'sn', 'harga_jual', 'status', 'catatan', 'spek_singkat'],
    inventaris: ['tanggal', 'cabang', 'nama_barang', 'kategori', 'stok', 'satuan', 'lokasi_rak', 'kondisi', 'catatan'],
    list_office: ['tanggal', 'nama_user', 'akun', 'password', 'pemulihan', 'tipe_akun', 'office', 'server_utama', 'name', 'workspace_expired', 'status'],
    master_jasa: ['nama_jasa', 'biaya_jasa'],
    katalog_produk: ['cabang', 'nama_barang', 'kategori', 'stok', 'satuan', 'harga_modal', 'harga_jual', 'catatan'],
    log_penjualan: ['tanggal', 'cabang', 'nama_pembeli', 'no_wa', 'total_bayar']
};
