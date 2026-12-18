/* =====================================================================
   Pure data rules for the consolidated operational report.
   This module reads the live portal snapshot and never writes to Firebase.
   ===================================================================== */

const UNKNOWN_BRANCH = 'Cabang Tidak Diketahui';
const RENTAL_ACTIVE_STATUSES = new Set(['Proses', 'Perpanjangan']);
const UNIT_ACTIVE_STATUSES = new Set(['Disewa', 'Tersedia', 'Staf', 'Maintenance']);
const UNIT_INACTIVE_STATUSES = new Set(['Terjual', 'Hilang/Disesuaikan']);
const UNIT_STATUSES = ['Disewa', 'Tersedia', 'Staf', 'Maintenance', 'Terjual', 'Hilang/Disesuaikan'];
const SERVICE_STATUSES = ['Antrean', 'Proses', 'Oper Vendor', 'Tunggu Konfirmasi', 'Selesai', 'Cancel'];

function normalizeText(value) {
    return String(value ?? '').trim().replace(/\s+/g, ' ');
}

function normalizeBranch(value) {
    const clean = normalizeText(value);
    const key = clean.toLowerCase();
    if (!clean) return UNKNOWN_BRANCH;
    if (key === 'monumen' || key === 'monumen emmy saelan') return 'Monumen Emmy Saelan';
    if (key === 'perintis') return 'Perintis';
    return clean;
}

function normalizeStatus(value) {
    const clean = normalizeText(value);
    const key = clean.toLowerCase();
    if (!clean) return 'Status Kosong';
    if (key === 'cancel' || key === 'cancelled' || key === 'canceled' || key === 'dibatalkan') return 'Cancel';
    if (key === 'selesai') return 'Selesai';
    if (key === 'proses' || key === 'process') return 'Proses';
    if (key === 'oper vendor' || key === 'vendor') return 'Oper Vendor';
    if (key === 'tunggu konfirmasi' || key === 'menunggu konfirmasi') return 'Tunggu Konfirmasi';
    if (key === 'antrean' || key === 'antrian') return 'Antrean';
    if (key === 'disewa') return 'Disewa';
    if (key === 'tersedia' || key === 'ready') return 'Tersedia';
    if (key === 'staf' || key === 'staff') return 'Staf';
    if (key === 'maintenance' || key === 'maintanance') return 'Maintenance';
    if (key === 'terjual') return 'Terjual';
    if (key === 'hilang' || key === 'hilang/disesuaikan' || key === 'hilang / disesuaikan') return 'Hilang/Disesuaikan';
    if (key === 'perpanjangan') return 'Perpanjangan';
    if (key === 'gudang') return 'Gudang';
    return clean;
}

function toIsoDate(value) {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
    }
    const text = normalizeText(value);
    if (!text) return '';
    let year, month, day;
    let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (match) [, year, month, day] = match;
    else {
        match = text.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
        if (!match) return '';
        [, day, month, year] = match;
    }
    const y = Number(year), m = Number(month), d = Number(day);
    const candidate = new Date(Date.UTC(y, m - 1, d));
    if (candidate.getUTCFullYear() !== y || candidate.getUTCMonth() !== m - 1 || candidate.getUTCDate() !== d) return '';
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function formatDateId(value) {
    const iso = toIsoDate(value);
    if (!iso) return '-';
    const [year, month, day] = iso.split('-');
    return `${day}/${month}/${year}`;
}

function inRange(value, startIso, endIso) {
    const iso = toIsoDate(value);
    return !!iso && iso >= startIso && iso <= endIso;
}

function statusFor(row) {
    return normalizeStatus(row?.status);
}

function branchFor(row) {
    return normalizeBranch(row?.cabang || row?.branch);
}

function rowsForBranch(rows, selectedBranch) {
    if (!selectedBranch) return rows;
    const selected = normalizeBranch(selectedBranch);
    return rows.filter(row => branchFor(row) === selected);
}

function recordKey(row, module, index) {
    return String(row?._firebaseKey || row?.no_ref || `${module}:${row?.id ?? index}`);
}

