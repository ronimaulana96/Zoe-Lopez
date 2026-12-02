import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  subscribeCollection,
  upsertRecord,
  deleteRecord,
} from '../services/googleSheetsClient';
import {
  User,
  InventoryItem,
  InventoryTransaction,
  InventoryCategory,
  InventoryTxType
} from '../types';
import {
  Package,
  QrCode,
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  Search,
  Filter,
  Download,
  Printer,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Edit2,
  Trash2,
  Layers,
  History,
  Barcode as BarcodeIcon,
  Sliders,
  Sparkles,
  Zap,
  Info,
  Calendar,
  Building,
  UserCheck
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { BarcodeRenderer, PrintableProductLabel } from './BarcodeRenderer';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { PrintGoodsReceiptModal } from './PrintGoodsReceiptModal';
import { SignatureParafPad, generateQuickInitialParaf } from './SignatureParafPad';
import { playSuccessScanBeep, playDoubleSuccessBeep, playErrorBuzz } from '../utils/soundEffects';
import { PaginationControl } from './PaginationControl';

interface InventoryStockViewProps {
  currentUser: User;
  companyLogoUrl?: string;
}

const DEFAULT_INVENTORY_CATEGORIES: InventoryCategory[] = [
  'Bahan Baku & Kulit (Raw Material)',
  'Busa & Komponen Kursi',
  'Aksesoris & Jahit',
  'Kimia, Lem & Busa',
  'Nutrisi & APD K3',
  'ATK & Kantor',
  'Sparepart & Logistik Armada',
  'Lainnya',
];

// Seed items for PT Seikou Seat Cover if DB is initially empty
const INITIAL_SEED_ITEMS: Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt'>[] = [
  {
    sku: 'MAT-LTH-001',
    name: 'Bahan Kulit Sintetis PVC Black Perforated',
    category: 'Bahan Baku & Kulit (Raw Material)',
    unit: 'Roll',
    currentStock: 48,
    minStock: 15,
    rackLocation: 'Rak A-01 (Gudang Material)',
    unitPrice: 1850000,
    description: 'Bahan pelapis jok mobil sintetis motif bintik perforated standar OEM',
  },
  {
    sku: 'MAT-FAB-002',
    name: 'Bahan Kain Fabric Polyester Dark Grey',
    category: 'Bahan Baku & Kulit (Raw Material)',
    unit: 'Roll',
    currentStock: 35,
    minStock: 10,
    rackLocation: 'Rak A-03 (Gudang Material)',
    unitPrice: 1250000,
    description: 'Fabric automotive grade anti-luntur untuk sarung jok bus & MPV',
  },
  {
    sku: 'FOAM-FRT-01',
    name: 'Busa Cetak Molded Sponge Sandaran Depan',
    category: 'Busa & Komponen Kursi',
    unit: 'Pcs',
    currentStock: 120,
    minStock: 30,
    rackLocation: 'Rak B-02 (Area Busa)',
    unitPrice: 85000,
    description: 'Busa jok cetak density tinggi untuk kursi baris pertama',
  },
  {
    sku: 'ACC-ZIP-01',
    name: 'Resleting YKK Metal Zipper 50cm',
    category: 'Aksesoris & Jahit',
    unit: 'Pcs',
    currentStock: 350,
    minStock: 80,
    rackLocation: 'Bin C-04 (Rak Aksesoris)',
    unitPrice: 14500,
    description: 'Resleting kuat untuk penutup kantong belakang jok kursi mobil',
  },
  {
    sku: 'CHEM-GLU-01',
    name: 'Lem Busa Spray Adhesive Super Bond',
    category: 'Kimia, Lem & Busa',
    unit: 'Kaleng',
    currentStock: 18,
    minStock: 25, // Under minimum!
    rackLocation: 'Lemari Kimia K3',
    unitPrice: 110000,
    description: 'Lem semprot khusus busa dan kain jok anti panas',
  },
  {
    sku: 'ATK-MKR-01',
    name: 'Spidol Tekstil Snowman White Marker',
    category: 'ATK & Kantor',
    unit: 'Pcs',
    currentStock: 6,
    minStock: 20, // Low stock alert!
    rackLocation: 'Lemari ATK HRGA',
    unitPrice: 12000,
    description: 'Penanda pola pola potong kulit dan kain di meja cutting',
  },
  {
    sku: 'K3-SUSU-01',
    name: 'Susu Steril Bear Brand 189ml',
    category: 'Nutrisi & APD K3',
    unit: 'Kaleng',
    currentStock: 85,
    minStock: 40,
    rackLocation: 'Kulkas / Rak Nutrisi HRGA',
    unitPrice: 10500,
    description: 'Susu K3 khusus pekerja area semprot lem, debu busa & cutting',
  },
  {
    sku: 'K3-MSK-01',
    name: 'Masker Respirator Debu & Kimia N95',
    category: 'Nutrisi & APD K3',
    unit: 'Box',
    currentStock: 24,
    minStock: 12,
    rackLocation: 'Lemari APD K3',
    unitPrice: 75000,
    description: 'Masker karbon pelindung pernapasan operator',
  },
  {
    sku: 'ARM-OLI-01',
    name: 'Oli Mesin Toyota Motor Oil 10W-40 (4L)',
    category: 'Sparepart & Logistik Armada',
    unit: 'Galon',
    currentStock: 8,
    minStock: 5,
    rackLocation: 'Gudang Bengkel Mobil',
    unitPrice: 320000,
    description: 'Oli servis berkala armada Avanza & Innova kantor',
  },
  {
    sku: 'ARM-BRK-01',
    name: 'Kampas Rem Depan Brake Pad Avanza/Xenia',
    category: 'Sparepart & Logistik Armada',
    unit: 'Set',
    currentStock: 4,
    minStock: 6, // Low stock!
    rackLocation: 'Gudang Bengkel Mobil',
    unitPrice: 225000,
    description: 'Suku cadang pengereman armada kendaraan operasional',
  },
];

