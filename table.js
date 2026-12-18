/* ==========================================================================
   Teknisi Portal - table.js (Modul Tampilan Tabel, Paginasi & Modal Edit)
   ========================================================================== */
import { db, ref, update, remove } from './firebase-config.js';
import { tableHeaders, dataKeysMapping } from './templates.js';
import { parseDate, formatDateForInput } from './utils.js';

let activeBahanJasaTicketKey = ''; // Menyimpan kunci tiket aktif untuk penambahan bahan/jasa
window.editSelectedPenjualanItems = []; // Array temporer item terjual saat proses edit transaksi
window.activeSwapItemIndex = null; // Menyimpan index item yang sedang ingin ditukar
window.editOriginalPenjualanItems = []; // Menyimpan salinan item asli sebelum ditukar
window.editOriginalPenjualanTotal = 0; // Menyimpan total bayar awal untuk hitung selisih

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function parseFlexibleDate(dateStr) {
    if (!dateStr) return null;
    const cleanStr = dateStr.trim();
    
    const dmyMatch = cleanStr.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmyMatch) {
        return new Date(dmyMatch[3], dmyMatch[2] - 1, dmyMatch[1]);
    }
    
    const ymdMatch = cleanStr.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
    if (ymdMatch) {
        return new Date(ymdMatch[1], ymdMatch[2] - 1, ymdMatch[3]);
    }
    
    const timestamp = Date.parse(cleanStr);
    if (!isNaN(timestamp)) {
        return new Date(timestamp);
    }
    return null;
}
function parseLocalYmd(dateStr) {
    if (!dateStr) return null;
    const parts = String(dateStr).trim().split('-');
    if (parts.length !== 3) return null;
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

function calculateRentalMultiplier(tglMulaiStr, tglSelesaiStr, paket = 'Hari') {
    const start = parseLocalYmd(tglMulaiStr);
    const end = parseLocalYmd(tglSelesaiStr);
    if (!start || !end || end < start) {
        return { diffDays: 0, multiplier: 0, label: '0 Hari' };
    }

    let diffDays = Math.round((end - start) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) diffDays = 1; // Sewa di hari yang sama minimal dihitung 1 hari

    if (paket === 'Bulan') {
        const multiplier = Math.max(1, Math.ceil(diffDays / 30));
        return { diffDays, multiplier, label: `${multiplier} Bulan (${diffDays} Hari)` };
    }
    if (paket === 'Tahun') {
        const multiplier = Math.max(1, Math.ceil(diffDays / 365));
        return { diffDays, multiplier, label: `${multiplier} Tahun (${diffDays} Hari)` };
    }
    return { diffDays, multiplier: diffDays, label: `${diffDays} Hari` };
}

function rentalUnitMultiplier(diffDays, satuan = 'Hari') {
    if (!diffDays) return 0;
    if (satuan === 'Bulan') return Math.max(1, Math.ceil(diffDays / 30));
    if (satuan === 'Tahun') return Math.max(1, Math.ceil(diffDays / 365));
    return Math.max(1, diffDays);
}

function getUnitRentalTransactions(unitItem) {
    if (!unitItem) return [];
    const allSewa = window.globalDataCloud['penyewaan'] || [];
    const unitKey = unitItem._firebaseKey;
    const unitSn = String(unitItem.sn || '').trim().toLowerCase();

    return allSewa
        .filter(sewa => {
            if (!sewa || sewa.status === 'Dibatalkan') return false;
            if (Array.isArray(sewa._linkedLaptopKeys) && unitKey && sewa._linkedLaptopKeys.includes(unitKey)) return true;
            if (Array.isArray(sewa.unit_items) && sewa.unit_items.some(it => it?.key === unitKey)) return true;
            if (unitSn && unitSn !== '-' && unitSn !== 'tanpa sn') {
                return String(sewa.unit || '').toLowerCase().includes(`[sn: ${unitSn}]`);
            }
            return false;
        })
        .sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
}

function getRentalLinkedKeys(sewaItem) {
    if (Array.isArray(sewaItem?._linkedLaptopKeys) && sewaItem._linkedLaptopKeys.length) return [...sewaItem._linkedLaptopKeys];
    if (Array.isArray(sewaItem?.unit_items) && sewaItem.unit_items.some(it => it?.key)) return sewaItem.unit_items.map(it => it.key).filter(Boolean);
    const unitText = String(sewaItem?.unit || '').toLowerCase();
    return (window.globalDataCloud['list_laptop'] || []).filter(lap => lap.sn && unitText.includes(`[sn: ${String(lap.sn).toLowerCase()}]`)).map(lap => lap._firebaseKey);
}

window.recalculatePenyewaanTotal = function() {
    const tglMulai = document.getElementById('penyewaan-tgl-mulai')?.value || '';
    const tglSelesai = document.getElementById('penyewaan-tgl-selesai')?.value || '';
    const totalInput = document.getElementById('penyewaan-total-biaya');
    const { diffDays } = calculateRentalMultiplier(tglMulai, tglSelesai, 'Hari');

    const selectedKeys = window.selectedLaptopKeys || [];
    const masterLaptop = window.globalDataCloud['list_laptop'] || [];
    const customMap = window.selectedLaptopCustomPrices || {};

    let grandTotal = 0;
    selectedKeys.forEach(key => {
        const lap = masterLaptop.find(l => l._firebaseKey === key);
        const unitPrice = customMap[key] !== undefined 
            ? (Number(customMap[key]) || 0) 
            : (Number(lap?.harga_sewa) || 0);
        const satuan = document.getElementById(`unit-satuan-${key}`)?.value || window.selectedLaptopRentalSettings?.[key]?.satuan_sewa || lap?.satuan_sewa || 'Hari';
        const multiplier = rentalUnitMultiplier(diffDays, satuan);
        if (!window.selectedLaptopRentalSettings) window.selectedLaptopRentalSettings = {};
        window.selectedLaptopRentalSettings[key] = { ...(window.selectedLaptopRentalSettings[key] || {}), satuan_sewa: satuan };
        const sub = unitPrice * multiplier;
        grandTotal += sub;

        const subEl = document.getElementById(`unit-subtotal-${key}`);
        if (subEl) {
            const durationEl = document.getElementById(`unit-duration-${key}`);
            if (durationEl) durationEl.innerText = multiplier > 0 ? `${multiplier} ${satuan} (${diffDays} Hari)` : 'Isi tanggal sewa';
            subEl.innerText = multiplier > 0 ? `Subtotal: Rp ${sub.toLocaleString('id-ID')}` : 'Isi tanggal sewa';
        }
    });

    if (totalInput && selectedKeys.length > 0 && diffDays > 0) {
        totalInput.value = window.formatCurrencyInput(String(grandTotal));
    } else if (totalInput) {
        totalInput.value = '';
    }
};

window.updateSelectedLaptopRentalUnit = function(key, selectEl) {
    if (!window.selectedLaptopRentalSettings) window.selectedLaptopRentalSettings = {};
    window.selectedLaptopRentalSettings[key] = { ...(window.selectedLaptopRentalSettings[key] || {}), satuan_sewa: selectEl.value };
    window.recalculatePenyewaanTotal();
};

window.updateEditSelectedLaptopRentalUnit = function(key, selectEl) {
    if (!window.editSelectedLaptopRentalSettings) window.editSelectedLaptopRentalSettings = {};
    window.editSelectedLaptopRentalSettings[key] = { ...(window.editSelectedLaptopRentalSettings[key] || {}), satuan_sewa: selectEl.value };
    window.onEditPenyewaanDateOrUnitChange(true);
};

window.updateSelectedLaptopCustomPrice = function(key, inputEl) {
    const cleanNum = Number(String(inputEl.value || '').replace(/\D/g, '')) || 0;
    if (!window.selectedLaptopCustomPrices) window.selectedLaptopCustomPrices = {};
    window.selectedLaptopCustomPrices[key] = cleanNum;
    inputEl.value = window.formatCurrencyInput(inputEl.value);
    window.recalculatePenyewaanTotal();
};

window.updateEditSelectedLaptopCustomPrice = function(key, inputEl) {
    const cleanNum = Number(String(inputEl.value || '').replace(/\D/g, '')) || 0;
    if (!window.editSelectedLaptopCustomPrices) window.editSelectedLaptopCustomPrices = {};
    window.editSelectedLaptopCustomPrices[key] = cleanNum;
    inputEl.value = window.formatCurrencyInput(inputEl.value);
    window.onEditPenyewaanDateOrUnitChange(true);
};

window.onEditPenyewaanDateOrUnitChange = function(isUserInteraction = true) {
    const tglMulai = document.getElementById('edit-tgl_mulai')?.value || '';
    const tglSelesai = document.getElementById('edit-tgl_selesai')?.value || '';
    const statusVal = document.getElementById('edit-status')?.value || 'Proses';

    const perpanjanganBox = document.getElementById('edit-perpanjangan-container');
    const perpanjanganDurasiEl = document.getElementById('edit-perpanjangan-durasi-info');
    const perpanjanganInput = document.getElementById('edit-biaya-perpanjangan');
    const totalInput = document.getElementById('edit-total_biaya');

    const { diffDays } = calculateRentalMultiplier(tglMulai, tglSelesai, 'Hari');

    const baseCtx = window.editPenyewaanBaseContext || { oldTglSelesai: '', baseTotalBiaya: 0 };
    const oldEnd = parseLocalYmd(baseCtx.oldTglSelesai);
    const newEnd = parseLocalYmd(tglSelesai);
    const isPerpanjangan = (statusVal !== 'Dibatalkan' && statusVal !== 'Selesai' && oldEnd && newEnd && newEnd > oldEnd);

    const selectedKeys = window.editSelectedLaptopKeys || [];
    const masterLaptop = window.globalDataCloud['list_laptop'] || [];
    const customMap = window.editSelectedLaptopCustomPrices || {};

    selectedKeys.forEach(key => {
        const lap = masterLaptop.find(l => l._firebaseKey === key);
        const unitPrice = customMap[key] !== undefined 
            ? (Number(customMap[key]) || 0) 
            : (Number(lap?.harga_sewa) || 0);
        const satuan = document.getElementById(`edit-unit-satuan-${key}`)?.value || window.editSelectedLaptopRentalSettings?.[key]?.satuan_sewa || lap?.satuan_sewa || 'Hari';
        if (!window.editSelectedLaptopRentalSettings) window.editSelectedLaptopRentalSettings = {};
        window.editSelectedLaptopRentalSettings[key] = { ...(window.editSelectedLaptopRentalSettings[key] || {}), satuan_sewa: satuan };
        const multiplier = rentalUnitMultiplier(diffDays, satuan);
        const subEl = document.getElementById(`edit-unit-subtotal-${key}`);
        if (subEl) {
            const sub = unitPrice * multiplier;
            const durationEl = document.getElementById(`edit-unit-duration-${key}`);
            if (durationEl) durationEl.innerText = multiplier > 0 ? `${multiplier} ${satuan} (${diffDays} Hari)` : 'Isi tanggal sewa';
            subEl.innerText = multiplier > 0 ? `Subtotal: Rp ${sub.toLocaleString('id-ID')}` : 'Isi tanggal sewa';
        }
    });

    if (isPerpanjangan) {
        // Hitung selisih hari tambahan dari tanggal selesai lama ke tanggal selesai baru
        const diffExtDays = Math.max(1, Math.round((newEnd - oldEnd) / (1000 * 60 * 60 * 24)));
        const biayaPerpanjangan = selectedKeys.reduce((sum, key) => {
            const lap = masterLaptop.find(l => l._firebaseKey === key);
            const price = customMap[key] !== undefined ? (Number(customMap[key]) || 0) : (Number(lap?.harga_sewa) || 0);
            const satuan = window.editSelectedLaptopRentalSettings?.[key]?.satuan_sewa || lap?.satuan_sewa || 'Hari';
            return sum + price * rentalUnitMultiplier(diffExtDays, satuan);
        }, 0);
        const extLabel = `+${diffExtDays} Hari kalender`;
        if (perpanjanganBox) perpanjanganBox.classList.remove('hidden');
        if (perpanjanganDurasiEl) perpanjanganDurasiEl.innerText = extLabel;
        if (perpanjanganInput && isUserInteraction) {
            perpanjanganInput.value = window.formatCurrencyInput(String(biayaPerpanjangan));
        }
        if (totalInput && isUserInteraction) {
            const finalTotal = (Number(baseCtx.baseTotalBiaya) || 0) + biayaPerpanjangan;
            totalInput.value = window.formatCurrencyInput(String(finalTotal));
        }
    } else {
        if (perpanjanganBox) perpanjanganBox.classList.add('hidden');
        if (perpanjanganInput) perpanjanganInput.value = '';
        if (totalInput && isUserInteraction && diffDays > 0) {
            const newTotal = selectedKeys.reduce((sum, key) => {
                const lap = masterLaptop.find(l => l._firebaseKey === key);
                const price = customMap[key] !== undefined ? (Number(customMap[key]) || 0) : (Number(lap?.harga_sewa) || 0);
                const satuan = window.editSelectedLaptopRentalSettings?.[key]?.satuan_sewa || lap?.satuan_sewa || 'Hari';
                return sum + price * rentalUnitMultiplier(diffDays, satuan);
            }, 0);
            totalInput.value = window.formatCurrencyInput(String(newTotal));
        } else if (totalInput && isUserInteraction) {
            totalInput.value = '';
        }
    }
};

window.onEditBiayaPerpanjanganInput = function(inputEl) {
    inputEl.value = window.formatCurrencyInput(inputEl.value);
    const biayaPerpanjangan = Number(String(inputEl.value || '').replace(/\D/g, '')) || 0;
    const baseCtx = window.editPenyewaanBaseContext || { baseTotalBiaya: 0 };
    const totalInput = document.getElementById('edit-total_biaya');
    if (totalInput) {
        const finalTotal = (Number(baseCtx.baseTotalBiaya) || 0) + biayaPerpanjangan;
        totalInput.value = window.formatCurrencyInput(String(finalTotal));
    }
};

function renderTableHeader() {
    const head = document.getElementById('table-head');
    if(!head) return;
    let html = '<tr>';
    tableHeaders[window.currentTab].forEach(header => {
        const specialHeaders = [
            'Kode', 'Kode Toko', 'Kode SKU', 'Harga Jual', 'Harga Aset', 'Harga Sewa', 'Total Sewa', 'Cabang', 'Masa Aktif', 'No. WhatsApp', 
            'Tanggal Invite', 'Tanggal Masuk', 'Tgl Selesai Cek', 'Tanggal Input', 'Tanggal', 
            'Spesifikasi Ringkas', 'Spesifikasi', 'Nama User', 'Serial Number (SN)', 'Pemulihan', 
            'No. Referensi', 'No. WA', 'Akun', 'Status Display', 'Stok', 'Kondisi',
            'Total Unit'
        ];
        if (specialHeaders.includes(header)) {
            html += `<th class="px-4 py-3 font-semibold whitespace-nowrap">${header}</th>`;
        } else {
            html += `<th class="px-4 py-3 font-semibold">${header}</th>`;
        }
    });
    html += '</tr>';
    head.innerHTML = html;
}

function renderTable() {
    const tbody = document.getElementById('table-body');
    if(!tbody) return;

    if (window.currentTab === 'riwayat_opname') {
        renderRiwayatOpnameMatrix(tbody);
        return;
    }

    let data = [];
    
    if (window.currentTab === 'katalog_produk') {
        const prodData = window.globalDataCloud['katalog_produk'] || [];
        const dispData = window.globalDataCloud['laptop_display'] || [];

        const mappedProducts = prodData.map(item => ({
            ...item,
            _sourceNode: 'katalog_produk',
            display_name: item.nama_barang || '-',
            display_kategori: item.kategori || '-',
            display_identitas: item.satuan || 'Pcs',
            display_stok: `${item.stok || 0} ${item.satuan || 'Pcs'}`,
            display_detail: item.catatan || '-',
            display_harga_modal: item.harga_modal || 0,
            display_harga_jual: item.harga_jual || 0
        }));

        const mappedLaptops = dispData.map(item => ({
            ...item,
            _sourceNode: 'laptop_display',
            display_name: `${item.merk || ''} ${item.tipe || ''}`.trim() || '-',
            display_kategori: 'Laptop Display',
            display_identitas: `${item.kode || 'Display'} [SN: ${item.sn || 'N/A'}]`,
            display_stok: item.status || 'Ready',
            display_detail: item.spek_singkat || item.catatan || '-',
            display_harga_modal: item.harga_modal || 0,
            display_harga_jual: item.harga_jual || 0
        }));

        data = [...mappedProducts, ...mappedLaptops];
    } else {
        data = window.globalDataCloud[window.currentTab] || [];
    }
    
    if (window.currentTab === 'activity_logs') {
        data.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    } else if (window.currentTab === 'services' || window.currentTab === 'penyewaan' || window.currentTab === 'cctv' || window.currentTab === 'list_akun_cctv' || window.currentTab === 'log_penjualan') {
        data.sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
    } else if (window.currentTab === 'master_jasa' || window.currentTab === 'katalog_produk') {
        data.sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
    } else if (window.currentTab === 'laptop_display') {
        // Urutkan display berdasarkan ID atau nomor kode
        data.sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
    }

    const searchBar = document.getElementById('search-bar');
    const searchQuery = searchBar ? searchBar.value.toLowerCase() : '';
    const statusFilter = document.getElementById('status-filter');
    const filterStatusValue = statusFilter ? statusFilter.value : '';
    const secondaryFilter = document.getElementById('secondary-filter');
    const filterSecondaryValue = secondaryFilter ? secondaryFilter.value : '';
    
    const canUseBranchSelector = (() => {
        const email = String(window.currentUser?.email || '').toLowerCase();
        const role = String(window.currentUser?.role || '').toLowerCase();
        return email === 'superadmin@wanasatria.com' || role === 'admin' || role === 'superadmin' || role === 'owner';
    })();

    let branchFilterValue = '';
    if (canUseBranchSelector) {
        const branchFilterEl = document.getElementById('branch-filter');
        const branchContainer = document.getElementById('branch-filter-container');
        if (branchFilterEl && branchContainer && !branchContainer.classList.contains('hidden')) {
            branchFilterValue = branchFilterEl.value || '';
        }
    }

    if (!branchFilterValue) {
        branchFilterValue = window.userBranch || '';
    }
    
    tbody.innerHTML = '';

    const filteredData = data.filter(item => {
        if (filterStatusValue) {
            if (window.currentTab === 'activity_logs') {
                if (item.action !== filterStatusValue) return false;
            } else if (window.currentTab === 'inventaris') {
                if (item.kondisi !== filterStatusValue) return false;
            } else {
                if (item.status !== filterStatusValue) return false;
            }
        }
        
        if (filterSecondaryValue) {
            const currentTab = window.currentTab;
            if (currentTab === 'list_laptop' || currentTab === 'laptop_display') {
                const itemType = `${item.merk || ''} ${item.tipe || ''}`.trim();
                if (itemType !== filterSecondaryValue) return false;
            } 
            else if (currentTab === 'penyewaan') {
                const unitString = (item.unit || '').toLowerCase();
                if (!unitString.includes(filterSecondaryValue.toLowerCase())) return false;
            } 
            else if (currentTab === 'services') {
                const deviceString = (item.perangkat || '').toLowerCase();
                if (!deviceString.includes(filterSecondaryValue.toLowerCase())) return false;
            }
            else if (currentTab === 'inventaris') {
                if ((item.kategori || '').trim() !== filterSecondaryValue) return false;
            }
            else if (currentTab === 'list_office') {
                if ((item.tipe_akun || '').trim() !== filterSecondaryValue) return false;
            }
            else if (currentTab === 'activity_logs') {
                if ((item.menu_display || '').trim() !== filterSecondaryValue) return false;
            }
        }
        
        const nonCabangNodes = ['list_office', 'user_management', 'activity_logs', 'master_jasa', 'katalog_produk'];
        if (!nonCabangNodes.includes(window.currentTab)) {
            if (branchFilterValue && item.cabang && item.cabang !== branchFilterValue) return false;
        }
        
        if (window.currentSubTab) {
            if (window.currentSubTab === 'Terlambat' && window.currentTab === 'penyewaan') {
                if (item.status === 'Selesai' || item.status === 'Dibatalkan') return false;
                const dateSelesai = new Date(item.tgl_selesai);
                const today = new Date();
                today.setHours(0,0,0,0);
                if (dateSelesai >= today) return false;
            } else {
                if (item.status !== window.currentSubTab) return false;
            }
        }

        return Object.values(item).some(val => {
            if (Array.isArray(val)) {
                return val.some(subItem => {
                    if (typeof subItem === 'object' && subItem !== null) {
                        return Object.values(subItem).some(subVal => 
                            String(subVal || '').toLowerCase().includes(searchQuery)
                        );
                    }
                    return String(subItem || '').toLowerCase().includes(searchQuery);
                });
            }
            if (typeof val === 'object') return false;
            return String(val).toLowerCase().includes(searchQuery);
        });
    });

    const totalData = filteredData.length;

    if(totalData === 0) {
        tbody.innerHTML = `<tr><td colspan="${tableHeaders[window.currentTab].length}" class="px-4 py-12 text-center text-slate-500 bg-slate-50/50"> <div class="flex flex-col items-center justify-center space-y-3"> <i class="fa-solid fa-folder-open text-3xl text-cyan-600"></i> <span class="text-sm font-semibold tracking-wide">Tidak ada data yang sesuai filter</span> </div> </td></tr>`;
        const paginationControls = document.getElementById('pagination-controls');
        if (paginationControls) paginationControls.classList.add('hidden');
        return;
    }

    const totalPages = Math.ceil(totalData / window.itemsPerPage) || 1;
    if (window.currentPage > totalPages) window.currentPage = totalPages;
    
    const startIndex = (window.currentPage - 1) * window.itemsPerPage;
    const endIndex = startIndex + window.itemsPerPage;
    const paginatedData = filteredData.slice(startIndex, endIndex);

    paginatedData.forEach((item, index) => {
        const perms = window.currentUser.permissions || {};
        
        let rowBgColor = '';
        if (window.currentTab === 'penyewaan') {
            const dateSelesai = new Date(item.tgl_selesai);
            const today = new Date();
            today.setHours(0,0,0,0);
            
            const isActive = (item.status === 'Proses' || item.status === 'Perpanjangan');
            
            if (dateSelesai < today && isActive) {
                rowBgColor = 'bg-rose-50/70 hover:bg-rose-100/80 transition-colors duration-150';
            }
        }

        let rowHtml = `<tr class="${rowBgColor || 'hover:bg-slate-50 transition border-b'}">`;
        const keysOrder = dataKeysMapping[window.currentTab];
                
        keysOrder.forEach((key) => {
            const val = item[key] !== undefined ? item[key] : '-';
            
            if (key === 'id') {
                const displayId = startIndex + index + 1;
                rowHtml += `<td class="px-4 py-3 font-semibold text-slate-500 font-mono">${displayId}</td>`;
            } else if ((key === 'kode' || key === 'Kode') && window.currentTab === 'laptop_display') {
                const kodeText = (val && val !== '-') ? val : (item.kode || item.Kode || '#-');
                rowHtml += `<td class="px-4 py-3 whitespace-nowrap"><span class="px-2.5 py-1 rounded-lg text-xs font-mono font-black bg-purple-100 text-purple-900 border border-purple-200/80">${kodeText}</span></td>`;
            } else if (key === 'tgl_selesai_cek' && window.currentTab === 'laptop_display') {
                const isDone = val && val !== '-' && String(val).trim() !== '';
                const displayHtml = isDone 
                    ? `<span class="font-mono text-xs text-slate-700">${val}</span>`
                    : `<span class="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-400 border border-slate-200">Belum Dicek</span>`;
                rowHtml += `<td class="px-4 py-3 whitespace-nowrap">${displayHtml}</td>`;
            } else if (key === 'no_ref') {
                const refDisplay = (val && val !== '-') ? val : `SRV-Legacy-#${item.id}`;
                rowHtml += `<td class="px-4 py-3 font-bold text-slate-700 font-mono text-xs whitespace-nowrap">${refDisplay}</td>`;
            } else if (key === 'tanggal' || key === 'tanggal_jam') {
                rowHtml += `<td class="px-4 py-3 whitespace-nowrap"><span class="font-mono text-xs text-slate-700">${val && val !== '-' ? val : '-'}</span></td>`;
            } else if (key === 'tanggal_selesai') {
                const selesaiVal = (val && val !== '-') ? val : '-';
                const selesaiText = `<span class="font-mono text-xs text-slate-700">${selesaiVal}</span>`;
                rowHtml += `<td class="px-4 py-3 whitespace-nowrap">${selesaiText}</td>`;
            } else if (key === 'tim_teknisi') {
                const teknisiVal = (val && val !== '-') ? val : '-';
                rowHtml += `<td class="px-4 py-3 whitespace-nowrap"><span class="text-xs text-slate-700">${teknisiVal}</span></td>`;
            } else if (key === 'tgl_mulai' && window.currentTab === 'penyewaan') {
                const tglSelesai = item.tgl_selesai || '-';
                rowHtml += `<td class="px-4 py-3 whitespace-nowrap"><span class="font-mono text-xs text-slate-700">${val} - ${tglSelesai}</span></td>`;
            } else if (key === 'tgl_perpanjangan' && window.currentTab === 'penyewaan') {
                rowHtml += `<td class="px-4 py-3 whitespace-nowrap"><span class="font-mono text-xs text-slate-700">${escapeHtml(item.tgl_perpanjangan || '-')}</span></td>`;
            } else if (key === 'total_unit' && window.currentTab === 'penyewaan') {
                const totalUnitCount = Array.isArray(item._linkedLaptopKeys) && item._linkedLaptopKeys.length
                    ? item._linkedLaptopKeys.length
                    : (Array.isArray(item.unit_items) && item.unit_items.length ? item.unit_items.length : (String(item.unit || '').match(/\[SN:/g) || []).length);
                rowHtml += `<td class="px-4 py-3 font-extrabold text-slate-800 text-center font-mono">${totalUnitCount} Unit</td>`;
            } else if ((key === 'biaya' || key === 'total_biaya' || key === 'harga_jual' || key === 'harga_modal' || key === 'display_harga_jual' || key === 'display_harga_modal' || key === 'total_bayar' || key === 'biaya_jasa') && window.currentTab !== 'list_laptop') {
                rowHtml += `<td class="px-4 py-3 font-medium text-slate-900">Rp ${Number(val).toLocaleString('id-ID')}</td>`;
            } else if (key === 'harga_aset' && window.currentTab === 'list_laptop') {
                const cleanNominal = Number(String(val || '').replace(/\D/g, '')) || 0;
                if (val !== '-' && val !== '' && cleanNominal > 0) {
                    rowHtml += `<td class="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">Rp ${cleanNominal.toLocaleString('id-ID')}</td>`;
                } else {
                    rowHtml += `<td class="px-4 py-3 text-xs text-slate-400 italic whitespace-nowrap">-</td>`;
                }
            } else if (key === 'harga_sewa' && window.currentTab === 'list_laptop') {
                const cleanSewa = Number(String(val || '').replace(/\D/g, '')) || 0;
                const satuanSewa = item.satuan_sewa || 'Hari';
                if (val !== '-' && val !== '' && cleanSewa > 0) {
                    rowHtml += `<td class="px-4 py-3 font-medium text-cyan-700 whitespace-nowrap">Rp ${cleanSewa.toLocaleString('id-ID')} <span class="text-[11px] text-slate-400">/ ${escapeHtml(satuanSewa)}</span></td>`;
                } else {
                    rowHtml += `<td class="px-4 py-3 text-xs text-slate-400 italic whitespace-nowrap">-</td>`;
                }
            } else if (key === 'jumlah_transaksi' && window.currentTab === 'list_laptop') {
                const unitRentals = getUnitRentalTransactions(item);
                const count = unitRentals.length;
                if (count > 0) {
                    rowHtml += `
                        <td class="px-4 py-3 whitespace-nowrap">
                            <button type="button" onclick="window.openUnitRentalHistoryModal('${item._firebaseKey}')" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold bg-cyan-50 text-cyan-700 border border-cyan-200 hover:bg-cyan-100 transition cursor-pointer" title="Klik untuk melihat riwayat transaksi unit ini">
                                <i class="fa-solid fa-repeat text-[10px]"></i>
                                <span>${count}x</span>
                            </button>
                        </td>
                    `;
                } else {
                    rowHtml += `
                        <td class="px-4 py-3 whitespace-nowrap">
                            <span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-400 border border-slate-200">0x</span>
                        </td>
                    `;
                }
            } else if (key === 'akun' && window.currentTab === 'list_office') {
                rowHtml += `<td class="px-4 py-3 whitespace-nowrap"><span class="font-medium text-slate-800">${val}</span></td>`;
            } else if (key === 'no_wa' && (window.currentTab === 'services' || window.currentTab === 'penyewaan' || window.currentTab === 'log_penjualan')) {
                rowHtml += `
                    <td class="px-4 py-3 whitespace-nowrap">
                        <div class="flex items-center gap-1.5">
                            <span class="font-mono text-xs text-slate-600">${val}</span>
                            ${val && val !== '-' ? `
                                <button onclick="window.sendWhatsAppNotify('${val}', '${window.currentTab === 'services' ? item.pelanggan : (window.currentTab === 'log_penjualan' ? item.nama_pembeli : item.penyewa)}', '${window.currentTab === 'services' ? item.perangkat : (window.currentTab === 'log_penjualan' ? 'Produk Toko' : item.unit)}', '${window.currentTab === 'services' ? item.biaya : (window.currentTab === 'log_penjualan' ? item.total_bayar : item.total_biaya)}', '${window.currentTab}')" class="text-emerald-500 hover:text-emerald-600 p-0.5 rounded transition hover:scale-110" title="Hubungi via WhatsApp">
                                    <i class="fa-brands fa-whatsapp text-base"></i>
                                </button>
                            ` : ''}
                        </div>
                    </td>`;
            } else if (key === 'permissions' && window.currentTab === 'user_management') {
                const permsDetail = val || {};
                let badges = [];
                if (permsDetail.dashboard) badges.push('Dashboard');
                if (permsDetail.services) badges.push('Services');
                if (permsDetail.penyewaan) badges.push('Sewa');
                if (permsDetail.cctv) badges.push('CCTV');
                if (permsDetail.list_laptop) badges.push('Gudang');
                if (permsDetail.laptop_display) badges.push('Display');
                if (permsDetail.inventaris) badges.push('Inventaris'); 
                if (permsDetail.master_jasa) badges.push('Jasa'); 
                if (permsDetail.katalog_produk) badges.push('Katalog'); 
                if (permsDetail.log_penjualan) badges.push('Penjualan'); 
                if (permsDetail.list_office) badges.push('Office');
                if (permsDetail.user_management) badges.push('Users');
                if (permsDetail.activity_logs) badges.push('Logs');
                if (permsDetail.backup_database) badges.push('Backup'); 
                if (permsDetail.export_excel) badges.push('Export');
                if (permsDetail.import_excel) badges.push('Import');
                if (permsDetail.edit_data) badges.push('Edit');
                if (permsDetail.delete_data) badges.push('Hapus');
                if (permsDetail.cetak_nota) badges.push('Cetak Nota');
                if (permsDetail.unduh_laporan) badges.push('Unduh Laporan');

                let badgeHtml = '';
                if (badges.length === 0) {
                    badgeHtml = `<span class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-gray-100 text-gray-500 inline-block">Tanpa Akses</span>`;
                } else {
                    const isScroll = badges.length > 4;
                    const scrollClass = isScroll ? 'max-h-[52px] overflow-y-auto custom-table-scrollbar pr-1' : '';
                    badgeHtml = `<div class="flex flex-wrap gap-1 max-w-[180px] ${scrollClass}">`;
                    badges.forEach(b => {
                        badgeHtml += `<span class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-cyan-50 text-cyan-700 border border-cyan-100 whitespace-nowrap">${b}</span>`;
                    });
                    badgeHtml += `</div>`;
                }
                rowHtml += `<td class="px-4 py-3">${badgeHtml}</td>`;
            } else if (key === 'status') { 
                let badgeColor = "bg-amber-100 text-amber-800";
                let displayVal = val;
                
                if (window.currentTab === 'list_office') {
                    const expiredStr = item.workspace_aktif || item.workspace_expired || item.masa_aktif || '';
                    const expiredDate = parseFlexibleDate(expiredStr);
                    if (expiredDate) {
                        const today = new Date();
                        today.setHours(0,0,0,0);
                        if (expiredDate < today) {
                            displayVal = 'Tidak Aktif';
                        }
                    }
                }

                if (window.currentTab === 'services' && val === 'Selesai') {
                    if (item.tgl_selesai) {
                        const dateParts = item.tgl_selesai.split('-');
                        const formattedSelesai = dateParts.length === 3 ? `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}` : item.tgl_selesai;
                        displayVal = `Selesai (${formattedSelesai})`;
                    } else {
                        displayVal = `Selesai`;
                    }
                }

                if (val === 'Selesai' || displayVal === 'Tersedia' || displayVal === 'Ready' || displayVal === 'Aktif') badgeColor = "bg-emerald-100 text-emerald-800";
                if (displayVal === 'Perpanjangan') badgeColor = "bg-purple-100 text-purple-800";
                if (displayVal === 'Proses' || displayVal === 'Disewa') badgeColor = "bg-blue-100 text-blue-800";
                if (displayVal === 'Oper Vendor') badgeColor = "bg-purple-100 text-purple-800 border border-purple-200";
                if (displayVal === 'Tunggu Konfirmasi') badgeColor = "bg-orange-100 text-orange-800 border border-orange-200";
                if (displayVal === 'Dibatalkan' || displayVal === 'Maintenance' || displayVal === 'Cancel' || displayVal === 'Tidak Aktif' || displayVal === 'Rusak') badgeColor = "bg-rose-100 text-rose-800";
                if (displayVal === 'Permanen') badgeColor = "bg-cyan-100 text-cyan-800";
                if (displayVal === 'Terjual') badgeColor = "bg-slate-200 text-slate-800";
                if (displayVal === 'Staf') { badgeColor = "bg-indigo-100 text-indigo-800"; displayVal = "Digunakan Staf"; }

                rowHtml += `<td class="px-4 py-3"><span class="px-2 py-1 rounded-full text-xs font-semibold ${badgeColor}">${displayVal}</span></td>`;
            } else if (key === 'action' && window.currentTab === 'activity_logs') {
                let badgeColor = "bg-sky-100 text-sky-800";
                if (val === 'Tambah') badgeColor = "bg-emerald-100 text-emerald-800";
                if (val === 'Ubah') badgeColor = "bg-amber-100 text-amber-800";
                if (val === 'Hapus') badgeColor = "bg-rose-100 text-rose-800";
                if (val === 'Kosongkan') badgeColor = "bg-purple-100 text-purple-800";
                if (val === 'Impor') badgeColor = "bg-indigo-100 text-indigo-800";
                rowHtml += `<td class="px-4 py-3"><span class="px-2.5 py-0.5 rounded text-xs font-bold ${badgeColor}">${val}</span></td>`;
            } else if (key === 'menu_display' && window.currentTab === 'activity_logs') {
                rowHtml += `<td class="px-4 py-3 font-semibold text-slate-500 uppercase text-[11px] tracking-wide">${val}</td>`;
            } else if (key === 'unit' && window.currentTab === 'penyewaan') {
                const unitItems = val.split(', ').map(u => u.trim());
                const unitHtml = unitItems.map(u => `<div class="flex gap-2 text-xs"><span class="font-mono text-cyan-700 font-medium">${u}</span></div>`).join('');
                rowHtml += `
                    <td class="px-4 py-3 text-xs text-slate-700 whitespace-normal min-w-[220px]">
                        <div class="max-h-28 overflow-y-auto pr-2 space-y-1.5 custom-table-scrollbar">
                            ${unitHtml}
                        </div>
                    </td>`;
            } else if (key === 'items_terjual' && window.currentTab === 'log_penjualan') {
                const soldItems = val || [];
                const itemsHtml = soldItems.map(it => `
                    <div class="flex items-center gap-1.5 text-xs py-0.5">
                        <span class="text-slate-400">•</span>
                        <span class="font-bold text-slate-800">${escapeHtml(it.name)}</span>
                        ${it.kode ? `<span class="px-1.5 py-0.2 bg-purple-100 text-purple-800 text-[10px] font-mono font-black rounded border border-purple-200">${escapeHtml(it.kode)}</span>` : ''}
                        ${it.sn ? `<span class="px-1.5 py-0.2 bg-slate-100 text-slate-700 text-[10px] font-mono font-extrabold rounded border border-slate-200">SN: ${escapeHtml(it.sn)}</span>` : ''}
                        <span class="text-slate-500 font-mono font-semibold">(x${it.qty})</span>
                    </div>
                `).join('');
                rowHtml += `
                    <td class="px-4 py-3 text-xs text-slate-700 whitespace-normal min-w-[240px]">
                        <div class="max-h-24 overflow-y-auto pr-1 space-y-1 custom-table-scrollbar">
                            ${itemsHtml || '<span class="text-slate-400 italic">Tidak ada item</span>'}
                        </div>
                    </td>`;
            } else if (key === 'display_identitas' && window.currentTab === 'katalog_produk') {
                rowHtml += `<td class="px-4 py-3 font-mono font-bold text-purple-700 whitespace-nowrap">${val}</td>`;
            } else if (key === 'display_stok' && window.currentTab === 'katalog_produk') {
                let badgeColor = "bg-slate-100 text-slate-800 border-slate-200";
                if (val === 'Ready' || val === 'Tersedia' || val === 'Aktif') {
                    badgeColor = "bg-emerald-100 text-emerald-800 border-emerald-200/40";
                } else if (val === 'Gudang' || val === 'Tidak Aktif' || val === 'Rusak') {
                    badgeColor = "bg-rose-100 text-rose-800 border-rose-200/40";
                }
                
                if (val.includes('Pcs') || val.includes('Unit')) {
                    rowHtml += `<td class="px-4 py-3 font-semibold text-slate-700 font-mono text-xs whitespace-nowrap">${val}</td>`;
                } else {
                    rowHtml += `<td class="px-4 py-3 whitespace-nowrap"><span class="px-2 py-0.5 rounded-full text-[11px] font-bold border ${badgeColor}">${val}</span></td>`;
                }
            } else if (key === 'display_detail' && window.currentTab === 'katalog_produk') {
                if (val.includes('CPU:') || val.includes('\n')) {
                    rowHtml += `
                        <td class="px-4 py-3 text-xs text-slate-700 whitespace-normal min-w-[240px]">
                            <div class="max-h-28 overflow-y-auto pr-1 font-mono space-y-0.5 custom-table-scrollbar text-slate-600 leading-normal">
                                ${val.replace(/\n/g, '<br>')}
                            </div>
                        </td>`;
                } else {
                    rowHtml += `<td class="px-4 py-3 text-xs font-semibold italic text-slate-500 max-w-xs truncate" title="${val}">${val}</td>`;
                }
            } else if (key === 'spek_singkat' && window.currentTab === 'laptop_display') {
                rowHtml += `
                    <td class="px-4 py-3 text-xs text-slate-700 whitespace-normal min-w-[240px]">
                        <div class="max-h-28 overflow-y-auto pr-1 font-mono space-y-0.5 custom-table-scrollbar text-slate-600">
                            ${val.replace(/\n/g, '<br>')}
                        </div>
                    </td>`;
            } else if (key === 'spek' && window.currentTab === 'list_laptop') {
                rowHtml += `
                    <td class="px-4 py-3 text-xs text-slate-700 whitespace-normal min-w-[240px]">
                        <div class="max-h-28 overflow-y-auto pr-1 font-mono space-y-0.5 custom-table-scrollbar text-slate-600">
                            ${val.replace(/\n/g, '<br>')}
                        </div>
                    </td>`;
            } else if (key === 'jenis_unit') {
                const isPrinter = (val === 'Printer');
                const badgeHtml = isPrinter 
                    ? `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-purple-100 text-purple-800 border border-purple-200 whitespace-nowrap">🖨️ Printer</span>`
                    : `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-cyan-100 text-cyan-800 border border-cyan-200 whitespace-nowrap">💻 Laptop</span>`;
                rowHtml += `<td class="px-4 py-3 align-middle whitespace-nowrap">${badgeHtml}</td>`;
            } else if (key === 'sn') {
                rowHtml += `<td class="px-4 py-3 font-mono font-medium text-cyan-700">${val}</td>`;
            } else if (key === 'tipe_akun' && window.currentTab === 'list_office') {
                const tipe = String(val || 'Anggota');
                let tipeClass = 'bg-blue-100 text-blue-800';
                if (tipe === 'Utama') tipeClass = 'bg-purple-100 text-purple-800';
                if (tipe === 'Personal') tipeClass = 'bg-teal-100 text-teal-800';
                rowHtml += `<td class="px-4 py-3 whitespace-nowrap"><span class="px-2 py-1 rounded-full text-[10px] font-bold ${tipeClass}">${tipe}</span></td>`;
            } else if (key === 'office' && window.currentTab === 'list_office') {
                rowHtml += `<td class="px-4 py-3 whitespace-nowrap"><span class="font-medium text-slate-800">${val}</span></td>`;
            } else if (key === 'password' && (window.currentTab === 'list_office' || window.currentTab === 'user_management')) {
                rowHtml += `
                    <td class="px-4 py-3">
                        <div class="flex items-center justify-between gap-2 min-w-[130px]">
                            <input type="password" id="tbl-pass-${item._firebaseKey}" value="${val}" readonly class="bg-transparent border-none p-0 w-full text-sm font-medium text-slate-700 focus:ring-0 cursor-default">
                            <button onclick="window.togglePassword('tbl-pass-${item._firebaseKey}', 'tbl-eye-${item._firebaseKey}')" class="text-gray-400 hover:text-cyan-600 focus:outline-none p-1">
                                <i id="tbl-eye-${item._firebaseKey}" class="fa-solid fa-eye"></i>
                            </button>
                        </div>
                    </td>`;
            } else if (key === 'kode_toko' && window.currentTab === 'list_laptop') {
                rowHtml += `<td class="px-4 py-3 font-mono font-bold text-slate-700 whitespace-nowrap">${val}</td>`;
            } else if (key === 'kode_barang' && window.currentTab === 'inventaris') {
                rowHtml += `<td class="px-4 py-3 font-mono font-semibold text-cyan-700 whitespace-nowrap">${val}</td>`;
            } else if (key === 'catatan') {
                rowHtml += `<td class="px-4 py-3 text-xs font-semibold italic text-slate-500 max-w-xs truncate" title="${val}">${val || '-'}</td>`;
            } else if (key === 'name' && window.currentTab === 'list_office') {
                rowHtml += `<td class="px-4 py-3 whitespace-nowrap">${val}</td>`;
            } else if (key === 'cabang') {
                rowHtml += `<td class="px-4 py-3 whitespace-nowrap">${val}</td>`;
            } else if (key === 'masa_aktif' || key === 'workspace_expired') {
                rowHtml += `<td class="px-4 py-3 whitespace-nowrap min-w-[150px]">${val}</td>`;
            } else {
                rowHtml += `<td class="px-4 py-3">${val}</td>`;
            }
        });

        if (window.currentTab === 'services') {
            const perms = window.currentUser.permissions || {};
            const isSuperadmin = (window.currentUser && window.currentUser.email === 'superadmin@wanasatria.com');
            const canPrint = isSuperadmin || perms.cetak_nota === true || perms.cetak_nota === 'true';
            rowHtml += `
                <td class="px-4 py-3 align-middle">
                    <div class="grid grid-cols-2 gap-1.5 w-max">
                        <button onclick="window.openEditModal('${item._firebaseKey}')" 
                                class="w-8 h-8 flex items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-600 hover:bg-amber-100 hover:text-amber-700 transition shadow-sm" 
                                title="Edit / Proses">
                            <i class="fa-solid fa-screwdriver-wrench text-xs"></i>
                        </button>
            `;
            
            if (perms.cetak_nota === true || perms.cetak_nota === 'true') {
                rowHtml += `
                    <button onclick="window.printServiceNota('${item._firebaseKey}')" 
                            class="w-8 h-8 flex items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 hover:text-emerald-700 transition shadow-sm" 
                            title="Cetak Struk Thermal (Bukti Pelanggan)">
                        <i class="fa-solid fa-receipt text-xs"></i>
                    </button>
                    <button onclick="window.printLaptopWorkOrder('${item._firebaseKey}')" 
                            class="w-8 h-8 flex items-center justify-center rounded-lg border border-cyan-200 bg-cyan-50 text-cyan-600 hover:bg-cyan-100 hover:text-cyan-700 transition shadow-sm" 
                            title="Cetak Lembar Kerja A5 (Label Laptop)">
                        <i class="fa-solid fa-tags text-xs"></i>
                    </button>
                `;
            }
            
            rowHtml += `
                        <button onclick="window.deleteRow('${item._firebaseKey}')" 
                                class="w-8 h-8 flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 hover:text-rose-700 transition shadow-sm" 
                                title="Hapus Servis">
                            <i class="fa-solid fa-trash-can text-xs"></i>
                        </button>
                    </div>
                </td>
            `;
        } else if (window.currentTab === 'master_jasa') {
            rowHtml += `
                <td class="px-4 py-3 flex items-center space-x-2">
                    <button onclick="window.openEditModal('${item._firebaseKey}')" class="text-amber-500 hover:text-amber-700 p-1 rounded hover:bg-amber-50 transition" title="Edit Data Jasa">
                        <i class="fa-solid fa-pen-to-square text-base"></i>
                    </button>
                    <button onclick="window.deleteMasterJasa('${item._firebaseKey}', ${JSON.stringify(item).replace(/"/g, '&quot;')})" class="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition" title="Hapus Jasa">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </td>
            `;
        } else if (window.currentTab === 'katalog_produk') {
            if (item._sourceNode === 'katalog_produk') {
                rowHtml += `
                    <td class="px-4 py-3 flex items-center space-x-2">
                        <button onclick="window.openEditModal('${item._firebaseKey}')" class="text-amber-500 hover:text-amber-700 p-1 rounded hover:bg-amber-50 transition" title="Edit Produk">
                            <i class="fa-solid fa-pen-to-square text-base"></i>
                        </button>
                        <button onclick="window.deleteKatalogProduk('${item._firebaseKey}', ${JSON.stringify(item).replace(/"/g, '&quot;')})" class="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition" title="Hapus Produk">
                            <i class="fa-solid fa-trash-can"></i>
                        </button>
                    </td>
                `;
            } else {
                rowHtml += `
                    <td class="px-4 py-3 text-slate-400 text-xs italic font-semibold whitespace-nowrap min-w-[120px]">
                        <span class="px-2 py-0.5 rounded bg-slate-100 text-slate-500 border border-slate-200 block text-center" title="Pengeditan unit display hanya dapat diproses di menu Laptop Display">
                            <i class="fa-solid fa-desktop mr-1"></i> Aset Display
                        </span>
                    </td>
                `;
            }
        } else if (window.currentTab === 'log_penjualan') {
            rowHtml += `
                <td class="px-4 py-3 flex items-center space-x-2">
                    <button onclick="window.openEditModal('${item._firebaseKey}')" class="text-amber-500 hover:text-amber-700 p-1 rounded hover:bg-amber-50 transition" title="Edit Transaksi">
                        <i class="fa-solid fa-pen-to-square text-base"></i>
                    </button>
                    <button onclick="window.deleteLogPenjualan('${item._firebaseKey}', ${JSON.stringify(item).replace(/"/g, '&quot;')})" class="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition" title="Hapus Transaksi">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </td>
            `;
        } else if (window.currentTab === 'penyewaan') {
            rowHtml += `
                <td class="px-4 py-3 align-middle">
                    <div class="grid grid-cols-2 gap-1.5 w-max">
            `;
            
            if (item.status !== 'Selesai' && item.status !== 'Dibatalkan' && (perms.edit_data === true || perms.edit_data === 'true')) {
                rowHtml += `
                    <button onclick="window.openPengembalianModal('${item._firebaseKey}')" 
                            class="w-8 h-8 flex items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 hover:text-emerald-700 transition shadow-sm" 
                            title="Selesai / Kembalikan Unit">
                        <i class="fa-solid fa-circle-check text-xs"></i>
                    </button>
                `;
            }
            
            if (perms.edit_data === true || perms.edit_data === 'true') {
                rowHtml += `
                    <button onclick="window.openEditModal('${item._firebaseKey}')" 
                            class="w-8 h-8 flex items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-600 hover:bg-amber-100 hover:text-amber-700 transition shadow-sm" 
                            title="Edit Data">
                        <i class="fa-solid fa-pen-to-square text-xs"></i>
                    </button>
                `;
            }
            
            if (perms.delete_data === true || perms.delete_data === 'true') {
                rowHtml += `
                    <button onclick="window.deleteRow('${item._firebaseKey}')" class="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition" title="Hapus">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                `;
            }
            
            rowHtml += `
                    </div>
                </td>
            `;
        } else {
            rowHtml += `<td class="px-4 py-3 flex items-center space-x-2">`;
            
            if ((perms.edit_data === true || perms.edit_data === 'true') && window.currentTab !== 'activity_logs') {
                rowHtml += `
                    <button onclick="window.openEditModal('${item._firebaseKey}')" class="text-amber-500 hover:text-amber-700 p-1 rounded hover:bg-amber-50 transition" title="Edit Data">
                        <i class="fa-solid fa-pen-to-square text-base"></i>
                    </button>
                `;
            }
            
            if (perms.delete_data === true || perms.delete_data === 'true') {
                rowHtml += `
                    <button onclick="window.deleteRow('${item._firebaseKey}')" class="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition" title="Hapus">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                `;
            }
            
            rowHtml += `</td>`;
        }
        
        rowHtml += `</tr>`;
        tbody.innerHTML += rowHtml;
    });

    const paginationControls = document.getElementById('pagination-controls');
    if (paginationControls) {
        if (totalData > window.itemsPerPage) {
            paginationControls.classList.remove('hidden');
            const infoEl = document.getElementById('pagination-info');
            if (infoEl) infoEl.innerText = `Menampilkan data ke-${startIndex + 1} s/d ${Math.min(endIndex, totalData)} (Total ${totalData} Data)`;
            
            const btnPrev = document.getElementById('btn-prev-page');
            const btnNext = document.getElementById('btn-next-page');
            if (btnPrev) btnPrev.disabled = (window.currentPage === 1);
            if (btnNext) btnNext.disabled = (window.currentPage === totalPages);
        } else {
            paginationControls.classList.add('hidden');
        }
    }
}

window.toggleRowActionDropdown = function(event, key) {
    if (event) event.stopPropagation();
    
    const allDropdowns = document.querySelectorAll('.row-action-dropdown');
    allDropdowns.forEach(el => {
        if (el.id !== `srv-action-dropdown-${key}`) {
            el.classList.add('hidden');
        }
    });

    const targetDropdown = document.getElementById(`srv-action-dropdown-${key}`);
    if (targetDropdown) {
        targetDropdown.classList.toggle('hidden');
    }
};

// ==========================================================================
// MESIN RENDERING TABEL MATRIKS OPNAME MINGGUAN (SIDE-BY-SIDE)
// ==========================================================================
function renderRiwayatOpnameMatrix(tbody) {
    const bulanSelect = document.getElementById('filter-opname-bulan');
    const tahunSelect = document.getElementById('filter-opname-tahun');
    const kategoriSelect = document.getElementById('filter-opname-kategori');
    const statusSelect = document.getElementById('filter-opname-status');
    const searchBar = document.getElementById('search-bar');

    const selectedMonth = bulanSelect ? Number(bulanSelect.value) : new Date().getMonth();
    const selectedYear = tahunSelect ? Number(tahunSelect.value) : new Date().getFullYear();
    const selectedKategori = (kategoriSelect && kategoriSelect.value) ? kategoriSelect.value : 'list_laptop';
    const selectedStatusFilter = statusSelect ? statusSelect.value : '';
    const searchQuery = searchBar ? searchBar.value.toLowerCase().trim() : '';

    let branchFilterVal = window.userBranch || '';
    if (!branchFilterVal) {
        const branchSelect = document.getElementById('branch-filter');
        if (branchSelect) branchFilterVal = branchSelect.value;
    }

    const targetBulanTahun = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`;

    // 1. Ambil Sesi Audit yang Cocok dengan Bulan & Tahun yang Dipilih
    const allAudits = window.globalDataCloud['riwayat_opname'] || [];
    const relevantAudits = allAudits.filter(a => {
        if (a.bulan_tahun !== targetBulanTahun) return false;
        if (branchFilterVal && a.cabang && a.cabang !== branchFilterVal) return false;
        return true;
    });

    // Urutkan sesi audit dari yang paling awal ke yang terbaru
    relevantAudits.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

    // 2. Petakan Hasil Audit Berdasarkan Kunci Laptop & Minggu Ke (1-5)
    // auditMap[laptopKey][mingguKe] = { hasil, catatan, auditor, tanggal }
    const auditMap = {};
    relevantAudits.forEach(audit => {
        const minggu = audit.minggu_ke || 1;
        (audit.items || []).forEach(it => {
            const key = it.laptopKey;
            if (!key) return;
            if (!auditMap[key]) auditMap[key] = {};
            // Jika ada audit ganda di minggu yang sama, sesi audit terbaru yang dipakai
            auditMap[key][minggu] = {
                hasil: it.hasil || 'Normal',
                catatan: it.catatan || '',
                auditor: audit.auditor || 'Teknisi',
                tanggal: audit.tanggal || ''
            };
        });
    });

    // 3. Kumpulkan Master Laptop Sesuai Pilihan Kategori
    let rawLaptops = [];
    const listGudang = window.globalDataCloud['list_laptop'] || [];
    const listDisplay = window.globalDataCloud['laptop_display'] || [];

    // Muat laptop gudang jika memilih 'list_laptop' atau 'semua'
    if (selectedKategori === 'list_laptop' || selectedKategori === 'semua') {
        listGudang.forEach(l => rawLaptops.push({ ...l, _sourceTab: 'list_laptop' }));
    }
    // Muat laptop display HANYA jika memilih 'laptop_display' atau 'semua'
    if (selectedKategori === 'laptop_display' || selectedKategori === 'semua') {
        listDisplay.forEach(d => rawLaptops.push({ ...d, _sourceTab: 'laptop_display' }));
    }

    // Filter Berdasarkan Cabang
    if (branchFilterVal) {
        rawLaptops = rawLaptops.filter(l => l.cabang === branchFilterVal);
    }

    // Filter Berdasarkan Pencarian Teks
    if (searchQuery) {
        rawLaptops = rawLaptops.filter(l => {
            const combined = `${l.merk || ''} ${l.tipe || ''} ${l.sn || ''} ${l.kode_toko || ''} ${l.kode || ''} ${l.spek || ''} ${l.spek_singkat || ''}`.toLowerCase();
            return combined.includes(searchQuery);
        });
    }

    // 4. Susun Baris Matriks dan Terapkan Filter Status Temuan
    const matrixRows = [];

    rawLaptops.forEach(laptop => {
        const fKey = laptop._firebaseKey;
        const auditWeekly = auditMap[fKey] || {};

        // Evaluasi status temuan unit di seluruh minggu (1 s/d 5)
        let hasBermasalah = false;
        let hasHilang = false;
        let hasBelum = false;
        let hasAnyAudit = false;

        for (let m = 1; m <= 5; m++) {
            const res = auditWeekly[m];
            if (res) {
                hasAnyAudit = true;
                if (res.hasil === 'Bermasalah') hasBermasalah = true;
                if (res.hasil === 'Hilang') hasHilang = true;
            } else {
                hasBelum = true;
            }
        }

        // Terapkan Filter Status Temuan
        if (selectedStatusFilter === 'Bermasalah' && !hasBermasalah) return;
        if (selectedStatusFilter === 'Hilang' && !hasHilang) return;
        if (selectedStatusFilter === 'Normal' && (hasBermasalah || hasHilang || !hasAnyAudit)) return;
        if (selectedStatusFilter === 'Belum' && !hasBelum) return;

        matrixRows.push({
            laptop: laptop,
            audits: auditWeekly
        });
    });

    // 5. Render ke Layar Tabel
    const totalData = matrixRows.length;
    tbody.innerHTML = '';

    if (totalData === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="9" class="px-4 py-12 text-center text-slate-500 bg-slate-50/50">
                    <div class="flex flex-col items-center justify-center space-y-2">
                        <i class="fa-solid fa-clipboard-question text-3xl text-cyan-600 mb-1"></i>
                        <span class="text-sm font-bold text-slate-700">Tidak ada data unit yang sesuai filter</span>
                        <span class="text-xs text-slate-400">Pastikan Bulan, Tahun, dan Cabang yang dipilih sudah memiliki sesi opname.</span>
                    </div>
                </td>
            </tr>
        `;
        const paginationControls = document.getElementById('pagination-controls');
        if (paginationControls) paginationControls.classList.add('hidden');
        return;
    }

    // Paginasi Matriks
    const totalPages = Math.ceil(totalData / window.itemsPerPage) || 1;
    if (window.currentPage > totalPages) window.currentPage = totalPages;
    const startIndex = (window.currentPage - 1) * window.itemsPerPage;
    const endIndex = startIndex + window.itemsPerPage;
    const paginatedRows = matrixRows.slice(startIndex, endIndex);

    // Fungsi Pembantu Render Sel Minggu (Badge + Catatan)
    function renderWeekCell(weekResult, laptopStatus) {
        if (!weekResult) {
            // Jika unit sedang disewa pelanggan luar toko
            if (laptopStatus === 'Disewa') {
                return `
                    <td class="px-3 py-3 text-center align-top bg-blue-50/20 border-l border-blue-100/50">
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                            🔵 Sedang Disewa
                        </span>
                    </td>
                `;
            }

            // Jika unit ada di toko tapi belum diperiksa minggu ini
            return `
                <td class="px-3 py-3 text-center align-top bg-slate-50/30 border-l border-slate-100">
                    <span class="px-2 py-0.5 rounded text-[10px] font-semibold text-slate-400 border border-dashed border-slate-200">
                        ⚪ Belum Opname
                    </span>
                </td>
            `;
        }

        const h = weekResult.hasil || 'Normal';
        const cat = weekResult.catatan ? weekResult.catatan.trim() : '';

        if (h === 'Bermasalah') {
            return `
                <td class="px-3 py-3 align-top bg-amber-50/20 border-l border-amber-100">
                    <div class="space-y-1">
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
                            🟡 Bermasalah
                        </span>
                        ${cat ? `<div class="text-[11px] text-amber-800 leading-tight bg-white/80 p-1.5 rounded border border-amber-200/60 font-sans shadow-2xs">${escapeHtml(cat)}</div>` : ''}
                    </div>
                </td>
            `;
        } else if (h === 'Hilang') {
            return `
                <td class="px-3 py-3 align-top bg-rose-50/20 border-l border-rose-100">
                    <div class="space-y-1">
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-100 text-rose-900 border border-rose-200">
                            🔴 Hilang
                        </span>
                        ${cat ? `<div class="text-[10px] text-rose-700 italic leading-tight">${escapeHtml(cat)}</div>` : ''}
                    </div>
                </td>
            `;
        } else {
            return `
                <td class="px-3 py-3 text-center align-top bg-emerald-50/10 border-l border-emerald-100/50">
                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        🟢 Normal
                    </span>
                </td>
            `;
        }
    }

    // Render Baris-Baris Matriks
    paginatedRows.forEach((row, idx) => {
        const lap = row.laptop;
        const audits = row.audits;
        const noUrut = startIndex + idx + 1;
        const kode = lap.kode_toko || lap.kode || '#-';
        const namaUnit = `${lap.merk || ''} ${lap.tipe || ''}`.trim() || 'Unit Laptop';
        const sn = lap.sn || 'Tanpa SN';
        const unitIcon = (lap.jenis_unit === 'Printer') ? '🖨️' : '💻';
        const spekRingkas = (lap.spek || lap.spek_singkat || '')
            .split('\n')
            .map(s => s.trim())
            .filter(Boolean)
            .join(' | ');

        let rowHtml = `
            <tr class="hover:bg-slate-50 transition border-b">
                <td class="px-4 py-3 font-semibold text-slate-500 font-mono text-center align-top">${noUrut}</td>
                <td class="px-3 py-3 whitespace-nowrap align-top">
                    <span class="px-2 py-0.5 rounded text-xs font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200">${escapeHtml(kode)}</span>
                </td>
                <td class="px-4 py-3 align-top min-w-[200px]">
                    <div class="space-y-0.5">
                        <span class="font-bold text-slate-800 text-xs block">${unitIcon} ${escapeHtml(namaUnit)}</span>
                        <span class="text-[11px] text-slate-500 font-mono">SN: <strong class="text-cyan-700">${escapeHtml(sn)}</strong></span>
                        <span class="inline-block text-[10px] font-semibold text-slate-400 bg-slate-100 px-1.5 py-0.2 rounded border">${lap._sourceTab === 'laptop_display' ? 'Display' : 'Gudang'} (${escapeHtml(lap.cabang || 'Emmy Saelan')})</span>
                    </div>
                </td>
                <td class="px-4 py-3 align-top text-xs text-slate-700 whitespace-normal min-w-[240px]">
                    <div class="max-h-24 overflow-y-auto custom-table-scrollbar pr-1 font-mono text-slate-600 leading-relaxed">
                        ${escapeHtml(spekRingkas || '-')}
                    </div>
                </td>
                ${renderWeekCell(audits[1], lap.status)}
                ${renderWeekCell(audits[2], lap.status)}
                ${renderWeekCell(audits[3], lap.status)}
                ${renderWeekCell(audits[4], lap.status)}
                ${renderWeekCell(audits[5], lap.status)}
            </tr>
        `;
        tbody.innerHTML += rowHtml;
    });

    // Kontrol Paginasi
    const paginationControls = document.getElementById('pagination-controls');
    if (paginationControls) {
        if (totalData > window.itemsPerPage) {
            paginationControls.classList.remove('hidden');
            const infoEl = document.getElementById('pagination-info');
            if (infoEl) infoEl.innerText = `Menampilkan data ke-${startIndex + 1} s/d ${Math.min(endIndex, totalData)} (Total ${totalData} Unit)`;

            const btnPrev = document.getElementById('btn-prev-page');
            const btnNext = document.getElementById('btn-next-page');
            if (btnPrev) btnPrev.disabled = (window.currentPage === 1);
            if (btnNext) btnNext.disabled = (window.currentPage === totalPages);
        } else {
            paginationControls.classList.add('hidden');
        }
    }
}

function openEditModal(firebaseKey) {
    const perms = window.currentUser.permissions || {};
    if (perms.edit_data !== true && perms.edit_data !== 'true') {
        alert("Anda tidak memiliki izin akses untuk mengubah data ini.");
        return;
    }

    const currentDataList = window.globalDataCloud[window.currentTab] || [];
    const targetItem = currentDataList.find(item => item._firebaseKey === firebaseKey);
    if(!targetItem) return;

    const keyInput = document.getElementById('edit-firebase-key');
    if (keyInput) keyInput.value = firebaseKey;
    
    const fieldsContainer = document.getElementById('edit-modal-fields');
    if (!fieldsContainer) return;
    fieldsContainer.innerHTML = '';

    let cabangEditHtml = '';
    if (!window.userBranch) {
        cabangEditHtml = `
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Cabang Toko</label>
                <select id="edit-cabang" class="w-full border p-2 text-sm rounded-lg bg-white">
                    <option value="Monumen Emmy Saelan" ${targetItem.cabang === 'Monumen Emmy Saelan' ? 'selected' : ''}>Monumen Emmy Saelan</option>
                    <option value="Perintis" ${targetItem.cabang === 'Perintis' ? 'selected' : ''}>Perintis</option>
                </select>
            </div>
        `;
    } else {
        cabangEditHtml = `
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Cabang Toko</label>
                <input type="text" id="edit-cabang" value="${window.userBranch}" readonly class="w-full border p-2 text-sm rounded-lg bg-gray-100 text-gray-500 cursor-not-allowed focus:outline-none">
            </div>
        `;
    }

    if (window.currentTab === 'services') {
        let teknisiVal = targetItem.teknisi || 'Belum Ditentukan';
        let teknisiReadonlyAttr = '';
        if (String(window.currentUser.role).toLowerCase() === 'teknisi') {
            if (!targetItem.teknisi || targetItem.teknisi === 'Belum Ditentukan') {
                teknisiVal = window.currentUser.name || window.currentUser.email.split('@')[0];
            }
            teknisiReadonlyAttr = 'readonly class="w-full border p-2 text-sm rounded-lg bg-gray-100 text-gray-500 cursor-not-allowed focus:outline-none"';
        } else {
            teknisiReadonlyAttr = 'class="w-full border p-2 text-sm rounded-lg bg-white"';
        }

        const itemsTerpakai = targetItem.items_terpakai || [];
        let itemsRowsHtml = '';
        if (itemsTerpakai.length === 0) {
            itemsRowsHtml = `<tr><td colspan="6" class="p-4 text-center text-slate-400 italic font-semibold">Belum ada bahan atau jasa terpasang pada servis ini.</td></tr>`;
        } else {
            itemsTerpakai.forEach((it, idx) => {
                const subtotal = (Number(it.qty) || 1) * (Number(it.price) || 0);
                itemsRowsHtml += `
                    <tr class="hover:bg-slate-50 border-b">
                        <td class="p-2 font-semibold text-slate-800">${escapeHtml(it.name)}</td>
                        <td class="p-2 text-center"><span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold ${it.type === 'Produk' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'}">${it.type}</span></td>
                        <td class="p-2 text-center font-bold font-mono">${it.qty}</td>
                        <td class="p-2 text-right font-mono">Rp ${Number(it.price).toLocaleString('id-ID')}</td>
                        <td class="p-2 text-right font-bold text-slate-900 font-mono">Rp ${subtotal.toLocaleString('id-ID')}</td>
                        <td class="p-2 text-center">
                            <button type="button" onclick="window.removeBahanJasaFromTicket('${firebaseKey}', ${idx})" class="text-rose-500 hover:text-rose-700 p-1" title="Hapus Item Ini">
                                <i class="fa-solid fa-trash-can"></i>
                            </button>
                        </td>
                    </tr>
                `;
            });
        }
        let tindakanVal = targetItem.tindakan_teknisi;
        if (!tindakanVal || tindakanVal.trim() === '') {
            tindakanVal = "Hasil Analisa : \nTindakan Teknisi: ";
        }

        fieldsContainer.innerHTML = `
            ${cabangEditHtml}
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Tanggal Masuk Servis</label>
                <input type="date" id="edit-tanggal" value="${formatDateForInput(targetItem.tanggal)}" required class="w-full border p-2 text-sm rounded-lg">
            </div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Nama Pelanggan</label><input type="text" id="edit-pelanggan" value="${targetItem.pelanggan || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">No. WhatsApp</label><input type="tel" id="edit-no_wa" pattern="[0-9]*" oninput="this.value = this.value.replace(/[^0-9]/g, '')" value="${targetItem.no_wa || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Perangkat</label><input type="text" id="edit-perangkat" value="${targetItem.perangkat || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            
            <div>
                <label class="block text-xs font-bold text-cyan-600 mb-1">Total Biaya Akhir (Rp)</label>
                <input type="text" id="edit-biaya" value="${window.formatCurrencyInput(String(targetItem.biaya || '0'))}" readonly class="w-full border border-cyan-300 p-2 text-sm font-black text-cyan-700 bg-cyan-50/50 rounded-lg cursor-not-allowed focus:outline-none">
            </div>

            <div class="md:col-span-2"><label class="block text-xs font-semibold text-slate-500 mb-1">Gejala / Kerusakan & Kelengkapan</label><textarea id="edit-kerusakan" rows="2" required class="w-full border p-2 text-sm rounded-lg">${targetItem.kerusakan || ''}</textarea></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Teknisi Penanggung Jawab</label><input type="text" id="edit-teknisi" value="${teknisiVal}" ${teknisiReadonlyAttr}></div>
            <div class="md:col-span-2"><label class="block text-xs font-semibold text-slate-500 mb-1">Hasil Analisa / Tindakan Teknisi</label><textarea id="edit-tindakan_teknisi" rows="3" class="w-full border p-2 text-sm rounded-lg">${escapeHtml(tindakanVal)}</textarea></div>
            
            <div class="md:col-span-2 border-t pt-3.5 space-y-2">
                <div class="flex justify-between items-center">
                    <span class="text-xs font-bold text-slate-600 uppercase tracking-wide flex items-center gap-1.5"><i class="fa-solid fa-boxes-packing text-cyan-600"></i> Bahan & Jasa Pengerjaan Terpakai</span>
                    <button type="button" onclick="window.openAddBahanJasaModal('${firebaseKey}')" class="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold rounded-lg transition flex items-center gap-1 shadow-sm">
                        <i class="fa-solid fa-circle-plus"></i> Tambah Bahan / Jasa
                    </button>
                </div>
                <div class="border rounded-xl overflow-hidden bg-white max-h-48 overflow-y-auto custom-table-scrollbar">
                    <table class="w-full text-left text-xs border-collapse">
                        <thead class="sticky top-0 bg-slate-100 border-b text-slate-500 font-extrabold uppercase tracking-wide">
                            <tr>
                                <th class="p-2">Nama Barang / Jasa</th>
                                <th class="p-2 text-center">Jenis</th>
                                <th class="p-2 text-center">Qty</th>
                                <th class="p-2 text-right">Harga Satuan</th>
                                <th class="p-2 text-right">Subtotal</th>
                                <th class="p-2 text-center">Aksi</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y text-slate-700">
                            ${itemsRowsHtml}
                        </tbody>
                    </table>
                </div>
            </div>

            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Status Servis</label>
                <select id="edit-status" onchange="window.handleEditStatusChange(this.value)" class="w-full border p-2 text-sm rounded-lg bg-white font-bold">
                    <option value="Antrean" ${targetItem.status === 'Antrean' ? 'selected' : ''}>Antrean</option>
                    <option value="Proses" ${targetItem.status === 'Proses' ? 'selected' : ''}>Proses Pengecekan</option>
                    <option value="Oper Vendor" ${targetItem.status === 'Oper Vendor' ? 'selected' : ''}>Oper Vendor</option>
                    <option value="Tunggu Konfirmasi" ${targetItem.status === 'Tunggu Konfirmasi' ? 'selected' : ''}>Tunggu Konfirmasi</option>
                    <option value="Selesai" ${targetItem.status === 'Selesai' ? 'selected' : ''}>Selesai</option>
                    <option value="Cancel" ${targetItem.status === 'Cancel' ? 'selected' : ''}>Cancel</option>
                </select>
            </div>
            
            <div id="tgl-selesai-container" class="${targetItem.status === 'Selesai' ? '' : 'hidden'}">
                <label class="block text-xs font-semibold text-slate-500 mb-1">Tanggal Selesai Servis</label>
                <input type="date" id="edit-tgl-selesai" value="${targetItem.tgl_selesai || ''}" class="w-full border p-2 text-sm rounded-lg">
            </div>
        `;
    } else if (window.currentTab === 'master_jasa') {
        fieldsContainer.innerHTML = `
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Nama Tindakan Jasa</label>
                <input type="text" id="edit-nama_jasa" value="${targetItem.nama_jasa || ''}" required class="w-full border p-2 text-sm rounded-lg">
            </div>
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Biaya Standar Jasa (Rp)</label>
                <input type="text" id="edit-biaya_jasa" value="${window.formatCurrencyInput(String(targetItem.biaya_jasa || ''))}" oninput="this.value = window.formatCurrencyInput(this.value)" required class="w-full border p-2 text-sm rounded-lg">
            </div>
        `;
    } else if (window.currentTab === 'katalog_produk') {
        fieldsContainer.innerHTML = `
            ${cabangEditHtml}
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Nama Barang / Aksesoris</label><input type="text" id="edit-nama_barang" value="${targetItem.nama_barang || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Kategori</label><input type="text" id="edit-kategori" value="${targetItem.kategori || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div class="grid grid-cols-2 gap-3">
                <div><label class="block text-xs font-semibold text-slate-500 mb-1">Stok Fisik</label><input type="number" id="edit-stok" value="${targetItem.stok || '0'}" required class="w-full border p-2 text-sm rounded-lg"></div>
                <div><label class="block text-xs font-semibold text-slate-500 mb-1">Satuan</label><input type="text" id="edit-satuan" value="${targetItem.satuan || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            </div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Harga Modal (Rp)</label><input type="text" id="edit-harga_modal" value="${window.formatCurrencyInput(String(targetItem.harga_modal || ''))}" oninput="this.value = window.formatCurrencyInput(this.value)" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Harga Jual (Rp)</label><input type="text" id="edit-harga_jual" value="${window.formatCurrencyInput(String(targetItem.harga_jual || ''))}" oninput="this.value = window.formatCurrencyInput(this.value)" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div class="md:col-span-2"><label class="block text-xs font-semibold text-slate-500 mb-1">Catatan Tambahan</label><input type="text" id="edit-catatan" value="${targetItem.catatan || ''}" class="w-full border p-2 text-sm rounded-lg"></div>
        `;
    } else if (window.currentTab === 'log_penjualan') {
        // Salin item dan total asli untuk perbandingan selisih penukaran
        window.editSelectedPenjualanItems = targetItem.items_terjual ? targetItem.items_terjual.map(it => ({ ...it })) : [];
        window.editOriginalPenjualanItems = JSON.parse(JSON.stringify(window.editSelectedPenjualanItems));
        window.editOriginalPenjualanTotal = Number(targetItem.total_bayar) || 0;
        window.activeSwapItemIndex = null;

        fieldsContainer.innerHTML = `
            ${cabangEditHtml}
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Nama Pembeli</label>
                <input type="text" id="edit-nama_pembeli" value="${escapeHtml(targetItem.nama_pembeli || '')}" required class="w-full border p-2 text-sm rounded-lg bg-white">
            </div>
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">No. WhatsApp</label>
                <input type="tel" id="edit-no_wa" pattern="[0-9]*" oninput="this.value = this.value.replace(/[^0-9]/g, '')" value="${escapeHtml(targetItem.no_wa || '')}" required class="w-full border p-2 text-sm rounded-lg bg-white">
            </div>

            <!-- Wadah Daftar Barang yang Terjual -->
            <div class="md:col-span-2 space-y-2 border-t border-slate-200 pt-3 mt-1">
                <div class="flex items-center justify-between">
                    <label class="block text-xs font-bold text-slate-700 uppercase tracking-wide">Rincian Item & Penukaran Unit</label>
                    <span class="text-[11px] text-slate-400 italic">Klik tombol "Tukar Unit" jika ingin menukar barang</span>
                </div>

                <div id="edit-penjualan-items-container" class="space-y-2 bg-slate-50 border p-3 rounded-xl max-h-56 overflow-y-auto custom-table-scrollbar">
                    <!-- Daftar baris item akan di-render dinamis oleh window.renderEditPenjualanItemsList() -->
                </div>

                <!-- Panel Pemilihan Unit Pengganti (Muncul saat tombol Tukar Unit diklik) -->
                <div id="swap-unit-picker-container" class="hidden border-2 border-dashed border-purple-300 bg-purple-50/40 p-3 rounded-xl space-y-2.5">
                    <div class="flex items-center justify-between border-b border-purple-200/60 pb-1.5">
                        <span class="text-xs font-extrabold text-purple-900" id="swap-picker-title">
                            <i class="fa-solid fa-arrows-rotate mr-1"></i> Pilih Unit Pengganti
                        </span>
                        <button type="button" onclick="window.closeSwapUnitPicker()" class="text-xs text-slate-400 hover:text-rose-600 font-bold px-2 py-0.5 rounded transition">
                            <i class="fa-solid fa-xmark"></i> Batal Tukar
                        </button>
                    </div>

                    <div class="relative">
                        <i class="fa-solid fa-magnifying-glass absolute left-3 top-2.5 text-purple-400 text-xs"></i>
                        <input type="text" id="search-swap-unit" oninput="window.filterSwapUnitList()" placeholder="Cari Kode #, SN, Merk, atau Nama Produk Ready..." class="w-full pl-8 pr-4 py-1.5 border border-purple-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-purple-500 focus:outline-none">
                    </div>

                    <div id="swap-unit-options-list" class="space-y-1.5 max-h-44 overflow-y-auto custom-table-scrollbar pr-1">
                        <!-- Pilihan laptop display Ready / produk akan dimuat di sini -->
                    </div>
                </div>

                <!-- Ringkasan Total Bayar & Selisih Harga Real-time -->
                <div class="p-3 bg-slate-100 rounded-xl border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                    <div>
                        <span class="block text-[10px] font-bold text-slate-500 uppercase">Total Transaksi Diperbarui</span>
                        <span id="edit-penjualan-total-display" class="text-base font-black text-emerald-700 font-mono">Rp 0</span>
                    </div>
                    <div id="edit-penjualan-selisih-badge" class="hidden px-2.5 py-1 rounded-lg text-xs font-bold font-mono">
                        <!-- Info selisih harga (Kurang bayar / Kembalian) -->
                    </div>
                </div>
            </div>

            <!-- Kolom Catatan / Keterangan Transaksi & Penukaran -->
            <div class="md:col-span-2 space-y-1">
                <div class="flex items-center justify-between">
                    <label class="block text-xs font-bold text-slate-700 uppercase">Catatan / Keterangan Penukaran Unit</label>
                    <span class="text-[10px] text-slate-400 italic">Otomatis terisi saat tukar unit & bisa diedit manual</span>
                </div>
                <textarea id="edit-catatan_penjualan" rows="3" placeholder="Contoh: Tukar unit laptop karena pembeli menginginkan spesifikasi lebih tinggi..." class="w-full border border-gray-300 rounded-lg p-2.5 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white font-sans leading-relaxed">${escapeHtml(targetItem.catatan || '')}</textarea>
            </div>
        `;

        // Render daftar item dan hitung total pertama kali modal dibuka
        setTimeout(() => {
            if (window.renderEditPenjualanItemsList) window.renderEditPenjualanItemsList();
        }, 50);

    } else if (window.currentTab === 'cctv') {
        fieldsContainer.innerHTML = `
            ${cabangEditHtml}
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Tanggal Masuk / Survei</label>
                <input type="date" id="edit-tanggal" value="${formatDateForInput(targetItem.tanggal)}" required class="w-full border p-2 text-sm rounded-lg">
            </div>
            <div id="tgl-selesai-container" class="${targetItem.status === 'Selesai' ? '' : 'hidden'}">
                <label class="block text-xs font-semibold text-slate-500 mb-1">Tanggal Selesai</label>
                <input type="date" id="edit-tgl-selesai" value="${targetItem.tanggal_selesai || ''}" class="w-full border p-2 text-sm rounded-lg">
            </div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Nama Klien</label><input type="text" id="edit-klien" value="${targetItem.klien || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Lokasi Pemasangan</label><input type="text" id="edit-lokasi" value="${targetItem.lokasi || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Jumlah CCTV</label><input type="number" id="edit-jumlah_cctv" value="${targetItem.jumlah_cctv || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Tim Teknisi</label><input type="text" id="edit-tim_teknisi" value="${targetItem.tim_teknisi || ''}" placeholder="Contoh: Resky, Padli" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Progres</label><input type="text" id="edit-progres" value="${targetItem.progres || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Status Proyek</label>
                <select id="edit-status" onchange="window.handleEditStatusChange(this.value)" class="w-full border p-2 text-sm rounded-lg">
                    <option value="Survei" ${targetItem.status === 'Survei' ? 'selected' : ''}>Survei (Tahap Survei)</option>
                    <option value="Pengerjaan" ${targetItem.status === 'Pengerjaan' ? 'selected' : ''}>Pengerjaan (Sedang Dikerjakan di Lapangan)</option>
                    <option value="Selesai" ${targetItem.status === 'Selesai' ? 'selected' : ''}>Selesai (Selesai / Serah Terima)</option>
                </select>
            </div>
        `;
    } else if (window.currentTab === 'list_akun_cctv') {
        const selectedPattern = targetItem.pola ?? targetItem.pola_unlock ?? '';
        const patternButtons = [1,2,3,4,5,6,7,8,9].map((cell) => {
            const isSelected = String(selectedPattern).split(/[^0-9]+/).filter(Boolean).includes(String(cell));
            return `
                <button type="button" data-pattern-cell="${cell}" onclick="window.toggleCctvPatternNode(this)" class="w-12 h-12 rounded-xl border text-sm font-bold transition ${isSelected ? 'bg-cyan-600 text-white border-cyan-600 shadow-md' : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-cyan-50 hover:border-cyan-300'}">${cell}</button>
            `;
        }).join('');

        const selectedValues = String(selectedPattern).split(/[^0-9]+/).filter(Boolean).map(Number).filter((v) => !Number.isNaN(v));
        const displayValue = selectedValues.join('-');

        fieldsContainer.innerHTML = `
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Cabang</label>
                <select id="edit-cabang" class="w-full border p-2 text-sm rounded-lg bg-white">
                    <option value="Head Office" ${targetItem.cabang === 'Head Office' ? 'selected' : ''}>Head Office</option>
                    <option value="Monumen Emmy Saelan" ${targetItem.cabang === 'Monumen Emmy Saelan' ? 'selected' : ''}>Monumen Emmy Saelan</option>
                    <option value="Perintis" ${targetItem.cabang === 'Perintis' ? 'selected' : ''}>Perintis</option>
                </select>
            </div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Nama Pelanggan</label><input type="text" id="edit-nama_pelanggan" value="${escapeHtml(targetItem.nama_pelanggan || '')}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Lokasi</label><input type="text" id="edit-lokasi" value="${escapeHtml(targetItem.lokasi || '')}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Perangkat</label><input type="text" id="edit-perangkat" value="${escapeHtml(targetItem.perangkat || '')}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Username</label><input type="text" id="edit-username" value="${escapeHtml(targetItem.username || '')}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Password</label><input type="text" id="edit-password" value="${escapeHtml(targetItem.password || '')}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Email Akun Online</label><input type="email" id="edit-email" value="${escapeHtml(targetItem.email || targetItem.email_online || '')}" class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Password Email</label><input type="text" id="edit-password_email" value="${escapeHtml(targetItem.password_email || targetItem.passwordOnline || '')}" class="w-full border p-2 text-sm rounded-lg"></div>
            <div class="md:col-span-2">
                <label class="block text-xs font-semibold text-slate-500 mb-1">Pola Unlock</label>
                <div data-pattern-root class="space-y-2">
                    <input type="hidden" id="edit-pola" name="pola" value="${escapeHtml(displayValue)}">
                    <div class="grid grid-cols-3 gap-2 w-40 mx-auto">
                        ${patternButtons}
                    </div>
                    <div data-pattern-display class="text-center text-[11px] ${displayValue ? 'text-cyan-700' : 'text-slate-500'}">
                        ${displayValue ? `Pola dipilih: ${escapeHtml(displayValue)}` : 'Pilih urutan pola unlock'}
                    </div>
                    <div class="text-center">
                        <button type="button" onclick="window.resetCctvPattern(this)" class="text-[11px] text-slate-500 underline underline-offset-2">Reset pola</button>
                    </div>
                </div>
            </div>
            <div class="md:col-span-2"><label class="block text-xs font-semibold text-slate-500 mb-1">Catatan</label><textarea id="edit-catatan" rows="3" class="w-full border p-2 text-sm rounded-lg">${escapeHtml(targetItem.catatan || '')}</textarea></div>
        `;
    } else if (window.currentTab === 'list_laptop') {
        const currentJenis = targetItem.jenis_unit || 'Laptop';
        fieldsContainer.innerHTML = `
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Jenis Unit Penyewaan</label>
                <select id="edit-jenis_unit" class="w-full border p-2 text-sm rounded-lg bg-white font-bold">
                    <option value="Laptop" ${currentJenis === 'Laptop' ? 'selected' : ''}>💻 Laptop</option>
                    <option value="Printer" ${currentJenis === 'Printer' ? 'selected' : ''}>🖨️ Printer</option>
                </select>
            </div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Tanggal Input</label><input type="date" id="edit-tanggal" value="${formatDateForInput(targetItem.tanggal)}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Cabang Toko</label><input type="text" id="edit-cabang" list="list-cabang" value="${targetItem.cabang || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Kode Toko / Aset</label><input type="text" id="edit-kode_toko" value="${targetItem.kode_toko || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Brand / Merk Unit</label><input type="text" id="edit-merk" list="list-merk" value="${targetItem.merk || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Tipe / Model Unit</label><input type="text" id="edit-tipe" list="list-tipe" value="${targetItem.tipe || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Serial Number (SN)</label><input type="text" id="edit-sn" value="${targetItem.sn || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Status Ketersediaan</label>
                <select id="edit-status" class="w-full border p-2 text-sm rounded-lg">
                    <option value="Tersedia" ${targetItem.status === 'Tersedia' ? 'selected' : ''}>Ready / Tersedia</option>
                    <option value="Disewa" ${targetItem.status === 'Disewa' ? 'selected' : ''}>Sedang Disewa</option>
                    <option value="Maintenance" ${targetItem.status === 'Maintenance' ? 'selected' : ''}>Perbaikan / Rusak</option>
                    <option value="Terjual" ${targetItem.status === 'Terjual' ? 'selected' : ''}>Sudah Terjual</option>
                    <option value="Staf" ${targetItem.status === 'Staf' ? 'selected' : ''}>Digunakan Oleh Staf</option>
                    <option value="Hilang" ${targetItem.status === 'Hilang' ? 'selected' : ''}>Hilang / Disesuaikan</option>
                </select>
            </div>
            <div class="md:col-span-2 grid grid-cols-1 md:grid-cols-3 gap-3 min-w-0">
                <div class="min-w-0">
                    <label class="block text-xs font-semibold text-slate-500 mb-1">Harga Aset / Unit (Rp)</label>
                    <input type="text" id="edit-harga_aset" value="${targetItem.harga_aset && Number(targetItem.harga_aset) > 0 ? window.formatCurrencyInput(String(targetItem.harga_aset)) : ''}" oninput="this.value = window.formatCurrencyInput(this.value)" placeholder="Contoh: 3.500.000" class="w-full min-w-0 border p-2 text-sm rounded-lg">
                </div>
                <div class="min-w-0">
                    <label class="block text-xs font-semibold text-slate-500 mb-1">Harga Sewa Default (Rp)</label>
                    <input type="text" id="edit-harga_sewa" value="${targetItem.harga_sewa && Number(targetItem.harga_sewa) > 0 ? window.formatCurrencyInput(String(targetItem.harga_sewa)) : ''}" oninput="this.value = window.formatCurrencyInput(this.value)" placeholder="Contoh: 150.000" class="w-full min-w-0 border p-2 text-sm rounded-lg">
                </div>
                <div class="min-w-0">
                    <label class="block text-xs font-semibold text-slate-500 mb-1">Satuan Tarif Sewa</label>
                    <select id="edit-satuan_sewa" class="w-full min-w-0 border p-2 text-sm rounded-lg bg-white">
                        <option value="Hari" ${(targetItem.satuan_sewa || 'Hari') === 'Hari' ? 'selected' : ''}>Per Hari</option>
                        <option value="Bulan" ${targetItem.satuan_sewa === 'Bulan' ? 'selected' : ''}>Per Bulan</option>
                        <option value="Tahun" ${targetItem.satuan_sewa === 'Tahun' ? 'selected' : ''}>Per Tahun</option>
                    </select>
                </div>
            </div>
            <div class="md:col-span-2">
                <label class="block text-xs font-semibold text-slate-500 mb-1">Spesifikasi Unit (Ketik Manual / Baris Baru)</label>
                <textarea id="edit-spek" rows="4" required class="w-full border p-2 text-sm rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-cyan-500">${targetItem.spek || ''}</textarea>
            </div>
            <div class="md:col-span-2">
                <label class="block text-xs font-semibold text-slate-500 mb-1">Catatan Tambahan</label>
                <input type="text" id="edit-catatan" value="${targetItem.catatan || ''}" class="w-full border p-2 text-sm rounded-lg">
            </div>
        `;
    } else if (window.currentTab === 'laptop_display') { 
        const role = String(window.currentUser.role || '').toLowerCase();
        const email = window.currentUser.email || '';
        const isAdmin = (email === 'superadmin@wanasatria.com' || role === 'admin');

        const kodeInputAttr = isAdmin 
            ? 'class="w-full border border-purple-400 bg-purple-50/20 text-purple-900 font-mono font-bold p-2 text-sm rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none"' 
            : 'readonly class="w-full border p-2 text-sm rounded-lg bg-gray-100 text-gray-500 font-mono font-bold cursor-not-allowed focus:outline-none"';

        fieldsContainer.innerHTML = `
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Kode Unit Display</label>
                <input type="text" id="edit-kode" value="${targetItem.kode || '#1'}" ${kodeInputAttr}>
            </div>
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Tanggal Masuk (Datang)</label>
                <input type="date" id="edit-tanggal" value="${formatDateForInput(targetItem.tanggal)}" required class="w-full border p-2 text-sm rounded-lg">
            </div>
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Tanggal Selesai Cek (Opsional)</label>
                <input type="date" id="edit-tgl_selesai_cek" value="${formatDateForInput(targetItem.tgl_selesai_cek)}" class="w-full border p-2 text-sm rounded-lg bg-white">
            </div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Cabang Toko</label><input type="text" id="edit-cabang" list="list-cabang" value="${targetItem.cabang || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Nama Teknisi</label><input type="text" id="edit-teknisi" list="list-teknisi" value="${targetItem.teknisi || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Brand / Merk Laptop</label><input type="text" id="edit-merk" list="list-merk" value="${targetItem.merk || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Tipe / Model Laptop</label><input type="text" id="edit-tipe" list="list-tipe" value="${targetItem.tipe || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Serial Number (SN)</label><input type="text" id="edit-sn" value="${targetItem.sn || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Harga Jual Display (Rp)</label><input type="text" id="edit-harga_jual" value="${window.formatCurrencyInput(String(targetItem.harga_jual || ''))}" oninput="this.value = window.formatCurrencyInput(this.value)" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Status Pajangan</label><select id="edit-status" class="w-full border p-2 text-sm rounded-lg"><option value="Ready" ${targetItem.status === 'Ready' ? 'selected' : ''}>Ready di Etalase</option><option value="Terjual" ${targetItem.status === 'Terjual' ? 'selected' : ''}>Sudah Terjual</option><option value="Gudang" ${targetItem.status === 'Gudang' ? 'selected' : ''}>Ditarik ke Gudang (Off)</option></select></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Catatan Etalase</label><input type="text" id="edit-catatan" value="${targetItem.catatan || ''}" class="w-full border p-2 text-sm rounded-lg"></div>
            <div class="md:col-span-2">
                <label class="block text-xs font-semibold text-slate-500 mb-1">Spesifikasi-Spesifikasi Pajangan (Pisahkan dengan enter)</label>
                <textarea id="edit-spek_singkat" rows="4" required class="w-full border p-2 text-sm rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-cyan-500">${targetItem.spek_singkat || ''}</textarea>
            </div>
        `;
    } else if (window.currentTab === 'inventaris') { 
        const inventarisCategoryOptions = window.buildInventarisCategoryOptions ? window.buildInventarisCategoryOptions(window.globalDataCloud.inventaris || [], targetItem.kategori || '') : '';
        const inventarisUnitOptions = window.buildInventarisUnitOptions ? window.buildInventarisUnitOptions(targetItem.satuan || '') : '';

        fieldsContainer.innerHTML = `
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Tanggal Input</label><input type="date" id="edit-tanggal" value="${formatDateForInput(targetItem.tanggal)}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Cabang Toko</label><input type="text" id="edit-cabang" list="list-cabang" value="${targetItem.cabang || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Nama Barang / Part</label><input type="text" id="edit-nama_barang" value="${targetItem.nama_barang || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Kategori</label><input type="text" id="edit-kategori" list="list-edit-kategori-inventaris" value="${targetItem.kategori || ''}" required class="w-full border p-2 text-sm rounded-lg"><datalist id="list-edit-kategori-inventaris">${inventarisCategoryOptions}</datalist></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Stok Fisik</label><input type="number" id="edit-stok" value="${targetItem.stok || '0'}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Satuan</label><select id="edit-satuan" class="w-full border p-2 text-sm rounded-lg">${inventarisUnitOptions}</select></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Lokasi Penyimpanan (Rak)</label><input type="text" id="edit-lokasi_rak" value="${targetItem.lokasi_rak || ''}" placeholder="Opsional" class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Kondisi</label><select id="edit-kondisi" class="w-full border p-2 text-sm rounded-lg"><option value="Baik" ${targetItem.kondisi === 'Baik' ? 'selected' : ''}>Baik / Layak</option><option value="Rusak" ${targetItem.kondisi === 'Rusak' ? 'selected' : ''}>Rusak / Tidak Layak</option></select></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Catatan Tambahan</label><input type="text" id="edit-catatan" value="${targetItem.catatan || ''}" class="w-full border p-2 text-sm rounded-lg"></div>
        `;
    } else if (window.currentTab === 'penyewaan') {
        window.editSelectedLaptopKeys = targetItem._linkedLaptopKeys ? [...targetItem._linkedLaptopKeys] : [];
        window.editSelectedLaptopCustomPrices = {};
        window.editSelectedLaptopRentalSettings = {};

        const masterLaptop = window.globalDataCloud['list_laptop'] || [];
        if (Array.isArray(targetItem.unit_items)) {
            targetItem.unit_items.forEach(it => {
                if (it && it.key) {
                    window.editSelectedLaptopCustomPrices[it.key] = Number(it.harga_satuan) || 0;
                    window.editSelectedLaptopRentalSettings[it.key] = { satuan_sewa: it.satuan_sewa || targetItem.paket_sewa || 'Hari' };
                }
            });
        } else {
            window.editSelectedLaptopKeys.forEach(key => {
                const lap = masterLaptop.find(l => l._firebaseKey === key);
                if (lap) {
                    window.editSelectedLaptopCustomPrices[key] = Number(lap.harga_sewa) || 0;
                }
            });
        }
        if (window.editSelectedLaptopKeys.length === 0 && targetItem.unit) {
            window.editSelectedLaptopKeys = masterLaptop.filter(lap => lap.sn && String(targetItem.unit).toLowerCase().includes(`[sn: ${String(lap.sn).toLowerCase()}]`)).map(lap => lap._firebaseKey);
        }
        window.editSelectedLaptopKeys.forEach(key => {
            const lap = masterLaptop.find(l => l._firebaseKey === key);
            if (window.editSelectedLaptopCustomPrices[key] === undefined) window.editSelectedLaptopCustomPrices[key] = Number(lap?.harga_sewa) || 0;
            if (!window.editSelectedLaptopRentalSettings[key]) window.editSelectedLaptopRentalSettings[key] = { satuan_sewa: lap?.satuan_sewa || targetItem.paket_sewa || 'Hari' };
        });

        window.editPenyewaanBaseContext = {
            oldTglSelesai: targetItem.tgl_selesai || '',
            baseTotalBiaya: Number(String(targetItem.total_biaya || '0').replace(/\D/g, '')) || 0
        };

        const riwayatExt = Array.isArray(targetItem.riwayat_perpanjangan) ? targetItem.riwayat_perpanjangan : [];
        const riwayatExtHtml = riwayatExt.length > 0
            ? `<div class="bg-purple-50/70 border border-purple-200 rounded-lg p-2.5 text-[11px] space-y-1">
                    <span class="font-bold text-purple-800 block"><i class="fa-solid fa-clock-rotate-left mr-1"></i> Riwayat Perpanjangan (${riwayatExt.length}x):</span>
                    ${riwayatExt.map((ext, i) => `
                        <div class="text-purple-700 font-mono">• #${i + 1} (${escapeHtml(ext.tanggal_proses || '-')}): ${escapeHtml(ext.dari_tgl || '-')} ➔ ${escapeHtml(ext.sampai_tgl || '-')} (+Rp ${Number(ext.biaya_perpanjangan || 0).toLocaleString('id-ID')})</div>
                    `).join('')}
               </div>`
            : '';

        fieldsContainer.innerHTML = `
            ${cabangEditHtml}
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Nama Penyewa</label><input type="text" id="edit-penyewa" value="${escapeHtml(targetItem.penyewa || '')}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">No. WhatsApp</label><input type="tel" id="edit-no_wa" pattern="[0-9]*" oninput="this.value = this.value.replace(/[^0-9]/g, '')" value="${escapeHtml(targetItem.no_wa || '')}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div class="grid grid-cols-2 gap-2">
                <div><label class="block text-xs font-semibold text-slate-500 mb-1">Tanggal Mulai</label><input type="date" id="edit-tgl_mulai" value="${targetItem.tgl_mulai || ''}" onchange="window.onEditPenyewaanDateOrUnitChange(true)" required class="w-full border p-2 text-sm rounded-lg"></div>
                <div><label class="block text-xs font-semibold text-slate-500 mb-1">Tanggal Selesai</label><input type="date" id="edit-tgl_selesai" value="${targetItem.tgl_selesai || ''}" onchange="window.onEditPenyewaanDateOrUnitChange(true)" required class="w-full border p-2 text-sm rounded-lg"></div>
            </div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Tanggal Perpanjangan</label><input type="date" id="edit-tgl_perpanjangan" value="${targetItem.tgl_perpanjangan || ''}" readonly class="w-full border p-2 text-sm rounded-lg bg-slate-100 text-slate-600 cursor-not-allowed"></div>
            <!-- Kotak Input Harga Sewa Perpanjangan (Otomatis muncul saat Tgl Selesai dimajukan) -->
            <div id="edit-perpanjangan-container" class="hidden md:col-span-2 bg-purple-50 border border-purple-300 rounded-xl p-3 space-y-2">
                <div class="flex items-center justify-between">
                    <span class="text-xs font-extrabold text-purple-900"><i class="fa-solid fa-calendar-plus mr-1"></i> Terdeteksi Perpanjangan Sewa</span>
                    <span id="edit-perpanjangan-durasi-info" class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-200 text-purple-900">+0 Hari</span>
                </div>
                <div>
                    <label class="block text-[11px] font-bold text-purple-800 mb-1">Harga Sewa Perpanjangan (Rp)</label>
                    <input type="text" id="edit-biaya-perpanjangan" oninput="window.onEditBiayaPerpanjanganInput(this)" placeholder="0" class="w-full border border-purple-300 bg-white p-2 text-sm font-bold text-purple-900 rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none">
                    <p class="text-[10px] text-purple-700 mt-1">*Otomatis dihitung dari tambahan durasi dan langsung ditambahkan ke Total Biaya di bawah (bisa diedit manual).</p>
                </div>
            </div>

            ${riwayatExtHtml}

            <div class="md:col-span-2 space-y-1.5 border-t border-slate-200 pt-3 mt-1">
                <div class="flex justify-between items-center">
                    <label class="block text-xs font-semibold text-slate-500">Edit Unit & Harga Sewa Custom (Bisa Centang Banyak)</label>
                    <span id="edit-laptop-count-badge" class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-cyan-100 text-cyan-800">
                        ${window.editSelectedLaptopKeys ? window.editSelectedLaptopKeys.length : 0} Unit Terpilih
                    </span>
                </div>
                <div class="relative">
                    <i class="fa-solid fa-magnifying-glass absolute left-3 top-2.5 text-gray-400 text-xs"></i>
                    <input type="text" id="search-edit-laptop" oninput="window.populateEditLaptopCheckboxes()" placeholder="Ketik Merk, Tipe, SN, atau Kode Toko..." class="w-full pl-8 pr-4 py-1.5 border border-gray-300 rounded-lg text-xs focus:ring-1 focus:ring-cyan-500 focus:outline-none bg-slate-50">
                </div>
                <div id="edit-checkbox-laptop-container" class="border border-gray-300 rounded-xl p-2 max-h-52 overflow-y-auto bg-white space-y-1.5 custom-table-scrollbar">
                    <span class="text-xs text-gray-400 italic block py-2 text-center">Memuat list laptop...</span>
                </div>
            </div>

            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Total Biaya (Rp)</label>
                <input type="text" id="edit-total_biaya" value="${window.formatCurrencyInput(String(targetItem.total_biaya || ''))}" oninput="this.value = window.formatCurrencyInput(this.value)" required class="w-full border p-2 text-sm rounded-lg">
            </div>
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Status Sewa</label>
                <select id="edit-status" onchange="window.onEditPenyewaanDateOrUnitChange(true)" class="w-full border p-2 text-sm rounded-lg">
                    <option value="Proses" ${targetItem.status === 'Proses' || targetItem.status === 'Perpanjangan' ? 'selected' : ''}>Proses</option>
                    <option value="Selesai" ${targetItem.status === 'Selesai' ? 'selected' : ''}>Selesai</option>
                    <option value="Dibatalkan" ${targetItem.status === 'Dibatalkan' ? 'selected' : ''}>Dibatalkan</option>
                </select>
            </div>
        `;
        
        setTimeout(() => { 
            populateEditLaptopCheckboxes(); 
            window.onEditPenyewaanDateOrUnitChange(false);
        }, 50);

    } else if (window.currentTab === 'list_office') {
        fieldsContainer.innerHTML = `
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Tanggal Invite</label><input type="date" id="edit-tanggal" value="${formatDateForInput(targetItem.tanggal)}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Nama User</label><input type="text" id="edit-nama_user" value="${targetItem.nama_user || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Akun Gmail & Office</label><input type="text" id="edit-akun" value="${targetItem.akun || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Password</label>
                <div class="relative">
                    <input type="password" id="edit-password" value="${targetItem.password || ''}" required class="w-full border p-2 pr-10 text-sm rounded-lg">
                    <button type="button" onclick="window.togglePassword('edit-password', 'edit-eye')" class="absolute right-3 top-2.5 text-gray-400 hover:text-cyan-600 focus:outline-none transition">
                        <i id="edit-eye" class="fa-solid fa-eye"></i>
                    </button>
                </div>
            </div>
            
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Pemulihan</label><input type="text" id="edit-pemulihan" value="${targetItem.pemulihan || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Tipe Akun</label>
                <select id="edit-tipe_akun" class="w-full border p-2 text-sm rounded-lg bg-white">
                    <option value="Anggota" ${targetItem.tipe_akun === 'Anggota' ? 'selected' : ''}>Anggota (Member)</option>
                    <option value="Utama" ${targetItem.tipe_akun === 'Utama' ? 'selected' : ''}>Utama (Server / Host)</option>
                    <option value="Personal" ${targetItem.tipe_akun === 'Personal' ? 'selected' : ''}>Personal</option>
                </select>
            </div>

            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Lisensi Office</label>
                <select id="edit-office-select" class="w-full border p-2 text-sm rounded-lg bg-white">
                    <option value="">Pilih Jenis Office</option>
                    <option value="365 Family">365 Family</option>
                    <option value="365 Personal">365 Personal</option>
                    <option value="Home & Student 2016">Home & Student 2016</option>
                    <option value="Home & Student 2019">Home & Student 2019</option>
                    <option value="Home & Student 2021">Home & Student 2021</option>
                    <option value="Home 2024">Home 2024</option>
                </select>
            </div>
            <div id="edit-server-container" class="mt-2">
                <label class="block text-xs font-semibold text-slate-500 mb-1">Kaitkan ke Server Utama</label>
                <select id="edit-server_utama" class="w-full border p-2 text-sm rounded-lg bg-white">
                    <option value="">(Memuat daftar server...)</option>
                </select>
            </div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Name (Device / Identitas)</label><input type="text" id="edit-name" value="${targetItem.name || ''}" class="w-full border p-2 text-sm rounded-lg"></div>
            
            <div id="edit-masa-aktif-container" class="${targetItem.tipe_akun === 'Anggota' ? 'hidden' : ''}">
                <label class="block text-xs font-semibold text-slate-500 mb-1">Masa Aktif</label>
                <input type="text" id="edit-masa_aktif" value="${targetItem.masa_aktif || ''}" required class="w-full border p-2 text-sm rounded-lg">
            </div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Status Lisensi</label><select id="edit-status" class="w-full border p-2 text-sm rounded-lg bg-white"><option value="Aktif" ${targetItem.status === 'Aktif' ? 'selected' : ''}>Aktif</option><option value="Tidak Aktif" ${targetItem.status === 'Tidak Aktif' ? 'selected' : ''}>Tidak Aktif</option><option value="Permanen" ${targetItem.status === 'Permanen' ? 'selected' : ''}>Permanen</option></select></div>
        `;
    } else if (window.currentTab === 'user_management') {
        fieldsContainer.innerHTML = `
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Nama Lengkap</label><input type="text" id="edit-name-user" value="${targetItem.name || ''}" required class="w-full border p-2 text-sm rounded-lg"></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Email Akun</label><input type="email" id="edit-email-user" value="${targetItem.email || ''}" required class="w-full border p-2 text-sm rounded-lg" readonly></div>
            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Password Baru (Kosongkan jika tak diubah)</label><input type="password" id="edit-password-user" class="w-full border p-2 text-sm rounded-lg"></div>
            
            <div>
                <label class="block text-xs font-semibold text-slate-500 mb-1">Posisi Utama</label>
                <select id="edit-role-user" class="w-full border p-2 text-sm rounded-lg bg-white">
                    <option value="Sales Counter" ${targetItem.role === 'Sales Counter' ? 'selected' : ''}>Sales Counter</option>
                    <option value="Teknisi" ${targetItem.role === 'Teknisi' ? 'selected' : ''}>Teknisi (Sembunyikan Form)</option>
                    <option value="Customer Service" ${targetItem.role === 'Customer Service' ? 'selected' : ''}>Customer Service</option>
                    <option value="Admin" ${targetItem.role === 'Admin' ? 'selected' : ''}>Admin</option>
                </select>
            </div>

            <div><label class="block text-xs font-semibold text-slate-500 mb-1">Wilayah Cabang</label><select id="edit-branch-user" class="w-full border p-2 text-sm rounded-lg bg-white"><option value="Head Office" ${targetItem.branch === 'Head Office' ? 'selected' : ''}>Head Office (Semua)</option><option value="Monumen Emmy Saelan" ${targetItem.branch === 'Monumen Emmy Saelan' ? 'selected' : ''}>Monumen Emmy Saelan</option><option value="Perintis" ${targetItem.branch === 'Perintis' ? 'selected' : ''}>Perintis</option></select></div>
            <div class="md:col-span-2 border-t pt-3 mt-2">
                <span class="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-2"><i class="fa-solid fa-key mr-1"></i> Edit Hak Akses Menu</span>
                <div class="border border-gray-200 rounded-xl p-3 max-h-40 overflow-y-auto bg-slate-50 custom-table-scrollbar">
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-dashboard" ${targetItem.permissions?.dashboard ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>Dashboard</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-services" ${targetItem.permissions?.services ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>Log Service</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-penyewaan" ${targetItem.permissions?.penyewaan ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>Penyewaan</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-cctv" ${targetItem.permissions?.cctv ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>CCTV</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-list_laptop" ${targetItem.permissions?.list_laptop ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>Laptop Gudang</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-laptop_display" ${targetItem.permissions?.laptop_display ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>Laptop Display</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-inventaris" ${targetItem.permissions?.inventaris ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>Inventaris Alat & Part</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-master_jasa" ${targetItem.permissions?.master_jasa ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>Master Jasa</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-katalog_produk" ${targetItem.permissions?.katalog_produk ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>Katalog Produk</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-log_penjualan" ${targetItem.permissions?.log_penjualan ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>Log Penjualan</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-list_office" ${targetItem.permissions?.list_office ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>List Office</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-user_management" ${targetItem.permissions?.user_management ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>User Management</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-activity_logs" ${targetItem.permissions?.activity_logs ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>Riwayat Aktivitas</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-backup" ${targetItem.permissions?.backup_database ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>Backup Database</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-export" ${targetItem.permissions?.export_excel ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>Export Excel</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-import" ${targetItem.permissions?.import_excel ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>Import Excel</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-edit" ${targetItem.permissions?.edit_data ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>Edit Data</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-delete" ${targetItem.permissions?.delete_data ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>Hapus Data</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-cetak" ${targetItem.permissions?.cetak_nota ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>Cetak Nota</span>
                        </label>
                        <label class="flex items-center space-x-2 p-1.5 hover:bg-white rounded cursor-pointer transition">
                            <input type="checkbox" id="edit-perm-unduh_laporan" ${targetItem.permissions?.unduh_laporan ? 'checked' : ''} class="rounded text-cyan-600 border-gray-300">
                            <span>Pusat Unduh Laporan</span>
                        </label>
                    </div>
                </div>
            </div>
        `;
    }

    const editModalPanel = document.getElementById('edit-modal-panel');
    if (window.currentTab === 'list_laptop') {
        if (editModalPanel) {
            editModalPanel.classList.remove('max-w-lg');
            editModalPanel.classList.add('max-w-3xl');
        }
        fieldsContainer.className = 'grid grid-cols-1 md:grid-cols-2 gap-4 flex-1 min-h-0 overflow-y-auto pr-1';
        Array.from(fieldsContainer.children).forEach(field => field.classList.add('min-w-0'));
    } else {
        if (editModalPanel) {
            editModalPanel.classList.remove('max-w-3xl');
            editModalPanel.classList.add('max-w-lg');
        }
        fieldsContainer.className = 'grid grid-cols-1 gap-4 flex-1 min-h-0 overflow-y-auto pr-1';
    }

    if (window.userBranch) {
        const editCabang = document.getElementById('edit-cabang');
        if (editCabang) {
            editCabang.value = window.userBranch;
            editCabang.readOnly = true;
            editCabang.className = "w-full border p-2 text-sm rounded-lg bg-gray-100 text-gray-500 cursor-not-allowed focus:outline-none";
        }
    }

    const editModal = document.getElementById('edit-modal');
    if (editModal) editModal.classList.remove('hidden');

    if (window.currentTab === 'list_office') {
        const editTipe = document.getElementById('edit-tipe_akun');
        const editServerSelect = document.getElementById('edit-server_utama');
        const editOfficeSelect = document.getElementById('edit-office-select');
        const editMasaAktifCont = document.getElementById('edit-masa-aktif-container');
        const editMasaAktifInput = document.getElementById('edit-masa_aktif');

        if (editServerSelect) {
            const master = window.globalDataCloud['list_office'] || [];
            const utamaAccounts = master.filter(i => (i?.tipe_akun || '').toString().toLowerCase() === 'utama');
            const options = utamaAccounts.map(utama => {
                const email = utama?.akun || '';
                const linkedMembers = master.filter(it => (it?.server_utama || '') === email && (it?.tipe_akun || '').toString().toLowerCase() === 'anggota' && it._firebaseKey !== targetItem._firebaseKey);
                const slotsLeft = Math.max(0, 5 - linkedMembers.length);
                if (slotsLeft > 0 || (targetItem.server_utama && targetItem.server_utama === email)) {
                    return `<option value="${escapeHtml(email)}"${targetItem.server_utama === email ? ' selected' : ''}>${escapeHtml(email)} (Sisa ${slotsLeft} Slot)</option>`;
                }
                return '';
            }).filter(Boolean).join('');
            editServerSelect.innerHTML = `<option value="">(Pilih Server Utama)</option>` + options;
        }

        function handleEditTipeChange() {
            if (!editTipe) return;
            const v = editTipe.value || '';
            const srvCont = document.getElementById('edit-server-container');
            const editMasaAktifInput = document.getElementById('edit-masa_aktif');

            if (v === 'Anggota') {
                if (srvCont) srvCont.style.display = '';
                if (editMasaAktifCont) editMasaAktifCont.classList.add('hidden'); 
                if (editMasaAktifInput) {
                    editMasaAktifInput.removeAttribute('required');
                }
            } else {
                if (srvCont) srvCont.style.display = 'none';
                if (editMasaAktifCont) editMasaAktifCont.classList.remove('hidden'); 
                if (editMasaAktifInput) {
                    editMasaAktifInput.setAttribute('required', 'required');
                }
                if (editServerSelect) editServerSelect.value = '';
                if (editOfficeSelect) editOfficeSelect.disabled = false;
            }
        }

        if (editTipe) {
            editTipe.addEventListener('change', handleEditTipeChange);
            setTimeout(() => { handleEditTipeChange(); }, 50);
        }

        if (editServerSelect) {
            editServerSelect.addEventListener('change', () => {
                const v = editServerSelect.value || '';
                if (v) {
                    if (editOfficeSelect) {
                        editOfficeSelect.value = '365 Family';
                        editOfficeSelect.disabled = true;
                    }
                    const master = window.globalDataCloud['list_office'] || [];
                    const matchedServer = master.find(it => (it?.akun || '').toString() === v && (it?.tipe_akun || '').toString().toLowerCase() === 'utama');
                    if (matchedServer && editMasaAktifInput) {
                        editMasaAktifInput.value = matchedServer.masa_aktif || '';
                    }
                } else {
                    if (editOfficeSelect) {
                        editOfficeSelect.disabled = false;
                    }
                }
            });
        }
    }
}

function closeEditModal() {
    const editModal = document.getElementById('edit-modal');
    if (editModal) editModal.classList.add('hidden');
}

function populateLaptopCheckboxes() {
    const container = document.getElementById('checkbox-laptop-container');
    if(!container) return;

    const form = document.getElementById('operational-form');
    const branchSelect = form ? form.querySelector('[name="cabang"]') : null;
    const selectedBranch = branchSelect ? branchSelect.value : '';

    if (branchSelect && !branchSelect.dataset.listenerAttached) {
        branchSelect.dataset.listenerAttached = 'true';
        branchSelect.addEventListener('change', () => {
            window.selectedLaptopKeys = [];
            window.selectedLaptopCustomPrices = {};
            window.selectedLaptopRentalSettings = {};
            populateLaptopCheckboxes();
            if (window.recalculatePenyewaanTotal) window.recalculatePenyewaanTotal();
        });
    }

    const masterLaptop = window.globalDataCloud['list_laptop'] || [];
    if(masterLaptop.length === 0) {
        container.innerHTML = `<span class="text-xs text-gray-400 italic">Tidak ada unit di gudang (Isi di menu Unit Penyewaan)</span>`;
        return;
    }

    const searchInput = document.getElementById('search-form-laptop');
    const searchQuery = searchInput ? searchInput.value.toLowerCase() : '';

    const filteredLaptop = masterLaptop.filter(lap => {
        if (selectedBranch && lap.cabang !== selectedBranch) return false;
        if (lap.status !== 'Tersedia') return false;

        const brand = (lap.merk || '').toLowerCase();
        const type = (lap.tipe || '').toLowerCase();
        const sn = (lap.sn || '').toLowerCase();
        const spec = (lap.spek || '').toLowerCase();
        const kdtoko = (lap.kode_toko || '').toLowerCase();
        return brand.includes(searchQuery) || type.includes(searchQuery) || sn.includes(searchQuery) || spec.includes(searchQuery) || kdtoko.includes(searchQuery);
    });

    if(filteredLaptop.length === 0) {
        container.innerHTML = `<span class="text-xs text-gray-400 italic block py-2 text-center">Tidak ada unit yang tersedia (Ready) pada cabang ini.</span>`;
        return;
    }

    const customMap = window.selectedLaptopCustomPrices || {};
    const rentalSettings = window.selectedLaptopRentalSettings || {};

    let html = '';
    filteredLaptop.forEach((lap) => {
        const snText = lap.sn ? lap.sn : 'Tanpa SN'; 
        const kdTokoText = lap.kode_toko ? lap.kode_toko : '-';
        const jenisIcon = (lap.jenis_unit === 'Printer') ? '🖨️' : '💻';
        const defaultHarga = Number(lap.harga_sewa) || 0;
        const satuanDefault = lap.satuan_sewa || 'Hari';
        const infoText = `• [${lap.jenis_unit || 'Laptop'}] ${lap.merk} ${lap.tipe} [SN: ${snText}] [Kode: ${kdTokoText}]`;
        const isChecked = window.selectedLaptopKeys.includes(lap._firebaseKey);
        const currentPrice = customMap[lap._firebaseKey] !== undefined ? customMap[lap._firebaseKey] : defaultHarga;
        
        html += `
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2 ${isChecked ? 'bg-cyan-50/40 border border-cyan-300' : 'hover:bg-slate-50 border border-transparent'} rounded-lg transition text-sm">
                <label class="flex items-start space-x-3 cursor-pointer flex-1">
                    <input type="checkbox" 
                           name="selected_laptops" 
                           value="${escapeHtml(infoText)}" 
                           data-key="${lap._firebaseKey}" 
                           ${isChecked ? 'checked' : ''}
                           onchange="window.syncCheckboxState(this)"
                           class="mt-1 rounded text-cyan-600 focus:ring-cyan-500 focus:outline-none border-gray-300">
                    <div>
                        <span class="font-semibold text-slate-800">${jenisIcon} ${escapeHtml(lap.merk)} ${escapeHtml(lap.tipe)}</span> 
                        <span class="text-xs font-mono bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded font-bold ml-1">${escapeHtml(kdTokoText)}</span>
                        <span class="block text-xs text-gray-500">SN: <span class="font-mono text-cyan-600 font-medium">${escapeHtml(snText)}</span> | ${lap.spek ? escapeHtml(lap.spek.replace(/\n/g, ' / ')) : ''}</span>
                        <span class="block text-[11px] text-emerald-700 font-semibold">Default Sewa: Rp ${defaultHarga.toLocaleString('id-ID')} / ${escapeHtml(satuanDefault)}</span>
                        ${lap.catatan ? `<span class="block text-[11px] text-amber-600 font-medium italic">Catatan: ${escapeHtml(lap.catatan)}</span>` : ''}
                    </div>
                </label>
                ${isChecked ? `
                    <div class="pl-7 sm:pl-0 shrink-0 space-y-1 text-right">
                        <label class="block text-[10px] font-bold text-slate-500 uppercase">Satuan dan Tarif Unit</label>
                        <select id="unit-satuan-${lap._firebaseKey}" onchange="window.updateSelectedLaptopRentalUnit('${lap._firebaseKey}', this)" class="w-28 border border-gray-300 rounded p-1 text-xs bg-white">
                            <option value="Hari" ${(rentalSettings[lap._firebaseKey]?.satuan_sewa || satuanDefault) === 'Hari' ? 'selected' : ''}>Per Hari</option>
                            <option value="Bulan" ${(rentalSettings[lap._firebaseKey]?.satuan_sewa || satuanDefault) === 'Bulan' ? 'selected' : ''}>Per Bulan</option>
                            <option value="Tahun" ${(rentalSettings[lap._firebaseKey]?.satuan_sewa || satuanDefault) === 'Tahun' ? 'selected' : ''}>Per Tahun</option>
                        </select>
                        <div class="flex items-center gap-1 justify-end">
                            <span class="text-xs font-bold text-slate-400">Rp</span>
                            <input type="text" 
                                   value="${currentPrice > 0 ? window.formatCurrencyInput(String(currentPrice)) : ''}" 
                                   placeholder="0"
                                   oninput="window.updateSelectedLaptopCustomPrice('${lap._firebaseKey}', this)"
                                   class="w-28 border border-cyan-400 rounded-lg p-1.5 text-xs font-bold text-right text-slate-800 bg-white focus:ring-1 focus:ring-cyan-500 focus:outline-none">
                        </div>
                        <span id="unit-duration-${lap._firebaseKey}" class="block text-[10px] text-slate-500">Isi tanggal sewa</span>
                        <span id="unit-subtotal-${lap._firebaseKey}" class="block text-[10px] font-bold text-cyan-700 font-mono">Subtotal: Rp 0</span>
                    </div>
                ` : ''}
            </div>
        `;
    });
    container.innerHTML = html;
    if (window.recalculatePenyewaanTotal) window.recalculatePenyewaanTotal();
}

function populateEditLaptopCheckboxes() {
    const container = document.getElementById('edit-checkbox-laptop-container');
    if(!container) return;

    const selectedBranch = document.getElementById('edit-cabang')?.value || '';
    const masterLaptop = window.globalDataCloud['list_laptop'] || [];
    const searchInput = document.getElementById('search-edit-laptop');
    const searchQuery = searchInput ? searchInput.value.toLowerCase() : '';
    
    const filteredLaptop = masterLaptop.filter(lap => {
        if (selectedBranch && lap.cabang !== selectedBranch) return false;

        const brand = (lap.merk || '').toLowerCase();
        const type = (lap.tipe || '').toLowerCase();
        const sn = (lap.sn || '').toLowerCase();
        const spec = (lap.spek || '').toLowerCase();
        const kdtoko = (lap.kode_toko || '').toLowerCase();
        return brand.includes(searchQuery) || type.includes(searchQuery) || sn.includes(searchQuery) || spec.includes(searchQuery) || kdtoko.includes(searchQuery);
    });

    if(filteredLaptop.length === 0) {
        container.innerHTML = `<span class="text-xs text-gray-400 italic block py-2 text-center">Unit laptop/printer tidak ditemukan pada cabang ini.</span>`;
        return;
    }

    const customMap = window.editSelectedLaptopCustomPrices || {};
    const rentalSettings = window.editSelectedLaptopRentalSettings || {};

    let html = '';
    filteredLaptop.forEach((lap) => {
        const isMine = window.editSelectedLaptopKeys.includes(lap._firebaseKey);
        const isDisabled = lap.status !== 'Tersedia' && !isMine;
        const isChecked = isMine;
        
        const snText = lap.sn ? lap.sn : 'Tanpa SN';
        const kdTokoText = lap.kode_toko ? lap.kode_toko : '-';
        const jenisIcon = (lap.jenis_unit === 'Printer') ? '🖨️' : '💻';
        const defaultHarga = Number(lap.harga_sewa) || 0;
        const currentPrice = customMap[lap._firebaseKey] !== undefined ? customMap[lap._firebaseKey] : defaultHarga;
        const infoText = `${lap.merk} ${lap.tipe} [SN: ${snText}]`;
        
        html += `
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2 rounded-lg transition text-sm ${isDisabled ? 'text-gray-400 bg-gray-50' : (isChecked ? 'bg-cyan-50/40 border border-cyan-300' : 'hover:bg-slate-50')}">
                <label class="flex items-start space-x-3 flex-1 ${isDisabled ? '' : 'cursor-pointer'}">
                    <input type="checkbox" 
                           value="${escapeHtml(infoText)}" 
                           data-key="${lap._firebaseKey}" 
                           ${isDisabled ? 'disabled' : ''} 
                           ${isChecked ? 'checked' : ''}
                           onchange="window.syncEditCheckboxState(this)"
                           class="mt-1 rounded text-cyan-600 focus:ring-cyan-500 focus:outline-none border-gray-300 disabled:bg-gray-200">
                    <div>
                        <span class="font-semibold text-slate-800">${jenisIcon} ${escapeHtml(lap.merk)} ${escapeHtml(lap.tipe)}</span> 
                        <span class="text-[10px] font-mono bg-slate-100 text-slate-600 px-1 py-0.5 rounded font-bold ml-1">${escapeHtml(kdTokoText)}</span>
                        <span class="block text-[10px] text-gray-500">SN: <span class="font-mono text-cyan-600 font-medium">${escapeHtml(snText)}</span></span>
                        ${isDisabled ? `<span class="text-[10px] bg-rose-100 text-rose-800 px-1.5 py-0.2 rounded font-semibold mt-0.5 inline-block">${escapeHtml(lap.status)}</span>` : ''}
                    </div>
                </label>
                ${isChecked && !isDisabled ? `
                    <div class="pl-7 sm:pl-0 shrink-0 space-y-0.5 text-right">
                        <label class="block text-[9px] font-bold text-slate-500 uppercase">Satuan dan Tarif Unit</label>
                        <select id="edit-unit-satuan-${lap._firebaseKey}" onchange="window.updateEditSelectedLaptopRentalUnit('${lap._firebaseKey}', this)" class="w-24 border border-gray-300 rounded p-1 text-[10px] bg-white">
                            <option value="Hari" ${(rentalSettings[lap._firebaseKey]?.satuan_sewa || lap.satuan_sewa || 'Hari') === 'Hari' ? 'selected' : ''}>Per Hari</option>
                            <option value="Bulan" ${(rentalSettings[lap._firebaseKey]?.satuan_sewa || lap.satuan_sewa || 'Hari') === 'Bulan' ? 'selected' : ''}>Per Bulan</option>
                            <option value="Tahun" ${(rentalSettings[lap._firebaseKey]?.satuan_sewa || lap.satuan_sewa || 'Hari') === 'Tahun' ? 'selected' : ''}>Per Tahun</option>
                        </select>
                        <div class="flex items-center gap-1 justify-end">
                            <span class="text-[11px] font-bold text-slate-400">Rp</span>
                            <input type="text" 
                                   value="${currentPrice > 0 ? window.formatCurrencyInput(String(currentPrice)) : ''}" 
                                   placeholder="0"
                                   oninput="window.updateEditSelectedLaptopCustomPrice('${lap._firebaseKey}', this)"
                                   class="w-24 border border-cyan-400 rounded-lg p-1 text-xs font-bold text-right text-slate-800 bg-white focus:ring-1 focus:ring-cyan-500 focus:outline-none">
                        </div>
                        <span id="edit-unit-duration-${lap._firebaseKey}" class="block text-[10px] text-slate-500">Isi tanggal sewa</span>
                        <span id="edit-unit-subtotal-${lap._firebaseKey}" class="block text-[10px] font-bold text-cyan-700 font-mono">Subtotal: Rp 0</span>
                    </div>
                ` : ''}
            </div>
        `;
    });
    container.innerHTML = html;
}

function syncCheckboxState(cb) {
    const laptopKey = cb.getAttribute('data-key');
    if (!window.selectedLaptopCustomPrices) window.selectedLaptopCustomPrices = {};

    if (cb.checked) {
        if (!window.selectedLaptopKeys.includes(laptopKey)) {
            window.selectedLaptopKeys.push(laptopKey);
        }
        if (window.selectedLaptopCustomPrices[laptopKey] === undefined) {
            const lap = (window.globalDataCloud['list_laptop'] || []).find(l => l._firebaseKey === laptopKey);
            window.selectedLaptopCustomPrices[laptopKey] = Number(lap?.harga_sewa) || 0;
        }
    } else {
        window.selectedLaptopKeys = window.selectedLaptopKeys.filter(key => key !== laptopKey);
        delete window.selectedLaptopCustomPrices[laptopKey];
        if (window.selectedLaptopRentalSettings) delete window.selectedLaptopRentalSettings[laptopKey];
    }
    populateLaptopCheckboxes();
}

function syncEditCheckboxState(cb) {
    const laptopKey = cb.getAttribute('data-key');
    if (!window.editSelectedLaptopKeys) window.editSelectedLaptopKeys = [];
    if (!window.editSelectedLaptopCustomPrices) window.editSelectedLaptopCustomPrices = {};
    
    if (cb.checked) {
        if (!window.editSelectedLaptopKeys.includes(laptopKey)) {
            window.editSelectedLaptopKeys.push(laptopKey);
        }
        if (window.editSelectedLaptopCustomPrices[laptopKey] === undefined) {
            const lap = (window.globalDataCloud['list_laptop'] || []).find(l => l._firebaseKey === laptopKey);
            window.editSelectedLaptopCustomPrices[laptopKey] = Number(lap?.harga_sewa) || 0;
        }
    } else {
        window.editSelectedLaptopKeys = window.editSelectedLaptopKeys.filter(key => key !== laptopKey);
        delete window.editSelectedLaptopCustomPrices[laptopKey];
        if (window.editSelectedLaptopRentalSettings) delete window.editSelectedLaptopRentalSettings[laptopKey];
    }

    const badge = document.getElementById('edit-laptop-count-badge');
    if (badge) {
        badge.innerText = `${window.editSelectedLaptopKeys.length} Unit Terpilih`;
    }
    populateEditLaptopCheckboxes();
    window.onEditPenyewaanDateOrUnitChange(true);
}

function markAsSelesai(firebaseKey) {
    const perms = window.currentUser.permissions || {};
    if (perms.edit_data !== true && perms.edit_data !== 'true') {
        alert("Anda tidak memiliki hak akses untuk menyelesaikan transaksi.");
        return;
    }

    if(confirm("Apakah unit laptop sudah dikembalikan dan transaksi selesai?")) {
        const sewaItem = (window.globalDataCloud['penyewaan'] || []).find(item => item._firebaseKey === firebaseKey);
        if (sewaItem) {
            const finishUpdates = { [`penyewaan/${firebaseKey}/status`]: 'Selesai' };
            getRentalLinkedKeys(sewaItem).forEach(laptopKey => { finishUpdates[`list_laptop/${laptopKey}/status`] = 'Tersedia'; });
            update(ref(db), finishUpdates).then(() => {
                if (window.logActivity) window.logActivity('Ubah', 'penyewaan', `Menyelesaikan pengembalian sewa unit ID #${sewaItem.id} atas nama ${sewaItem.penyewa}.`);
                if (window.showToast) window.showToast("Status penyewaan diubah menjadi Selesai!");
            });
        }
    }
}

function deleteRow(firebaseKey) {
    const perms = window.currentUser.permissions || {};
    if (perms.delete_data !== true && perms.delete_data !== 'true') {
        alert("Anda tidak memiliki hak akses untuk menghapus data.");
        return;
    }

    let confirmationMessage = "Apakah Anda yakin ingin menghapus data ini secara permanen?";
    if (window.currentTab === 'user_management') {
        confirmationMessage = "Hapus profil pengguna ini dari database?\n\nKredensial login disarankan juga dihapus secara manual di Firebase Console.";
    }

    const currentDataList = window.globalDataCloud[window.currentTab] || [];
    const targetItem = currentDataList.find(item => item._firebaseKey === firebaseKey);
    if (!targetItem) return;

    if(confirm(confirmationMessage)) {
        const targetRowRef = ref(db, `${window.currentTab}/${firebaseKey}`);
        let deletePromise;
        if (window.currentTab === 'penyewaan') {
            const sewaItem = (window.globalDataCloud['penyewaan'] || []).find(item => item._firebaseKey === firebaseKey);
            const deleteUpdates = { [`penyewaan/${firebaseKey}`]: null };
            if (sewaItem && sewaItem.status !== 'Selesai') {
                getRentalLinkedKeys(sewaItem).forEach(laptopKey => {
                    deleteUpdates[`list_laptop/${laptopKey}/status`] = 'Tersedia';
                });
            }
            deletePromise = update(ref(db), deleteUpdates);
        } else {
            deletePromise = remove(targetRowRef);
        }
        
        let targetLogDesc = targetItem?.pelanggan || targetItem?.penyewa || targetItem?.klien || targetItem?.merk || targetItem?.nama_user || targetItem?.name || targetItem?.nama_barang || '-';
        
        deletePromise
            .then(() => {
                if (window.reindexSequentialIdsForTab) {
                    return window.reindexSequentialIdsForTab(window.currentTab, firebaseKey);
                }
            })
            .then(() => {
                if (window.logActivity) window.logActivity('Hapus', window.currentTab, `Menghapus baris data ID #${targetItem.id} (Detail: ${targetLogDesc}) pada modul ${window.currentTab}.`);
            })
            .catch((error) => {
                console.warn('Gagal reindex ID setelah hapus data:', error);
                if (window.showToast) window.showToast('Data terhapus, tetapi pengurutan ID tidak selesai.', 'warning');
            });
    }
}

// MODAL ADD BAHAN / JASA UNTUK SERVIS
function ensureBahanJasaModalExists() {
    if (document.getElementById('add-bahan-jasa-modal')) return;
    const modalDiv = document.createElement('div');
    modalDiv.innerHTML = `
        <div id="add-bahan-jasa-modal" class="hidden fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div class="bg-white rounded-xl shadow-xl border max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                <header class="bg-slate-900 text-white p-4 flex justify-between items-center">
                    <h3 class="font-bold flex items-center gap-2">
                        <i class="fa-solid fa-cart-plus text-cyan-400"></i> Tambah Bahan atau Jasa
                    </h3>
                    <button type="button" onclick="window.closeAddBahanJasaModal()" class="text-slate-400 hover:text-white transition p-1 rounded-lg hover:bg-slate-800">
                        <i class="fa-solid fa-xmark text-lg"></i>
                    </button>
                </header>
                <form id="add-bahan-jasa-form" onsubmit="window.saveBahanJasaItem(event)" class="p-6 space-y-4" autocomplete="off">
                    <div>
                        <label class="block text-xs font-semibold text-slate-500 mb-1">Jenis Item</label>
                        <select id="bj-type" required onchange="window.onBahanJasaTypeChange()" class="w-full border p-2 text-sm rounded-lg bg-white">
                            <option value="Jasa">Jasa / Tindakan</option>
                            <option value="Produk">Bahan / Sparepart</option>
                        </select>
                    </div>
                    <div class="space-y-2">
                        <label class="block text-xs font-semibold text-slate-500 mb-1">Nama Barang / Jasa</label>
                        <div class="relative">
                            <i class="fa-solid fa-magnifying-glass absolute left-3 top-3 text-slate-400 text-xs"></i>
                            <input type="text" id="bj-name" required oninput="window.onBahanJasaNameInput()" class="w-full pl-8 pr-4 py-2 border rounded-lg text-sm bg-white focus:outline-none focus:ring-1 focus:ring-cyan-500" placeholder="Ketik kata kunci untuk mencari...">
                        </div>
                        <div id="bj-autocomplete-results" class="border border-gray-300 rounded-xl p-3 max-h-48 overflow-y-auto bg-white space-y-2 custom-table-scrollbar">
                            <div class="text-center py-6 text-slate-400 text-xs italic">
                                Ketik nama barang/jasa di kolom pencarian di atas...
                            </div>
                        </div>
                    </div>
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-slate-500 mb-1">Kuantitas (Qty)</label>
                            <input type="number" id="bj-qty" min="1" value="1" required class="w-full border p-2 text-sm rounded-lg">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-500 mb-1">Harga Satuan (Rp)</label>
                            <input type="text" id="bj-price" required oninput="this.value = window.formatCurrencyInput(this.value)" class="w-full border p-2 text-sm rounded-lg" placeholder="0">
                        </div>
                    </div>
                    <div class="flex justify-end space-x-3 pt-4 border-t">
                        <button type="button" onclick="window.closeAddBahanJasaModal()" class="px-4 py-2 border rounded-lg text-sm text-gray-600 hover:bg-gray-100 font-medium transition">Batal</button>
                        <button type="submit" class="bg-cyan-600 hover:bg-cyan-700 text-white px-6 py-2.5 rounded-lg font-medium shadow-sm transition flex items-center space-x-2">
                            <i class="fa-solid fa-circle-check"></i> <span>Tambahkan</span>
                        </button>
                    </div>
                </form>
            </div>
        </div>
    `;
    document.body.appendChild(modalDiv.firstElementChild);
}

window.openAddBahanJasaModal = function(ticketKey) {
    ensureBahanJasaModalExists();
    activeBahanJasaTicketKey = ticketKey;
    document.getElementById('add-bahan-jasa-form').reset();
    window.onBahanJasaTypeChange();
    const modal = document.getElementById('add-bahan-jasa-modal');
    if (modal) modal.classList.remove('hidden');
};

window.closeAddBahanJasaModal = function() {
    const modal = document.getElementById('add-bahan-jasa-modal');
    if (modal) modal.classList.add('hidden');
};

window.onBahanJasaTypeChange = function() {
    const nameInput = document.getElementById('bj-name');
    const priceInput = document.getElementById('bj-price');
    const resultsBox = document.getElementById('bj-autocomplete-results');
    
    if (nameInput) {
        nameInput.value = '';
        delete nameInput.dataset.productKey;
    }
    if (priceInput) priceInput.value = '';
    if (resultsBox) {
        resultsBox.innerHTML = `<div class="text-center py-6 text-slate-400 text-xs italic">Ketik nama barang/jasa di kolom pencarian di atas...</div>`;
    }
};

window.onBahanJasaNameInput = function() {
    const typeSelect = document.getElementById('bj-type');
    const nameInput = document.getElementById('bj-name');
    const resultsBox = document.getElementById('bj-autocomplete-results');
    if (!typeSelect || !nameInput || !resultsBox) return;

    const query = nameInput.value.toLowerCase().trim();
    if (query.length < 1) {
        resultsBox.innerHTML = `<div class="text-center py-6 text-slate-400 text-xs italic">Ketik nama barang/jasa di kolom pencarian di atas...</div>`;
        return;
    }

    const type = typeSelect.value;
    let html = '';

    if (type === 'Jasa') {
        const list = window.globalDataCloud['master_jasa'] || [];
        const filtered = list.filter(item => (item.nama_jasa || '').toLowerCase().includes(query));
        
        if (filtered.length === 0) {
            html = `<div class="p-4 text-center text-xs text-slate-400 italic">Jasa tidak ditemukan di database</div>`;
        } else {
            filtered.forEach(item => {
                const name = item.nama_jasa;
                const price = Number(item.biaya_jasa) || 0;
                html += `
                    <div onclick="window.selectBahanJasaAutocomplete(this, '${escapeHtml(name)}', ${price}, '')" 
                         class="bj-item-card flex items-start space-x-3 p-3 bg-white border border-slate-200 hover:border-cyan-300 hover:bg-slate-50/50 rounded-xl transition cursor-pointer text-xs shadow-sm">
                        <div class="flex-grow space-y-1">
                            <div class="flex items-center gap-1.5">
                                <span class="font-extrabold text-slate-800 text-sm">🛠️ ${escapeHtml(name)}</span>
                            </div>
                            <div class="text-[11px] text-slate-500 font-semibold">Tindakan / Jasa Standar Toko</div>
                        </div>
                        <div class="text-right self-center">
                            <span class="font-extrabold text-slate-700 text-sm font-mono">Rp ${price.toLocaleString('id-ID')}</span>
                        </div>
                    </div>
                `;
            });
        }
    } else {
        const list = window.globalDataCloud['katalog_produk'] || [];
        const filtered = list.filter(item => (item.nama_barang || '').toLowerCase().includes(query));
        
        if (filtered.length === 0) {
            html = `<div class="p-4 text-center text-xs text-slate-400 italic">Bahan/aksesoris tidak ditemukan di database</div>`;
        } else {
            filtered.forEach(item => {
                const name = item.nama_barang;
                const price = Number(item.harga_jual) || 0;
                const stok = Number(item.stok) || 0;
                const productKey = item._firebaseKey;
                const isOutOfStock = stok <= 0;

                html += `
                    <div onclick="${isOutOfStock ? 'void(0)' : `window.selectBahanJasaAutocomplete(this, '${escapeHtml(name)}', ${price}, '${productKey}')`}" 
                         class="bj-item-card flex items-start space-x-3 p-3 bg-white border border-slate-200 hover:border-cyan-300 hover:bg-slate-50/50 rounded-xl transition cursor-pointer text-xs shadow-sm ${isOutOfStock ? 'opacity-50 cursor-not-allowed bg-rose-50/20' : ''}">
                        <div class="flex-grow space-y-1">
                            <div class="flex items-center gap-1.5 flex-wrap">
                                <span class="font-extrabold text-slate-800 text-sm">📦 ${escapeHtml(name)}</span>
                                <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${isOutOfStock ? 'bg-rose-100 text-rose-800 border-rose-200/40' : 'bg-emerald-100 text-emerald-800 border-emerald-200/40'}">
                                    Stok: ${stok} ${escapeHtml(item.satuan)}
                                </span>
                            </div>
                            <div class="text-[11px] text-slate-500 font-semibold">Kategori: <span class="text-slate-700 font-bold">${escapeHtml(item.kategori || 'Suku Cadang')}</span></div>
                        </div>
                        <div class="text-right self-center">
                            <span class="font-extrabold text-slate-700 text-sm font-mono">Rp ${price.toLocaleString('id-ID')}</span>
                        </div>
                    </div>
                `;
            });
        }
    }

    resultsBox.innerHTML = html;
};

window.selectBahanJasaAutocomplete = function(element, name, price, productKey) {
    const nameInput = document.getElementById('bj-name');
    const priceInput = document.getElementById('bj-price');

    if (nameInput) {
        nameInput.value = name;
        if (productKey) nameInput.dataset.productKey = productKey;
        else delete nameInput.dataset.productKey;
    }
    if (priceInput) priceInput.value = window.formatCurrencyInput(String(price));

    const allCards = document.querySelectorAll('.bj-item-card');
    allCards.forEach(card => {
        card.classList.remove('bg-cyan-50/70', 'border-cyan-400', 'ring-1', 'ring-cyan-400');
        card.classList.add('bg-white', 'border-slate-200');
    });

    if (element) {
        element.classList.remove('bg-white', 'border-slate-200');
        element.classList.add('bg-cyan-50/70', 'border-cyan-400', 'ring-1', 'ring-cyan-400');
    }
};

// MODAL VERIFIKASI PENGEMBALIAN LAPTOP SEWA
let activeReturnKey = ''; 

function ensurePengembalianModalExists() {
    if (document.getElementById('modal-pengembalian-laptop')) return;
    
    const modalDiv = document.createElement('div');
    modalDiv.innerHTML = `
        <div id="modal-pengembalian-laptop" class="hidden fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                <header class="bg-slate-900 text-white p-4 flex justify-between items-center px-6">
                    <h3 class="font-bold flex items-center gap-2 text-sm md:text-base">
                        <i class="fa-solid fa-clipboard-check text-emerald-400"></i> Verifikasi Pengembalian Unit
                    </h3>
                    <button type="button" onclick="window.closePengembalianModal()" class="text-slate-400 hover:text-white transition p-1 rounded-lg hover:bg-slate-800">
                        <i class="fa-solid fa-xmark text-lg"></i>
                    </button>
                </header>
                <div class="p-6 space-y-3.5 max-h-[75vh] overflow-y-auto custom-table-scrollbar bg-slate-50/50">
                    
                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2">
                        <div>
                            <h4 class="font-extrabold text-slate-800 text-xs md:text-sm">Daftar Laptop yang Harus Diperiksa:</h4>
                            <p class="text-[11px] text-slate-500">Centang unit jika kondisi fisik kembali dengan aman.</p>
                        </div>
                        <div class="flex items-center gap-2 self-end sm:self-auto flex-wrap">
                            <label class="flex items-center space-x-1.5 text-xs font-bold text-emerald-800 cursor-pointer select-none bg-emerald-50 hover:bg-emerald-100/80 px-2.5 py-1 rounded-lg border border-emerald-200/70 transition">
                                <input type="checkbox" id="pengembalian-check-all" onchange="window.toggleSelectAllPengembalian(this)" class="rounded text-emerald-600 focus:ring-emerald-500 w-3.5 h-3.5 cursor-pointer">
                                <span>Centang Semua</span>
                            </label>
                            <div class="flex items-center gap-1 text-xs font-bold text-slate-600 bg-white px-2.5 py-1 rounded-lg border border-slate-200 shadow-xs">
                                <span class="text-[11px] text-slate-400 font-semibold">Fisik Terverifikasi Aman:</span>
                                <span id="pengembalian-live-counter" class="text-emerald-600 font-mono font-black">0 / 0 Unit</span>
                            </div>
                        </div>
                    </div>

                    <div class="relative">
                        <i class="fa-solid fa-magnifying-glass absolute left-3.5 top-3 text-slate-400 text-xs"></i>
                        <input type="text" id="pengembalian-search-input" oninput="window.filterPengembalianList()" placeholder="Ketik Merk, Tipe, SN, atau Kode Toko..." class="w-full pl-9 pr-4 py-2 border border-cyan-400/70 rounded-xl text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none bg-white font-semibold text-slate-700 shadow-xs">
                    </div>

                    <div id="pengembalian-list-container" class="space-y-2.5 max-h-60 overflow-y-auto custom-table-scrollbar pr-1"></div>

                    <div class="border-t border-slate-200 pt-3 space-y-2 bg-white p-3 rounded-xl border">
                        <label class="flex items-center space-x-2 text-xs font-bold text-rose-600 cursor-pointer">
                            <input type="checkbox" id="pengembalian-dilema-toggle" onchange="window.toggleDilemaBermasalah()" class="rounded text-rose-600 focus:ring-rose-500 w-4 h-4 cursor-pointer">
                            <span>Ada Unit yang Kurang / Hilang / Rusak</span>
                        </label>
                        
                        <div id="pengembalian-catatan-container" class="hidden space-y-1">
                            <label class="block text-[10px] font-bold text-slate-500 uppercase">Catatan Masalah & Detail Denda (Wajib Diisi - Min. 5 Karakter)</label>
                            <textarea id="pengembalian-catatan-input" rows="2" placeholder="Tuliskan detail masalah unit yang hilang, didenda, dsb..." class="w-full border p-2 text-xs rounded-lg focus:ring-2 focus:ring-rose-500 focus:outline-none bg-slate-50"></textarea>
                        </div>
                    </div>

                </div>
                <div class="p-4 border-t bg-white flex justify-end space-x-3">
                    <button type="button" onclick="window.closePengembalianModal()" class="px-4 py-2 border rounded-lg text-sm text-gray-600 hover:bg-gray-100 font-medium transition">Batal</button>
                    <button type="button" id="pengembalian-submit-btn" disabled onclick="window.submitPengembalian()" class="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 rounded-lg text-sm font-bold shadow-sm transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5">
                        <i class="fa-solid fa-circle-check"></i> Selesaikan Transaksi
                    </button>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modalDiv.firstElementChild);

    const notesInput = document.getElementById('pengembalian-catatan-input');
    if (notesInput) {
        notesInput.addEventListener('input', window.onCheckboxPengembalianChange);
    }
}

window.openPengembalianModal = function(firebaseKey) {
    ensurePengembalianModalExists();
    activeReturnKey = firebaseKey;

    const sewaItem = (window.globalDataCloud['penyewaan'] || []).find(item => item._firebaseKey === firebaseKey);
    if (!sewaItem) return;

    const searchInput = document.getElementById('pengembalian-search-input');
    if (searchInput) searchInput.value = '';

    const dilemaToggle = document.getElementById('pengembalian-dilema-toggle');
    const catatanContainer = document.getElementById('pengembalian-catatan-container');
    const catatanInput = document.getElementById('pengembalian-catatan-input');
    const submitBtn = document.getElementById('pengembalian-submit-btn');

    if (dilemaToggle) {
        dilemaToggle.checked = false;
        dilemaToggle.disabled = false;
    }
    if (catatanContainer) catatanContainer.classList.add('hidden');
    const checkAllEl = document.getElementById('pengembalian-check-all');
    if (checkAllEl) checkAllEl.checked = false;

    if (catatanInput) catatanInput.value = '';
    if (submitBtn) submitBtn.disabled = true;

    const listContainer = document.getElementById('pengembalian-list-container');
    if (listContainer) {
        const masterLaptop = window.globalDataCloud['list_laptop'] || [];
        const linkedKeys = sewaItem._linkedLaptopKeys || [];
        let html = '';

        if (linkedKeys.length === 0) {
            html = `<p class="text-xs text-slate-400 italic text-center py-4">Tautan fisik laptop kosong di sistem. Silakan hubungi admin.</p>`;
        } else {
            linkedKeys.forEach((key, index) => {
                const lap = masterLaptop.find(l => l._firebaseKey === key);
                const name = lap ? `${lap.merk} ${lap.tipe}` : `Laptop ID: ${key}`;
                const sn = lap ? lap.sn : 'Tanpa SN';
                const kode = lap ? lap.kode_toko : 'N/A';
                const spekText = lap && lap.spek ? lap.spek.replace(/\n/g, ' ') : '';

                const searchTargetText = escapeHtml(`${name} ${sn} ${kode} ${spekText}`.toLowerCase());

                html += `
                    <div data-search-text="${searchTargetText}" class="p-3 bg-white border border-slate-200/80 rounded-xl space-y-2 shadow-xs hover:border-cyan-300 transition">
                        <div class="flex items-start justify-between">
                            <label class="flex items-start space-x-2.5 cursor-pointer">
                                <input type="checkbox" name="pengembalian_checkbox" data-key="${key}" data-index="${index}" onchange="window.onCheckboxPengembalianChange()" class="mt-1 rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer">
                                <div>
                                    <span class="text-xs font-bold text-slate-800">${escapeHtml(name)}</span>
                                    <span class="px-1.5 py-0.2 bg-slate-100 text-slate-600 text-[10px] font-mono font-bold rounded border border-slate-200 ml-1.5">${escapeHtml(kode)}</span>
                                    <span class="block text-[11px] text-slate-500 mt-0.5">
                                        SN: <span class="font-mono text-cyan-600 font-extrabold">${escapeHtml(sn)}</span>
                                        ${spekText ? ` | <span class="text-[10px] text-slate-400">${escapeHtml(spekText)}</span>` : ''}
                                    </span>
                                </div>
                            </label>
                        </div>
                        
                        <div id="pengembalian-status-select-container-${index}" class="pl-6 space-y-1">
                            <label class="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Jika Belum Kembali / Masalah:</label>
                            <select id="pengembalian-status-select-${index}" onchange="window.onCheckboxPengembalianChange()" class="w-full border p-1 text-[11px] rounded-lg bg-slate-50 font-bold text-slate-600 focus:outline-none border-slate-200">
                                <option value="Maintenance">🚨 Rusak (Butuh Maintenance)</option>
                                <option value="Hilang">⚫ Hilang / Ganti Rugi</option>
                            </select>
                        </div>
                    </div>
                `;
            });
        }
        listContainer.innerHTML = html;
    }

    const modal = document.getElementById('modal-pengembalian-laptop');
    if (modal) modal.classList.remove('hidden');

    window.onCheckboxPengembalianChange();
};

window.closePengembalianModal = function() {
    const modal = document.getElementById('modal-pengembalian-laptop');
    if (modal) modal.classList.add('hidden');
    activeReturnKey = '';
};

window.onCheckboxPengembalianChange = function() {
    const checkboxes = document.querySelectorAll('input[name="pengembalian_checkbox"]');
    const total = checkboxes.length;
    let checkedCount = 0;

    checkboxes.forEach(cb => {
        const index = cb.getAttribute('data-index');
        const dropdownContainer = document.getElementById(`pengembalian-status-select-container-${index}`);

        if (cb.checked) {
            checkedCount++;
            if (dropdownContainer) dropdownContainer.classList.add('hidden');
        } else {
            if (dropdownContainer) dropdownContainer.classList.remove('hidden');
        }
    });

    const counterEl = document.getElementById('pengembalian-live-counter');
    if (counterEl) counterEl.innerText = `${checkedCount} / ${total} Unit`;

    const checkAllEl = document.getElementById('pengembalian-check-all');
    if (checkAllEl) checkAllEl.checked = (checkedCount === total && total > 0);

    const dilemaToggle = document.getElementById('pengembalian-dilema-toggle');
    const catatanInput = document.getElementById('pengembalian-catatan-input');
    const submitBtn = document.getElementById('pengembalian-submit-btn');

    if (!submitBtn) return;

    if (checkedCount === total) {
        submitBtn.disabled = false;
        if (dilemaToggle) {
            dilemaToggle.checked = false;
            dilemaToggle.disabled = true;
        }
        const catatanContainer = document.getElementById('pengembalian-catatan-container');
        if (catatanContainer) catatanContainer.classList.add('hidden');
    } else {
        if (dilemaToggle) dilemaToggle.disabled = false;
        const isDilemaActive = dilemaToggle ? dilemaToggle.checked : false;
        const textNotes = catatanInput ? catatanInput.value.trim() : '';

        if (isDilemaActive && textNotes.length >= 5) {
            submitBtn.disabled = false;
        } else {
            submitBtn.disabled = true;
        }
    }
};

window.toggleDilemaBermasalah = function() {
    const dilemaToggle = document.getElementById('pengembalian-dilema-toggle');
    const catatanContainer = document.getElementById('pengembalian-catatan-container');
    const catatanInput = document.getElementById('pengembalian-catatan-input');

    if (dilemaToggle && dilemaToggle.checked) {
        if (catatanContainer) catatanContainer.classList.remove('hidden');
        if (catatanInput) catatanInput.focus();
    } else {
        if (catatanContainer) catatanContainer.classList.add('hidden');
    }
    window.onCheckboxPengembalianChange();
};

window.submitPengembalian = function() {
    if (!activeReturnKey) return;
    const sewaItem = (window.globalDataCloud['penyewaan'] || []).find(item => item._firebaseKey === activeReturnKey);
    if (!sewaItem) return;

    const submitBtn = document.getElementById('pengembalian-submit-btn');
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i class="fa-solid fa-circle-notch animate-spin"></i> Menyinkronkan...`;
    }

    const checkboxes = document.querySelectorAll('input[name="pengembalian_checkbox"]');
    const updates = {};
    let logDetailUnitBermasalah = [];

    checkboxes.forEach(cb => {
        const laptopKey = cb.getAttribute('data-key');
        const index = cb.getAttribute('data-index');
        const dropdown = document.getElementById(`pengembalian-status-select-${index}`);

        if (cb.checked) {
            updates[`/list_laptop/${laptopKey}/status`] = "Tersedia";
        } else {
            const issueStatus = dropdown ? dropdown.value : 'Maintenance';
            updates[`/list_laptop/${laptopKey}/status`] = issueStatus;
            logDetailUnitBermasalah.push(`ID Aset: ${laptopKey} (Status diubah ke: ${issueStatus})`);
        }
    });

    updates[`/penyewaan/${activeReturnKey}/status`] = "Selesai";

    const dilemaToggle = document.getElementById('pengembalian-dilema-toggle');
    const catatanInput = document.getElementById('pengembalian-catatan-input');
    if (dilemaToggle && dilemaToggle.checked && catatanInput) {
        updates[`/penyewaan/${activeReturnKey}/catatan`] = "⚠️ MASALAH PENGEMBALIAN: " + catatanInput.value.trim();
    }

    const rootRef = ref(db);
    update(rootRef, updates)
        .then(() => {
            let detailAktivitas = `Menyelesaikan pengembalian sewa unit ID #${sewaItem.id} atas nama ${sewaItem.penyewa}.`;
            if (logDetailUnitBermasalah.length > 0) {
                detailAktivitas += ` Masalah: ${logDetailUnitBermasalah.join(', ')}. Catatan Tambahan: ${catatanInput ? catatanInput.value.trim() : '-'}`;
            }

            if (window.logActivity) {
                window.logActivity('Ubah', 'penyewaan', detailAktivitas);
            }

            if (window.showToast) {
                window.showToast("Pengembalian unit berhasil diproses & database aset terupdate!");
            }

            window.closePengembalianModal();
        })
        .catch(err => {
            alert("Gagal memproses pengembalian unit: " + err.message);
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerHTML = `<i class="fa-solid fa-circle-check"></i> Selesaikan Transaksi`;
            }
        });
};

