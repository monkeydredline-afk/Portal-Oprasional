/* ==========================================================================
   Google Apps Script - Portal Operasional CV. Wana Satria Komputindo
   Modul Lengkap: 
   1. Laporan Berkala Umum (Bulanan & Kustom) [TETAP UTUH TANPA DIUBAH]
   2. 4 Tab Khusus Laptop Display [TETAP UTUH TANPA DIUBAH]
   3. [BARU] 6 Tab Buku Besar Master
   ========================================================================== */

const ID_SPREADSHEET_UMUM = "1cWQ5-IKpQ9Y8afpS8y1DAaSHlREw__cKc-QHROpuQHQ";
const ID_SPREADSHEET_DISPLAY = "1l22iE_LEFdkrcbOSfo2zYpU50SyWXyfMbl4tUaQ9UQw";

// ID Spreadsheet Master Baru Permanen Anda:
const ID_SPREADSHEET_MASTER = "1ylj4Gb6PV7iBRoaf6SVIukqllFV9UM1YFLDoUlKJmbk";

function doPost(e) {
  try {
    const contents = JSON.parse(e.postData.contents);
    const mode = contents.mode || "monthly"; // "master_ledger", "display_only", "custom_date", atau "monthly"
    const periodName = contents.period || Utilities.formatDate(new Date(), "GMT+8", "MMM yyyy");
    
    let targetSs;
    let fileUrl = "";

    // ----------------------------------------------------------------------
    // MODE 4: SINKRONISASI 6 MASTER DATA
    // ----------------------------------------------------------------------
    if (mode === "master_ledger") {
      targetSs = SpreadsheetApp.openById(ID_SPREADSHEET_MASTER);
      fileUrl = targetSs.getUrl();

      // 1. MEMPERBARUI 5 TAB BUKU BESAR MASTER DATA
      const shMasterServis = getOrCreateSheet(targetSs, "Master Log Servis");
      buildMasterLogServis(shMasterServis, contents.allServices || []);

      const shMasterDisplay = getOrCreateSheet(targetSs, "Master Display");
      buildMasterDisplay(shMasterDisplay, contents.allDisplay || []);

      const shMasterSewa = getOrCreateSheet(targetSs, "Master Penyewaan");
      buildMasterPenyewaan(shMasterSewa, contents.allPenyewaan || []);

      const shMasterUnitSewa = getOrCreateSheet(targetSs, "Master Unit Penyewaan");
      buildMasterUnitPenyewaan(shMasterUnitSewa, contents.allUnitPenyewaan || [], contents.allPenyewaan || []);

      const shMasterCctv = getOrCreateSheet(targetSs, "Master CCTV");
      buildMasterCctv(shMasterCctv, contents.allCctv || []);

      const shMasterOffice = getOrCreateSheet(targetSs, "Master List Akun Office");
      buildMasterListOffice(shMasterOffice, contents.allOffice || []);

      // Hapus dashboard lama yang sebelumnya dibuat oleh versi script terdahulu.
      const oldDashboard = targetSs.getSheetByName("Dashboard Interaktif");
      if (oldDashboard && targetSs.getSheets().length > 1) {
        targetSs.deleteSheet(oldDashboard);
      }

      // Bersihkan default sheet jika ada
      const defaultSheet = targetSs.getSheetByName("Sheet1");
      if (defaultSheet && targetSs.getSheets().length > 5) {
        targetSs.deleteSheet(defaultSheet);
      }

      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        mode: mode,
        fileUrl: fileUrl,
        message: "6 Master Data berhasil diperbarui!"
      })).setMimeType(ContentService.MimeType.JSON);

    // ----------------------------------------------------------------------
    // MODE 3: KHUSUS 4 TAB LAPTOP DISPLAY (TETAP UTUH TANPA DIUBAH)
    // ----------------------------------------------------------------------
    } else if (mode === "display_only") {
      targetSs = SpreadsheetApp.openById(ID_SPREADSHEET_DISPLAY);
      fileUrl = targetSs.getUrl();

      const shRingkasan = getOrCreateSheet(targetSs, "Ringkasan Display");
      buildSheetRingkasanDisplay(shRingkasan, contents.ringkasanDisplay);

      const shAll = getOrCreateSheet(targetSs, "Display - Semua Cabang");
      buildSheetDisplayGeneric(shAll, contents.displayAll, "DAFTAR UNIT DISPLAY (SEMUA CABANG)", "#3b0764", "#9333ea");

      const shEmmy = getOrCreateSheet(targetSs, "Display - Emmy Saelan");
      buildSheetDisplayGeneric(shEmmy, contents.displayEmmy, "DAFTAR UNIT DISPLAY (CABANG MONUMEN EMMY SAELAN)", "#1e1b4b", "#6366f1");

      const shPerintis = getOrCreateSheet(targetSs, "Display - Perintis");
      buildSheetDisplayGeneric(shPerintis, contents.displayPerintis, "DAFTAR UNIT DISPLAY (CABANG PERINTIS)", "#042f2e", "#0d9488");

      const defaultSheet = targetSs.getSheetByName("Sheet1");
      if (defaultSheet && targetSs.getSheets().length > 4) {
        targetSs.deleteSheet(defaultSheet);
      }

      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        mode: mode,
        fileUrl: fileUrl,
        message: "4 Tab Khusus Laptop Display berhasil diperbarui di Spreadsheet Display!"
      })).setMimeType(ContentService.MimeType.JSON);

    // ----------------------------------------------------------------------
    // MODE 2: KUSTOM TANGGAL (FILE BARU DI GOOGLE DRIVE - TETAP UTUH)
    // ----------------------------------------------------------------------
    } else if (mode === "custom_date") {
      const newFileName = `Laporan Operasional (${periodName}) - Wana Satria`;
      targetSs = SpreadsheetApp.create(newFileName);
      fileUrl = targetSs.getUrl();

      organizeFileToFolder(targetSs.getId(), "Arsip Rekap Kustom - Wana Satria");

      const shRingkasan = getOrCreateSheet(targetSs, "1. Ringkasan Operasional");
      buildSheetRingkasan(shRingkasan, contents.ringkasan, periodName);

      const shServices = getOrCreateSheet(targetSs, "2. Daftar Servisan Toko");
      buildSheetServices(shServices, contents.services, contents.servicesCarryOver, periodName);

      const shSewa = getOrCreateSheet(targetSs, "3. Penyewaan & Unit Ready");
      buildSheetPenyewaan(shSewa, contents.penyewaan, contents.unitReady, periodName);

      const shDisplay = getOrCreateSheet(targetSs, "4. Unit Display");
      buildSheetDisplay(shDisplay, contents.display, periodName);

      const defaultSheet = targetSs.getSheetByName("Sheet1");
      if (defaultSheet && targetSs.getSheets().length > 1) {
        targetSs.deleteSheet(defaultSheet);
      }

      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        mode: mode,
        period: periodName,
        fileUrl: fileUrl,
        message: `File baru [Laporan Operasional (${periodName}) - Wana Satria] berhasil dibuat!`
      })).setMimeType(ContentService.MimeType.JSON);

    // ----------------------------------------------------------------------
    // MODE 1: BULANAN (SPREADSHEET UMUM LAMA - TETAP UTUH)
    // ----------------------------------------------------------------------
    } else {
      targetSs = SpreadsheetApp.openById(ID_SPREADSHEET_UMUM);
      fileUrl = targetSs.getUrl();

      const shRingkasan = getOrCreateSheet(targetSs, `Ringkasan - ${periodName}`);
      buildSheetRingkasan(shRingkasan, contents.ringkasan, periodName);

      const shServices = getOrCreateSheet(targetSs, `Servisan - ${periodName}`);
      buildSheetServices(shServices, contents.services, contents.servicesCarryOver, periodName);

      const shSewa = getOrCreateSheet(targetSs, `Penyewaan - ${periodName}`);
      buildSheetPenyewaan(shSewa, contents.penyewaan, contents.unitReady, periodName);

      const shDisplay = getOrCreateSheet(targetSs, `Display - ${periodName}`);
      buildSheetDisplay(shDisplay, contents.display, periodName);

      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        mode: mode,
        period: periodName,
        fileUrl: fileUrl,
        message: `Tab periode [${periodName}] berhasil diperbarui di Spreadsheet Umum!`
      })).setMimeType(ContentService.MimeType.JSON);
    }

  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ 
      status: "error", 
      message: err.toString() 
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