export const InventoryStockView: React.FC<InventoryStockViewProps> = ({
  currentUser,
  companyLogoUrl,
}) => {
  const isAdmin = currentUser.role === 'admin';

  // Sub tabs: 'katalog' | 'transaksi' | 'opname' | 'cetak-label'
  const [activeTab, setActiveTab] = useState<'katalog' | 'transaksi' | 'opname' | 'cetak-label'>('katalog');

  // Firestore items & transactions state
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Filters & search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [filterLowStockOnly, setFilterLowStockOnly] = useState<boolean>(false);
  const [txTypeFilter, setTxTypeFilter] = useState<'all' | 'in' | 'out' | 'adjustment'>('all');
  const [txDateMonth, setTxDateMonth] = useState<string>('all');

  // Instant 1-Scan Auto Mode toggle
  const [isInstantScanMode, setIsInstantScanMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('seikou_instant_scan_mode') === 'true';
    } catch {
      return false;
    }
  });

  // Scanner modal state
  const [scannerModal, setScannerModal] = useState<{
    isOpen: boolean;
    mode: 'in' | 'out' | 'lookup';
  }>({
    isOpen: false,
    mode: 'in',
  });

  // Manual/Modal Item In/Out state
  const [activeTxModal, setActiveTxModal] = useState<{
    isOpen: boolean;
    type: 'in' | 'out';
    item: InventoryItem | null;
    quantity: number;
    reason: string;
    referenceDoc: string;
    recipientOrSource: string;
    department: string;
    paraf: string;
    notes: string;
  }>({
    isOpen: false,
    type: 'in',
    item: null,
    quantity: 1,
    reason: '',
    referenceDoc: '',
    recipientOrSource: '',
    department: currentUser.department || 'Departemen HRGA',
    paraf: '',
    notes: '',
  });

  // Master Item Edit/Create modal state
  const [itemFormModal, setItemFormModal] = useState<{
    isOpen: boolean;
    isEditing: boolean;
    item: Partial<InventoryItem>;
  }>({
    isOpen: false,
    isEditing: false,
    item: {},
  });

  // Print Receipt modal
  const [printReceiptTx, setPrintReceiptTx] = useState<InventoryTransaction | null>(null);

  // Print Labels selection state
  const [selectedLabelItemIds, setSelectedLabelItemIds] = useState<string[]>([]);

  // Instant notification toast
  const [toast, setToast] = useState<{
    show: boolean;
    type: 'success' | 'error' | 'info';
    message: string;
    sku?: string;
  }>({
    show: false,
    type: 'info',
    message: '',
  });

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success', sku?: string) => {
    setToast({ show: true, type, message, sku });
    setTimeout(() => {
      setToast((prev) => ({ ...prev, show: false }));
    }, 3500);
  }, []);

  // Save instant scan mode setting
  const toggleInstantScanMode = () => {
    setIsInstantScanMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('seikou_instant_scan_mode', String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  // 1. Google Sheets & Drive DB sync
  const seededOnceRef = useRef(false);

  useEffect(() => {
    setIsLoading(true);
    const unsubItems = subscribeCollection<InventoryItem>('inventory_items', (fetched) => {
      if (fetched.length === 0) {
        const now = new Date().toISOString();
        const seeded = INITIAL_SEED_ITEMS.map((initItem, idx) => ({
          ...initItem,
          id: `item_${Date.now()}_${idx}`,
          createdAt: now,
          updatedAt: now,
        }));
        setItems(seeded);
        if (!seededOnceRef.current) {
          seededOnceRef.current = true;
          Promise.all(
            seeded.map((fullItem) => upsertRecord('inventory_items', fullItem.id, fullItem))
          ).catch((err) => console.warn('Seed error:', err));
        }
      } else {
        const sorted = [...fetched].sort((a, b) => a.name.localeCompare(b.name));
        setItems(sorted);
      }
      setIsLoading(false);
    });

    const unsubTxs = subscribeCollection<InventoryTransaction>(
      'inventory_transactions',
      (fetchedTx) => {
        const sorted = [...fetchedTx].sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        );
        setTransactions(sorted);
      }
    );

    return () => {
      unsubItems();
      unsubTxs();
    };
  }, []);

  // 2. Hardware Barcode Laser / Bluetooth Scanner Global Listener
  const barcodeBufferRef = useRef<string>('');
  const lastKeyTimeRef = useRef<number>(0);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept if user is typing in standard text inputs/textareas
      const target = e.target as HTMLElement;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      const now = Date.now();
      const diff = now - lastKeyTimeRef.current;
      lastKeyTimeRef.current = now;

      // Barcode scanners type very fast (< 45ms per character)
      if (diff > 80 && barcodeBufferRef.current.length > 0) {
        barcodeBufferRef.current = '';
      }

      if (e.key === 'Enter') {
        if (barcodeBufferRef.current.length >= 3) {
          const scannedCode = barcodeBufferRef.current.trim();
          barcodeBufferRef.current = '';
          e.preventDefault();
          handleBarcodeDetected(scannedCode, 'laser_scanner');
        }
      } else if (e.key.length === 1) {
        barcodeBufferRef.current += e.key;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [items, isInstantScanMode, scannerModal.mode]);

  // Execute In / Out Transaction into Firestore
  const executeTransaction = async (params: {
    item: InventoryItem;
    type: InventoryTxType;
    quantity: number;
    reason: string;
    referenceDoc?: string;
    recipientOrSource?: string;
    department?: string;
    paraf?: string;
    notes?: string;
    scanMode?: 'camera_scan' | 'laser_scanner' | 'manual';
  }) => {
    const { item, type, quantity, reason, referenceDoc, recipientOrSource, department, paraf, notes, scanMode } = params;

    if (quantity <= 0) {
      showToast('Jumlah barang harus lebih dari 0!', 'error');
      playErrorBuzz();
      return;
    }

    if (type === 'out' && item.currentStock < quantity) {
      showToast(`Stok tidak mencukupi! Sisa stok ${item.name} hanya ${item.currentStock} ${item.unit}.`, 'error');
      playErrorBuzz();
      return;
    }

    const previousStock = item.currentStock;
    const newStock = type === 'in' ? previousStock + quantity : previousStock - quantity;

    const now = new Date();
    const dateStr = now.toISOString();
    const prefix = type === 'in' ? 'IN' : 'OUT';
    const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const txNumber = `${prefix}-${yearMonth}-${randomSuffix}`;
    const txId = `tx_${Date.now()}_${randomSuffix}`;

    const newTx: InventoryTransaction = {
      id: txId,
      txNumber,
      type,
      date: dateStr,
      itemId: item.id,
      itemSku: item.sku,
      itemName: item.name,
      itemCategory: item.category,
      quantity,
      unit: item.unit,
      previousStock,
      newStock,
      reason: reason || (type === 'in' ? 'Penerimaan Masuk Barang Otomatis' : 'Pengeluaran Barang Otomatis'),
      referenceDoc: referenceDoc || (type === 'in' ? 'SJ-AUTO-SCAN' : 'FORM-OUT-AUTO'),
      recipientOrSource: recipientOrSource || (type === 'in' ? 'Pemasok / Vendor' : currentUser.name),
      department: department || currentUser.department || 'Departemen HRGA',
      operatorName: currentUser.name,
      operatorNik: currentUser.nik,
      paraf: paraf || generateQuickInitialParaf(currentUser.name),
      scanMode: scanMode || 'manual',
      notes: notes || '',
      createdAt: dateStr,
    };

    // Update item stock & save transaction in Google Sheets & Drive DB
    try {
      await upsertRecord('inventory_transactions', txId, newTx);
      await upsertRecord('inventory_items', item.id, {
        ...item,
        currentStock: newStock,
        lastRestockedAt: type === 'in' ? dateStr : item.lastRestockedAt || '',
        updatedAt: dateStr,
      });

      playSuccessScanBeep();
      showToast(
        `${type === 'in' ? 'Masuk' : 'Keluar'} ${quantity} ${item.unit} ${item.name} (Sisa: ${newStock} ${item.unit})`,
        'success',
        item.sku
      );
    } catch (err) {
      console.error('Transaction save error:', err);
      showToast('Gagal mencatat transaksi ke database. Periksa koneksi internet.', 'error');
      playErrorBuzz();
    }
  };

  // Barcode detection router (Camera or Laser Scanner)
  const handleBarcodeDetected = (code: string, source: 'camera_scan' | 'laser_scanner' = 'camera_scan') => {
    const trimmed = code.trim().toLowerCase();
    const matchedItem = items.find(
      (it) =>
        it.sku.toLowerCase() === trimmed ||
        (it.barcode && it.barcode.toLowerCase() === trimmed) ||
        it.id.toLowerCase() === trimmed
    );

    if (!matchedItem) {
      playErrorBuzz();
      showToast(`Barang dengan kode barcode "${code}" tidak ditemukan di database!`, 'error');
      return;
    }

    const currentMode = scannerModal.isOpen ? scannerModal.mode : 'in';

    // If instant 1-scan auto mode is ON
    if (isInstantScanMode) {
      if (currentMode === 'in') {
        executeTransaction({
          item: matchedItem,
          type: 'in',
          quantity: 1,
          reason: 'Input Otomatis (Instant 1-Scan)',
          referenceDoc: 'IN-AUTO-SCAN',
          recipientOrSource: 'Penerimaan Gudang',
          scanMode: source,
        });
      } else if (currentMode === 'out') {
        executeTransaction({
          item: matchedItem,
          type: 'out',
          quantity: 1,
          reason: 'Output Otomatis (Instant 1-Scan)',
          referenceDoc: 'OUT-AUTO-SCAN',
          recipientOrSource: currentUser.name,
          scanMode: source,
        });
      } else {
        // Lookup mode
        playDoubleSuccessBeep();
        showToast(`Stok ${matchedItem.name}: ${matchedItem.currentStock} ${matchedItem.unit} (Lokasi: ${matchedItem.rackLocation})`, 'info', matchedItem.sku);
      }
      return;
    }

    // Normal mode: open confirmation modal with auto-filled values
    setScannerModal({ isOpen: false, mode: 'in' });
    openTxModal(matchedItem, currentMode === 'out' ? 'out' : 'in');
  };

  // Open transaction modal
  const openTxModal = (item: InventoryItem, type: 'in' | 'out') => {
    setActiveTxModal({
      isOpen: true,
      type,
      item,
      quantity: 1,
      reason: type === 'in' ? 'Penerimaan Stok Baru / Vendor' : 'Pemakaian Operasional / Produksi',
      referenceDoc: '',
      recipientOrSource: type === 'in' ? 'Pemasok / Supplier' : currentUser.name,
      department: currentUser.department || 'Departemen HRGA',
      paraf: generateQuickInitialParaf(currentUser.name),
      notes: '',
    });
  };

  // Open item form modal (Create / Edit)
  const openItemFormModal = (itemToEdit?: InventoryItem) => {
    if (itemToEdit) {
      setItemFormModal({
        isOpen: true,
        isEditing: true,
        item: { ...itemToEdit },
      });
    } else {
      // Auto-generate SKU
      const randomNum = Math.floor(100 + Math.random() * 900);
      const suggestedSku = `SKU-SEIKOU-${randomNum}`;
      setItemFormModal({
        isOpen: true,
        isEditing: false,
        item: {
          sku: suggestedSku,
          name: '',
          category: DEFAULT_INVENTORY_CATEGORIES[0],
          unit: 'Pcs',
          currentStock: 0,
          minStock: 10,
          rackLocation: 'Rak A-01',
          unitPrice: 0,
          description: '',
        },
      });
    }
  };

  // Save Item (Create or Edit)
  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const form = itemFormModal.item;
    if (!form.sku?.trim() || !form.name?.trim()) {
      showToast('Kode SKU dan Nama Barang wajib diisi!', 'error');
      return;
    }

    const now = new Date().toISOString();
    const itemId = itemFormModal.isEditing && form.id ? form.id : `item_${Date.now()}`;

    const itemToSave: InventoryItem = {
      id: itemId,
      sku: form.sku.trim().toUpperCase(),
      name: form.name.trim(),
      category: form.category || 'Lainnya',
      unit: form.unit?.trim() || 'Pcs',
      currentStock: Number(form.currentStock) || 0,
      minStock: Number(form.minStock) || 0,
      rackLocation: form.rackLocation?.trim() || 'Gudang Utama',
      unitPrice: Number(form.unitPrice) || 0,
      barcode: form.barcode?.trim() || form.sku.trim().toUpperCase(),
      description: form.description?.trim() || '',
      lastRestockedAt: form.lastRestockedAt || '',
      createdAt: form.createdAt || now,
      updatedAt: now,
    };

    try {
      await upsertRecord('inventory_items', itemId, itemToSave);
      showToast(`Master barang "${itemToSave.name}" berhasil disimpan!`, 'success');
      setItemFormModal({ isOpen: false, isEditing: false, item: {} });
    } catch (err) {
      console.error('Error saving item:', err);
      showToast('Gagal menyimpan barang ke database.', 'error');
    }
  };

  // Delete item (Admin only)
  const handleDeleteItem = async (item: InventoryItem) => {
    if (!isAdmin) return;
    if (!window.confirm(`Yakin ingin menghapus master barang "${item.name}" (${item.sku})?`)) return;

    try {
      await deleteRecord('inventory_items', item.id);
      showToast(`Barang ${item.name} berhasil dihapus!`, 'success');
    } catch (err) {
      console.error('Delete item error:', err);
      showToast('Gagal menghapus barang.', 'error');
    }
  };

  // Quick Stock Adjustment (Stok Opname)
  const handleOpnameAdjustment = async (item: InventoryItem, actualStock: number, opnameNotes: string) => {
    if (actualStock === item.currentStock) {
      showToast('Stok fisik sama dengan stok sistem. Tidak ada selisih.', 'info');
      return;
    }

    const diff = actualStock - item.currentStock;
    const previousStock = item.currentStock;
    const now = new Date();
    const dateStr = now.toISOString();
    const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const txNumber = `OPN-${yearMonth}-${Math.floor(1000 + Math.random() * 9000)}`;
    const txId = `tx_${Date.now()}`;

    const newTx: InventoryTransaction = {
      id: txId,
      txNumber,
      type: 'adjustment',
      date: dateStr,
      itemId: item.id,
      itemSku: item.sku,
      itemName: item.name,
      itemCategory: item.category,
      quantity: Math.abs(diff),
      unit: item.unit,
      previousStock,
      newStock: actualStock,
      reason: `Stok Opname Fisik: ${diff > 0 ? 'Surplus' : 'Defisit'} ${Math.abs(diff)} ${item.unit}`,
      referenceDoc: 'FORM-OPNAME',
      recipientOrSource: 'Audit Fisik Gudang',
      department: currentUser.department || 'Departemen HRGA',
      operatorName: currentUser.name,
      operatorNik: currentUser.nik,
      paraf: generateQuickInitialParaf(currentUser.name),
      scanMode: 'manual',
      notes: opnameNotes || 'Penyesuaian stok opname fisik periodik',
      createdAt: dateStr,
    };

    try {
      await upsertRecord('inventory_transactions', txId, newTx);
      await upsertRecord('inventory_items', item.id, {
        ...item,
        currentStock: actualStock,
        updatedAt: dateStr,
      });
      playDoubleSuccessBeep();
      showToast(`Stok opname ${item.name} berhasil disesuaikan menjadi ${actualStock} ${item.unit}`, 'success');
    } catch (err) {
      console.error('Opname adjustment error:', err);
      showToast('Gagal menyimpan penyesuaian stok opname.', 'error');
    }
  };

  // Export Items to Excel
  const exportItemsToExcel = () => {
    if (items.length === 0) {
      showToast('Tidak ada data barang untuk diekspor.', 'error');
      return;
    }

    const rows = items.map((it, idx) => ({
      No: idx + 1,
      'Kode SKU': it.sku,
      'Nama Barang': it.name,
      Kategori: it.category,
      Satuan: it.unit,
      'Stok Aktual': it.currentStock,
      'Batas Minimum': it.minStock,
      'Status Stok':
        it.currentStock === 0
          ? 'HABIS'
          : it.currentStock <= it.minStock
          ? 'PERLU RESTOCK'
          : 'AMAN',
      'Lokasi Rak': it.rackLocation,
      'Harga Satuan (Rp)': it.unitPrice || 0,
      'Total Nilai Stok (Rp)': (it.currentStock || 0) * (it.unitPrice || 0),
      Keterangan: it.description || '-',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Master Stok Barang');

    const fileName = `Master_Stok_Barang_PT_Seikou_${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(wb, fileName);
    showToast('File Excel Master Stok berhasil diunduh!', 'success');
  };

  // Export Transactions to Excel
  const exportTransactionsToExcel = () => {
    if (filteredTransactions.length === 0) {
      showToast('Tidak ada data mutasi untuk diekspor.', 'error');
      return;
    }

    const rows = filteredTransactions.map((tx, idx) => ({
      No: idx + 1,
      'No Bukti': tx.txNumber,
      'Tanggal & Jam': new Date(tx.date).toLocaleString('id-ID'),
      'Jenis Mutasi': tx.type === 'in' ? 'BARANG MASUK (IN)' : tx.type === 'out' ? 'BARANG KELUAR (OUT)' : 'OPNAME (ADJUST)',
      'Kode SKU': tx.itemSku,
      'Nama Barang': tx.itemName,
      Jumlah: tx.quantity,
      Satuan: tx.unit,
      'Stok Sebelum': tx.previousStock,
      'Stok Sesudah': tx.newStock,
      Keperluan: tx.reason,
      'No Surat Jalan / PO': tx.referenceDoc || '-',
      'Penerima / Vendor': tx.recipientOrSource || '-',
      'Departemen Tujuan': tx.department || '-',
      'Petugas Operator': tx.operatorName,
      'Mode Scan': tx.scanMode || 'manual',
      Catatan: tx.notes || '-',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Buku Mutasi Barang');

    const fileName = `Laporan_Mutasi_Barang_Masuk_Keluar_${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(wb, fileName);
    showToast('File Excel Mutasi Barang berhasil diunduh!', 'success');
  };

  // Filtered Items
  const filteredItems = useMemo(() => {
    return items.filter((it) => {
      const matchSearch =
        searchQuery === '' ||
        it.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        it.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
        it.rackLocation.toLowerCase().includes(searchQuery.toLowerCase());

      const matchCategory = selectedCategory === 'all' || it.category === selectedCategory;

      const matchLowStock = !filterLowStockOnly || it.currentStock <= it.minStock;

      return matchSearch && matchCategory && matchLowStock;
    });
  }, [items, searchQuery, selectedCategory, filterLowStockOnly]);

  // Filtered Transactions
  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      const matchType = txTypeFilter === 'all' || tx.type === txTypeFilter;
      const matchMonth = txDateMonth === 'all' || tx.date.startsWith(txDateMonth);
      const matchSearch =
        searchQuery === '' ||
        tx.itemName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tx.itemSku.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tx.txNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (tx.recipientOrSource && tx.recipientOrSource.toLowerCase().includes(searchQuery.toLowerCase()));

      return matchType && matchMonth && matchSearch;
    });
  }, [transactions, txTypeFilter, txDateMonth, searchQuery]);

  // Pagination per 10 items (Katalog & Mutasi)
  const [itemCurrentPage, setItemCurrentPage] = useState(1);
  const itemPageSize = 10;
  const [txCurrentPage, setTxCurrentPage] = useState(1);
  const txPageSize = 10;

  useEffect(() => {
    setItemCurrentPage(1);
  }, [searchQuery, selectedCategory, filterLowStockOnly]);

  useEffect(() => {
    setTxCurrentPage(1);
  }, [txTypeFilter, txDateMonth, searchQuery]);

  const paginatedItems = useMemo(() => {
    const start = (itemCurrentPage - 1) * itemPageSize;
    return filteredItems.slice(start, start + itemPageSize);
  }, [filteredItems, itemCurrentPage, itemPageSize]);

  const paginatedTransactions = useMemo(() => {
    const start = (txCurrentPage - 1) * txPageSize;
    return filteredTransactions.slice(start, start + txPageSize);
  }, [filteredTransactions, txCurrentPage, txPageSize]);

  // Statistics
  const stats = useMemo(() => {
    const totalItems = items.length;
    const totalStockQty = items.reduce((acc, it) => acc + (it.currentStock || 0), 0);
    const lowStockCount = items.filter((it) => it.currentStock <= it.minStock).length;
    const outOfStockCount = items.filter((it) => it.currentStock === 0).length;

    const todayStr = new Date().toISOString().slice(0, 10);
    const todayInTxs = transactions.filter((t) => t.type === 'in' && t.date.startsWith(todayStr));
    const todayOutTxs = transactions.filter((t) => t.type === 'out' && t.date.startsWith(todayStr));

    const todayInQty = todayInTxs.reduce((acc, t) => acc + t.quantity, 0);
    const todayOutQty = todayOutTxs.reduce((acc, t) => acc + t.quantity, 0);

    return {
      totalItems,
      totalStockQty,
      lowStockCount,
      outOfStockCount,
      todayInQty,
      todayOutQty,
    };
  }, [items, transactions]);

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toast.show && (
        <div
          className={`fixed top-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl text-xs font-semibold text-white transition-all transform animate-in slide-in-from-top-4 duration-200 ${
            toast.type === 'success'
              ? 'bg-emerald-600 shadow-emerald-600/30'
              : toast.type === 'error'
              ? 'bg-rose-600 shadow-rose-600/30'
              : 'bg-blue-600 shadow-blue-600/30'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : toast.type === 'error' ? (
            <AlertTriangle className="w-5 h-5 shrink-0" />
          ) : (
            <Info className="w-5 h-5 shrink-0" />
          )}
          <div>
            <div>{toast.message}</div>
            {toast.sku && <div className="text-[10px] opacity-80 font-mono mt-0.5">SKU: {toast.sku}</div>}
          </div>
        </div>
      )}

      {/* Top Header Card */}
      <div className="bg-gradient-to-r from-[#0B2545] via-[#133E6E] to-[#002060] rounded-2xl p-5 sm:p-6 text-white shadow-lg relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-80 bg-gradient-to-l from-white/10 to-transparent pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/10 text-sky-200 text-xs font-semibold backdrop-blur-sm mb-2 border border-white/10">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              Sistem Otomasi Logistik & Gudang PT Seikou Seat Cover
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-3">
              Input - Output Barang Otomatis
              <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                Barcode & QR Scanner
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl leading-relaxed">
              Catat pergerakan barang masuk (inbound) dan barang keluar (outbound) secara otomatis menggunakan kamera HP, scanner laser barcode USB, atau formulir serah terima resmi.
            </p>
          </div>

          {/* Quick Scanner Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setScannerModal({ isOpen: true, mode: 'in' })}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-all shadow-md hover:shadow-emerald-500/30 cursor-pointer active:scale-95"
            >
              <ArrowDownLeft className="w-4 h-4 text-slate-950" />
              <span>Scan Barang Masuk (IN)</span>
            </button>

            <button
              onClick={() => setScannerModal({ isOpen: true, mode: 'out' })}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs transition-all shadow-md hover:shadow-rose-500/30 cursor-pointer active:scale-95"
            >
              <ArrowUpRight className="w-4 h-4 text-white" />
              <span>Scan Barang Keluar (OUT)</span>
            </button>

            {isAdmin && (
              <button
                onClick={() => openItemFormModal()}
                className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs transition-all border border-white/20 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Master Barang</span>
              </button>
            )}
          </div>
        </div>

        {/* Instant Scan Mode Switcher Banner */}
        <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleInstantScanMode}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                isInstantScanMode ? 'bg-amber-400' : 'bg-white/20'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-slate-900 shadow-lg ring-0 transition duration-200 ease-in-out ${
                  isInstantScanMode ? 'translate-x-4 bg-slate-950' : 'translate-x-0 bg-white'
                }`}
              />
            </button>
            <div className="flex items-center gap-1.5 cursor-pointer" onClick={toggleInstantScanMode}>
              <Zap className={`w-3.5 h-3.5 ${isInstantScanMode ? 'text-amber-300' : 'text-slate-400'}`} />
              <span className="font-bold text-white">Mode Kilat 1-Scan Otomatis</span>
              <span className="text-slate-300 text-[11px] hidden sm:inline">
                ({isInstantScanMode ? 'Aktif: Scan langsung update stok +1 / -1 tanpa pop-up' : 'Non-aktif: Muncul formulir konfirmasi detail & paraf'})
              </span>
            </div>
          </div>

          <div className="text-[11px] text-slate-300 flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Scanner USB/Laser Standby (Tembak barcode kapan saja)</span>
          </div>
        </div>
      </div>

      {/* Stats Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Total Item Katalog
            </span>
            <div className="text-xl sm:text-2xl font-black text-slate-900 mt-0.5">
              {stats.totalItems} <span className="text-xs font-semibold text-slate-400">SKU</span>
            </div>
            <span className="text-[10px] text-slate-500 font-medium">
              Total unit: {stats.totalStockQty.toLocaleString('id-ID')}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-blue-50 text-blue-600">
            <Package className="w-5 h-5" />
          </div>
        </div>

        <div
          onClick={() => setFilterLowStockOnly((prev) => !prev)}
          className={`p-4 rounded-xl border transition-all cursor-pointer shadow-sm flex items-center justify-between ${
            stats.lowStockCount > 0
              ? 'bg-amber-50/80 border-amber-200 hover:bg-amber-100/70'
              : 'bg-white border-slate-200'
          }`}
          title="Klik untuk filter barang yang menipis"
        >
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-amber-800 uppercase tracking-wider">
                Perlu Restock Segera
              </span>
              {stats.lowStockCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
              )}
            </div>
            <div className="text-xl sm:text-2xl font-black text-amber-900 mt-0.5">
              {stats.lowStockCount} <span className="text-xs font-semibold text-amber-700">Barang</span>
            </div>
            <span className="text-[10px] text-amber-700 font-medium">
              {filterLowStockOnly ? '✓ Filter aktif (Klik untuk reset)' : 'Di bawah batas minimum stok'}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-amber-100 text-amber-700">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider">
              Masuk Hari Ini (IN)
            </span>
            <div className="text-xl sm:text-2xl font-black text-emerald-800 mt-0.5">
              +{stats.todayInQty} <span className="text-xs font-semibold text-emerald-600">Unit</span>
            </div>
            <span className="text-[10px] text-slate-500 font-medium">Penerimaan & restock hari ini</span>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-600">
            <ArrowDownLeft className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-rose-700 uppercase tracking-wider">
              Keluar Hari Ini (OUT)
            </span>
            <div className="text-xl sm:text-2xl font-black text-rose-800 mt-0.5">
              -{stats.todayOutQty} <span className="text-xs font-semibold text-rose-600">Unit</span>
            </div>
            <span className="text-[10px] text-slate-500 font-medium">Distribusi ke produksi / armada</span>
          </div>
          <div className="p-3 rounded-xl bg-rose-50 text-rose-600">
            <ArrowUpRight className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center space-x-1.5 bg-slate-100 p-1 rounded-xl">
          <button
            onClick={() => setActiveTab('katalog')}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'katalog'
                ? 'bg-white text-[#0B2545] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Katalog & Stok Barang</span>
          </button>

          <button
            onClick={() => setActiveTab('transaksi')}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'transaksi'
                ? 'bg-white text-[#0B2545] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Riwayat Mutasi (Input & Output)</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-200 text-slate-700">
              {transactions.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('opname')}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'opname'
                ? 'bg-white text-[#0B2545] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>Audit Stok Opname</span>
          </button>

          <button
            onClick={() => setActiveTab('cetak-label')}
            className={`flex items-center space-x-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'cetak-label'
                ? 'bg-white text-[#0B2545] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Label Barcode</span>
          </button>
        </div>

        {/* Global Export Buttons */}
        <div className="flex items-center gap-2">
          {activeTab === 'katalog' && (
            <button
              onClick={exportItemsToExcel}
              className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 font-semibold text-xs transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              <span>Ekspor Stok (.xlsx)</span>
            </button>
          )}

          {activeTab === 'transaksi' && (
            <button
              onClick={exportTransactionsToExcel}
              className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 font-semibold text-xs transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              <span>Ekspor Mutasi (.xlsx)</span>
            </button>
          )}
        </div>
      </div>

      {/* ======================================================== */}
      {/* TAB 1: KATALOG & STOK BARANG */}
      {/* ======================================================== */}
      {activeTab === 'katalog' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari SKU, nama barang, atau lokasi rak..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#0B2545] font-medium"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-700 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
              >
                <option value="all">Semua Kategori</option>
                {DEFAULT_INVENTORY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <button
                onClick={() => setFilterLowStockOnly((prev) => !prev)}
                className={`flex items-center space-x-1 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
                  filterLowStockOnly
                    ? 'bg-amber-500 text-white border-amber-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Hanya Stok Menipis</span>
              </button>
            </div>
          </div>

          {/* Items Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#002060] text-white border-b border-slate-900">
                    <th className="py-3 px-3.5 font-bold w-12 text-center border-r border-slate-800">No</th>
                    <th className="py-3 px-3.5 font-bold w-36 border-r border-slate-800">Kode SKU / Barcode</th>
                    <th className="py-3 px-3.5 font-bold border-r border-slate-800">Nama Barang & Kategori</th>
                    <th className="py-3 px-3.5 font-bold w-28 border-r border-slate-800 text-center">Lokasi Rak</th>
                    <th className="py-3 px-3.5 font-bold w-24 text-center border-r border-slate-800">Stok Aktual</th>
                    <th className="py-3 px-3.5 font-bold w-24 text-center border-r border-slate-800">Min. Reorder</th>
                    <th className="py-3 px-3.5 font-bold w-28 text-center border-r border-slate-800">Status</th>
                    <th className="py-3 px-3.5 font-bold text-center w-48">Aksi Cepat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {isLoading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-slate-300" />
                        <span>Memuat data inventaris...</span>
                      </td>
                    </tr>
                  ) : filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        Tidak ada barang yang cocok dengan pencarian / filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedItems.map((item, idx) => {
                      const isOutOfStock = item.currentStock === 0;
                      const isLowStock = item.currentStock <= item.minStock;
                      const globalIdx = (itemCurrentPage - 1) * itemPageSize + idx + 1;

                      return (
                        <tr
                          key={item.id}
                          className={`hover:bg-slate-50/80 transition-colors ${
                            isOutOfStock
                              ? 'bg-rose-50/30'
                              : isLowStock
                              ? 'bg-amber-50/30'
                              : ''
                          }`}
                        >
                          <td className="py-2.5 px-3.5 text-center font-medium text-slate-500 border-r border-slate-100">
                            {globalIdx}
                          </td>
                          <td className="py-2.5 px-3.5 border-r border-slate-100">
                            <div className="font-mono font-bold text-slate-900">{item.sku}</div>
                            <div className="mt-1">
                              <BarcodeRenderer value={item.sku} width={1} height={20} displayValue={false} />
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5 border-r border-slate-100">
                            <div className="font-bold text-slate-900">{item.name}</div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                              <span className="inline-block px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-medium">
                                {item.category}
                              </span>
                              {item.unitPrice ? (
                                <span className="text-slate-400 font-mono">
                                  @ Rp {item.unitPrice.toLocaleString('id-ID')}
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5 border-r border-slate-100 text-center">
                            <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px]">
                              {item.rackLocation || 'Gudang'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3.5 border-r border-slate-100 text-center">
                            <span
                              className={`text-sm font-black ${
                                isOutOfStock
                                  ? 'text-rose-600'
                                  : isLowStock
                                  ? 'text-amber-600'
                                  : 'text-slate-900'
                              }`}
                            >
                              {item.currentStock}
                            </span>
                            <span className="text-[10px] text-slate-500 ml-1 font-medium">{item.unit}</span>
                          </td>
                          <td className="py-2.5 px-3.5 border-r border-slate-100 text-center text-slate-600 font-medium">
                            {item.minStock} {item.unit}
                          </td>
                          <td className="py-2.5 px-3.5 border-r border-slate-100 text-center">
                            {isOutOfStock ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                                Habis
                              </span>
                            ) : isLowStock ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                <AlertTriangle className="w-3 h-3 text-amber-600" />
                                Menipis
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                Aman
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3.5 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {/* Quick Inbound Button */}
                              <button
                                onClick={() => openTxModal(item, 'in')}
                                className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition-colors cursor-pointer"
                                title="Catat Barang Masuk (+)"
                              >
                                <ArrowDownLeft className="w-4 h-4" />
                              </button>

                              {/* Quick Outbound Button */}
                              <button
                                onClick={() => openTxModal(item, 'out')}
                                disabled={item.currentStock === 0}
                                className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 disabled:opacity-40 transition-colors cursor-pointer"
                                title="Catat Barang Keluar (-)"
                              >
                                <ArrowUpRight className="w-4 h-4" />
                              </button>

                              {isAdmin && (
                                <>
                                  <button
                                    onClick={() => openItemFormModal(item)}
                                    className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                                    title="Edit Master Barang"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteItem(item)}
                                    className="p-1.5 rounded-lg bg-slate-100 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                    title="Hapus Master Barang"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <PaginationControl
              currentPage={itemCurrentPage}
              totalItems={filteredItems.length}
              pageSize={itemPageSize}
              onPageChange={setItemCurrentPage}
              itemLabel="barang inventaris"
            />
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: RIWAYAT MUTASI (BARANG MASUK & KELUAR) */}
      {/* ======================================================== */}
      {activeTab === 'transaksi' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari No Bukti, SKU, nama barang, atau penerima..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#0B2545] font-medium"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={txTypeFilter}
                onChange={(e) => setTxTypeFilter(e.target.value as unknown as typeof txTypeFilter)}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-700 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
              >
                <option value="all">Semua Jenis Mutasi</option>
                <option value="in">Hanya Barang Masuk (IN)</option>
                <option value="out">Hanya Barang Keluar (OUT)</option>
                <option value="adjustment">Hanya Penyesuaian (Opname)</option>
              </select>

              <select
                value={txDateMonth}
                onChange={(e) => setTxDateMonth(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-700 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
              >
                <option value="all">Semua Periode</option>
                <option value="2026-11">November 2026</option>
                <option value="2026-10">Oktober 2026</option>
                <option value="2026-09">September 2026</option>
              </select>
            </div>
          </div>

          {/* Transactions Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#002060] text-white border-b border-slate-900">
                    <th className="py-3 px-3.5 font-bold w-12 text-center border-r border-slate-800">No</th>
                    <th className="py-3 px-3.5 font-bold w-36 border-r border-slate-800">No. Bukti / Waktu</th>
                    <th className="py-3 px-3.5 font-bold w-24 text-center border-r border-slate-800">Jenis</th>
                    <th className="py-3 px-3.5 font-bold border-r border-slate-800">Nama Barang & SKU</th>
                    <th className="py-3 px-3.5 font-bold w-24 text-center border-r border-slate-800">Jumlah</th>
                    <th className="py-3 px-3.5 font-bold w-24 text-center border-r border-slate-800">Stok Akhir</th>
                    <th className="py-3 px-3.5 font-bold border-r border-slate-800">Keperluan & Penerima</th>
                    <th className="py-3 px-3.5 font-bold w-28 text-center border-r border-slate-800">Paraf</th>
                    <th className="py-3 px-3.5 font-bold text-center w-20">Dokumen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-400">
                        Belum ada riwayat mutasi barang tercatat.
                      </td>
                    </tr>
                  ) : (
                    paginatedTransactions.map((tx, idx) => {
                      const isInput = tx.type === 'in';
                      const isAdjust = tx.type === 'adjustment';
                      const globalIdx = (txCurrentPage - 1) * txPageSize + idx + 1;

                      return (
                        <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-3.5 text-center font-medium text-slate-500 border-r border-slate-100">
                            {globalIdx}
                          </td>
                          <td className="py-2.5 px-3.5 border-r border-slate-100">
                            <div className="font-mono font-bold text-slate-900">{tx.txNumber}</div>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {new Date(tx.date).toLocaleDateString('id-ID', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })}{' '}
                              • {new Date(tx.date).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5 border-r border-slate-100 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                isInput
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : isAdjust
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {isInput ? 'MASUK' : isAdjust ? 'OPNAME' : 'KELUAR'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3.5 border-r border-slate-100">
                            <div className="font-bold text-slate-900">{tx.itemName}</div>
                            <div className="text-[10px] font-mono text-slate-500">{tx.itemSku}</div>
                          </td>
                          <td className="py-2.5 px-3.5 border-r border-slate-100 text-center">
                            <span
                              className={`font-black text-sm ${
                                isInput ? 'text-emerald-700' : isAdjust ? 'text-blue-700' : 'text-rose-700'
                              }`}
                            >
                              {isInput ? `+${tx.quantity}` : isAdjust ? `±${tx.quantity}` : `-${tx.quantity}`}
                            </span>
                            <span className="text-[10px] text-slate-500 ml-1 font-medium">{tx.unit}</span>
                          </td>
                          <td className="py-2.5 px-3.5 border-r border-slate-100 text-center font-mono font-bold text-slate-700">
                            {tx.newStock} {tx.unit}
                          </td>
                          <td className="py-2.5 px-3.5 border-r border-slate-100">
                            <div className="font-semibold text-slate-900">{tx.reason}</div>
                            <div className="text-[10px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                              <span>Oleh: {tx.recipientOrSource || tx.operatorName}</span>
                              {tx.department && <span>• {tx.department}</span>}
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5 border-r border-slate-100 text-center">
                            {tx.paraf ? (
                              <img src={tx.paraf} alt="Paraf" className="h-8 max-w-[70px] mx-auto object-contain" />
                            ) : (
                              <span className="text-[10px] text-slate-400 italic">Tanpa paraf</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3.5 text-center">
                            <button
                              onClick={() => setPrintReceiptTx(tx)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-[#0B2545] hover:text-white text-slate-700 transition-colors cursor-pointer"
                              title="Cetak Bukti Transaksi"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <PaginationControl
              currentPage={txCurrentPage}
              totalItems={filteredTransactions.length}
              pageSize={txPageSize}
              onPageChange={setTxCurrentPage}
              itemLabel="riwayat mutasi barang"
            />
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: AUDIT STOK OPNAME */}
      {/* ======================================================== */}
      {activeTab === 'opname' && (
        <div className="space-y-4">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-900 flex items-start gap-3">
            <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold text-sm text-amber-950 mb-0.5">Audit Fisik & Penyesuaian Stok Opname</h4>
              <p className="leading-relaxed">
                Fitur ini digunakan saat audit fisik mingguan / bulanan gudang. Anda cukup memindai barcode barang pada rak, mencocokkan stok fisik aktual dengan angka di sistem, dan sistem akan otomatis mencatat selisih mutasi penyesuaian (adjustment).
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden p-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {items.map((item) => (
                <div key={item.id} className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/50 flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-start">
                      <span className="font-mono text-xs font-bold text-slate-900">{item.sku}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-slate-200 font-semibold text-slate-700">
                        {item.rackLocation}
                      </span>
                    </div>
                    <h4 className="font-bold text-xs text-slate-900 mt-1 leading-snug">{item.name}</h4>
                    <div className="flex items-center justify-between text-xs mt-3 pt-2 border-t border-slate-200">
                      <span className="text-slate-500">Stok Sistem:</span>
                      <span className="font-bold font-mono text-slate-900 text-sm">
                        {item.currentStock} {item.unit}
                      </span>
                    </div>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const input = (e.currentTarget.elements.namedItem('actualStock') as HTMLInputElement);
                      const notes = (e.currentTarget.elements.namedItem('notes') as HTMLInputElement);
                      if (input) {
                        const val = Number(input.value);
                        if (!isNaN(val)) {
                          handleOpnameAdjustment(item, val, notes?.value || '');
                        }
                      }
                    }}
                    className="mt-3 pt-3 border-t border-slate-200 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        name="actualStock"
                        defaultValue={item.currentStock}
                        min="0"
                        className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono font-bold text-center focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
                      />
                      <span className="text-xs text-slate-600 font-medium">{item.unit}</span>
                      <button
                        type="submit"
                        className="flex-1 py-1.5 px-3 rounded-lg bg-[#0B2545] hover:bg-[#081d36] text-white font-bold text-xs transition-colors cursor-pointer"
                      >
                        Simpan Opname
                      </button>
                    </div>
                  </form>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 4: CETAK LABEL BARCODE */}
      {/* ======================================================== */}
      {activeTab === 'cetak-label' && (
        <div className="space-y-4">
          <div className="no-print bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Printer className="w-4 h-4 text-slate-700" />
                Cetak Lembar Stiker Label Barcode Barang & Rak
              </h3>
              <p className="text-xs text-slate-500">
                Pilih barang yang ingin dicetak label barcodenya untuk ditempel pada boks kardus atau rak gudang.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  if (selectedLabelItemIds.length === items.length) {
                    setSelectedLabelItemIds([]);
                  } else {
                    setSelectedLabelItemIds(items.map((i) => i.id));
                  }
                }}
                className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                {selectedLabelItemIds.length === items.length ? 'Batal Pilih Semua' : 'Pilih Semua Item'}
              </button>
              <button
                onClick={() => window.print()}
                disabled={selectedLabelItemIds.length === 0}
                className="flex items-center space-x-1.5 px-4 py-2 rounded-lg bg-[#0B2545] hover:bg-[#081d36] text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer shadow-sm"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Label ({selectedLabelItemIds.length})</span>
              </button>
            </div>
          </div>

          {/* Printable Labels Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 print:grid-cols-2 print:gap-2">
            {items
              .filter((it) => selectedLabelItemIds.includes(it.id))
              .map((item) => (
                <div key={item.id} className="relative group">
                  <PrintableProductLabel
                    sku={item.sku}
                    name={item.name}
                    category={item.category}
                    unit={item.unit}
                    rackLocation={item.rackLocation}
                  />
                  <button
                    onClick={() =>
                      setSelectedLabelItemIds((prev) => prev.filter((id) => id !== item.id))
                    }
                    className="no-print absolute top-2 right-2 p-1 rounded-full bg-rose-500 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer text-xs"
                    title="Hapus dari antrean cetak"
                  >
                    ✕
                  </button>
                </div>
              ))}
          </div>

          {selectedLabelItemIds.length === 0 && (
            <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-xl p-10 text-center text-slate-400 text-xs">
              Pilih item di bawah untuk menambahkan ke lembar cetak label stiker:
              <div className="flex flex-wrap gap-2 justify-center mt-3">
                {items.map((it) => (
                  <button
                    key={it.id}
                    onClick={() => setSelectedLabelItemIds((prev) => [...prev, it.id])}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-[#0B2545] text-slate-700 text-xs font-semibold cursor-pointer shadow-2xs"
                  >
                    + {it.sku} - {it.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 1: CAMERA SCANNER MODAL */}
      {/* ======================================================== */}
      <BarcodeScannerModal
        isOpen={scannerModal.isOpen}
        onClose={() => setScannerModal({ isOpen: false, mode: 'in' })}
        onDetected={(code) => handleBarcodeDetected(code, 'camera_scan')}
        mode={scannerModal.mode}
        title={
          scannerModal.mode === 'in'
            ? 'Scan Barcode Barang Masuk (IN)'
            : scannerModal.mode === 'out'
            ? 'Scan Barcode Barang Keluar (OUT)'
            : 'Cari & Cek Info Stok Barang'
        }
      />

      {/* ======================================================== */}
      {/* MODAL 2: DETAIL TRANSAKSI BARANG MASUK / KELUAR */}
      {/* ======================================================== */}
      {activeTxModal.isOpen && activeTxModal.item && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col text-slate-800 animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div
              className={`p-4 border-b flex items-center justify-between text-white ${
                activeTxModal.type === 'in' ? 'bg-emerald-700' : 'bg-rose-700'
              }`}
            >
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-xl bg-white/20">
                  {activeTxModal.type === 'in' ? (
                    <ArrowDownLeft className="w-5 h-5 text-white" />
                  ) : (
                    <ArrowUpRight className="w-5 h-5 text-white" />
                  )}
                </div>
                <div>
                  <h3 className="font-bold text-sm">
                    {activeTxModal.type === 'in' ? 'Formulir Barang Masuk (IN)' : 'Formulir Barang Keluar (OUT)'}
                  </h3>
                  <p className="text-xs text-white/80 font-mono">
                    {activeTxModal.item.sku} - {activeTxModal.item.name}
                  </p>
                </div>
              </div>
              <button
                onClick={() =>
                  setActiveTxModal((prev) => ({ ...prev, isOpen: false, item: null }))
                }
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Form Body */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!activeTxModal.item) return;
                executeTransaction({
                  item: activeTxModal.item,
                  type: activeTxModal.type,
                  quantity: Number(activeTxModal.quantity),
                  reason: activeTxModal.reason,
                  referenceDoc: activeTxModal.referenceDoc,
                  recipientOrSource: activeTxModal.recipientOrSource,
                  department: activeTxModal.department,
                  paraf: activeTxModal.paraf,
                  notes: activeTxModal.notes,
                  scanMode: 'manual',
                });
                setActiveTxModal((prev) => ({ ...prev, isOpen: false, item: null }));
              }}
              className="p-5 space-y-4 max-h-[80vh] overflow-y-auto"
            >
              {/* Item Info Card */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex justify-between items-center text-xs">
                <div>
                  <span className="text-slate-500">Stok Saat Ini:</span>
                  <div className="text-base font-black text-slate-900 mt-0.5">
                    {activeTxModal.item.currentStock} {activeTxModal.item.unit}
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-slate-500">Lokasi Rak:</span>
                  <div className="font-semibold text-slate-800">{activeTxModal.item.rackLocation}</div>
                </div>
              </div>

              {/* Quantity Input */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Jumlah Barang ({activeTxModal.item.unit}) <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveTxModal((prev) => ({
                        ...prev,
                        quantity: Math.max(1, prev.quantity - 1),
                      }))
                    }
                    className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-lg flex items-center justify-center cursor-pointer"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min="1"
                    max={activeTxModal.type === 'out' ? activeTxModal.item.currentStock : 999999}
                    value={activeTxModal.quantity}
                    onChange={(e) =>
                      setActiveTxModal((prev) => ({
                        ...prev,
                        quantity: Number(e.target.value) || 1,
                      }))
                    }
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-xl text-center font-mono font-black text-lg focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setActiveTxModal((prev) => ({
                        ...prev,
                        quantity: prev.quantity + 1,
                      }))
                    }
                    className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-lg flex items-center justify-center cursor-pointer"
                  >
                    +
                  </button>
                </div>
                {activeTxModal.type === 'out' && (
                  <div className="text-[11px] text-slate-500 mt-1">
                    Stok setelah keluar: <strong>{activeTxModal.item.currentStock - activeTxModal.quantity} {activeTxModal.item.unit}</strong>
                  </div>
                )}
              </div>

              {/* Reason / Keperluan */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Keperluan / Alasan Mutasi <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={activeTxModal.reason}
                  onChange={(e) =>
                    setActiveTxModal((prev) => ({ ...prev, reason: e.target.value }))
                  }
                  placeholder="Misal: Pemakaian Line Jahit Automotive, Restock PO-021..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  required
                />
              </div>

              {/* Recipient / Supplier & Department */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {activeTxModal.type === 'in' ? 'Vendor / Pemasok' : 'Nama Penerima'}
                  </label>
                  <input
                    type="text"
                    value={activeTxModal.recipientOrSource}
                    onChange={(e) =>
                      setActiveTxModal((prev) => ({ ...prev, recipientOrSource: e.target.value }))
                    }
                    placeholder="Nama orang / PT..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Departemen Tujuan
                  </label>
                  <select
                    value={activeTxModal.department}
                    onChange={(e) =>
                      setActiveTxModal((prev) => ({ ...prev, department: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  >
                    <option value="Departemen Automotive">Departemen Automotive</option>
                    <option value="Departemen Non Automotive">Departemen Non Automotive</option>
                    <option value="Departemen PPIC/WH">Departemen PPIC/WH</option>
                    <option value="Departemen HRGA">Departemen HRGA</option>
                    <option value="Departemen QA/MTC">Departemen QA/MTC</option>
                    <option value="Driver Operasional">Driver Operasional</option>
                  </select>
                </div>
              </div>

              {/* Reference Document */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nomor Surat Jalan / PO / Formulir (Opsional)
                </label>
                <input
                  type="text"
                  value={activeTxModal.referenceDoc}
                  onChange={(e) =>
                    setActiveTxModal((prev) => ({ ...prev, referenceDoc: e.target.value }))
                  }
                  placeholder="Misal: SJ-2026/XI/004 atau PO-SEIKOU-99"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                />
              </div>

              {/* Digital Paraf Serah Terima */}
              <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/50">
                <SignatureParafPad
                  value={activeTxModal.paraf}
                  onChange={(dataUrl) =>
                    setActiveTxModal((prev) => ({ ...prev, paraf: dataUrl }))
                  }
                  signerName={activeTxModal.recipientOrSource || currentUser.name}
                  label="Paraf / Tanda Tangan Bukti Serah Terima"
                  height={80}
                />
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() =>
                    setActiveTxModal((prev) => ({ ...prev, isOpen: false, item: null }))
                  }
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2 rounded-xl text-xs font-bold text-white shadow-md transition-all cursor-pointer ${
                    activeTxModal.type === 'in'
                      ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/30'
                      : 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/30'
                  }`}
                >
                  {activeTxModal.type === 'in' ? 'Simpan Barang Masuk' : 'Simpan Barang Keluar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 3: TAMBAH / EDIT MASTER BARANG */}
      {/* ======================================================== */}
      {itemFormModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col text-slate-800 animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-[#0B2545] text-white">
              <h3 className="font-bold text-sm">
                {itemFormModal.isEditing ? 'Edit Master Data Barang' : 'Tambah Master Barang Baru'}
              </h3>
              <button
                onClick={() =>
                  setItemFormModal({ isOpen: false, isEditing: false, item: {} })
                }
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="p-5 space-y-3.5 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kode SKU / Barcode <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={itemFormModal.item.sku || ''}
                    onChange={(e) =>
                      setItemFormModal((prev) => ({
                        ...prev,
                        item: { ...prev.item, sku: e.target.value.toUpperCase() },
                      }))
                    }
                    placeholder="MAT-LTH-001"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono font-bold uppercase focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Satuan Unit <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={itemFormModal.item.unit || ''}
                    onChange={(e) =>
                      setItemFormModal((prev) => ({
                        ...prev,
                        item: { ...prev.item, unit: e.target.value },
                      }))
                    }
                    placeholder="Roll, Pcs, Kaleng, Box, Meter..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Barang & Spesifikasi <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={itemFormModal.item.name || ''}
                  onChange={(e) =>
                    setItemFormModal((prev) => ({
                      ...prev,
                      item: { ...prev.item, name: e.target.value },
                    }))
                  }
                  placeholder="Misal: Bahan Kulit Sintetis Black Emboss"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Kategori</label>
                  <select
                    value={itemFormModal.item.category || DEFAULT_INVENTORY_CATEGORIES[0]}
                    onChange={(e) =>
                      setItemFormModal((prev) => ({
                        ...prev,
                        item: { ...prev.item, category: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  >
                    {DEFAULT_INVENTORY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Lokasi Rak / Bin</label>
                  <input
                    type="text"
                    value={itemFormModal.item.rackLocation || ''}
                    onChange={(e) =>
                      setItemFormModal((prev) => ({
                        ...prev,
                        item: { ...prev.item, rackLocation: e.target.value },
                      }))
                    }
                    placeholder="Rak A-01 / Gudang B"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Stok Awal</label>
                  <input
                    type="number"
                    min="0"
                    value={itemFormModal.item.currentStock ?? 0}
                    onChange={(e) =>
                      setItemFormModal((prev) => ({
                        ...prev,
                        item: { ...prev.item, currentStock: Number(e.target.value) },
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Batas Min (Alert)</label>
                  <input
                    type="number"
                    min="0"
                    value={itemFormModal.item.minStock ?? 10}
                    onChange={(e) =>
                      setItemFormModal((prev) => ({
                        ...prev,
                        item: { ...prev.item, minStock: Number(e.target.value) },
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Harga Satuan (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    value={itemFormModal.item.unitPrice ?? 0}
                    onChange={(e) =>
                      setItemFormModal((prev) => ({
                        ...prev,
                        item: { ...prev.item, unitPrice: Number(e.target.value) },
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Deskripsi Tambahan</label>
                <textarea
                  rows={2}
                  value={itemFormModal.item.description || ''}
                  onChange={(e) =>
                    setItemFormModal((prev) => ({
                      ...prev,
                      item: { ...prev.item, description: e.target.value },
                    }))
                  }
                  placeholder="Catatan spesifikasi teknis barang..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() =>
                    setItemFormModal({ isOpen: false, isEditing: false, item: {} })
                  }
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#0B2545] hover:bg-[#081d36] shadow-md transition-all cursor-pointer"
                >
                  Simpan Barang
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 4: CETAK BUKTI TRANSAKSI MASUK / KELUAR */}
      {/* ======================================================== */}
      <PrintGoodsReceiptModal
        isOpen={Boolean(printReceiptTx)}
        onClose={() => setPrintReceiptTx(null)}
        transaction={printReceiptTx}
        companyLogoUrl={companyLogoUrl}
      />
    </div>
  );
};