window.toggleSelectAllPengembalian = function(masterCb) {
    const checkboxes = document.querySelectorAll('input[name="pengembalian_checkbox"]');
    checkboxes.forEach(cb => {
        cb.checked = masterCb.checked;
    });
    window.onCheckboxPengembalianChange();
};

window.saveBahanJasaItem = function(event) {
    event.preventDefault();
    if (!activeBahanJasaTicketKey) return;
    
    const typeSelect = document.getElementById('bj-type');
    const nameInput = document.getElementById('bj-name');
    const qtyInput = document.getElementById('bj-qty');
    const priceInput = document.getElementById('bj-price');
    
    if (!typeSelect || !nameInput || !qtyInput || !priceInput) return;
    
    const type = typeSelect.value;
    const name = nameInput.value;
    const qtyValue = Number(qtyInput.value) || 1;
    const priceValue = Number(priceInput.value.replace(/\D/g, '')) || 0;
    
    const services = window.globalDataCloud['services'] || [];
    const ticket = services.find(item => item._firebaseKey === activeBahanJasaTicketKey);
    if (!ticket) return;
    
    const newItem = {
        name: name,
        type: type,
        qty: qtyValue,
        price: priceValue
    };

    if (type === 'Produk') {
        const productKey = nameInput.dataset.productKey;
        const katalog = window.globalDataCloud['katalog_produk'] || [];
        const matchProd = katalog.find(item => item.nama_barang === name && item._firebaseKey === productKey);
        
        if (!matchProd) {
            alert("Galat: Nama produk harus dipilih dari hasil pencarian katalog yang terdaftar!");
            return;
        }

        const currentStok = Number(matchProd.stok) || 0;
        if (currentStok < qtyValue) {
            if (!confirm(`Peringatan: Stok fisik hanya tersisa ${currentStok} unit. Tetap lanjutkan?`)) {
                return;
            }
        }
        newItem._productKey = matchProd._firebaseKey;

        if (window.adjustKatalogStock) {
            window.adjustKatalogStock(matchProd._firebaseKey, -qtyValue);
        }
    } else { 
        const list = window.globalDataCloud['master_jasa'] || [];
        const matchJasa = list.find(item => item.nama_jasa === name);

        if (!matchJasa) {
            alert("Galat: Nama tindakan jasa harus dipilih dari hasil pencarian master jasa yang terdaftar!");
            return;
        }
    }
    
    const updatedItems = [...(ticket.items_terpakai || []), newItem];
    const newTotalBiaya = updatedItems.reduce((sum, it) => sum + ((Number(it.qty) || 1) * (Number(it.price) || 0)), 0);
    
    const ticketRef = ref(db, `services/${activeBahanJasaTicketKey}`);
    update(ticketRef, {
        items_terpakai: updatedItems,
        biaya: String(newTotalBiaya)
    }).then(() => {
        if (window.showToast) window.showToast("Bahan/Jasa berhasil ditambahkan!");
        window.closeAddBahanJasaModal();
        window.openEditModal(activeBahanJasaTicketKey);
    }).catch(err => {
        alert("Gagal menambahkan rincian item: " + err.message);
    });
};