// --------------------------------------------------------------------------
// HELPER SHEET & FOLDER MANAGEMENT
// --------------------------------------------------------------------------
function getOrCreateSheet(ss, sheetName) {
  let sheet = ss.getSheetByName(sheetName);
  if (sheet) {
    sheet.clear();
  } else {
    sheet = ss.insertSheet(sheetName);
  }
  return sheet;
}

function organizeFileToFolder(fileId, folderName) {
  try {
    const file = DriveApp.getFileById(fileId);
    const folders = DriveApp.getFoldersByName(folderName);
    let targetFolder;

    if (folders.hasNext()) {
      targetFolder = folders.next();
    } else {
      targetFolder = DriveApp.createFolder(folderName);
    }

    targetFolder.addFile(file);
    DriveApp.getRootFolder().removeFile(file);
  } catch (e) {
    Logger.log("Folder helper error: " + e.toString());
  }
}

function applyTableBorder(range) {
  range.setBorder(true, true, true, true, true, true, "#cbd5e1", SpreadsheetApp.BorderStyle.SOLID);
}

// Helper konversi teks tanggal ke Date object Google Sheets asli
function parseToDateObj(dateStr) {
  if (!dateStr || dateStr === "-" || typeof dateStr !== "string") return dateStr || "-";
  const clean = dateStr.trim();
  const dmyMatch = clean.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmyMatch) {
    return new Date(Number(dmyMatch[3]), Number(dmyMatch[2]) - 1, Number(dmyMatch[1]));
  }
  const ymdMatch = clean.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (ymdMatch) {
    return new Date(Number(ymdMatch[1]), Number(ymdMatch[2]) - 1, Number(ymdMatch[3]));
  }
  const t = Date.parse(clean);
  if (!isNaN(t)) return new Date(t);
  return dateStr;
}

// ==========================================================================
// BUILDER 5 TAB BUKU BESAR (MASTER RAW DATA LENGKAP)
// ==========================================================================

function buildMasterLogServis(sh, dataList) {
  sh.setTabColor("#0891b2");
  sh.getRange("A1:N1").merge().setValue("BUKU BESAR MASTER LOG SERVISAN (SEMUA DATA)")
    .setFontWeight("bold").setFontSize(11).setBackground("#0f172a").setFontColor("#ffffff").setHorizontalAlignment("center");

  const headers = [["No", "No. Referensi", "Tanggal Masuk", "Tanggal Selesai", "Cabang", "Nama Pelanggan", "No. WhatsApp", "Perangkat / Tipe", "Keluhan Kerusakan", "Tindakan Teknisi", "Teknisi PJ", "Total Biaya (Rp)", "Status Servis", "Durasi Kerja (Hari)"]];
  sh.getRange("A2:N2").setValues(headers).setFontWeight("bold").setBackground("#0891b2").setFontColor("#ffffff").setHorizontalAlignment("center");

  if (!dataList || dataList.length === 0) {
    sh.getRange("A3:N3").merge().setValue("-- Belum ada data servisan tersimpan --").setHorizontalAlignment("center").setFontStyle("italic").setFontColor("#94a3b8");
  } else {
    const rows = dataList.map((s, idx) => [
      idx + 1,
      s.no_ref || `SRV/#${s.id || idx + 1}`,
      parseToDateObj(s.tanggal),
      parseToDateObj(s.tgl_selesai),
      s.cabang || "Monumen Emmy Saelan",
      s.pelanggan || "-",
      s.no_wa || "-",
      s.perangkat || "-",
      (s.kerusakan || "-").replace(/\n/g, " "),
      (s.tindakan_teknisi || "-").replace(/\n/g, " "),
      s.teknisi || "Belum Ditentukan",
      Number(s.biaya) || 0,
      s.status || "Antrean",
      "" // Rumus Durasi Kerja diisi di bawah
    ]);

    sh.getRange(3, 1, rows.length, 14).setValues(rows);
    applyTableBorder(sh.getRange(2, 1, rows.length + 1, 14));

    // Menanamkan rumus durasi hari kerja (Minggu Libur & Sameday = 1 Hari) di kolom N
    const formulasDurasi = [];
    for (let r = 3; r < 3 + rows.length; r++) {
      formulasDurasi.push([`=IF(OR(ISBLANK(C${r}), ISBLANK(D${r}), D${r}="-"), 1, IF(C${r}=D${r}, 1, MAX(1, NETWORKDAYS.INTL(C${r}, D${r}, 11) - 1)))`]);
    }
    sh.getRange(3, 14, rows.length, 1).setFormulas(formulasDurasi);

    sh.getRange(3, 3, rows.length, 2).setNumberFormat("dd/mm/yyyy").setHorizontalAlignment("center");
    sh.getRange(3, 1, rows.length, 2).setHorizontalAlignment("center");
    sh.getRange(3, 5, rows.length, 1).setHorizontalAlignment("center");
    sh.getRange(3, 11, rows.length, 1).setHorizontalAlignment("center");
    sh.getRange(3, 12, rows.length, 1).setNumberFormat("#,##0").setHorizontalAlignment("right");
    sh.getRange(3, 13, rows.length, 2).setHorizontalAlignment("center");
  }
  sh.autoResizeColumns(1, 14);
}

function buildMasterDisplay(sh, dataList) {
  sh.setTabColor("#7c3aed");
  sh.getRange("A1:M1").merge().setValue("BUKU BESAR MASTER UNIT LAPTOP DISPLAY (ETALASE)")
    .setFontWeight("bold").setFontSize(11).setBackground("#3b0764").setFontColor("#ffffff").setHorizontalAlignment("center");

  const headers = [["No", "Kode", "Tanggal Masuk", "Tanggal Selesai Cek", "Cabang", "Teknisi PJ", "Merk", "Tipe Model", "Serial Number (SN)", "Spesifikasi Ringkas", "Harga Jual (Rp)", "Status Display", "Catatan"]];
  sh.getRange("A2:M2").setValues(headers).setFontWeight("bold").setBackground("#9333ea").setFontColor("#ffffff").setHorizontalAlignment("center");

  if (!dataList || dataList.length === 0) {
    sh.getRange("A3:M3").merge().setValue("-- Belum ada data display tersimpan --").setHorizontalAlignment("center").setFontStyle("italic").setFontColor("#94a3b8");
  } else {
    const rows = dataList.map((d, idx) => [
      idx + 1,
      d.kode || `Display #${idx + 1}`,
      parseToDateObj(d.tanggal),
      parseToDateObj(d.tgl_selesai_cek),
      d.cabang || "Monumen Emmy Saelan",
      d.teknisi || "-",
      d.merk || "-",
      d.tipe || "-",
      d.sn || "Tanpa SN",
      (d.spek_singkat || d.spek || "-").replace(/\n/g, " / "),
      Number(d.harga_jual) || 0,
      d.status || "Ready",
      d.catatan || "-"
    ]);

    sh.getRange(3, 1, rows.length, 13).setValues(rows);
    applyTableBorder(sh.getRange(2, 1, rows.length + 1, 13));

    sh.getRange(3, 3, rows.length, 2).setNumberFormat("dd/mm/yyyy").setHorizontalAlignment("center");
    sh.getRange(3, 1, rows.length, 2).setHorizontalAlignment("center");
    sh.getRange(3, 5, rows.length, 2).setHorizontalAlignment("center");
    sh.getRange(3, 9, rows.length, 1).setHorizontalAlignment("center");
    sh.getRange(3, 11, rows.length, 1).setNumberFormat("#,##0").setHorizontalAlignment("right");
    sh.getRange(3, 12, rows.length, 1).setHorizontalAlignment("center");
  }
  sh.autoResizeColumns(1, 13);
}