function countUnits(transaction) {
    if (Array.isArray(transaction?.unit_items)) return transaction.unit_items.length;
    if (Array.isArray(transaction?._linkedLaptopKeys)) return transaction._linkedLaptopKeys.length;
    const text = String(transaction?.unit || '');
    const snCount = (text.match(/\[SN:/gi) || []).length;
    if (snCount) return snCount;
    return text.split(/[,;\n]+/).map(part => part.trim()).filter(Boolean).length;
}

function numericValue(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    const cleaned = String(value ?? '').replace(/[^0-9-]/g, '');
    const number = Number(cleaned);
    return Number.isFinite(number) ? number : 0;
}

function countBy(rows, mapper) {
    const counts = new Map();
    rows.forEach(row => {
        const key = mapper(row) || 'Lainnya';
        counts.set(key, (counts.get(key) || 0) + 1);
    });
    return counts;
}

function mapRows(map, labelName, countName) {
    return [...map.entries()]
        .sort((a, b) => a[0].localeCompare(b[0], 'id'))
        .map(([label, count]) => ({ [labelName]: label, [countName]: count }));
}

function groupByBranch(rows, getUnits = () => 1) {
    const groups = new Map();
    rows.forEach(row => {
        const branch = branchFor(row);
        const current = groups.get(branch) || { branch, records: 0, units: 0 };
        current.records += 1;
        current.units += getUnits(row);
        groups.set(branch, current);
    });
    return [...groups.values()].sort((a, b) => a.branch.localeCompare(b.branch, 'id'));
}

function addValidation(checks, label, actual, expected, details = '') {
    const passed = actual === expected;
    checks.push({ label, passed, actual, expected, details: passed ? '' : details });
}

function makeServiceData(sourceRows, startIso, endIso, errors, warnings) {
    const inputRows = sourceRows.filter(row => {
        const date = toIsoDate(row?.tanggal);
        if (!date) {
            errors.push(`Servisan ${row?.no_ref || `ID ${row?.id ?? '-'}`} tidak memiliki tanggal masuk yang valid.`);
            return false;
        }
        return true;
    });

    const newTickets = inputRows.filter(row => inRange(row.tanggal, startIso, endIso));
    const oldTickets = inputRows.filter(row => {
        const entered = toIsoDate(row.tanggal);
        const completed = toIsoDate(row.tgl_selesai);
        const currentStatus = statusFor(row);
        const completedDuringRange = entered < startIso && completed && completed >= startIso && completed <= endIso;
        const stillOpenAtCutoff = entered < startIso && entered <= endIso && currentStatus !== 'Cancel' && (!completed || completed > endIso);
        return !!(completedDuringRange || stillOpenAtCutoff);
    });

    const byKey = new Map();
    [...newTickets, ...oldTickets].forEach((row, index) => byKey.set(recordKey(row, 'services', index), row));
    const monitoring = [...byKey.values()];
    const completed = inputRows.filter(row => inRange(row.tgl_selesai, startIso, endIso));

    inputRows.forEach(row => {
        if (statusFor(row) === 'Selesai' && !toIsoDate(row.tgl_selesai)) {
            errors.push(`Servisan ${row?.no_ref || `ID ${row?.id ?? '-'}`} berstatus Selesai tetapi tanggal selesai kosong/tidak valid.`);
        }
    });
    monitoring.forEach(row => {
        if (branchFor(row) === UNKNOWN_BRANCH) errors.push(`Servisan ${row?.no_ref || `ID ${row?.id ?? '-'}`} tidak memiliki cabang.`);
    });

    const statusCounts = countBy(newTickets, statusFor);
    const knownStatuses = [...SERVICE_STATUSES, ...[...statusCounts.keys()].filter(status => !SERVICE_STATUSES.includes(status))];
    const statusRows = knownStatuses.map(status => ({ Status: status, Tiket: statusCounts.get(status) || 0 }));

    const techGroups = new Map();
    monitoring.forEach(row => {
        const name = normalizeText(row.teknisi);
        if (!name || name.toLowerCase() === 'belum ditentukan') return;
        const group = techGroups.get(name) || { 'Teknisi PJ': name, 'Total Tugas': 0, Selesai: 0, Proses: 0, Cancel: 0, 'Oper Vendor': 0, 'Tunggu Konfirmasi': 0, 'Status Lain': 0 };
        group['Total Tugas'] += 1;
        const status = statusFor(row);
        if (Object.prototype.hasOwnProperty.call(group, status)) group[status] += 1;
        else group['Status Lain'] += 1;
        techGroups.set(name, group);
    });
    const technicianRows = [...techGroups.values()].sort((a, b) => a['Teknisi PJ'].localeCompare(b['Teknisi PJ'], 'id'));
    const assignedCount = monitoring.filter(row => {
        const name = normalizeText(row.teknisi).toLowerCase();
        return !!name && name !== 'belum ditentukan';
    }).length;
    const technicianTaskTotal = technicianRows.reduce((sum, row) => sum + row['Total Tugas'], 0);

    const detailRows = monitoring
        .slice()
        .sort((a, b) => (toIsoDate(a.tanggal) || '').localeCompare(toIsoDate(b.tanggal) || ''))
        .map((row, index) => ({
            'Nomor': index + 1,
            'No. Referensi': row.no_ref || `SRV/Legacy/#${row.id ?? '-'}`,
            'Nama Pelanggan': row.pelanggan || '-',
            'Cabang': branchFor(row),
            'Tanggal Masuk': formatDateId(row.tanggal),
            'Tanggal Selesai': formatDateId(row.tgl_selesai),
            'Perangkat/Tipe': row.perangkat || '-',
            'Keluhan/Kerusakan': row.kerusakan || '-',
            'Tindakan Teknisi': row.tindakan_teknisi || '-',
            'Status Servis': statusFor(row),
            'Teknisi PJ': row.teknisi || 'Belum Ditentukan'
        }));

    return {
        newTickets,
        oldTickets,
        monitoring,
        completed,
        statusRows,
        technicianRows,
        detailRows,
        byBranch: groupByBranch(monitoring),
        newByBranch: groupByBranch(newTickets),
        completedByBranch: groupByBranch(completed),
        assignedCount,
        technicianTaskTotal
    };
}

function effectiveRentalEndAsOf(transaction, cutoffIso, warnings) {
    const history = Array.isArray(transaction?.riwayat_perpanjangan) ? transaction.riwayat_perpanjangan : [];
    if (!history.length) return toIsoDate(transaction?.tgl_selesai);

    const sortedHistory = history.map(entry => ({
        ...entry,
        processIso: toIsoDate(entry?.tanggal_proses),
        fromIso: toIsoDate(entry?.dari_tgl),
        toIso: toIsoDate(entry?.sampai_tgl)
    })).filter(entry => entry.processIso).sort((a, b) => a.processIso.localeCompare(b.processIso));

    if (sortedHistory.length !== history.length) {
        warnings.push(`Riwayat perpanjangan transaksi ${transaction?.id ?? '-'} memiliki tanggal proses yang tidak valid; tanggal selesai terkini dipakai.`);
        return toIsoDate(transaction?.tgl_selesai);
    }
    const first = sortedHistory[0];
    let end = first.fromIso || toIsoDate(transaction?.tgl_selesai);
    sortedHistory.filter(entry => entry.processIso <= cutoffIso).forEach(entry => {
        if (entry.toIso) end = entry.toIso;
    });
    return end;
}

function makeRentalData(sourceRows, startIso, endIso, errors, warnings) {
    const transactions = sourceRows;
    const inputDates = new Map();
    transactions.forEach(row => {
        const inputDate = toIsoDate(row?.tanggal);
        if (inputDate) inputDates.set(recordKey(row, 'penyewaan', inputDates.size), inputDate);
    });
    const newTransactions = transactions.filter(row => inRange(row?.tanggal, startIso, endIso));
    transactions.forEach(row => {
        if (!toIsoDate(row?.tanggal)) warnings.push(`Tanggal input transaksi penyewaan ID ${row?.id ?? '-'} kosong/tidak valid; transaksi tidak masuk hitungan baru.`);
    });

    const extensions = [];
    transactions.forEach(row => {
        const history = Array.isArray(row?.riwayat_perpanjangan) ? row.riwayat_perpanjangan : [];
        history.forEach((event, eventIndex) => {
            if (inRange(event?.tanggal_proses, startIso, endIso)) {
                extensions.push({ transaction: row, event, eventIndex, units: countUnits(row) });
            }
        });
        if (statusFor(row) === 'Perpanjangan' && history.length === 0) {
            warnings.push(`Penyewaan ID ${row?.id ?? '-'} berstatus Perpanjangan tetapi tidak memiliki riwayat bertanggal; tidak dihitung sebagai aktivitas perpanjangan periode.`);
        }
    });

    const relevant = new Map();
    [...newTransactions, ...extensions.map(item => item.transaction)].forEach((row, index) => relevant.set(recordKey(row, 'penyewaan', index), row));
    const transactionRows = [...relevant.values()].map((row, index) => {
        const rowExtensions = extensions.filter(entry => entry.transaction === row);
        return {
            'Nomor': index + 1,
            'Nama Pelanggan': row.penyewa || '-',
            'Cabang': branchFor(row),
            'Tanggal Input': formatDateId(row.tanggal),
            'Tanggal Mulai': formatDateId(row.tgl_mulai),
            'Tanggal Selesai': formatDateId(row.tgl_selesai),
            'Unit Disewa': row.unit || (Array.isArray(row.unit_items) ? row.unit_items.map(unit => unit.nama || '-').join(', ') : '-'),
            'Jumlah Unit': countUnits(row),
            'Transaksi Baru Periode': inRange(row.tanggal, startIso, endIso) ? 'Ya' : 'Tidak',
            'Perpanjangan Periode': rowExtensions.length,
            'Status Sewa': statusFor(row)
        };
    });

    const active = [];
    const overdue = [];
    transactions.forEach(row => {
        const start = toIsoDate(row?.tgl_mulai);
        const endAsOf = effectiveRentalEndAsOf(row, endIso, warnings);
        const status = statusFor(row);
        if (!start || !endAsOf) return;
        if (start > endIso || status === 'Dibatalkan' || status === 'Cancel' || status === 'Selesai') return;
        const units = countUnits(row);
        const item = { transaction: row, units, endAsOf };
        if (start <= endIso && endAsOf >= endIso) active.push(item);
        else if (start <= endIso && endAsOf < endIso) overdue.push(item);
    });

    const invalidRelevant = [...newTransactions, ...extensions.map(item => item.transaction)];
    invalidRelevant.forEach(row => {
        if (branchFor(row) === UNKNOWN_BRANCH) errors.push(`Penyewaan ID ${row?.id ?? '-'} tidak memiliki cabang.`);
        if (countUnits(row) <= 0) errors.push(`Penyewaan ID ${row?.id ?? '-'} tidak memiliki jumlah unit yang dapat dihitung.`);
    });

    const unitTotal = rows => rows.reduce((sum, row) => sum + countUnits(row), 0);
    const extensionUnitTotal = extensions.reduce((sum, entry) => sum + entry.units, 0);
    const activityTransactions = newTransactions.length + extensions.length;
    const activityUnits = unitTotal(newTransactions) + extensionUnitTotal;
    const byBranchMap = new Map();
    const touch = branch => {
        if (!byBranchMap.has(branch)) byBranchMap.set(branch, { 'Cabang': branch, 'Transaksi Baru': 0, 'Unit Baru': 0, 'Perpanjangan': 0, 'Unit Perpanjangan': 0, 'Total Aktivitas': 0, 'Total Unit Aktivitas': 0 });
        return byBranchMap.get(branch);
    };
    newTransactions.forEach(row => {
        const group = touch(branchFor(row));
        group['Transaksi Baru'] += 1;
        group['Unit Baru'] += countUnits(row);
        group['Total Aktivitas'] += 1;
        group['Total Unit Aktivitas'] += countUnits(row);
    });
    extensions.forEach(entry => {
        const group = touch(branchFor(entry.transaction));
        group['Perpanjangan'] += 1;
        group['Unit Perpanjangan'] += entry.units;
        group['Total Aktivitas'] += 1;
        group['Total Unit Aktivitas'] += entry.units;
    });

    const activeRows = active.map(item => ({
        'No. Referensi': item.transaction.no_ref || `SEWA/#${item.transaction.id ?? '-'}`,
        'Penyewa': item.transaction.penyewa || '-',
        'Cabang': branchFor(item.transaction),
        'Tanggal Input': formatDateId(item.transaction.tanggal),
        'Tanggal Mulai': formatDateId(item.transaction.tgl_mulai),
        'Tanggal Selesai Efektif': formatDateId(item.endAsOf),
        'Unit': item.units,
        'Status': statusFor(item.transaction),
        'Catatan': toIsoDate(item.transaction.tanggal) > endIso ? 'Diinput setelah periode; masa sewa sudah dimulai.' : '-'
    }));
    const overdueRows = overdue.map(item => ({
        'No. Referensi': item.transaction.no_ref || `SEWA/#${item.transaction.id ?? '-'}`,
        'Penyewa': item.transaction.penyewa || '-',
        'Cabang': branchFor(item.transaction),
        'Tanggal Selesai Efektif': formatDateId(item.endAsOf),
        'Unit': item.units,
        'Status Terkini': statusFor(item.transaction),
        'Catatan': 'Masa sewa berakhir sebelum akhir periode; bukan posisi aktif.'
    }));

    return {
        newTransactions,
        extensions,
        activityTransactions,
        activityUnits,
        unitTotalNew: unitTotal(newTransactions),
        extensionUnitTotal,
        byBranch: [...byBranchMap.values()].sort((a, b) => a['Cabang'].localeCompare(b['Cabang'], 'id')),
        transactionRows,
        active,
        activeRows,
        overdue,
        overdueRows
    };
}

function makeUnitData(sourceRows, errors, warnings) {
    const rows = sourceRows;
    const statusCounts = new Map(UNIT_STATUSES.map(status => [status, 0]));
    const normalizedRows = rows.map(row => {
        const status = statusFor(row);
        statusCounts.set(status, (statusCounts.get(status) || 0) + 1);
        if (!UNIT_STATUSES.includes(status)) errors.push(`Unit ${row?.kode_toko || row?.sn || `ID ${row?.id ?? '-'}`} memiliki status aset tidak dikenal: ${status}.`);
        if (branchFor(row) === UNKNOWN_BRANCH) errors.push(`Unit ${row?.kode_toko || row?.sn || `ID ${row?.id ?? '-'}`} tidak memiliki cabang.`);
        if (!normalizeText(row?.merk) || !normalizeText(row?.tipe)) warnings.push(`Unit ${row?.kode_toko || row?.sn || `ID ${row?.id ?? '-'}`} belum memiliki merek atau tipe lengkap.`);
        return { source: row, status, branch: branchFor(row) };
    });
    const totalActive = normalizedRows.filter(row => UNIT_ACTIVE_STATUSES.has(row.status)).length;
    const totalInactive = normalizedRows.filter(row => UNIT_INACTIVE_STATUSES.has(row.status)).length;
    const totalOther = normalizedRows.length - totalActive - totalInactive;
    const activeRows = normalizedRows.filter(row => UNIT_ACTIVE_STATUSES.has(row.status));

    const byBranchMap = new Map();
    normalizedRows.forEach(row => {
        const group = byBranchMap.get(row.branch) || { 'Cabang': row.branch, ...Object.fromEntries(UNIT_STATUSES.map(status => [status, 0])), 'Total Catatan': 0, 'Inventaris Aktif': 0 };
        group[row.status] = (group[row.status] || 0) + 1;
        group['Total Catatan'] += 1;
        if (UNIT_ACTIVE_STATUSES.has(row.status)) group['Inventaris Aktif'] += 1;
        byBranchMap.set(row.branch, group);
    });

    const typeMap = new Map();
    activeRows.forEach(({ source, status, branch }) => {
        const brand = normalizeText(source.merk) || 'Merek Tidak Diketahui';
        const type = normalizeText(source.tipe) || 'Tipe Tidak Diketahui';
        const key = `${branch.toLowerCase()}|${brand.toLowerCase().replace(/\s+/g, ' ')}|${type.toLowerCase().replace(/\s+/g, ' ')}`;
        const group = typeMap.get(key) || { 'Merek': brand, 'Tipe': type, 'Cabang': branch, 'Disewa': 0, 'Tersedia': 0, 'Staf': 0, 'Maintenance': 0, 'Total Aktif': 0 };
        group[status] = (group[status] || 0) + 1;
        group['Total Aktif'] += 1;
        typeMap.set(key, group);
    });

    return {
        rows: normalizedRows,
        totalAll: rows.length,
        totalActive,
        totalInactive,
        totalOther,
        statusCounts,
        byBranch: [...byBranchMap.values()].sort((a, b) => a['Cabang'].localeCompare(b['Cabang'], 'id')),
        byType: [...typeMap.values()].sort((a, b) => `${a['Merek']} ${a['Tipe']} ${a['Cabang']}`.localeCompare(`${b['Merek']} ${b['Tipe']} ${b['Cabang']}`, 'id')),
        typeActiveTotal: [...typeMap.values()].reduce((sum, row) => sum + row['Total Aktif'], 0),
        activeBranchTotal: [...byBranchMap.values()].reduce((sum, row) => sum + row['Inventaris Aktif'], 0)
    };
}

function makeDisplayData(sourceRows, errors, warnings) {
    const statusCounts = new Map();
    const byBranchMap = new Map();
    const normalizedRows = sourceRows.map(row => {
        const status = normalizeText(row?.status) ? normalizeStatus(row.status) : 'Status Kosong';
        const branch = branchFor(row);
        statusCounts.set(status, (statusCounts.get(status) || 0) + 1);
        const group = byBranchMap.get(branch) || { 'Cabang': branch, 'Ready': 0, 'Gudang': 0, 'Terjual': 0, 'Status Lain': 0, 'Total Catatan': 0 };
        if (Object.prototype.hasOwnProperty.call(group, status)) group[status] += 1;
        else group['Status Lain'] += 1;
        group['Total Catatan'] += 1;
        byBranchMap.set(branch, group);
        if (!normalizeText(row?.status)) warnings.push(`Unit display ${row?.kode || `ID ${row?.id ?? '-'}`} tidak memiliki status; tidak dihitung sebagai Ready.`);
        if (branch === UNKNOWN_BRANCH) errors.push(`Unit display ${row?.kode || `ID ${row?.id ?? '-'}`} tidak memiliki cabang.`);
        return { source: row, status, branch };
    });
    const readyRows = normalizedRows.filter(row => row.status === 'Ready');
    const detailRows = normalizedRows.map(({ source, status, branch }, index) => ({
        'Nomor': index + 1,
        'Kode': source.kode || '-',
        'Tanggal Masuk': formatDateId(source.tanggal),
        'Merek': source.merk || '-',
        'Tipe': source.tipe || '-',
        'SN': source.sn || '-',
        'Cabang': branch,
        'Harga Jual': numericValue(source.harga_jual),
        'Status': status
    }));
    return {
        totalAll: sourceRows.length,
        totalReady: readyRows.length,
        statusCounts,
        byBranch: [...byBranchMap.values()].sort((a, b) => a['Cabang'].localeCompare(b['Cabang'], 'id')),
        detailRows,
        readyBranchTotal: [...byBranchMap.values()].reduce((sum, row) => sum + row.Ready, 0)
    };
}

function makeCctvData(sourceRows, startIso, endIso, errors, warnings) {
    const rows = sourceRows;
    rows.forEach(row => {
        if (!toIsoDate(row?.tanggal)) errors.push(`Proyek CCTV ${row?.klien || `ID ${row?.id ?? '-'}`} tidak memiliki tanggal masuk yang valid.`);
        if (branchFor(row) === UNKNOWN_BRANCH) errors.push(`Proyek CCTV ${row?.klien || `ID ${row?.id ?? '-'}`} tidak memiliki cabang.`);
        const cameras = numericValue(row?.jumlah_cctv);
        if (cameras < 0 || !Number.isFinite(cameras)) errors.push(`Jumlah kamera proyek CCTV ${row?.klien || `ID ${row?.id ?? '-'}`} tidak valid.`);
    });
    const newProjects = rows.filter(row => inRange(row.tanggal, startIso, endIso));
    const completedProjects = rows.filter(row => inRange(row.tanggal_selesai, startIso, endIso));
    const ongoingOverlapping = rows.filter(row => {
        const entered = toIsoDate(row.tanggal);
        const finished = toIsoDate(row.tanggal_selesai);
        const status = statusFor(row);
        return entered && entered <= endIso && status !== 'Selesai' && status !== 'Cancel' && (!finished || finished > endIso);
    });
    const monitorMap = new Map();
    [...newProjects, ...completedProjects, ...ongoingOverlapping].forEach((row, index) => monitorMap.set(recordKey(row, 'cctv', index), row));
    const monitoring = [...monitorMap.values()];
    const cameraTotal = list => list.reduce((sum, row) => sum + Math.max(0, numericValue(row.jumlah_cctv)), 0);
    const detailRows = monitoring.map((row, index) => ({
        'Nomor': index + 1,
        'Klien/Instansi': row.klien || '-',
        'Cabang': branchFor(row),
        'Tanggal Masuk': formatDateId(row.tanggal),
        'Tanggal Selesai': formatDateId(row.tanggal_selesai),
        'Lokasi': row.lokasi || '-',
        'Jumlah Kamera': numericValue(row.jumlah_cctv),
        'Teknisi': row.tim_teknisi || '-',
        'Keterangan': row.progres || '-',
        'Status': statusFor(row)
    }));
    const byBranchMap = new Map();
    monitoring.forEach(row => {
        const branch = branchFor(row);
        const group = byBranchMap.get(branch) || { 'Cabang': branch, 'Proyek Monitoring': 0, 'Kamera Monitoring': 0, 'Proyek Baru': 0, 'Kamera Baru': 0, 'Proyek Selesai': 0, 'Kamera Selesai': 0 };
        group['Proyek Monitoring'] += 1;
        group['Kamera Monitoring'] += Math.max(0, numericValue(row.jumlah_cctv));
        if (newProjects.includes(row)) {
            group['Proyek Baru'] += 1;
            group['Kamera Baru'] += Math.max(0, numericValue(row.jumlah_cctv));
        }
        if (completedProjects.includes(row)) {
            group['Proyek Selesai'] += 1;
            group['Kamera Selesai'] += Math.max(0, numericValue(row.jumlah_cctv));
        }
        byBranchMap.set(branch, group);
    });
    return {
        newProjects,
        completedProjects,
        monitoring,
        newCameras: cameraTotal(newProjects),
        completedCameras: cameraTotal(completedProjects),
        monitoringCameras: cameraTotal(monitoring),
        detailRows,
        byBranch: [...byBranchMap.values()].sort((a, b) => a['Cabang'].localeCompare(b['Cabang'], 'id')),
        branchProjectTotal: [...byBranchMap.values()].reduce((sum, row) => sum + row['Proyek Monitoring'], 0),
        branchCameraTotal: [...byBranchMap.values()].reduce((sum, row) => sum + row['Kamera Monitoring'], 0)
    };
}

export function buildOperationalReportData(sourceData, startValue, endValue, selectedBranch = '') {
    const startIso = toIsoDate(startValue);
    const endIso = toIsoDate(endValue);
    if (!startIso || !endIso || startIso > endIso) {
        return { meta: null, validation: { errors: ['Rentang tanggal tidak valid. Isi tanggal awal dan akhir, lalu pastikan tanggal awal tidak melewati tanggal akhir.'], warnings: [], checks: [] } };
    }
    const errors = [];
    const warnings = [];
    const branchFilter = normalizeText(selectedBranch);
    const filtered = node => rowsForBranch(Array.isArray(sourceData?.[node]) ? sourceData[node] : [], branchFilter);

    const services = makeServiceData(filtered('services'), startIso, endIso, errors, warnings);
    const rentals = makeRentalData(filtered('penyewaan'), startIso, endIso, errors, warnings);
    const units = makeUnitData(filtered('list_laptop'), errors, warnings);
    const displays = makeDisplayData(filtered('laptop_display'), errors, warnings);
    const cctv = makeCctvData(filtered('cctv'), startIso, endIso, errors, warnings);

    const checks = [];
    addValidation(checks, 'Servisan baru + lama = total monitoring', services.newTickets.length + services.oldTickets.length, services.monitoring.length, 'Ada servisan yang masuk dalam dua kelompok atau tidak masuk ke kelompok yang benar.');
    addValidation(checks, 'Jumlah status servisan baru = jumlah servisan baru', services.statusRows.reduce((sum, row) => sum + row.Tiket, 0), services.newTickets.length, 'Ada tiket baru yang tidak terhitung dalam rekap status.');
    addValidation(checks, 'Total tugas teknisi = tiket dengan Teknisi PJ', services.technicianTaskTotal, services.assignedCount, 'Pembagian tugas teknisi tidak sama dengan jumlah tiket yang memiliki Teknisi PJ.');
    addValidation(checks, 'Transaksi baru + aktivitas perpanjangan = aktivitas penyewaan', rentals.newTransactions.length + rentals.extensions.length, rentals.activityTransactions, 'Aktivitas penyewaan terduplikasi atau tidak terhitung.');
    addValidation(checks, 'Unit transaksi baru + unit perpanjangan = total unit aktivitas', rentals.unitTotalNew + rentals.extensionUnitTotal, rentals.activityUnits, 'Jumlah unit dalam transaksi penyewaan tidak seimbang.');
    addValidation(checks, 'Jumlah transaksi per cabang = total aktivitas penyewaan', rentals.byBranch.reduce((sum, row) => sum + row['Total Aktivitas'], 0), rentals.activityTransactions, 'Rekap transaksi per cabang tidak sama dengan total aktivitas.');
    addValidation(checks, 'Inventaris aktif = Disewa + Tersedia + Staf + Maintenance', ['Disewa', 'Tersedia', 'Staf', 'Maintenance'].reduce((sum, status) => sum + (units.statusCounts.get(status) || 0), 0), units.totalActive, 'Rumus inventaris aktif tidak seimbang.');
    addValidation(checks, 'Jumlah tipe unit aktif = total inventaris aktif', units.typeActiveTotal, units.totalActive, 'Pengelompokan merek dan tipe tidak mencakup seluruh inventaris aktif.');
    addValidation(checks, 'Unit Display Ready per cabang = total Display Ready', displays.readyBranchTotal, displays.totalReady, 'Rekap Ready per cabang tidak sama dengan total Display Ready.');
    addValidation(checks, 'Proyek CCTV per cabang = total proyek monitoring', cctv.branchProjectTotal, cctv.monitoring.length, 'Rekap proyek CCTV per cabang tidak seimbang.');
    addValidation(checks, 'Kamera CCTV per cabang = total kamera monitoring', cctv.branchCameraTotal, cctv.monitoringCameras, 'Rekap jumlah kamera CCTV per cabang tidak seimbang.');

    checks.filter(check => !check.passed).forEach(check => errors.push(`${check.label}: aktual ${check.actual}, seharusnya ${check.expected}. ${check.details}`));

    const snapshotDate = new Date();
    const meta = {
        startIso,
        endIso,
        start: formatDateId(startIso),
        end: formatDateId(endIso),
        branch: branchFilter ? normalizeBranch(branchFilter) : 'Semua Cabang',
        snapshotDate: formatDateId(snapshotDate),
        generatedAt: snapshotDate.toLocaleString('id-ID')
    };

    return {
        meta,
        services,
        rentals,
        units,
        displays,
        cctv,
        validation: { errors: [...new Set(errors)], warnings: [...new Set(warnings)], checks }
    };
}

export function getOperationalReportDiagnostics(report) {
    if (!report?.meta) return report?.validation || { errors: ['Data laporan tidak valid.'], warnings: [], checks: [] };
    return report.validation || { errors: [], warnings: [], checks: [] };
}