window.removeBahanJasaFromTicket = function(ticketKey, index) {
    if (!confirm("Apakah Anda yakin ingin menghapus item ini dari rincian pengerjaan?")) return;
    
    const services = window.globalDataCloud['services'] || [];
    const ticket = services.find(item => item._firebaseKey === ticketKey);
    if (!ticket || !ticket.items_terpakai) return;
    
    const itemToRemove = ticket.items_terpakai[index];
    
    if (itemToRemove && itemToRemove.type === 'Produk') {
        const prodKey = itemToRemove._productKey || itemToRemove.productKey;
        if (prodKey && window.adjustKatalogStock) {
            window.adjustKatalogStock(prodKey, (Number(itemToRemove.qty) || 1));
        } else {
            const katalog = window.globalDataCloud['katalog_produk'] || [];
            const matchProd = katalog.find(item => item.nama_barang === itemToRemove.name);
            if (matchProd && window.adjustKatalogStock) {
                window.adjustKatalogStock(matchProd._firebaseKey, (Number(itemToRemove.qty) || 1));
            }
        }
    }
    
    const updatedItems = [...ticket.items_terpakai];
    updatedItems.splice(index, 1);
    const newTotalBiaya = updatedItems.reduce((sum, it) => sum + ((Number(it.qty) || 1) * (Number(it.price) || 0)), 0);
    
    const ticketRef = ref(db, `services/${ticketKey}`);
    update(ticketRef, {
        items_terpakai: updatedItems,
        biaya: String(newTotalBiaya)
    }).then(() => {
        if (window.showToast) window.showToast("Item berhasil dihapus.");
        window.openEditModal(ticketKey);
    }).catch(err => {
        alert("Gagal menghapus item: " + err.message);
    });
};