function buildMasterPenyewaan(sh, dataList) {
  sh.setTabColor("#ea580c");
  sh.getRange("A1:M1").merge().setValue("BUKU BESAR MASTER TRANSAKSI PENYEWAAN")
    .setFontWeight("bold").setFontSize(11).setBackground("#0f172a").setFontColor("#ffffff").setHorizontalAlignment("center");

  const headers = [["No", "Tanggal Input", "Cabang", "Nama Penyewa", "No. WhatsApp", "Unit Disewa & SN", "Tanggal Mulai", "Tanggal Selesai", "Total Unit", "Total Biaya (Rp)", "Status Sewa", "Tanggal Perpanjangan", "Catatan"]];
  sh.getRange("A2:M2").setValues(headers).setFontWeight("bold").setBackground("#d97706").setFontColor("#ffffff").setHorizontalAlignment("center");

  if (!dataList || dataList.length === 0) {
    sh.getRange("A3:M3").merge().setValue("-- Belum ada data penyewaan tersimpan --").setHorizontalAlignment("center").setFontStyle("italic").setFontColor("#94a3b8");
  } else {
    const rows = dataList.map((p, idx) => [
      idx + 1,
      parseToDateObj(p.tanggal),
      p.cabang || "Monumen Emmy Saelan",
      p.penyewa || "-",
      p.no_wa || "-",
      (p.unit || "-").replace(/\n/g, " "),
      parseToDateObj(p.tgl_mulai),
      parseToDateObj(p.tgl_selesai),
      p._linkedLaptopKeys ? p._linkedLaptopKeys.length : (p.unit ? p.unit.split("•").length - 1 || 1 : 1),
      Number(p.total_biaya) || 0,
      p.status || "Proses",
      parseToDateObj(p.tgl_perpanjangan),
      p.catatan || "-"
    ]);

    sh.getRange(3, 1, rows.length, 13).setValues(rows);
    applyTableBorder(sh.getRange(2, 1, rows.length + 1, 13));

    sh.getRange(3, 2, rows.length, 1).setNumberFormat("dd/mm/yyyy").setHorizontalAlignment("center");
    sh.getRange(3, 7, rows.length, 2).setNumberFormat("dd/mm/yyyy").setHorizontalAlignment("center");
    sh.getRange(3, 1, rows.length, 1).setHorizontalAlignment("center");
    sh.getRange(3, 3, rows.length, 1).setHorizontalAlignment("center");
    sh.getRange(3, 9, rows.length, 1).setHorizontalAlignment("center");
    sh.getRange(3, 10, rows.length, 1).setNumberFormat("#,##0").setHorizontalAlignment("right");
    sh.getRange(3, 11, rows.length, 1).setHorizontalAlignment("center");
    sh.getRange(3, 12, rows.length, 1).setNumberFormat("dd/mm/yyyy").setHorizontalAlignment("center");
  }
  sh.autoResizeColumns(1, 13);
}

function buildMasterUnitPenyewaan(sh, dataList, penyewaanList) {
  sh.setTabColor("#16a34a");
  sh.getRange("A1:M1").merge().setValue("BUKU BESAR MASTER ASET UNIT LAPTOP / PRINTER GUDANG")
    .setFontWeight("bold").setFontSize(11).setBackground("#14532d").setFontColor("#ffffff").setHorizontalAlignment("center");

  const headers = [["No", "Jenis Unit", "Tanggal Input", "Cabang", "Kode Toko", "Merk", "Tipe Model", "Serial Number (SN)", "Spesifikasi Teknik", "Status Ketersediaan", "Catatan", "Tanggal Perpanjangan", "Total Sewa"]];
  sh.getRange("A2:M2").setValues(headers).setFontWeight("bold").setBackground("#16a34a").setFontColor("#ffffff").setHorizontalAlignment("center");

  if (!dataList || dataList.length === 0) {
    sh.getRange("A3:M3").merge().setValue("-- Belum ada data aset gudang tersimpan --").setHorizontalAlignment("center").setFontStyle("italic").setFontColor("#94a3b8");
  } else {
    const allRentals = Array.isArray(penyewaanList) ? penyewaanList.filter(p => p && p.status !== "Dibatalkan") : [];
    const activeRentals = allRentals.filter(p => p.status !== "Selesai");
    const rows = dataList.map((u, idx) => [
      idx + 1,
      u.jenis_unit || "Laptop",
      parseToDateObj(u.tanggal),
      u.cabang || "Monumen Emmy Saelan",
      u.kode_toko || "-",
      u.merk || "-",
      u.tipe || "-",
      u.sn || "Tanpa SN",
      (u.spek || "-").replace(/\n/g, " / "),
      u.status || "Tersedia",
      u.catatan || "-",
      parseToDateObj((u._firebaseKey ? activeRentals.find(p => (Array.isArray(p._linkedLaptopKeys) && p._linkedLaptopKeys.includes(u._firebaseKey)) || (Array.isArray(p.unit_items) && p.unit_items.some(it => it && it.key === u._firebaseKey))) : null)?.tgl_perpanjangan),
      allRentals.filter(p => {
        const linkedByKey = Boolean(u._firebaseKey) && (
          (Array.isArray(p._linkedLaptopKeys) && p._linkedLaptopKeys.includes(u._firebaseKey)) ||
          (Array.isArray(p.unit_items) && p.unit_items.some(it => it && it.key === u._firebaseKey))
        );
        const unitSn = String(u.sn || "").trim().toLowerCase();
        const linkedBySn = unitSn && unitSn !== "-" && unitSn !== "tanpa sn" && String(p.unit || "").toLowerCase().includes(`[sn: ${unitSn}]`);
        return linkedByKey || linkedBySn;
      }).length
    ]);

    sh.getRange(3, 1, rows.length, 13).setValues(rows);
    applyTableBorder(sh.getRange(2, 1, rows.length + 1, 13));

    sh.getRange(3, 3, rows.length, 1).setNumberFormat("dd/mm/yyyy").setHorizontalAlignment("center");
    sh.getRange(3, 1, rows.length, 2).setHorizontalAlignment("center");
    sh.getRange(3, 4, rows.length, 2).setHorizontalAlignment("center");
    sh.getRange(3, 8, rows.length, 1).setHorizontalAlignment("center");
    sh.getRange(3, 10, rows.length, 1).setHorizontalAlignment("center");
    sh.getRange(3, 12, rows.length, 1).setNumberFormat("dd/mm/yyyy").setHorizontalAlignment("center");
    sh.getRange(3, 13, rows.length, 1).setHorizontalAlignment("center");
  }
  sh.autoResizeColumns(1, 13);
}

function buildMasterCctv(sh, dataList) {
  sh.setTabColor("#2563eb");
  sh.getRange("A1:J1").merge().setValue("BUKU BESAR MASTER PROYEK CCTV")
    .setFontWeight("bold").setFontSize(11).setBackground("#0f172a").setFontColor("#ffffff").setHorizontalAlignment("center");

  const headers = [["No", "Tanggal Input", "Tanggal Selesai", "Cabang", "Nama Klien / Instansi", "Lokasi Pemasangan", "Jumlah Kamera", "Tim Teknisi", "Progres Terakhir", "Status Proyek"]];
  sh.getRange("A2:J2").setValues(headers).setFontWeight("bold").setBackground("#2563eb").setFontColor("#ffffff").setHorizontalAlignment("center");

  if (!dataList || dataList.length === 0) {
    sh.getRange("A3:J3").merge().setValue("-- Belum ada data CCTV tersimpan --").setHorizontalAlignment("center").setFontStyle("italic").setFontColor("#94a3b8");
  } else {
    const rows = dataList.map((c, idx) => [
      idx + 1,
      parseToDateObj(c.tanggal),
      parseToDateObj((c.tanggal_selesai && c.tanggal_selesai !== "-") ? c.tanggal_selesai : c.tgl_selesai),
      c.cabang || "Monumen Emmy Saelan",
      c.klien || "-",
      c.lokasi || "-",
      Number(c.jumlah_cctv) || 0,
      (c.tim_teknisi && c.tim_teknisi !== "-") ? c.tim_teknisi : (c.teknisi || "-"),
      c.progres || "-",
      c.status || "Survei"
    ]);

    sh.getRange(3, 1, rows.length, 10).setValues(rows);
    applyTableBorder(sh.getRange(2, 1, rows.length + 1, 10));

    sh.getRange(3, 2, rows.length, 2).setNumberFormat("dd/mm/yyyy").setHorizontalAlignment("center");
    sh.getRange(3, 1, rows.length, 1).setHorizontalAlignment("center");
    sh.getRange(3, 4, rows.length, 1).setHorizontalAlignment("center");
    sh.getRange(3, 7, rows.length, 1).setHorizontalAlignment("center");
    sh.getRange(3, 8, rows.length, 1).setHorizontalAlignment("center");
    sh.getRange(3, 10, rows.length, 1).setHorizontalAlignment("center");
  }
  sh.autoResizeColumns(1, 10);
}

