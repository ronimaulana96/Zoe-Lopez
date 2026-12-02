import React from 'react';
import { X, Printer, CheckCircle2, ArrowDownLeft, ArrowUpRight, ShieldCheck } from 'lucide-react';
import { InventoryTransaction } from '../types';
import { BarcodeRenderer } from './BarcodeRenderer';
import { SeikouLogo } from './SeikouLogo';

interface PrintGoodsReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  transaction: InventoryTransaction | null;
  companyLogoUrl?: string;
}

export const PrintGoodsReceiptModal: React.FC<PrintGoodsReceiptModalProps> = ({
  isOpen,
  onClose,
  transaction,
  companyLogoUrl,
}) => {
  if (!isOpen || !transaction) return null;

  const handlePrint = () => {
    window.print();
  };

  const isInput = transaction.type === 'in';
  const docTitle = isInput
    ? 'SURAT BUKTI PENERIMAAN BARANG MASUK (INBOUND)'
    : transaction.type === 'out'
    ? 'SURAT BUKTI PENGELUARAN BARANG (OUTBOUND)'
    : 'BERITA ACARA PENYESUAIAN STOK (OPNAME)';

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[95vh] text-slate-800 animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Toolbar (hidden when printing) */}
        <div className="no-print p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center space-x-2">
            <div
              className={`p-2 rounded-xl ${
                isInput ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
              }`}
            >
              {isInput ? <ArrowDownLeft className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">Cetak Dokumen Bukti Transaksi</h3>
              <p className="text-xs text-slate-500">Nomor Bukti: {transaction.txNumber}</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={handlePrint}
              className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-[#0B2545] text-white hover:bg-[#081d36] font-semibold text-xs transition-all shadow-sm cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak / Simpan PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Document Area */}
        <div className="p-6 sm:p-8 overflow-y-auto print:p-0 print:overflow-visible bg-white print:m-0">
          <div className="border border-slate-300 p-6 rounded-lg print:border-none print:p-0 space-y-6">
            {/* Kop Surat PT Seikou Seat Cover */}
            <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
              <div className="flex items-center space-x-3">
                {companyLogoUrl ? (
                  <img src={companyLogoUrl} alt="Logo Perusahaan" className="h-12 object-contain" />
                ) : (
                  <SeikouLogo size="md" variant="light" className="shrink-0" />
                )}
                <div>
                  <h1 className="text-base font-black tracking-wide text-[#0B2545] uppercase">
                    PT SEIKOU SEAT COVER
                  </h1>
                  <p className="text-[10px] text-slate-500 font-medium leading-tight">
                    Divisi HRGA, Logistik & Warehouse Management System
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Kawasan Industri Kab. Bandung, Jawa Barat | Otomatisasi Input-Output
                  </p>
                </div>
              </div>
              <div className="text-right flex flex-col items-end">
                <BarcodeRenderer value={transaction.txNumber} width={1.2} height={28} displayValue={false} />
                <span className="font-mono text-[10px] font-bold text-slate-700 mt-1">
                  {transaction.txNumber}
                </span>
              </div>
            </div>

            {/* Document Title */}
            <div className="text-center py-1">
              <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 underline decoration-slate-400 underline-offset-4">
                {docTitle}
              </h2>
              <span className="text-[11px] text-slate-500 mt-1 inline-block">
                Tanggal & Jam: {new Date(transaction.date).toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'short' })}
              </span>
            </div>

            {/* Header Info Grid */}
            <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-3.5 rounded-lg border border-slate-200">
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Nomor Transaksi:</span>
                  <span className="font-mono font-bold text-slate-900">{transaction.txNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Jenis Mutasi:</span>
                  <span
                    className={`font-bold uppercase ${
                      isInput ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {isInput ? 'Barang Masuk (Input)' : 'Barang Keluar (Output)'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">No. Referensi / PO / SJ:</span>
                  <span className="font-semibold text-slate-800">
                    {transaction.referenceDoc || '-'}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">
                    {isInput ? 'Pemasok / Vendor Asal:' : 'Penerima / Pemohon:'}
                  </span>
                  <span className="font-semibold text-slate-900">
                    {transaction.recipientOrSource || 'Staff Lapangan'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Departemen Tujuan:</span>
                  <span className="font-semibold text-slate-800">
                    {transaction.department || '-'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Petugas / Operator:</span>
                  <span className="font-semibold text-slate-800">{transaction.operatorName}</span>
                </div>
              </div>
            </div>

            {/* Table Detail Item */}
            <div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#002060] text-white">
                    <th className="py-2.5 px-3 border border-slate-900 font-bold w-12 text-center">No</th>
                    <th className="py-2.5 px-3 border border-slate-900 font-bold w-28">Kode SKU</th>
                    <th className="py-2.5 px-3 border border-slate-900 font-bold">Nama Barang & Spesifikasi</th>
                    <th className="py-2.5 px-3 border border-slate-900 font-bold w-20 text-center">Jumlah</th>
                    <th className="py-2.5 px-3 border border-slate-900 font-bold w-20 text-center">Satuan</th>
                    <th className="py-2.5 px-3 border border-slate-900 font-bold w-28 text-center">Stok Akhir</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="py-2.5 px-3 border border-slate-400 text-center font-medium">1</td>
                    <td className="py-2.5 px-3 border border-slate-400 font-mono font-bold text-slate-900">
                      {transaction.itemSku}
                    </td>
                    <td className="py-2.5 px-3 border border-slate-400">
                      <div className="font-bold text-slate-900">{transaction.itemName}</div>
                      <div className="text-[11px] text-slate-500">Keperluan: {transaction.reason}</div>
                    </td>
                    <td className="py-2.5 px-3 border border-slate-400 text-center font-black text-slate-900 text-sm">
                      {isInput ? `+${transaction.quantity}` : `-${transaction.quantity}`}
                    </td>
                    <td className="py-2.5 px-3 border border-slate-400 text-center font-medium">
                      {transaction.unit}
                    </td>
                    <td className="py-2.5 px-3 border border-slate-400 text-center font-mono font-bold text-slate-700">
                      {transaction.newStock} {transaction.unit}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Notes if any */}
            {transaction.notes && (
              <div className="text-xs bg-slate-50 p-2.5 rounded border border-slate-200">
                <span className="font-bold text-slate-700">Catatan Tambahan: </span>
                <span className="text-slate-600">{transaction.notes}</span>
              </div>
            )}

            {/* Signature / Paraf Block */}
            <div className="pt-4 grid grid-cols-3 gap-6 text-center text-xs">
              <div className="flex flex-col justify-between h-28 border-t border-slate-300 pt-2">
                <span className="font-semibold text-slate-600">Diserahkan Oleh / Vendor</span>
                <span className="font-bold text-slate-900">
                  ( {isInput ? transaction.recipientOrSource || 'Pengirim' : transaction.operatorName} )
                </span>
              </div>

              <div className="flex flex-col justify-between h-28 border-t border-slate-300 pt-2">
                <span className="font-semibold text-slate-600">Diterima Oleh</span>
                {transaction.paraf ? (
                  <div className="flex flex-col items-center justify-center my-auto">
                    <img
                      src={transaction.paraf}
                      alt="Paraf Penerima"
                      className="h-12 object-contain"
                    />
                    <span className="text-[10px] text-emerald-700 flex items-center gap-1 font-semibold">
                      <ShieldCheck className="w-3 h-3" /> Paraf Terverifikasi
                    </span>
                  </div>
                ) : (
                  <div className="h-12" />
                )}
                <span className="font-bold text-slate-900">
                  ( {isInput ? transaction.operatorName : transaction.recipientOrSource || 'Penerima'} )
                </span>
              </div>

              <div className="flex flex-col justify-between h-28 border-t border-slate-300 pt-2">
                <span className="font-semibold text-slate-600">Mengetahui (HRGA/Gudang)</span>
                <span className="font-bold text-slate-900">( Kepala Bagian Logistik )</span>
              </div>
            </div>

            {/* Footer verification note */}
            <div className="text-[9px] text-slate-400 text-center border-t border-slate-200 pt-2 flex items-center justify-between">
              <span>Sistem Manajemen Inventaris Otomatis PT Seikou Seat Cover</span>
              <span>Dokumen sah yang dicatat otomatis via pemindai Barcode/QR</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