// Memperbarui kuantitas produk katalog umum pada modal edit
window.updateEditSaleQty = function(idx, val) {
    if (window.editSelectedPenjualanItems && window.editSelectedPenjualanItems[idx]) {
        window.editSelectedPenjualanItems[idx].qty = Math.max(1, Number(val) || 1);
        window.editSelectedPenjualanItems[idx].subtotal = window.editSelectedPenjualanItems[idx].qty * window.editSelectedPenjualanItems[idx].price;
        if (window.renderEditPenjualanItemsList) window.renderEditPenjualanItemsList(false);
    }
};

// Merender daftar item di dalam modal edit + memperbarui total bayar & selisih
window.renderEditPenjualanItemsList = function(autoUpdateNotes = true) {
    const container = document.getElementById('edit-penjualan-items-container');
    const totalDisplay = document.getElementById('edit-penjualan-total-display');
    const selisihBadge = document.getElementById('edit-penjualan-selisih-badge');
    const catatanInput = document.getElementById('edit-catatan_penjualan');
    if (!container) return;

    const items = window.editSelectedPenjualanItems || [];
    let currentTotal = 0;

    let html = '';
    items.forEach((it, idx) => {
        const itemSubtotal = (Number(it.qty) || 1) * (Number(it.price) || 0);
        currentTotal += itemSubtotal;
        const isLaptopDisplay = it.isDisplay === true || !!it.sn;

        html += `
            <div class="flex items-center justify-between text-xs py-2 px-2.5 bg-white border border-slate-200 rounded-lg shadow-xs hover:border-purple-300 transition">
                <div class="flex-1 pr-2">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="font-extrabold text-slate-800">${isLaptopDisplay ? '💻' : '📦'} ${escapeHtml(it.name)}</span>
                        ${it.kode ? `<span class="px-1.5 py-0.2 bg-purple-100 text-purple-800 text-[10px] font-mono font-black rounded border border-purple-200">${escapeHtml(it.kode)}</span>` : ''}
                        ${it.sn ? `<span class="px-1.5 py-0.2 bg-slate-100 text-slate-700 text-[10px] font-mono font-extrabold rounded border border-slate-200">SN: ${escapeHtml(it.sn)}</span>` : ''}
                    </div>
                    <span class="block text-[11px] text-slate-500 font-mono mt-0.5">
                        Harga: <strong class="text-emerald-700">Rp ${Number(it.price).toLocaleString('id-ID')}</strong>
                        ${!isLaptopDisplay ? ` (Subtotal: Rp ${itemSubtotal.toLocaleString('id-ID')})` : ''}
                    </span>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                    ${!isLaptopDisplay ? `
                        <div class="flex items-center space-x-1">
                            <span class="text-[10px] text-slate-400 font-bold uppercase">Qty</span>
                            <input type="number" min="1" value="${it.qty}" onchange="window.updateEditSaleQty(${idx}, this.value)" class="w-12 border border-gray-300 rounded p-1 text-center font-bold bg-white focus:ring-1 focus:ring-cyan-500 focus:outline-none">
                        </div>
                    ` : ''}

                    <button type="button" onclick="window.openSwapUnitPicker(${idx})" class="px-2.5 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs" title="Tukar dengan unit lain yang Ready">
                        <i class="fa-solid fa-arrows-rotate text-[11px]"></i>
                        <span>Tukar Unit</span>
                    </button>
                </div>
            </div>
        `;
    });

    container.innerHTML = html || `<p class="text-xs text-slate-400 italic text-center py-2">Tidak ada item</p>`;

    // Perbarui display total bayar
    if (totalDisplay) {
        totalDisplay.innerText = `Rp ${currentTotal.toLocaleString('id-ID')}`;
    }

    // Hitung selisih harga terhadap transaksi awal
    const originalTotal = window.editOriginalPenjualanTotal || 0;
    const selisih = currentTotal - originalTotal;

    if (selisihBadge) {
        if (selisih > 0) {
            selisihBadge.className = "px-2.5 py-1 rounded-lg text-xs font-extrabold font-mono bg-amber-100 text-amber-800 border border-amber-200";
            selisihBadge.innerText = `Kurang Bayar: + Rp ${selisih.toLocaleString('id-ID')}`;
            selisihBadge.classList.remove('hidden');
        } else if (selisih < 0) {
            selisihBadge.className = "px-2.5 py-1 rounded-lg text-xs font-extrabold font-mono bg-blue-100 text-blue-800 border border-blue-200";
            selisihBadge.innerText = `Kembalian Toko: - Rp ${Math.abs(selisih).toLocaleString('id-ID')}`;
            selisihBadge.classList.remove('hidden');
        } else {
            selisihBadge.classList.add('hidden');
        }
    }
};