function buildMasterListOffice(sh, dataList) {
  sh.setTabColor("#4f46e5");
  sh.getRange("A1:K1").merge().setValue("MASTER LIST AKUN OFFICE")
    .setFontWeight("bold").setFontSize(11).setBackground("#1e1b4b").setFontColor("#ffffff").setHorizontalAlignment("center");

  const headers = [["No", "Tanggal Input", "Cabang", "Nama User", "Akun Office", "Tipe Akun", "Lisensi / Office", "Server Utama", "Name", "Masa Aktif", "Status"]];
  sh.getRange("A2:K2").setValues(headers).setFontWeight("bold").setBackground("#4f46e5").setFontColor("#ffffff").setHorizontalAlignment("center");

  if (!dataList || dataList.length === 0) {
    sh.getRange("A3:K3").merge().setValue("-- Belum ada data akun Office tersimpan --").setHorizontalAlignment("center").setFontStyle("italic").setFontColor("#94a3b8");
  } else {
    const rows = dataList.map((o, idx) => [
      idx + 1,
      parseToDateObj(o.tanggal),
      o.cabang || "-",
      o.nama_user || "-",
      o.akun || "-",
      o.tipe_akun || "Anggota",
      o.office || "-",
      o.server_utama || "-",
      o.name || "-",
      o.masa_aktif || o.workspace_expired || o.workspace_aktif || "-",
      o.status || "-"
    ]);

    sh.getRange(3, 1, rows.length, 11).setValues(rows);
    applyTableBorder(sh.getRange(2, 1, rows.length + 1, 11));
    sh.getRange(3, 1, rows.length, 2).setHorizontalAlignment("center");
    sh.getRange(3, 6, rows.length, 1).setHorizontalAlignment("center");
    sh.getRange(3, 11, rows.length, 1).setHorizontalAlignment("center");
  }
  sh.autoResizeColumns(1, 11);
}

// ==========================================================================
// BUILDER TAB 1: DASHBOARD DENGAN RUMUS / FORMULA AKTIF GOOGLE SHEETS
// ==========================================================================

function setupInteractiveDashboardWithFormulas(sh, contents) {
  sh.setTabColor("#0891b2");

  // 1. KOTAK KONTROL FILTER (BARIS 1 & 2 - DI ATAS BANNER)
  sh.getRange("A1:B1").merge().setValue("KONTROL FILTER LAPORAN:").setFontWeight("bold").setFontSize(9).setBackground("#0f172a").setFontColor("#38bdf8").setHorizontalAlignment("center");
  
  sh.getRange("C1").setValue("Tanggal Mulai:").setFontWeight("bold").setFontSize(9).setBackground("#e2e8f0").setHorizontalAlignment("right");
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
  sh.getRange("D1").setValue(firstDay).setNumberFormat("dd/mm/yyyy").setFontWeight("bold").setBackground("#ffffff").setHorizontalAlignment("center");

  sh.getRange("E1").setValue("Tanggal Selesai:").setFontWeight("bold").setFontSize(9).setBackground("#e2e8f0").setHorizontalAlignment("right");
  sh.getRange("F1").setValue(now).setNumberFormat("dd/mm/yyyy").setFontWeight("bold").setBackground("#ffffff").setHorizontalAlignment("center");

  sh.getRange("G1").setValue("Wilayah Cabang:").setFontWeight("bold").setFontSize(9).setBackground("#e2e8f0").setHorizontalAlignment("right");
  const cellCabang = sh.getRange("H1");
  cellCabang.setValue("Semua Cabang").setFontWeight("bold").setBackground("#ffffff").setHorizontalAlignment("center");
  cellCabang.setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(["Semua Cabang", "Monumen Emmy Saelan", "Perintis"], true).build()
  );

  sh.getRange("I1").setValue("Tampilan Modul:").setFontWeight("bold").setFontSize(9).setBackground("#e2e8f0").setHorizontalAlignment("right");
  const cellTampilan = sh.getRange("J1");
  cellTampilan.setValue("Tampilkan Semua Data").setFontWeight("bold").setBackground("#fef08a").setFontColor("#854d0e").setHorizontalAlignment("center");
  cellTampilan.setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList([
      "Tampilkan Semua Data",
      "Data Servisan Saja",
      "Data Unit Display Saja",
      "Data Penyewaan Saja",
      "Proyek CCTV Saja"
    ], true).build()
  );

  applyTableBorder(sh.getRange("A1:J1"));

  sh.getRange("A2:J2").merge().setValue("💡 Tips: Ganti tanggal Mulai (D1) atau Selesai (F1). Seluruh rumus di bawah otomatis menghitung ulang seketika.")
    .setFontSize(8).setFontStyle("italic").setFontColor("#64748b").setHorizontalAlignment("center").setBackground("#f8fafc");

  // 2. BANNER UTAMA DENGAN FORMULA TEKS OTOMATIS
  sh.getRange("A3:J3").merge()
    .setFormula('="RINGKASAN OPERASIONAL TOKO — PERIODE: " & TEXT(D1, "DD/MM/YYYY") & " - " & TEXT(F1, "DD/MM/YYYY") & IF(H1="Semua Cabang", "", " (CABANG: " & UPPER(H1) & ")")')
    .setFontWeight("bold").setFontSize(12).setBackground("#0f172a").setFontColor("#ffffff").setHorizontalAlignment("center");

  sh.getRange("A4:J4").merge().setValue(`Waktu Sinkronisasi: ${new Date().toLocaleString("id-ID")}`)
    .setFontSize(9).setFontStyle("italic").setFontColor("#64748b").setHorizontalAlignment("center");

  let row = 6;

  // ------------------------------------------------------------------------
  // TABEL 1. MONITORING SERVISAN TOKO (DENGAN FORMULA COUNTIFS AKTIF)
  // ------------------------------------------------------------------------
  sh.getRange(row, 1, 1, 7).merge().setValue("1. MONITORING SERVISAN TOKO").setFontWeight("bold").setBackground("#e2e8f0").setFontSize(10);
  row++;
  sh.getRange(row, 1, 1, 7).setValues([["Cabang", "Antrean", "Proses", "Oper Vendor", "Tunggu Konfirmasi", "Selesai", "Cancel"]])
    .setFontWeight("bold").setBackground("#0891b2").setFontColor("#ffffff").setHorizontalAlignment("center");
  row++;

  const srvBranches = ["Monumen Emmy Saelan", "Perintis"];
  const srvFormulas = srvBranches.map(b => [
    b,
    `=COUNTIFS('Master Log Servis'!$C:$C, ">="&$D$1, 'Master Log Servis'!$C:$C, "<="&$F$1, 'Master Log Servis'!$E:$E, "${b}", 'Master Log Servis'!$M:$M, "Antrean")`,
    `=COUNTIFS('Master Log Servis'!$C:$C, ">="&$D$1, 'Master Log Servis'!$C:$C, "<="&$F$1, 'Master Log Servis'!$E:$E, "${b}", 'Master Log Servis'!$M:$M, "Proses")`,
    `=COUNTIFS('Master Log Servis'!$C:$C, ">="&$D$1, 'Master Log Servis'!$C:$C, "<="&$F$1, 'Master Log Servis'!$E:$E, "${b}", 'Master Log Servis'!$M:$M, "Oper Vendor")`,
    `=COUNTIFS('Master Log Servis'!$C:$C, ">="&$D$1, 'Master Log Servis'!$C:$C, "<="&$F$1, 'Master Log Servis'!$E:$E, "${b}", 'Master Log Servis'!$M:$M, "Tunggu Konfirmasi")`,
    `=COUNTIFS('Master Log Servis'!$C:$C, ">="&$D$1, 'Master Log Servis'!$C:$C, "<="&$F$1, 'Master Log Servis'!$E:$E, "${b}", 'Master Log Servis'!$M:$M, "Selesai")`,
    `=COUNTIFS('Master Log Servis'!$C:$C, ">="&$D$1, 'Master Log Servis'!$C:$C, "<="&$F$1, 'Master Log Servis'!$E:$E, "${b}", 'Master Log Servis'!$M:$M, "Cancel")`
  ]);

  sh.getRange(row, 1, srvFormulas.length, 7).setFormulas(srvFormulas);
  sh.getRange(row, 1, srvFormulas.length, 1).setHorizontalAlignment("left");
  sh.getRange(row, 2, srvFormulas.length, 6).setHorizontalAlignment("center");
  applyTableBorder(sh.getRange(row - 1, 1, srvFormulas.length + 1, 7));
  row += srvFormulas.length + 2;

  // ------------------------------------------------------------------------
  // TABEL 2. MONITORING KECEPATAN SERVISAN & TEKNISI (FORMULA NETWORKDAYS)
  // ------------------------------------------------------------------------
  sh.getRange(row, 1, 1, 10).merge().setValue("2. MONITORING KECEPATAN SERVISAN & TEKNISI (MINGGU LIBUR)").setFontWeight("bold").setBackground("#e2e8f0").setFontSize(10);
  row++;
  sh.getRange(row, 1, 1, 10).setValues([["Teknisi", "Selesai ≤ 1 Hari (Cepat)", "Selesai 2–3 Hari (Standar)", "Selesai > 3 Hari (Lama)", "Masih Proses", "Tunggu Konfirmasi", "Oper Vendor", "Cancel", "Rata-rata Selesai", "Total Unit Ditangani"]])
    .setFontWeight("bold").setBackground("#0284c7").setFontColor("#ffffff").setHorizontalAlignment("center");
  row++;

  // Mengambil daftar teknisi yang ada
  const allServices = contents.allServices || [];
  const uniqueTeknisi = [...new Set(allServices.map(s => (s.teknisi || "").trim()).filter(t => t && t !== "-" && !t.toLowerCase().includes("belum")))];
  if (uniqueTeknisi.length === 0) uniqueTeknisi.push("Resky", "Padli", "Rezky Sunil");

  const tekFormulas = uniqueTeknisi.map((t, idx) => {
    const curR = row + idx;
    return [
      t,
      `=COUNTIFS('Master Log Servis'!$C:$C, ">="&$D$1, 'Master Log Servis'!$C:$C, "<="&$F$1, 'Master Log Servis'!$K:$K, A${curR}, 'Master Log Servis'!$M:$M, "Selesai", 'Master Log Servis'!$N:$N, "<=1")`,
      `=COUNTIFS('Master Log Servis'!$C:$C, ">="&$D$1, 'Master Log Servis'!$C:$C, "<="&$F$1, 'Master Log Servis'!$K:$K, A${curR}, 'Master Log Servis'!$M:$M, "Selesai", 'Master Log Servis'!$N:$N, ">=2", 'Master Log Servis'!$N:$N, "<=3")`,
      `=COUNTIFS('Master Log Servis'!$C:$C, ">="&$D$1, 'Master Log Servis'!$C:$C, "<="&$F$1, 'Master Log Servis'!$K:$K, A${curR}, 'Master Log Servis'!$M:$M, "Selesai", 'Master Log Servis'!$N:$N, ">3")`,
      `=COUNTIFS('Master Log Servis'!$C:$C, ">="&$D$1, 'Master Log Servis'!$C:$C, "<="&$F$1, 'Master Log Servis'!$K:$K, A${curR}, 'Master Log Servis'!$M:$M, "Proses")`,
      `=COUNTIFS('Master Log Servis'!$C:$C, ">="&$D$1, 'Master Log Servis'!$C:$C, "<="&$F$1, 'Master Log Servis'!$K:$K, A${curR}, 'Master Log Servis'!$M:$M, "Tunggu Konfirmasi")`,
      `=COUNTIFS('Master Log Servis'!$C:$C, ">="&$D$1, 'Master Log Servis'!$C:$C, "<="&$F$1, 'Master Log Servis'!$K:$K, A${curR}, 'Master Log Servis'!$M:$M, "Oper Vendor")`,
      `=COUNTIFS('Master Log Servis'!$C:$C, ">="&$D$1, 'Master Log Servis'!$C:$C, "<="&$F$1, 'Master Log Servis'!$K:$K, A${curR}, 'Master Log Servis'!$M:$M, "Cancel")`,
      `=IFERROR(TEXT(AVERAGEIFS('Master Log Servis'!$N:$N, 'Master Log Servis'!$C:$C, ">="&$D$1, 'Master Log Servis'!$C:$C, "<="&$F$1, 'Master Log Servis'!$K:$K, A${curR}, 'Master Log Servis'!$M:$M, "Selesai"), "0.0") & " Hari", "1.0 Hari")`,
      `=SUM(B${curR}:H${curR})`
    ];
  });

  sh.getRange(row, 1, tekFormulas.length, 10).setFormulas(tekFormulas);
  sh.getRange(row, 1, tekFormulas.length, 1).setHorizontalAlignment("left").setFontWeight("bold");
  sh.getRange(row, 2, tekFormulas.length, 9).setHorizontalAlignment("center");
  applyTableBorder(sh.getRange(row - 1, 1, tekFormulas.length + 1, 10));
  row += tekFormulas.length + 2;

  // ------------------------------------------------------------------------
  // TABEL 3. DAFTAR SERVISAN (9 KOLOM DINAMIS DENGAN RUMUS FILTER)
  // ------------------------------------------------------------------------
  sh.getRange(row, 1, 1, 9).merge().setValue("3. DAFTAR SERVISAN").setFontWeight("bold").setBackground("#e2e8f0").setFontSize(10);
  row++;
  sh.getRange(row, 1, 1, 9).setValues([["No", "Tanggal Masuk", "Tanggal Selesai", "Cabang", "Nama Pelanggan", "Perangkat / Tipe", "Keluhan / Tindakan", "Teknisi", "Status"]])
    .setFontWeight("bold").setBackground("#0284c7").setFontColor("#ffffff").setHorizontalAlignment("center");
  row++;

  // Menanamkan formula FILTER dinamis: otomatis terisi sesuai tanggal Mulai (D1) & Selesai (F1)
  sh.getRange(row, 1).setFormula(
    `=IFERROR(FILTER({'Master Log Servis'!A3:A, 'Master Log Servis'!C3:D, 'Master Log Servis'!E3:F, 'Master Log Servis'!H3:H, 'Master Log Servis'!J3:J, 'Master Log Servis'!K3:K, 'Master Log Servis'!M3:M}, 'Master Log Servis'!C3:C >= $D$1, 'Master Log Servis'!C3:C <= $F$1, IF($H$1="Semua Cabang", ROW('Master Log Servis'!C3:C)>0, 'Master Log Servis'!E3:E = $H$1)), {"--", "-- Tidak ada data pada periode ini --", "--", "--", "--", "--", "--", "--", "--"})`
  );
  sh.getRange(row, 2, 20, 2).setNumberFormat("dd/mm/yyyy").setHorizontalAlignment("center");
  applyTableBorder(sh.getRange(row - 1, 1, 10, 9));
  row += 12;

  // ------------------------------------------------------------------------
  // TABEL 4. MONITORING TRANSAKSI PENYEWAAN (DENGAN FORMULA COUNTIFS AKTIF)
  // ------------------------------------------------------------------------
  sh.getRange(row, 1, 1, 6).merge().setValue("4. MONITORING TRANSAKSI PENYEWAAN").setFontWeight("bold").setBackground("#e2e8f0").setFontSize(10);
  row++;
  sh.getRange(row, 1, 1, 6).setValues([["Cabang", "Total Transaksi", "Sedang Berjalan / Proses", "Perpanjangan", "Selesai", "Dibatalkan"]])
    .setFontWeight("bold").setBackground("#d97706").setFontColor("#ffffff").setHorizontalAlignment("center");
  row++;

  const sewaFormulas = srvBranches.map(b => [
    b,
    `=COUNTIFS('Master Penyewaan'!$B:$B, ">="&$D$1, 'Master Penyewaan'!$B:$B, "<="&$F$1, 'Master Penyewaan'!$C:$C, "${b}")`,
    `=COUNTIFS('Master Penyewaan'!$B:$B, ">="&$D$1, 'Master Penyewaan'!$B:$B, "<="&$F$1, 'Master Penyewaan'!$C:$C, "${b}", 'Master Penyewaan'!$K:$K, "Proses")`,
    `=COUNTIFS('Master Penyewaan'!$B:$B, ">="&$D$1, 'Master Penyewaan'!$B:$B, "<="&$F$1, 'Master Penyewaan'!$C:$C, "${b}", 'Master Penyewaan'!$K:$K, "Perpanjangan")`,
    `=COUNTIFS('Master Penyewaan'!$B:$B, ">="&$D$1, 'Master Penyewaan'!$B:$B, "<="&$F$1, 'Master Penyewaan'!$C:$C, "${b}", 'Master Penyewaan'!$K:$K, "Selesai")`,
    `=COUNTIFS('Master Penyewaan'!$B:$B, ">="&$D$1, 'Master Penyewaan'!$B:$B, "<="&$F$1, 'Master Penyewaan'!$C:$C, "${b}", 'Master Penyewaan'!$K:$K, "Dibatalkan")`
  ]);

  sh.getRange(row, 1, sewaFormulas.length, 6).setFormulas(sewaFormulas);
  sh.getRange(row, 1, sewaFormulas.length, 1).setHorizontalAlignment("left");
  sh.getRange(row, 2, sewaFormulas.length, 5).setHorizontalAlignment("center");
  applyTableBorder(sh.getRange(row - 1, 1, sewaFormulas.length + 1, 6));
  row += sewaFormulas.length + 2;

  // ------------------------------------------------------------------------
  // TABEL 5. MONITORING INVENTARIS UNIT DISPLAY (DIPISAH PER CABANG)
  // ------------------------------------------------------------------------
  sh.getRange(row, 1, 1, 7).merge().setValue("5. MONITORING INVENTARIS UNIT DISPLAY").setFontWeight("bold").setBackground("#e2e8f0").setFontSize(10);
  row++;
  const dmHeaders = [["Cabang", "Model Unit Display", "Ready Display Lama", "Ready Display Baru", "Sudah Terjual", "Ditarik Gudang", "Total Keseluruhan"]];

  const allDisplay = contents.allDisplay || [];
  srvBranches.forEach(bName => {
    const bList = allDisplay.filter(d => (d.cabang || "").toLowerCase().includes(bName.toLowerCase()) || (bName === "Monumen Emmy Saelan" && !d.cabang));
    const headerRow = row;
    sh.getRange(row, 1, 1, 7).setValues(dmHeaders).setFontWeight("bold").setBackground("#15803d").setFontColor("#ffffff").setHorizontalAlignment("center");
    row++;

    const uniqueModels = [...new Set(bList.map(d => `${d.merk || ""} ${d.tipe || ""}`.trim()).filter(Boolean))].sort();

    if (uniqueModels.length === 0) {
      sh.getRange(row, 1, 1, 7).merge().setValue(`-- Tidak ada unit display di Cabang ${bName} --`).setHorizontalAlignment("center").setFontStyle("italic").setFontColor("#94a3b8");
      applyTableBorder(sh.getRange(headerRow, 1, 2, 7));
      row += 2;
    } else {
      const dmFormulas = uniqueModels.map((m, idx) => {
        const curR = row + idx;
        return [
          bName,
          m,
          `=COUNTIFS('Master Display'!$E:$E, "${bName}", 'Master Display'!$D:$D, "<"&$D$1, 'Master Display'!$L:$L, "Ready", 'Master Display'!$H:$H, "*${m}*")`,
          `=COUNTIFS('Master Display'!$E:$E, "${bName}", 'Master Display'!$D:$D, ">="&$D$1, 'Master Display'!$D:$D, "<="&$F$1, 'Master Display'!$L:$L, "Ready", 'Master Display'!$H:$H, "*${m}*")`,
          `=COUNTIFS('Master Display'!$E:$E, "${bName}", 'Master Display'!$D:$D, ">="&$D$1, 'Master Display'!$D:$D, "<="&$F$1, 'Master Display'!$L:$L, "Terjual", 'Master Display'!$H:$H, "*${m}*")`,
          `=COUNTIFS('Master Display'!$E:$E, "${bName}", 'Master Display'!$D:$D, ">="&$D$1, 'Master Display'!$D:$D, "<="&$F$1, 'Master Display'!$L:$L, "Gudang", 'Master Display'!$H:$H, "*${m}*")`,
          `=SUM(C${curR}:F${curR})`
        ];
      });

      sh.getRange(row, 1, dmFormulas.length, 7).setFormulas(dmFormulas);
      sh.getRange(row, 1, dmFormulas.length, 1).setHorizontalAlignment("left");
      sh.getRange(row, 2, dmFormulas.length, 1).setHorizontalAlignment("left").setFontWeight("bold");
      sh.getRange(row, 3, dmFormulas.length, 5).setHorizontalAlignment("center");
      row += dmFormulas.length;

      // Baris Total Cabang dengan Rumus SUM
      const startR = row - dmFormulas.length;
      const endR = row - 1;
      sh.getRange(row, 1, 1, 2).merge().setValue(`TOTAL CABANG ${bName.toUpperCase()}`).setFontWeight("bold").setHorizontalAlignment("center").setBackground("#dcfce7").setFontColor("#166534");
      sh.getRange(row, 3).setFormula(`=SUM(C${startR}:C${endR})`);
      sh.getRange(row, 4).setFormula(`=SUM(D${startR}:D${endR})`);
      sh.getRange(row, 5).setFormula(`=SUM(E${startR}:E${endR})`);
      sh.getRange(row, 6).setFormula(`=SUM(F${startR}:F${endR})`);
      sh.getRange(row, 7).setFormula(`=SUM(G${startR}:G${endR})`);
      sh.getRange(row, 3, 1, 5).setFontWeight("bold").setHorizontalAlignment("center").setBackground("#dcfce7").setFontColor("#166534");

      applyTableBorder(sh.getRange(headerRow, 1, dmFormulas.length + 2, 7));
      row += 2;
    }
  });

  // ------------------------------------------------------------------------
  // TABEL 6. MONITORING INVENTARIS UNIT PENYEWAAN (KOLOM BERMASALAH)
  // ------------------------------------------------------------------------
  sh.getRange(row, 1, 1, 7).merge().setValue("6. MONITORING INVENTARIS UNIT PENYEWAAN").setFontWeight("bold").setBackground("#e2e8f0").setFontSize(10);
  row++;
  const smHeaders = [["Cabang", "Model Unit Penyewaan", "Ready (Siap Sewa)", "Sedang Disewa", "Digunakan Staf", "Bermasalah", "Total Unit"]];

  const allUnits = contents.allUnitPenyewaan || [];
  srvBranches.forEach(bName => {
    const bList = allUnits.filter(u => (u.cabang || "").toLowerCase().includes(bName.toLowerCase()) || (bName === "Monumen Emmy Saelan" && !u.cabang));
    const headerRow = row;
    sh.getRange(row, 1, 1, 7).setValues(smHeaders).setFontWeight("bold").setBackground("#16a34a").setFontColor("#ffffff").setHorizontalAlignment("center");
    row++;

    const uniqueModels = [...new Set(bList.map(u => `${u.merk || ""} ${u.tipe || ""}`.trim()).filter(Boolean))].sort();

    if (uniqueModels.length === 0) {
      sh.getRange(row, 1, 1, 7).merge().setValue(`-- Tidak ada unit penyewaan di Cabang ${bName} --`).setHorizontalAlignment("center").setFontStyle("italic").setFontColor("#94a3b8");
      applyTableBorder(sh.getRange(headerRow, 1, 2, 7));
      row += 2;
    } else {
      const smFormulas = uniqueModels.map((m, idx) => {
        const curR = row + idx;
        return [
          bName,
          m,
          `=COUNTIFS('Master Unit Penyewaan'!$D:$D, "${bName}", 'Master Unit Penyewaan'!$G:$G, "*${m}*", 'Master Unit Penyewaan'!$J:$J, "Tersedia")`,
          `=COUNTIFS('Master Unit Penyewaan'!$D:$D, "${bName}", 'Master Unit Penyewaan'!$G:$G, "*${m}*", 'Master Unit Penyewaan'!$J:$J, "Disewa")`,
          `=COUNTIFS('Master Unit Penyewaan'!$D:$D, "${bName}", 'Master Unit Penyewaan'!$G:$G, "*${m}*", 'Master Unit Penyewaan'!$J:$J, "Staf")`,
          `=COUNTIFS('Master Unit Penyewaan'!$D:$D, "${bName}", 'Master Unit Penyewaan'!$G:$G, "*${m}*", 'Master Unit Penyewaan'!$J:$J, "Maintenance") + COUNTIFS('Master Unit Penyewaan'!$D:$D, "${bName}", 'Master Unit Penyewaan'!$G:$G, "*${m}*", 'Master Unit Penyewaan'!$J:$J, "Rusak") + COUNTIFS('Master Unit Penyewaan'!$D:$D, "${bName}", 'Master Unit Penyewaan'!$G:$G, "*${m}*", 'Master Unit Penyewaan'!$J:$J, "Hilang")`,
          `=SUM(C${curR}:F${curR})`
        ];
      });

      sh.getRange(row, 1, smFormulas.length, 7).setFormulas(smFormulas);
      sh.getRange(row, 1, smFormulas.length, 1).setHorizontalAlignment("left");
      sh.getRange(row, 2, smFormulas.length, 1).setHorizontalAlignment("left").setFontWeight("bold");
      sh.getRange(row, 3, smFormulas.length, 5).setHorizontalAlignment("center");
      row += smFormulas.length;

      const startR = row - smFormulas.length;
      const endR = row - 1;
      sh.getRange(row, 1, 1, 2).merge().setValue(`TOTAL CABANG ${bName.toUpperCase()}`).setFontWeight("bold").setHorizontalAlignment("center").setBackground("#dcfce7").setFontColor("#166534");
      sh.getRange(row, 3).setFormula(`=SUM(C${startR}:C${endR})`);
      sh.getRange(row, 4).setFormula(`=SUM(D${startR}:D${endR})`);
      sh.getRange(row, 5).setFormula(`=SUM(E${startR}:E${endR})`);
      sh.getRange(row, 6).setFormula(`=SUM(F${startR}:F${endR})`);
      sh.getRange(row, 7).setFormula(`=SUM(G${startR}:G${endR})`);
      sh.getRange(row, 3, 1, 5).setFontWeight("bold").setHorizontalAlignment("center").setBackground("#dcfce7").setFontColor("#166534");

      applyTableBorder(sh.getRange(headerRow, 1, smFormulas.length + 2, 7));
      row += 2;
    }
  });

  // ------------------------------------------------------------------------
  // TABEL 7. KETERSEDIAAN ASET UNIT PENYEWAAN & DISPLAY (KOLOM BERMASALAH)
  // ------------------------------------------------------------------------
  sh.getRange(row, 1, 1, 8).merge().setValue("7. KETERSEDIAAN ASET UNIT PENYEWAAN & DISPLAY").setFontWeight("bold").setBackground("#e2e8f0").setFontSize(10);
  row++;
  sh.getRange(row, 1, 1, 8).setValues([["Cabang", "Penyewaan: Ready", "Penyewaan: Disewa", "Penyewaan: Staf", "Penyewaan: Bermasalah", "Display: Ready", "Display: Terjual", "Display: Bermasalah"]])
    .setFontWeight("bold").setBackground("#14532d").setFontColor("#ffffff").setHorizontalAlignment("center");
  row++;

  const asetFormulas = srvBranches.map(b => [
    b,
    `=COUNTIFS('Master Unit Penyewaan'!$D:$D, "${b}", 'Master Unit Penyewaan'!$J:$J, "Tersedia")`,
    `=COUNTIFS('Master Unit Penyewaan'!$D:$D, "${b}", 'Master Unit Penyewaan'!$J:$J, "Disewa")`,
    `=COUNTIFS('Master Unit Penyewaan'!$D:$D, "${b}", 'Master Unit Penyewaan'!$J:$J, "Staf")`,
    `=COUNTIFS('Master Unit Penyewaan'!$D:$D, "${b}", 'Master Unit Penyewaan'!$J:$J, "Maintenance") + COUNTIFS('Master Unit Penyewaan'!$D:$D, "${b}", 'Master Unit Penyewaan'!$J:$J, "Rusak") + COUNTIFS('Master Unit Penyewaan'!$D:$D, "${b}", 'Master Unit Penyewaan'!$J:$J, "Hilang")`,
    `=COUNTIFS('Master Display'!$E:$E, "${b}", 'Master Display'!$L:$L, "Ready")`,
    `=COUNTIFS('Master Display'!$E:$E, "${b}", 'Master Display'!$L:$L, "Terjual")`,
    `=COUNTIFS('Master Display'!$E:$E, "${b}", 'Master Display'!$L:$L, "Gudang")`
  ]);

  sh.getRange(row, 1, asetFormulas.length, 8).setFormulas(asetFormulas);
  sh.getRange(row, 1, asetFormulas.length, 1).setHorizontalAlignment("left");
  sh.getRange(row, 2, asetFormulas.length, 7).setHorizontalAlignment("center");
  applyTableBorder(sh.getRange(row - 1, 1, asetFormulas.length + 1, 8));
  row += asetFormulas.length + 2;

  // ------------------------------------------------------------------------
  // TABEL 8. MONITORING PROYEK INSTALASI CCTV (DENGAN TIM TEKNISI)
  // ------------------------------------------------------------------------
  sh.getRange(row, 1, 1, 6).merge().setValue("8. MONITORING PROYEK INSTALASI CCTV").setFontWeight("bold").setBackground("#e2e8f0").setFontSize(10);
  row++;
  sh.getRange(row, 1, 1, 6).setValues([["Cabang", "Tahap Survei", "Sedang Pengerjaan", "Selesai / Serah Terima", "Total Kamera", "Total Proyek"]])
    .setFontWeight("bold").setBackground("#2563eb").setFontColor("#ffffff").setHorizontalAlignment("center");
  row++;

  const cctvFormulas = srvBranches.map(b => [
    b,
    `=COUNTIFS('Master CCTV'!$B:$B, ">="&$D$1, 'Master CCTV'!$B:$B, "<="&$F$1, 'Master CCTV'!$D:$D, "${b}", 'Master CCTV'!$J:$J, "Survei")`,
    `=COUNTIFS('Master CCTV'!$B:$B, ">="&$D$1, 'Master CCTV'!$B:$B, "<="&$F$1, 'Master CCTV'!$D:$D, "${b}", 'Master CCTV'!$J:$J, "Pengerjaan")`,
    `=COUNTIFS('Master CCTV'!$B:$B, ">="&$D$1, 'Master CCTV'!$B:$B, "<="&$F$1, 'Master CCTV'!$D:$D, "${b}", 'Master CCTV'!$J:$J, "Selesai*")`,
    `=SUMIFS('Master CCTV'!$G:$G, 'Master CCTV'!$B:$B, ">="&$D$1, 'Master CCTV'!$B:$B, "<="&$F$1, 'Master CCTV'!$D:$D, "${b}")`,
    `=COUNTIFS('Master CCTV'!$B:$B, ">="&$D$1, 'Master CCTV'!$B:$B, "<="&$F$1, 'Master CCTV'!$D:$D, "${b}")`
  ]);

  sh.getRange(row, 1, cctvFormulas.length, 6).setFormulas(cctvFormulas);
  sh.getRange(row, 1, cctvFormulas.length, 1).setHorizontalAlignment("left");
  sh.getRange(row, 2, cctvFormulas.length, 5).setHorizontalAlignment("center");
  applyTableBorder(sh.getRange(row - 1, 1, cctvFormulas.length + 1, 6));
  row += cctvFormulas.length + 2;

  // ------------------------------------------------------------------------
  // TABEL 9. REKAPITULASI MEREK LAPTOP SERVISAN
  // ------------------------------------------------------------------------
  sh.getRange(row, 1, 1, 3).merge().setValue("9. REKAPITULASI MEREK LAPTOP / PERANGKAT SERVISAN").setFontWeight("bold").setBackground("#e2e8f0").setFontSize(10);
  row++;
  sh.getRange(row, 1, 1, 3).setValues([["Cabang", "Merek Laptop", "Total Unit"]])
    .setFontWeight("bold").setBackground("#0284c7").setFontColor("#ffffff").setHorizontalAlignment("center");
  row++;

  const brandsList = ["Lenovo", "Asus", "HP", "Acer", "Dell", "Apple", "MSI"];
  const brandFormulas = [];
  srvBranches.forEach(b => {
    brandsList.forEach(br => {
      brandFormulas.push([
        b,
        br,
        `=COUNTIFS('Master Log Servis'!$C:$C, ">="&$D$1, 'Master Log Servis'!$C:$C, "<="&$F$1, 'Master Log Servis'!$E:$E, "${b}", 'Master Log Servis'!$H:$H, "*${br}*")`
      ]);
    });
  });

  sh.getRange(row, 1, brandFormulas.length, 3).setFormulas(brandFormulas);
  sh.getRange(row, 1, brandFormulas.length, 1).setHorizontalAlignment("left");
  sh.getRange(row, 2, brandFormulas.length, 1).setHorizontalAlignment("left").setFontWeight("bold");
  sh.getRange(row, 3, brandFormulas.length, 1).setHorizontalAlignment("center");
  applyTableBorder(sh.getRange(row - 1, 1, brandFormulas.length + 1, 3));

  sh.autoResizeColumns(1, 10);
}