// Membuka panel pencarian unit pengganti
window.openSwapUnitPicker = function(itemIndex) {
    window.activeSwapItemIndex = itemIndex;
    const pickerContainer = document.getElementById('swap-unit-picker-container');
    const titleEl = document.getElementById('swap-picker-title');
    const searchInput = document.getElementById('search-swap-unit');
    if (!pickerContainer) return;

    const currentItem = window.editSelectedPenjualanItems[itemIndex];
    if (titleEl && currentItem) {
        titleEl.innerHTML = `<i class="fa-solid fa-arrows-rotate mr-1"></i> Menukar: <span class="underline">${escapeHtml(currentItem.name)} ${currentItem.kode ? '(' + escapeHtml(currentItem.kode) + ')' : ''}</span>`;
    }

    if (searchInput) searchInput.value = '';
    pickerContainer.classList.remove('hidden');
    window.renderSwapUnitOptions('');
};

// Menutup panel pencarian unit pengganti
window.closeSwapUnitPicker = function() {
    window.activeSwapItemIndex = null;
    const pickerContainer = document.getElementById('swap-unit-picker-container');
    if (pickerContainer) pickerContainer.classList.add('hidden');
};

// Filter saat mengetik di kolom pencarian panel unit pengganti
window.filterSwapUnitList = function() {
    const searchInput = document.getElementById('search-swap-unit');
    const q = searchInput ? searchInput.value.toLowerCase().trim() : '';
    window.renderSwapUnitOptions(q);
};

// Merender opsi unit Ready di cabang yang bersangkutan
window.renderSwapUnitOptions = function(query = '') {
    const listContainer = document.getElementById('swap-unit-options-list');
    const editCabangEl = document.getElementById('edit-cabang');
    if (!listContainer) return;

    const branch = editCabangEl ? editCabangEl.value : '';

    let displays = window.globalDataCloud['laptop_display'] || [];
    let products = window.globalDataCloud['katalog_produk'] || [];

    if (branch) {
        displays = displays.filter(d => d.cabang === branch);
        products = products.filter(p => p.cabang === branch);
    }

    // Hanya ambil unit display yang Ready dan bukan unit yang saat ini sedang ada di keranjang transaksi
    const currentSelectedKeys = (window.editSelectedPenjualanItems || []).map(it => it._displayKey || it._itemKey || it.itemKey);
    const readyDisplays = displays.filter(d => (d.status === 'Ready' || !d.status) && !currentSelectedKeys.includes(d._firebaseKey));

    // Petakan display
    const mappedDisplays = readyDisplays.map(d => ({
        _firebaseKey: d._firebaseKey,
        isDisplay: true,
        kode: d.kode || '#-',
        name: `${d.merk || ''} ${d.tipe || ''}`.trim() || 'Laptop Display',
        sn: d.sn || 'Tanpa SN',
        price: Number(d.harga_jual) || 0,
        spec: (d.spek_singkat || d.spek || '').replace(/\n/g, ' | ')
    }));

    // Petakan produk dengan stok > 0
    const availableProducts = products.filter(p => (Number(p.stok) || 0) > 0).map(p => ({
        _firebaseKey: p._firebaseKey,
        isDisplay: false,
        kode: '',
        name: p.nama_barang || 'Produk',
        sn: '',
        price: Number(p.harga_jual) || 0,
        spec: `Stok: ${p.stok} ${p.satuan || 'Pcs'}`
    }));

    const unified = [...mappedDisplays, ...availableProducts];
    const filtered = unified.filter(item => {
        const target = `${item.kode} ${item.name} ${item.sn} ${item.spec}`.toLowerCase();
        return target.includes(query);
    });

    if (filtered.length === 0) {
        listContainer.innerHTML = `<p class="text-xs text-slate-400 italic text-center py-4 bg-white rounded-lg border">Tidak ada unit Ready yang cocok di cabang ini</p>`;
        return;
    }

    let html = '';
    filtered.forEach(item => {
        html += `
            <div onclick="window.selectSwapReplacement('${item._firebaseKey}', ${item.isDisplay})" 
                 class="flex items-center justify-between p-2.5 bg-white border border-slate-200 hover:border-purple-400 hover:bg-purple-50/30 rounded-lg cursor-pointer transition text-xs shadow-xs">
                <div>
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="font-extrabold text-slate-800">${item.isDisplay ? '💻' : '📦'} ${escapeHtml(item.name)}</span>
                        ${item.kode ? `<span class="px-1.5 py-0.2 bg-purple-100 text-purple-800 text-[10px] font-mono font-black rounded border border-purple-200">${escapeHtml(item.kode)}</span>` : ''}
                        ${item.sn ? `<span class="px-1.5 py-0.2 bg-slate-100 text-slate-700 text-[10px] font-mono font-extrabold rounded border border-slate-200">SN: ${escapeHtml(item.sn)}</span>` : ''}
                    </div>
                    <span class="block text-[10.5px] text-slate-400 truncate max-w-sm mt-0.5">${escapeHtml(item.spec)}</span>
                </div>
                <div class="text-right shrink-0 pl-2">
                    <span class="font-extrabold text-emerald-700 font-mono text-xs block">Rp ${item.price.toLocaleString('id-ID')}</span>
                    <span class="text-[10px] text-purple-600 font-bold bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200 inline-block mt-0.5">Pilih Ini ➔</span>
                </div>
            </div>
        `;
    });

    listContainer.innerHTML = html;
};