// ==========================================================================
// BUILDER SISTEM LAMA (TETAP DIJAGA UTUH AGAR BULANAN & DISPLAY LAMA NORMAL)
// ==========================================================================

function buildSheetRingkasan(sh, data, period) {
  if (!data) return;
  sh.setTabColor("#0891b2");
  sh.getRange("A1:I1").merge().setValue(`RINGKASAN OPERASIONAL TOKO — PERIODE: ${period.toUpperCase()}`)
    .setFontWeight("bold").setFontSize(12).setBackground("#0f172a").setFontColor("#ffffff").setHorizontalAlignment("center");
  sh.getRange("A2:I2").merge().setValue(`Waktu Sinkronisasi: ${new Date().toLocaleString("id-ID")}`)
    .setFontSize(9).setFontStyle("italic").setFontColor("#64748b").setHorizontalAlignment("center");

  let row = 4;
  sh.getRange(row, 1, 1, 7).merge().setValue("1. MONITORING SERVISAN TOKO").setFontWeight("bold").setBackground("#e2e8f0").setFontSize(10);
  row++;
  const sHeaders = [["Cabang", "Antrean", "Proses", "Oper Vendor", "Tunggu Konfirmasi", "Selesai", "Cancel"]];
  sh.getRange(row, 1, 1, 7).setValues(sHeaders).setFontWeight("bold").setBackground("#0891b2").setFontColor("#ffffff").setHorizontalAlignment("center");
  row++;
  const sRows = (data.servicesBreakdown || []).map(r => [r.cabang, r.antrean, r.proses, r.vendor, r.konfirmasi, r.selesai, r.cancel]);
  if (sRows.length > 0) {
    sh.getRange(row, 1, sRows.length, 7).setValues(sRows).setHorizontalAlignment("center");
    applyTableBorder(sh.getRange(row - 1, 1, sRows.length + 1, 7));
    sh.getRange(row, 1, sRows.length, 1).setHorizontalAlignment("left");
    row += sRows.length + 2;
  }
  sh.autoResizeColumns(1, 9);
}

function buildSheetServices(sh, servicesList, carryOverList, period) {
  if (!servicesList) return;
  sh.setTabColor("#2563eb");
  let row = 1;
  sh.getRange(row, 1, 1, 11).merge().setValue(`DAFTAR SERVISAN TOKO — PERIODE: ${period.toUpperCase()}`)
    .setFontWeight("bold").setFontSize(11).setBackground("#0f172a").setFontColor("#ffffff").setHorizontalAlignment("center");
  row += 2;
  const h1 = [["No", "No. Referensi", "Tanggal Masuk", "Cabang", "Nama Pelanggan", "No. WhatsApp", "Perangkat / Tipe", "Keluhan Kerusakan", "Tindakan Teknisi", "Teknisi", "Status Servis"]];
  sh.getRange(row, 1, 1, 11).setValues(h1).setFontWeight("bold").setBackground("#0284c7").setFontColor("#ffffff").setHorizontalAlignment("center");
  row++;
  if (servicesList.length === 0) {
    sh.getRange(row, 1, 1, 11).merge().setValue("-- Tidak ada servisan pada periode ini --").setHorizontalAlignment("center").setFontStyle("italic").setFontColor("#94a3b8");
  } else {
    const r1 = servicesList.map((s, idx) => [
      idx + 1, s.no_ref || "-", s.tanggal || "-", s.cabang || "-", s.pelanggan || "-", s.no_wa || "-",
      s.perangkat || "-", s.kerusakan || "-", s.tindakan_teknisi || "-", s.teknisi || "Belum Ditentukan", s.status || "Antrean"
    ]);
    sh.getRange(row, 1, r1.length, 11).setValues(r1);
    applyTableBorder(sh.getRange(row - 1, 1, r1.length + 1, 11));
  }
  sh.autoResizeColumns(1, 11);
}