// Mengeksekusi penggantian item di array sementara dan menyusun draf catatan
window.selectSwapReplacement = function(newKey, isDisplay) {
    if (window.activeSwapItemIndex === null) return;
    const idx = window.activeSwapItemIndex;
    const oldItem = window.editSelectedPenjualanItems[idx];
    if (!oldItem) return;

    let newItemObj = null;

    if (isDisplay) {
        const displays = window.globalDataCloud['laptop_display'] || [];
        const d = displays.find(item => item._firebaseKey === newKey);
        if (!d) return;
        newItemObj = {
            _itemKey: newKey,
            _displayKey: newKey,
            _productKey: null,
            isDisplay: true,
            name: `${d.merk || ''} ${d.tipe || ''}`.trim() || 'Laptop Display',
            kode: d.kode || '#-',
            sn: d.sn || 'Tanpa SN',
            qty: 1,
            price: Number(d.harga_jual) || 0,
            subtotal: Number(d.harga_jual) || 0
        };
    } else {
        const products = window.globalDataCloud['katalog_produk'] || [];
        const p = products.find(item => item._firebaseKey === newKey);
        if (!p) return;
        newItemObj = {
            _itemKey: newKey,
            _displayKey: null,
            _productKey: newKey,
            isDisplay: false,
            name: p.nama_barang || 'Produk',
            kode: '',
            sn: '',
            qty: 1,
            price: Number(p.harga_jual) || 0,
            subtotal: Number(p.harga_jual) || 0
        };
    }

    // Gantikan item di array edit
    window.editSelectedPenjualanItems[idx] = newItemObj;

    // Susun otomatis catatan riwayat penukaran di textarea
    const catatanInput = document.getElementById('edit-catatan_penjualan');
    if (catatanInput) {
        const oldDesc = `${oldItem.name} ${oldItem.kode ? '[' + oldItem.kode + ']' : ''} ${oldItem.sn ? '(SN: ' + oldItem.sn + ')' : ''} [Rp ${Number(oldItem.price).toLocaleString('id-ID')}]`;
        const newDesc = `${newItemObj.name} ${newItemObj.kode ? '[' + newItemObj.kode + ']' : ''} ${newItemObj.sn ? '(SN: ' + newItemObj.sn + ')' : ''} [Rp ${Number(newItemObj.price).toLocaleString('id-ID')}]`;
        
        const selisihHarga = newItemObj.price - oldItem.price;
        let selisihInfo = '';
        if (selisihHarga > 0) selisihInfo = ` (Kurang bayar: +Rp ${selisihHarga.toLocaleString('id-ID')})`;
        else if (selisihHarga < 0) selisihInfo = ` (Kembalian: -Rp ${Math.abs(selisihHarga).toLocaleString('id-ID')})`;
        else selisihInfo = ` (Harga sama)`;

        const swapNote = `• Penukaran unit: ${oldDesc} ➔ ${newDesc}${selisihInfo}`;
        
        let existingNotes = catatanInput.value.trim();
        if (existingNotes) {
            catatanInput.value = `${existingNotes}\n${swapNote}`;
        } else {
            catatanInput.value = swapNote;
        }
    }

    // Tutup panel pemilih unit dan render ulang daftar item
    window.closeSwapUnitPicker();
    window.renderEditPenjualanItemsList(false);
};