function buildSheetPenyewaan(sh, sewaList, readyUnitsList, period) {
  if (!sewaList) return;
  sh.setTabColor("#ea580c");
  let row = 1;
  sh.getRange(row, 1, 1, 10).merge().setValue(`TRANSAKSI PENYEWAAN & UNIT READY — PERIODE: ${period.toUpperCase()}`)
    .setFontWeight("bold").setFontSize(11).setBackground("#0f172a").setFontColor("#ffffff").setHorizontalAlignment("center");
  row += 2;
  const sewaHeaders = [["No", "Tanggal Input", "Cabang", "Nama Penyewa", "No. WhatsApp", "Unit & SN", "Tgl Mulai", "Tgl Selesai", "Tanggal Perpanjangan", "Status Sewa"]];
  sh.getRange(row, 1, 1, 10).setValues(sewaHeaders).setFontWeight("bold").setBackground("#d97706").setFontColor("#ffffff").setHorizontalAlignment("center");
  row++;
  if (sewaList.length > 0) {
    const sRows = sewaList.map((s, idx) => [
      idx + 1, s.tanggal || "-", s.cabang || "-", s.penyewa || "-", s.no_wa || "-", s.unit || "-", s.tgl_mulai || "-", s.tgl_selesai || "-", parseToDateObj(s.tgl_perpanjangan), s.status || "Proses"
    ]);
    sh.getRange(row, 1, sRows.length, 10).setValues(sRows);
    applyTableBorder(sh.getRange(row - 1, 1, sRows.length + 1, 10));
    sh.getRange(row, 9, sRows.length, 1).setNumberFormat("dd/mm/yyyy").setHorizontalAlignment("center");
  }
  sh.autoResizeColumns(1, 10);
}

function buildSheetDisplay(sh, displayList, period) {
  if (!displayList) return;
  sh.setTabColor("#7c3aed");
  sh.getRange("A1:K1").merge().setValue(`DAFTAR UNIT DISPLAY — PERIODE: ${period.toUpperCase()}`)
    .setFontWeight("bold").setFontSize(12).setBackground("#3b0764").setFontColor("#ffffff").setHorizontalAlignment("center");
  const headers = [["No", "Kode", "Tanggal Masuk", "Tanggal Selesai Cek", "Cabang", "Teknisi", "Merk & Tipe Unit", "Serial Number (SN)", "Spesifikasi Ringkas", "Status Display", "Catatan"]];
  sh.getRange("A3:K3").setValues(headers).setFontWeight("bold").setBackground("#9333ea").setFontColor("#ffffff").setHorizontalAlignment("center");
  if (displayList.length > 0) {
    const rows = displayList.map((d, idx) => [
      idx + 1, d.kode || "#-", d.tanggal || "-", d.tgl_selesai_cek || "-", d.cabang || "-", d.teknisi || "-",
      `${d.merk || ""} ${d.tipe || ""}`.trim() || "-", d.sn || "Tanpa SN", d.spek_singkat || "-", d.status || "Ready", d.catatan || "-"
    ]);
    sh.getRange(4, 1, rows.length, 11).setValues(rows);
    applyTableBorder(sh.getRange(3, 1, rows.length + 1, 11));
  }
  sh.autoResizeColumns(1, 11);
}

function buildSheetRingkasanDisplay(sh, data) {
  if (!data) return;
  sh.setTabColor("#9333ea");
  sh.getRange("A1:E1").merge().setValue("RINGKASAN & REKAPITULASI LAPTOP DISPLAY (ETALASE)")
    .setFontWeight("bold").setFontSize(12).setBackground("#3b0764").setFontColor("#ffffff").setHorizontalAlignment("center");
  let row = 4;
  sh.getRange(row, 1, 1, 5).merge().setValue("1. REKAPITULASI STOK PER CABANG").setFontWeight("bold").setBackground("#f3e8ff").setFontSize(10);
  row++;
  const bHeaders = [["Cabang", "Total Unit", "Ready di Etalase", "Sudah Terjual", "Ditarik Gudang (Off)"]];
  sh.getRange(row, 1, 1, 5).setValues(bHeaders).setFontWeight("bold").setBackground("#7c3aed").setFontColor("#ffffff").setHorizontalAlignment("center");
  row++;
  const bRows = (data.branchSummary || []).map(r => [r.cabang, r.total, r.ready, r.terjual, r.gudang]);
  if (bRows.length > 0) {
    sh.getRange(row, 1, bRows.length, 5).setValues(bRows);
    applyTableBorder(sh.getRange(row - 1, 1, bRows.length + 1, 5));
  }
  sh.autoResizeColumns(1, 5);
}

function buildSheetDisplayGeneric(sh, displayList, titleText, headerBgDark, headerBgMain) {
  if (!displayList) return;
  sh.setTabColor(headerBgMain);
  sh.getRange("A1:K1").merge().setValue(titleText)
    .setFontWeight("bold").setFontSize(12).setBackground(headerBgDark).setFontColor("#ffffff").setHorizontalAlignment("center");
  const headers = [["No", "Kode", "Tanggal Masuk", "Tanggal Selesai Cek", "Cabang", "Teknisi", "Merk & Tipe Unit", "Serial Number (SN)", "Spesifikasi Ringkas", "Status Display", "Catatan"]];
  sh.getRange("A3:K3").setValues(headers).setFontWeight("bold").setBackground(headerBgMain).setFontColor("#ffffff").setHorizontalAlignment("center");
  if (displayList.length > 0) {
    const rows = displayList.map((d, idx) => [
      idx + 1, d.kode || "#-", d.tanggal || "-", d.tgl_selesai_cek || "-", d.cabang || "-", d.teknisi || "-",
      `${d.merk || ""} ${d.tipe || ""}`.trim() || "-", d.sn || "Tanpa SN", d.spek_singkat || "-", d.status || "Ready", d.catatan || "-"
    ]);
    sh.getRange(4, 1, rows.length, 11).setValues(rows);
    applyTableBorder(sh.getRange(3, 1, rows.length + 1, 11));
  }
  sh.autoResizeColumns(1, 11);
}