window.handleEditStatusChange = function(statusValue) {
    const container = document.getElementById('tgl-selesai-container');
    const input = document.getElementById('edit-tgl-selesai');
    if (container && input) {
        if (statusValue === 'Selesai') {
            container.classList.remove('hidden');
            if (!input.value) {
                input.value = new Date().toISOString().slice(0, 10);
            }
        } else {
            container.classList.add('hidden');
            input.value = '';
        }
    }
};

// ==========================================================================
// MODUL NOTIFIKASI WHATSAPP INTERAKTIF & TEMPLATE OTOMATIS
// ==========================================================================

function normalizeWhatsAppNumber(phone) {
    if (!phone) return '';
    let clean = String(phone).replace(/\D/g, '');
    if (clean.startsWith('0')) {
        clean = '62' + clean.slice(1);
    } else if (clean.startsWith('8')) {
        clean = '62' + clean;
    }
    return clean;
}

function generateWhatsAppMessage(tab, item, templateType = 'default') {
    const toko = "CV. Wana Satria Komputindo";
    const cabang = item.cabang || "Makassar";
    
    if (tab === 'services') {
        const refNo = item.no_ref || `SRV/#${item.id}`;
        const nama = item.pelanggan || 'Pelanggan';
        const unit = item.perangkat || 'Perangkat';
        const status = item.status || 'Antrean';
        const totalBiaya = Number(item.biaya || 0).toLocaleString('id-ID');
        const tindakan = (item.tindakan_teknisi || item.kerusakan || '-').replace(/\n+/g, '\n> ');

        if (templateType === 'selesai' || status === 'Selesai') {
            return `Halo Kak *${nama}*,\n\nKabar baik dari *${toko} (Cabang ${cabang})*! 💻✨\n\nPerangkat servis Anda telah *SELESAI* dikerjakan:\n• *No. Referensi:* ${refNo}\n• *Unit:* ${unit}\n• *Status:* Selesai / Siap Diambil\n• *Total Biaya:* Rp ${totalBiaya}\n\n*Catatan Tindakan Teknisi:*\n> ${tindakan}\n\nSilakan datang ke toko kami untuk pengambilan unit dengan membawa bukti nota/struk penerimaan. Terima kasih atas kepercayaan Anda! 🙏`;
        }

        if (templateType === 'konfirmasi' || status === 'Tunggu Konfirmasi') {
            return `Halo Kak *${nama}*,\n\nKami dari *${toko} (Cabang ${cabang})* ingin mengonfirmasi terkait servis perangkat Anda:\n• *No. Referensi:* ${refNo}\n• *Unit:* ${unit}\n• *Status:* Menunggu Konfirmasi Pelanggan\n• *Estimasi Biaya:* Rp ${totalBiaya}\n\n*Hasil Analisa Teknisi:*\n> ${tindakan}\n\nMohon konfirmasinya apakah pengerjaan / pergantian part dapat kami lanjutkan? Terima kasih! 🙏`;
        }

        if (templateType === 'proses' || status === 'Proses') {
            return `Halo Kak *${nama}*,\n\nInformasi update servis dari *${toko} (Cabang ${cabang})*:\n• *No. Referensi:* ${refNo}\n• *Unit:* ${unit}\n• *Status:* Sedang Dalam Proses Pengerjaan / Pengecekan\n\nTeknisi kami sedang menangani unit Anda. Kami akan mengabari kembali setelah ada hasil diagnosa lanjutan. Terima kasih! 🙏`;
        }

        if (templateType === 'antrean' || status === 'Antrean') {
            return `Halo Kak *${nama}*,\n\nTerima kasih telah mempercayakan perbaikan di *${toko} (Cabang ${cabang})*.\n\nUnit Anda telah terdaftar dalam sistem:\n• *No. Referensi:* ${refNo}\n• *Unit:* ${unit}\n• *Status:* Masuk Antrean Pengecekan\n\nUnit Anda akan segera diperiksa oleh teknisi kami sesuai antrean masuk. Mohon ditunggu ya Kak. Terima kasih! 🙏`;
        }

        if (templateType === 'vendor' || status === 'Oper Vendor') {
            return `Halo Kak *${nama}*,\n\nUpdate informasi servis dari *${toko} (Cabang ${cabang})*:\n• *No. Referensi:* ${refNo}\n• *Unit:* ${unit}\n• *Status:* Oper Vendor Spesialis\n\nUnit Anda sedang diproses oleh rekanan vendor spesialis kami untuk penanganan lebih lanjut. Terima kasih atas kesabaran Anda! 🙏`;
        }

        return `Halo Kak *${nama}*,\n\nInformasi terkait servis unit Anda di *${toko} (Cabang ${cabang})*:\n• *No. Referensi:* ${refNo}\n• *Unit:* ${unit}\n• *Status:* ${status}\n• *Total Biaya:* Rp ${totalBiaya}\n\nAda yang bisa kami bantu terkait unit ini? Terima kasih! 🙏`;
    }

    if (tab === 'penyewaan') {
        const nama = item.penyewa || 'Penyewa';
        const unit = (item.unit || '-').replace(/\n+/g, ' ');
        const total = Number(item.total_biaya || 0).toLocaleString('id-ID');
        const periode = `${item.tgl_mulai || '-'} s/d ${item.tgl_selesai || '-'}`;

        if (templateType === 'pengingat') {
            return `Halo Kak *${nama}*,\n\nKami dari *${toko} (Cabang ${cabang})* mengingatkan bahwa masa sewa unit laptop/printer Anda akan berakhir pada tanggal *${item.tgl_selesai}*.\n\n• *Unit:* ${unit}\n• *Periode Sewa:* ${periode}\n\nMohon konfirmasi apakah unit akan dikembalikan tepat waktu atau ingin melakukan perpanjangan masa sewa? Terima kasih! 🙏`;
        }

        return `Halo Kak *${nama}*,\n\nTerima kasih telah menyewa unit di *${toko} (Cabang ${cabang})*.\n\n*Rincian Transaksi Sewa:*\n• *Penyewa:* ${nama}\n• *Unit Disewa:* ${unit}\n• *Periode Sewa:* ${periode}\n• *Total Biaya:* Rp ${total}\n• *Status:* ${item.status || 'Proses'}\n\nHarap menjaga unit dengan baik selama masa penyewaan. Terima kasih! 🙏`;
    }

    if (tab === 'log_penjualan') {
        const nama = item.nama_pembeli || 'Pelanggan';
        const refNo = item.no_ref || `SLS/#${item.id}`;
        const total = Number(item.total_bayar || 0).toLocaleString('id-ID');
        const rincian = (item.items_terjual || []).map(it => `• ${it.name} (x${it.qty}) - Rp ${(it.price * it.qty).toLocaleString('id-ID')}`).join('\n');

        return `Halo Kak *${nama}*,\n\nTerima kasih telah berbelanja di *${toko} (Cabang ${cabang})*! 🛒🛍️\n\n*Bukti Transaksi Penjualan:*\n• *No. Transaksi:* ${refNo}\n• *Tanggal:* ${item.tanggal || '-'}\n• *Rincian Barang:*\n${rincian || '• Produk Toko'}\n\n*Total Pembayaran:* Rp ${total}\n\n*Garansi toko berlaku sesuai nota transaksi.* Semoga produk bermanfaat dan ditunggu kunjungan berikutnya! 🙏`;
    }

    return `Halo Kak, kami dari *${toko}*. Ada yang bisa kami bantu?`;
}

function ensureWhatsAppModalExists() {
    if (document.getElementById('whatsapp-notify-modal')) return;

    const modalDiv = document.createElement('div');
    modalDiv.innerHTML = `
        <div id="whatsapp-notify-modal" class="hidden fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
            <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden flex flex-col max-h-[90vh]">
                
                <header class="bg-slate-900 text-white p-4 flex justify-between items-center px-6">
                    <div class="flex items-center gap-2.5">
                        <div class="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-lg">
                            <i class="fa-brands fa-whatsapp"></i>
                        </div>
                        <div>
                            <h3 class="font-bold text-sm md:text-base">Kirim Pesan WhatsApp</h3>
                            <p class="text-[11px] text-slate-400" id="wa-modal-subtitle">Notifikasi Pelanggan</p>
                        </div>
                    </div>
                    <button type="button" onclick="window.closeWhatsAppModal()" class="text-slate-400 hover:text-white transition p-1 rounded-lg hover:bg-slate-800">
                        <i class="fa-solid fa-xmark text-lg"></i>
                    </button>
                </header>

                <div class="p-5 bg-slate-50 space-y-4 overflow-y-auto custom-table-scrollbar">
                    
                    <div class="grid grid-cols-2 gap-3 text-xs">
                        <div>
                            <label class="block text-[10px] font-bold text-slate-500 uppercase mb-1">Nama Tujuan</label>
                            <input type="text" id="wa-target-name" readonly class="w-full bg-slate-100 border border-slate-200 rounded-lg p-2 font-bold text-slate-700 cursor-not-allowed">
                        </div>
                        <div>
                            <label class="block text-[10px] font-bold text-slate-500 uppercase mb-1">No. WhatsApp</label>
                            <input type="text" id="wa-target-phone" class="w-full bg-white border border-slate-300 rounded-lg p-2 font-mono font-bold text-emerald-700 focus:ring-2 focus:ring-emerald-500 focus:outline-none">
                        </div>
                    </div>

                    <div id="wa-template-selector-container">
                        <label class="block text-[10px] font-bold text-slate-500 uppercase mb-1">Pilih Format Template Pesan</label>
                        <select id="wa-template-selector" onchange="window.onWhatsAppTemplateChange()" class="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs font-bold text-slate-700 focus:ring-2 focus:ring-emerald-500 focus:outline-none">
                            <option value="default">⚡ Sesuai Status Saat Ini</option>
                            <option value="antrean">📥 Penerimaan Unit (Antrean)</option>
                            <option value="proses">🔧 Sedang Dalam Pengecekan (Proses)</option>
                            <option value="konfirmasi">📞 Konfirmasi Biaya & Tindakan</option>
                            <option value="selesai">✅ Servis Selesai & Siap Diambil</option>
                            <option value="pengingat">⏰ Pengingat Selesai Sewa (Penyewaan)</option>
                        </select>
                    </div>

                    <div>
                        <div class="flex justify-between items-center mb-1">
                            <label class="block text-[10px] font-bold text-slate-500 uppercase">Pratinjau Pesan (Bisa Diedit Manual)</label>
                            <span class="text-[10px] text-slate-400 italic">Format Markdown WA didukung (*bold*, _italic_)</span>
                        </div>
                        <textarea id="wa-message-body" rows="9" class="w-full border border-slate-300 rounded-xl p-3 text-xs text-slate-800 bg-white font-mono leading-relaxed focus:ring-2 focus:ring-emerald-500 focus:outline-none custom-table-scrollbar"></textarea>
                    </div>

                </div>

                <footer class="p-3.5 bg-white border-t flex justify-between items-center gap-2">
                    <button type="button" onclick="window.closeWhatsAppModal()" class="px-4 py-2 border rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100 transition">
                        Batal
                    </button>
                    <button type="button" onclick="window.executeSendWhatsApp()" class="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-2 shadow-sm">
                        <i class="fa-brands fa-whatsapp text-sm"></i>
                        <span>Buka WhatsApp & Kirim</span>
                    </button>
                </footer>
            </div>
        </div>
    `;
    document.body.appendChild(modalDiv.firstElementChild);
}

let activeWaContext = { tab: '', item: {} };

window.sendWhatsAppNotify = function(phone, name, deviceOrUnit, cost, tab = '') {
    const currentTabName = tab || window.currentTab;
    const cleanPhone = normalizeWhatsAppNumber(phone);

    if (!cleanPhone) {
        alert("Nomor WhatsApp tidak valid atau belum diinput.");
        return;
    }

    const list = window.globalDataCloud[currentTabName] || [];
    let matchedItem = list.find(it => {
        const itemPhone = normalizeWhatsAppNumber(it.no_wa);
        const itemName = it.pelanggan || it.penyewa || it.nama_pembeli;
        return itemPhone === cleanPhone || itemName === name;
    });

    if (!matchedItem) {
        matchedItem = {
            pelanggan: name,
            penyewa: name,
            nama_pembeli: name,
            no_wa: phone,
            perangkat: deviceOrUnit,
            unit: deviceOrUnit,
            biaya: cost,
            total_biaya: cost,
            total_bayar: cost,
            cabang: window.userBranch || 'Monumen Emmy Saelan'
        };
    }

    activeWaContext = { tab: currentTabName, item: matchedItem };
    ensureWhatsAppModalExists();

    const nameInput = document.getElementById('wa-target-name');
    const phoneInput = document.getElementById('wa-target-phone');
    const subtitleEl = document.getElementById('wa-modal-subtitle');
    const messageArea = document.getElementById('wa-message-body');
    const templateSelector = document.getElementById('wa-template-selector');

    if (nameInput) nameInput.value = name || 'Pelanggan';
    if (phoneInput) phoneInput.value = cleanPhone;
    if (subtitleEl) subtitleEl.innerText = `Modul: ${currentTabName.toUpperCase()} | ${matchedItem.cabang || ''}`;

    if (templateSelector) {
        if (currentTabName === 'services') {
            templateSelector.value = matchedItem.status ? matchedItem.status.toLowerCase() : 'default';
            if (!templateSelector.value) templateSelector.value = 'default';
        } else if (currentTabName === 'penyewaan') {
            templateSelector.value = 'default';
        } else {
            templateSelector.value = 'default';
        }
    }

    if (messageArea) {
        messageArea.value = generateWhatsAppMessage(currentTabName, matchedItem, templateSelector ? templateSelector.value : 'default');
    }

    const modal = document.getElementById('whatsapp-notify-modal');
    if (modal) modal.classList.remove('hidden');
};

window.closeWhatsAppModal = function() {
    const modal = document.getElementById('whatsapp-notify-modal');
    if (modal) modal.classList.add('hidden');
};

window.onWhatsAppTemplateChange = function() {
    const templateSelector = document.getElementById('wa-template-selector');
    const messageArea = document.getElementById('wa-message-body');
    if (!templateSelector || !messageArea) return;

    messageArea.value = generateWhatsAppMessage(activeWaContext.tab, activeWaContext.item, templateSelector.value);
};

window.executeSendWhatsApp = function() {
    const phoneInput = document.getElementById('wa-target-phone');
    const messageArea = document.getElementById('wa-message-body');

    const cleanPhone = normalizeWhatsAppNumber(phoneInput ? phoneInput.value : '');
    const messageText = messageArea ? messageArea.value : '';

    if (!cleanPhone) {
        alert("Nomor WhatsApp tidak valid!");
        return;
    }

    if (!messageText.trim()) {
        alert("Isi pesan WhatsApp tidak boleh kosong!");
        return;
    }

    const encodedText = encodeURIComponent(messageText);
    const waUrl = `https://wa.me/${cleanPhone}?text=${encodedText}`;

    window.open(waUrl, '_blank');

    if (window.logActivity) {
        window.logActivity('Lainnya', activeWaContext.tab, `Mengirim notifikasi WhatsApp ke ${cleanPhone} (${activeWaContext.item.pelanggan || activeWaContext.item.penyewa || activeWaContext.item.nama_pembeli || 'Pelanggan'}).`);
    }

    window.closeWhatsAppModal();
};

window.openUnitRentalHistoryModal = function(unitKey) {
    const unitItem = (window.globalDataCloud['list_laptop'] || []).find(u => u._firebaseKey === unitKey);
    if (!unitItem) return;

    const rentals = getUnitRentalTransactions(unitItem);

    let modal = document.getElementById('unit-rental-history-modal');
    if (!modal) {
        const div = document.createElement('div');
        div.innerHTML = `
            <div id="unit-rental-history-modal" class="hidden fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
                <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden">
                    <header class="bg-slate-900 text-white p-4 flex justify-between items-center px-5">
                        <div>
                            <h3 class="font-bold text-sm flex items-center gap-2">
                                <i class="fa-solid fa-clock-rotate-left text-cyan-400"></i>
                                <span id="urh-title">Riwayat Penyewaan Unit</span>
                            </h3>
                            <p id="urh-subtitle" class="text-[11px] text-slate-400 mt-0.5"></p>
                        </div>
                        <button type="button" onclick="document.getElementById('unit-rental-history-modal').classList.add('hidden')" class="text-slate-400 hover:text-white p-1">
                            <i class="fa-solid fa-xmark text-lg"></i>
                        </button>
                    </header>
                    <div id="urh-body" class="p-4 bg-slate-50 max-h-[65vh] overflow-y-auto space-y-2.5 custom-table-scrollbar"></div>
                </div>
            </div>
        `;
        document.body.appendChild(div.firstElementChild);
        modal = document.getElementById('unit-rental-history-modal');
    }

    document.getElementById('urh-title').innerText = `${unitItem.merk || ''} ${unitItem.tipe || ''} (${unitItem.kode_toko || '-'})`;
    document.getElementById('urh-subtitle').innerText = `SN: ${unitItem.sn || '-'} • Total ${rentals.length}x Transaksi Penyewaan`;

    const body = document.getElementById('urh-body');
    body.innerHTML = rentals.map((r, idx) => {
        const matchedDetail = Array.isArray(r.unit_items) ? r.unit_items.find(it => it.key === unitKey) : null;
        const unitSatuan = matchedDetail?.satuan_sewa || r.paket_sewa || 'Hari';
        const unitTarif = matchedDetail
            ? `Rp ${Number(matchedDetail.harga_satuan || 0).toLocaleString('id-ID')} / ${escapeHtml(unitSatuan)}${matchedDetail.subtotal !== undefined ? ` · Subtotal Rp ${Number(matchedDetail.subtotal || 0).toLocaleString('id-ID')}` : ''}`
            : null;
        const extCount = Array.isArray(r.riwayat_perpanjangan) ? r.riwayat_perpanjangan.length : 0;
        const extensionRows = (Array.isArray(r.riwayat_perpanjangan) ? r.riwayat_perpanjangan : []).map(ext => `${escapeHtml(ext.dari_tgl || '-')} → ${escapeHtml(ext.sampai_tgl || '-')} (+Rp ${Number(ext.biaya_perpanjangan || 0).toLocaleString('id-ID')})`).join('; ');

        return `
            <div class="p-3 bg-white border border-slate-200 rounded-xl text-xs flex justify-between items-start gap-3">
                <div class="space-y-1">
                    <div class="font-bold text-slate-800">${idx + 1}. ${escapeHtml(r.penyewa || '-')} <span class="text-slate-400 font-normal">(${escapeHtml(r.cabang || '-')})</span></div>
                    <div class="text-slate-500 font-mono">Periode: ${escapeHtml(r.tgl_mulai || '-')} s/d ${escapeHtml(r.tgl_selesai || '-')} ${extCount > 0 ? `<span class="text-purple-600 font-bold">(Perpanjangan ${extCount}x)</span>` : ''}</div>
                    <div class="text-slate-500">WA: <span class="font-mono">${escapeHtml(r.no_wa || '-')}</span></div>
                    ${unitTarif ? `<div class="text-cyan-700 font-semibold">Tarif Unit Ini: <span class="font-mono">${unitTarif}</span></div>` : ''}
                    ${extensionRows ? `<div class="text-purple-700">Riwayat perpanjangan: ${extensionRows}</div>` : ''}
                </div>
                <div class="text-right shrink-0 space-y-1">
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${r.status === 'Selesai' ? 'bg-emerald-100 text-emerald-800' : (r.status === 'Perpanjangan' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800')}">${escapeHtml(r.status || 'Proses')}</span>
                    <div class="font-bold text-slate-700 font-mono">Rp ${Number(r.total_biaya || 0).toLocaleString('id-ID')}</div>
                </div>
            </div>
        `;
    }).join('');

    modal.classList.remove('hidden');
};

window.nextPage = function() {
    window.currentPage++;
    renderTable();
};
window.prevPage = function() {
    if (window.currentPage > 1) {
        window.currentPage--;
        renderTable();
    }
};
window.resetPaginationAndRender = function() {
    window.currentPage = 1;
    renderTable();
};

window.renderTableHeader = renderTableHeader;
window.renderTable = renderTable;
window.openEditModal = openEditModal;
window.closeEditModal = closeEditModal;
window.populateLaptopCheckboxes = populateLaptopCheckboxes;
window.populateEditLaptopCheckboxes = populateEditLaptopCheckboxes;
window.syncCheckboxState = syncCheckboxState;
window.syncEditCheckboxState = syncEditCheckboxState;
window.markAsSelesai = markAsSelesai;
window.deleteRow = deleteRow;
